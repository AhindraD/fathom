import { paperStore } from "./db";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { connect } from "./db";
import { beforeAll } from "vitest";
import { expect, it } from "vitest";
import { openLedger } from "./ledger";
import { reconcile, type LedgerEvent } from "./index";
import { sinkReceipt } from "./settlement";

process.loadEnvFile("../../.env.local");
const target = new URL(process.env.DATABASE_URL!);
if (target.hostname !== "127.0.0.1" || target.pathname !== "/fathom") throw Error("Integration requires local Docker");
target.pathname="/fathom_test";
const url=target.href;
const alice=crypto.randomUUID();
beforeAll(async()=>{
  const {db,close}=connect(url);
  try {await migrate(db,{migrationsFolder:"./drizzle"});} finally {await close();}
});
const deposit:LedgerEvent={version:1,signature:"in",index:0,slot:1,asset:"USDC",delta:"100000000",kind:"deposit",usd:"100"};
const fee:LedgerEvent={...deposit,kind:"fee",delta:"-10000",usd:"0.01",index:1};
const lot:LedgerEvent={...deposit,signature:"unknown",slot:2,asset:"SOL",delta:"42",kind:"transfer-in",usd:null};

it("restarts a bounded import, skips overlaps and rolls back conflicts atomically",async()=>{
  const path=url;
  let db=await openLedger(path);
  try{
    const a=db.account("fixture",alice);
    await a.sync(async()=>({events:[lot,fee],next:"older"}),1);
    await db.close();
    db=await openLedger(path);
    const reopened=db.account("fixture",alice);
    expect((await reopened.snapshot()).cursor).toBe("older");
    await expect(reopened.sync(async()=>({events:[deposit,{...fee,delta:"-1"}],next:null}))).rejects.toThrow("Conflicting");
    expect((await reopened.snapshot()).events).toHaveLength(2);
    await expect(reopened.sync(async()=>({events:[],next:"older"}))).rejects.toThrow("Repeated");
    const result=await reopened.sync(async cursor=>{
      expect(cursor).toBe("older"); return {events:[fee,deposit],next:null};
    });
    expect(result.events).toEqual([deposit,fee,lot]);
    expect((await db.account("fixture","bob").snapshot()).events).toHaveLength(0);
    expect((await db.account("mainnet",alice).snapshot()).events).toHaveLength(0);
    expect(reconcile(result.events,{USDC:"99990000",SOL:"42"},true)).toMatchObject({
      status:"matched", fees:"0.01",externalFlows:null,unknownBasis:["SOL"],
    });
  }finally{await db.close();}
},30000);

it("sink receipt replay through the devnet ledger never duplicates the fill",async()=>{
  const sink="9GUKEPAcvhCYA5wYG5xcAqxeRCsteXVBdyHAc8yowv25", owner=crypto.randomUUID();
  const r=sinkReceipt({network:"devnet",wallet:owner,signature:"sinksig",sink,spend:10000000n,feeLimit:6000n},
    {network:"devnet",wallet:owner,signature:"sinksig",sink,slot:9,status:"finalized",fee:5000n,
      walletBefore:1000000000n,walletAfter:989995000n,sinkBefore:0n,sinkAfter:10000000n,walletRefreshed:989995000n});
  const db=await openLedger(url);
  try{
    const a=db.account("devnet",owner);
    const first=await a.append(r!.events);
    expect(first.events.map(e=>e.kind)).toEqual(["withdrawal","fee"]);
    const again=await a.append(r!.events);
    expect(again.events).toEqual(r!.events);
    await expect(a.append([{...r!.events[1],delta:"-1"}])).rejects.toThrow("Conflicting");
    await expect(db.account("devnet",crypto.randomUUID()).snapshot()).resolves.toMatchObject({events:[]});
    expect((await a.snapshot()).events).toHaveLength(2);
    // later attempts append after an earlier complete import
    const later={...r!.events[1],signature:"sinksig2",slot:10,index:0};
    expect((await a.append([later])).events).toHaveLength(3);
  }finally{await db.close();}
},30000);

it("rejects stale paper updates and preserves owner separation on reconnect",async()=>{
  const store=paperStore(url);
  const id=crypto.randomUUID();
  try {
    await store.save(id,-1,[]);
    const writes=await Promise.all([store.save(id,0,[null]),store.save(id,0,[null])]);
    expect(writes.filter(Boolean)).toHaveLength(1);
    expect(await store.load(crypto.randomUUID())).toBeUndefined();
  } finally { await store.close(); }
  const reopened=paperStore(url);
  try {expect(await reopened.load(id)).toEqual({steps:[null],revision:1});}
  finally {await reopened.close();}
});

import {attemptStore, type ReviewIntent} from "./attempts";
it("reserves one relay, survives a timeout and recovers by original signature",async()=>{
  const intent:ReviewIntent={id:crypto.randomUUID(),network:"fixture",wallet:"alice",messageHash:"fixture",expires:100};
  const store=attemptStore(url);
  let calls=0;
  const approval={signature:crypto.randomUUID(),relay:async()=>{ calls++; throw Error("timeout"); }};
  try {
    await Promise.all([1,2,3].map(()=>store.submit(intent,approval,intent,()=>50)));
    expect(calls).toBe(1);
    expect((await store.read(intent.id))?.status).toBe("unknown");
    await expect(store.submit({...intent,id:crypto.randomUUID()},approval,intent,()=>50)).rejects.toThrow("conflict");
  } finally {await store.close();}
  const reopened=attemptStore(url);
  try {
    const result=await reopened.recover(intent.id,async sig=>{
      expect(sig).toBe(approval.signature);return "finalized";
    });
    expect(result?.status).toBe("finalized");
    await reopened.submit(intent,approval,intent,()=>50);
    expect(calls).toBe(1);
  } finally {await reopened.close();}
});
it("fails closed on rejected approvals, expiry and session changes",async()=>{
  const intent:ReviewIntent={id:crypto.randomUUID(),network:"fixture",wallet:"alice",messageHash:"fixture",expires:100};
  const store=attemptStore(url);
  let calls=0;
  const approval={signature:crypto.randomUUID(),relay:async()=>{calls++;}};
  try {
    const blocked={...intent,network:"mainnet"} as unknown as ReviewIntent;
    await expect(store.submit(blocked,approval,blocked,()=>50)).rejects.toThrow("Devnet");
    expect(await store.read(intent.id)).toBeUndefined();
    expect((await store.submit(intent,null,intent,()=>50))?.status).toBe("rejected");
    await expect(store.submit(intent,approval,intent,()=>50)).rejects.toThrow("conflict");
    await expect(store.submit(intent,approval,intent,()=>100)).rejects.toThrow("Review");
    await expect(store.submit(intent,approval,{...intent,wallet:"bob"},()=>50)).rejects.toThrow("Review");
    expect(calls).toBe(0);
  } finally {await store.close();}
});

import {receipt} from "./settlement";
it("records recovered fixture fills once across overlapping pages",async()=>{
  const db=openLedger(url);
  try{
    const identity={network:"fixture",wallet:crypto.randomUUID(),signature:crypto.randomUUID()};
    const after={SOL:95n,USDC:100n};
    const result=receipt({...identity,input:"SOL",spend:900n,minimum:99n,feeLimit:10n},
      {...identity,slot:99,status:"finalized",before:{SOL:1000n,USDC:0n},after,refreshed:after,fee:5n});
    const account=db.account("fixture",identity.wallet);
    const saved=await account.sync(async cursor=>({events:result!.events,next:cursor?null:"older"}));
    expect(saved.events).toHaveLength(3);
    expect(saved.events.map(e=>e.delta)).toEqual(["-900","100","-5"]);
  }finally{await db.close();}
});

import { paperStore } from "./db";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { connect } from "./db";
import { beforeAll } from "vitest";
import { expect, it } from "vitest";
import { openLedger } from "./ledger";
import { reconcile, type LedgerEvent } from "./index";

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

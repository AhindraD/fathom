import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { openLedger } from "./ledger";
import { reconcile, type LedgerEvent } from "./index";

const deposit:LedgerEvent={version:1,signature:"in",index:0,slot:1,asset:"USDC",delta:"100000000",kind:"deposit",usd:"100"};
const fee:LedgerEvent={...deposit,kind:"fee",delta:"-10000",usd:"0.01",index:1};
const lot:LedgerEvent={...deposit,signature:"unknown",slot:2,asset:"SOL",delta:"42",kind:"transfer-in",usd:null};

it("restarts a bounded import, skips overlaps and rolls back conflicts atomically",async()=>{
  const path=await mkdtemp(join(tmpdir(),"fathom-ledger-"));
  let db=await openLedger(path);
  try{
    const a=db.account("fixture","alice");
    await a.sync(async()=>({events:[lot,fee],next:"older"}),1);
    await db.close();
    db=await openLedger(path);
    const reopened=db.account("fixture","alice");
    expect((await reopened.snapshot()).cursor).toBe("older");
    await expect(reopened.sync(async()=>({events:[deposit,{...fee,delta:"-1"}],next:null}))).rejects.toThrow("Conflicting");
    expect((await reopened.snapshot()).events).toHaveLength(2);
    await expect(reopened.sync(async()=>({events:[],next:"older"}))).rejects.toThrow("Repeated");
    const result=await reopened.sync(async cursor=>{
      expect(cursor).toBe("older"); return {events:[fee,deposit],next:null};
    });
    expect(result.events).toEqual([deposit,fee,lot]);
    expect((await db.account("fixture","bob").snapshot()).events).toHaveLength(0);
    expect((await db.account("mainnet","alice").snapshot()).events).toHaveLength(0);
    expect(reconcile(result.events,{USDC:"99990000",SOL:"42"},true)).toMatchObject({
      status:"matched", fees:"0.01",externalFlows:null,unknownBasis:["SOL"],
    });
  }finally{await db.close();await rm(path,{recursive:true,force:true});}
},30000);

it("does not promote incomplete or mismatched history",()=>{
  expect(reconcile([deposit],{},false).status).toBe("partial");
  expect(reconcile([deposit],{},true).differences).toEqual(["USDC"]);
  expect(reconcile([deposit,fee],{USDC:"99990000"},true).externalFlows).toBe("100");
});

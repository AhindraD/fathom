import { expect,it } from "vitest";
import { receipt,sinkReceipt,type ExpectedSwap,type FinalEvidence,type SinkEvidence,type SinkOrder } from "./settlement";

const id={wallet:"alice",network:"fixture",signature:"unique"};
const order:ExpectedSwap={...id,input:"SOL",spend:10000000n,minimum:500000n,feeLimit:6000n};
const before={SOL:1000000000n,USDC:0n};
const after={SOL:989995000n,USDC:520000n};
const fill:FinalEvidence={...id,slot:100,status:"finalized",before,after,refreshed:after,fee:5000n};
it("accounts for sell proceeds and fee exactly once",()=>{
  expect(receipt(order,fill)?.events.map(e=>e.delta)).toEqual(["-10000000","520000","-5000"]);
});
it("accounts for a buy with output net of SOL fees",()=>{
  const ending={SOL:999990000n,USDC:0n};
  expect(receipt({...order,input:"USDC",spend:520000n,minimum:9900000n},
    {...fill,before:after,after:ending,refreshed:ending})?.events.map(e=>e.delta))
    .toEqual(["-520000","10000000","-5000"]);
});
it("withholds receipts without matching final evidence",()=>{
  expect(receipt(order,{...fill,status:"pending"})).toBeNull();
  for(const patch of [{wallet:"bob"},{signature:"other"},{network:"other"},{refreshed:before},{fee:9000n}])
    expect(()=>receipt(order,{...fill,...patch})).toThrow();
  expect(()=>receipt({...order,minimum:530000n},fill)).toThrow();
});
it("failed attempts can incur a fee without creating a fill",()=>{
  const ending={SOL:before.SOL-5000n,USDC:0n};
  expect(receipt(order,{...fill,after:ending,refreshed:ending,status:"failed"})?.events)
    .toMatchObject([{kind:"fee",delta:"-5000"}]);
  expect(()=>receipt(order,{...fill,status:"failed"})).toThrow();
});

// CP-14c-a: devnet SOL to pinned sink route (fathom-devnet-sol-sink-v1).
const sink="9GUKEPAcvhCYA5wYG5xcAqxeRCsteXVBdyHAc8yowv25";
const sinkOrder:SinkOrder={network:"devnet",wallet:"alice",signature:"sig1",sink,spend:10000000n,feeLimit:6000n};
const sinkFill:SinkEvidence={network:"devnet",wallet:"alice",signature:"sig1",sink,slot:200,status:"finalized",
  fee:5000n,walletBefore:1000000000n,walletAfter:989995000n,sinkBefore:7n,sinkAfter:10000007n,
  walletRefreshed:989995000n};
it("sink route records one withdrawal and one fee once",()=>{
  const r=sinkReceipt(sinkOrder,sinkFill);
  expect(r?.status).toBe("reconciled");
  expect(r?.events.map(e=>[e.kind,e.asset,e.delta,e.index])).toEqual([
    ["withdrawal","SOL","-10000000",0],["fee","SOL","-5000",1]]);
  expect(sinkReceipt(sinkOrder,sinkFill)).toEqual(r);
});
it("sink route withholds pending and rejects unrelated or mismatched evidence",()=>{
  expect(sinkReceipt(sinkOrder,{...sinkFill,status:"pending"})).toBeNull();
  for(const patch of [{wallet:"bob"},{signature:"other"},{network:"mainnet"},{sink:"elsewhere"},
    {fee:9000n},{walletRefreshed:1n},{sinkAfter:10000008n},{walletAfter:989995001n}])
    expect(()=>sinkReceipt(sinkOrder,{...sinkFill,...patch})).toThrow();
  expect(()=>sinkReceipt({...sinkOrder,network:"mainnet" as "devnet"},{...sinkFill,network:"mainnet" as "devnet"})).toThrow();
});
it("failed sink attempts keep only the fee",()=>{
  const failed={...sinkFill,status:"failed" as const,walletAfter:1000000000n-5000n,
    walletRefreshed:1000000000n-5000n,sinkAfter:7n};
  expect(sinkReceipt(sinkOrder,failed)).toMatchObject({status:"fee-only",events:[{kind:"fee",delta:"-5000"}]});
  expect(()=>sinkReceipt(sinkOrder,{...failed,sinkAfter:10000007n})).toThrow();
});

// CP-12c-c: devnet SOL to devUSDC through the pinned Orca pool (fathom-devnet-orca-swap-v1).
import { orcaReceipt, type OrcaEvidence, type OrcaOrder } from "./settlement";
const orcaOrder:OrcaOrder={network:"devnet",wallet:"alice",signature:"sig2",spend:10000000n,minimum:220000n,
  feeLimit:6000n,rent:754475n};
const orcaFill:OrcaEvidence={network:"devnet",wallet:"alice",signature:"sig2",slot:300,status:"finalized",
  fee:5000n,walletBefore:1000000000n,walletAfter:1000000000n-10000000n-5000n-754475n,
  tokenBefore:null,tokenAfter:223653n,walletRefreshed:1000000000n-10000000n-5000n-754475n,tokenRefreshed:223653n};
it("orca route records the swap legs, the fee and new account rent once",()=>{
  const r=orcaReceipt(orcaOrder,orcaFill);
  expect(r?.status).toBe("reconciled");
  expect(r?.events.map(e=>[e.kind,e.asset,e.delta,e.index])).toEqual([
    ["swap","SOL","-10000000",0],["swap","devUSDC","223653",1],["fee","SOL","-5000",2],["rent","SOL","-754475",3]]);
  expect(orcaReceipt(orcaOrder,orcaFill)).toEqual(r);
});
it("orca route has no rent event when the token account already existed",()=>{
  const walletAfter=1000000000n-10005000n;
  const r=orcaReceipt(orcaOrder,{...orcaFill,tokenBefore:50n,tokenAfter:223703n,tokenRefreshed:223703n,
    walletAfter,walletRefreshed:walletAfter});
  expect(r?.events.map(e=>e.kind)).toEqual(["swap","swap","fee"]);
  expect(r?.events[1].delta).toBe("223653");
});
it("orca route withholds pending and rejects unrelated, short or unexplained movement",()=>{
  expect(orcaReceipt(orcaOrder,{...orcaFill,status:"pending"})).toBeNull();
  for(const patch of [{wallet:"bob"},{signature:"other"},{network:"mainnet"},{fee:9000n},
    {walletRefreshed:1n},{tokenRefreshed:1n},{tokenAfter:219999n,tokenRefreshed:219999n},
    {walletAfter:orcaFill.walletAfter-1n,walletRefreshed:orcaFill.walletAfter-1n}])
    expect(()=>orcaReceipt(orcaOrder,{...orcaFill,...patch})).toThrow();
  const noRentAllowed={tokenBefore:50n,tokenAfter:223703n,tokenRefreshed:223703n};
  expect(()=>orcaReceipt(orcaOrder,{...orcaFill,...noRentAllowed})).toThrow();
  expect(()=>orcaReceipt({...orcaOrder,rent:1000n},orcaFill)).toThrow();
});
it("failed orca attempts keep only the fee",()=>{
  const walletAfter=1000000000n-5000n;
  const failed={...orcaFill,status:"failed" as const,walletAfter,walletRefreshed:walletAfter,
    tokenAfter:0n,tokenRefreshed:0n};
  expect(orcaReceipt(orcaOrder,failed)).toMatchObject({status:"fee-only",events:[{kind:"fee",delta:"-5000"}]});
  expect(()=>orcaReceipt(orcaOrder,{...failed,tokenAfter:1n,tokenRefreshed:1n})).toThrow();
  expect(()=>orcaReceipt(orcaOrder,{...failed,walletAfter:walletAfter-1n,walletRefreshed:walletAfter-1n})).toThrow();
});

const buyOrder:OrcaOrder={network:"devnet",wallet:"alice",signature:"sig3",spend:200000n,minimum:8800000n,
  feeLimit:6000n,rent:754475n,side:"buy"};
const buyAfter=1000000000n+8900000n-5000n;
const buyFill:OrcaEvidence={network:"devnet",wallet:"alice",signature:"sig3",slot:400,status:"finalized",
  fee:5000n,walletBefore:1000000000n,walletAfter:buyAfter,tokenBefore:223654n,tokenAfter:23654n,
  walletRefreshed:buyAfter,tokenRefreshed:23654n};
it("orca buy records the devUSDC spent, the SOL received and the fee, with no rent",()=>{
  const r=orcaReceipt(buyOrder,buyFill);
  expect(r?.status).toBe("reconciled");
  expect(r?.events.map(e=>[e.kind,e.asset,e.delta,e.index])).toEqual([
    ["swap","devUSDC","-200000",0],["swap","SOL","8900000",1],["fee","SOL","-5000",2]]);
  expect(orcaReceipt(buyOrder,buyFill)).toEqual(r);
});
it("orca buy withholds pending and rejects a different spend, a short fill or no token account",()=>{
  expect(orcaReceipt(buyOrder,{...buyFill,status:"pending"})).toBeNull();
  for(const patch of [{tokenAfter:23653n,tokenRefreshed:23653n},{tokenAfter:23655n,tokenRefreshed:23655n},
    {tokenBefore:null},{walletRefreshed:buyAfter-1n},{wallet:"bob"},{fee:9000n}])
    expect(()=>orcaReceipt(buyOrder,{...buyFill,...patch})).toThrow();
  expect(()=>orcaReceipt({...buyOrder,minimum:8900001n},buyFill)).toThrow();
});
it("failed orca buys keep only the fee",()=>{
  const walletAfter=1000000000n-5000n;
  const failed={...buyFill,status:"failed" as const,walletAfter,walletRefreshed:walletAfter,
    tokenAfter:223654n,tokenRefreshed:223654n};
  expect(orcaReceipt(buyOrder,failed)).toMatchObject({status:"fee-only",events:[{kind:"fee",delta:"-5000"}]});
  expect(()=>orcaReceipt(buyOrder,{...failed,tokenAfter:223653n,tokenRefreshed:223653n})).toThrow();
});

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

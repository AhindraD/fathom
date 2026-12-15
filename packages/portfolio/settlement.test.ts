import { expect,it } from "vitest";
import { receipt,type ExpectedSwap,type FinalEvidence } from "./settlement";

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

import {expect,it} from "vitest";
import {getTransactionEncoder} from "@solana/kit";
import {intent,parseQuote} from "./index";
import {rehearsal,validateReview} from "./review";

const request=intent("SOL","0.01");
const quote={...request.params,inAmount:"10000000",outAmount:"1000000",otherAmountThreshold:"995000",
  swapMode:"ExactIn",slippageBps:50,feeBps:2,priceImpact:0.1,router:"fixture",transaction:null,
  signatureFeeLamports:5000,prioritizationFeeLamports:1000,rentFeeLamports:0};
it("preserves raw amount and fee units and refuses mismatched quotes",()=>{
  expect(parseQuote(request,quote,10)).toMatchObject({minimum:"0.995",networkEstimate:"0.000006",expires:15010});
  for(const patch of [{inAmount:"1"},{outputMint:"x"},{otherAmountThreshold:"994999"},{transaction:"encoded"},{slippageBps:51}])
    expect(()=>parseQuote(request,{...quote,...patch},10)).toThrow();
  expect(()=>intent("USDC","0.0000001")).toThrow();
});
it("binds unsigned rehearsal bytes to wallet, cluster, expiry and reviewed minimum",()=>{
  const r={network:"devnet",wallet:request.params.inputMint,input:"SOL",output:"USDC",spend:"10000000",
    minimum:"995000",expires:1000,blockhash:"11111111111111111111111111111111",lastHeight:42n} as const;
  const bytes=Uint8Array.from(getTransactionEncoder().encode(rehearsal(r)));
  const session={network:"devnet",wallet:r.wallet,now:900,height:41n};
  expect(validateReview(bytes,r,session).messageBytes.length).toBeGreaterThan(0);
  for(const delta of [{wallet:"other"},{network:"mainnet"},{now:1000},{height:43n}])
    expect(()=>validateReview(bytes,r,{...session,...delta})).toThrow();
  expect(()=>validateReview(bytes,{...r,minimum:"1"},session)).toThrow();
  expect(()=>validateReview(new Uint8Array([...bytes,1]),r,session)).toThrow();
  bytes[1]=1;
  expect(()=>validateReview(bytes,r,session)).toThrow();
});

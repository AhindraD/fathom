import { formatUnits, parseUnits } from "@fathom/contracts";
import { z } from "zod";

export const assets = {
  SOL: {mint:"So11111111111111111111111111111111111111112", decimals:9},
  USDC: {mint:"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", decimals:6},
};
export type Asset = keyof typeof assets;
const raw = z.string().regex(/^[1-9]\d{0,19}$/);
const quoteSchema = z.object({
  inputMint:z.string(),outputMint:z.string(),inAmount:raw,outAmount:raw,otherAmountThreshold:raw,
  swapMode:z.literal("ExactIn"),slippageBps:z.int().min(0).max(50),feeBps:z.int().min(0).max(10000),
  priceImpact:z.number(),router:z.string().max(60),transaction:z.union([z.null(),z.literal("")]),
  signatureFeeLamports:z.int().nonnegative(),prioritizationFeeLamports:z.int().nonnegative(),
  rentFeeLamports:z.int().nonnegative(),
});

export function intent(asset:Asset,amount:string) {
  const input=assets[asset];
  const output=asset==="SOL"?"USDC":"SOL";
  const units=parseUnits(amount,input.decimals);
  if (units==="0" || BigInt(units)>18446744073709551615n) throw Error("Invalid amount");
  return {asset,output,params:{inputMint:input.mint,outputMint:assets[output].mint,amount:units,slippageBps:"50"}} as const;
}

export function parseQuote(request:ReturnType<typeof intent>,payload:unknown,received:number) {
  const q=quoteSchema.parse(payload);
  const {params,asset,output}=request;
  const min=BigInt(q.otherAmountThreshold), expected=BigInt(q.outAmount);
  if(q.inputMint!==params.inputMint || q.outputMint!==params.outputMint || q.inAmount!==params.amount ||
    min>expected || min<expected*BigInt(10000-q.slippageBps)/10000n) throw Error("Quote terms mismatch");
  return {
    asset,output,amount:formatUnits(q.inAmount,assets[asset].decimals),
    estimated:formatUnits(q.outAmount,assets[output].decimals),
    minimum:formatUnits(q.otherAmountThreshold,assets[output].decimals),
    route:q.router,impact:q.priceImpact,feeBps:q.feeBps,slippageBps:q.slippageBps,
    networkEstimate:formatUnits((BigInt(q.signatureFeeLamports)+BigInt(q.prioritizationFeeLamports)).toString(),9),
    rent:formatUnits(String(q.rentFeeLamports),9),received,expires:received+15000,
  };
}
export type Quote=ReturnType<typeof parseQuote>;

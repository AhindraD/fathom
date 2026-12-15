import { expect, it } from "vitest";
import { devnet, mainnet, programs, summarize } from "./index";
const wallet = "11111111111111111111111111111111";
const mint = "So11111111111111111111111111111111111111112";
function row(pubkey:string, amount:string, index=0) {
  return { pubkey, account:{owner:programs[index], data:{parsed:{ type:"account",
    info:{owner:wallet, mint:index ? wallet : mint, tokenAmount:{amount,decimals:6}}}}}};
}
it("adds accounts once and preserves large amounts and native SOL",()=>{
  const a = row(programs[0],"9007199254740993");
  const result = summarize(wallet,mainnet,1n,[[a,a,row(programs[1],"7")],[row(mint,"2",1)]]);
  expect(result.sol).toBe("0.000000001");
  expect(result.tokens.map(t=>t.amount)).toEqual(["9007199254.741","0.000002"]);
});
it("rejects other clusters, incomplete groups, wrong owners and program mismatches",()=>{
  expect(()=>summarize(wallet,devnet,0n,[[],[]])).toThrow();
  expect(summarize(wallet,devnet,0n,[[],[]],"devnet").sol).toBe("0");
  expect(()=>summarize(wallet,mainnet,0n,[[]])).toThrow();
  expect(()=>summarize(mint,mainnet,0n,[[row(wallet,"1")],[]])).toThrow();
  expect(()=>summarize(wallet,mainnet,0n,[[],[row(wallet,"1")]])).toThrow();
});
it("distinguishes empty balances from conflicting duplicates",()=>{
  expect(summarize(wallet,mainnet,0n,[[],[]]).tokens).toEqual([]);
  expect(()=>summarize(wallet,mainnet,0n,[[row(wallet,"1"),row(wallet,"2")],[]])).toThrow();
});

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

import {nativeReceipt} from "./index";
const transfer={keys:["sender","recipient"],slot:42n,signature:"fixture",pre:[5000000000n,0n],
  post:[1999988640n,3000000000n],fee:11360n,failed:false};
it("distinguishes recipient net from the sender network fee",()=>{
  expect(nativeReceipt("recipient",transfer)).toMatchObject({net:"+3",after:"3",paidByOwner:false});
  expect(nativeReceipt("sender",transfer)).toMatchObject({net:"-3.00001136",paidByOwner:true});
});
import {sinkEvidence} from "./index";
const spend=10000000n;
const sinkTx={keys:["alice","9sink","11111111111111111111111111111111"],slot:77n,signature:"sig",
  pre:[1000000000n,7n,1n],post:[1000000000n-spend-5000n,7n+spend,1n],fee:5000n,failed:false};
it("extracts wallet and sink balances for one finalized signature",()=>{
  expect(sinkEvidence({wallet:"alice",sink:"9sink",signature:"sig",refreshed:989995000n},sinkTx)).toEqual({
    network:"devnet",wallet:"alice",sink:"9sink",signature:"sig",slot:77,status:"finalized",fee:5000n,
    walletBefore:1000000000n,walletAfter:989995000n,sinkBefore:7n,sinkAfter:10000007n,walletRefreshed:989995000n});
  expect(sinkEvidence({wallet:"alice",sink:"9sink",signature:"sig",refreshed:1n},
    {...sinkTx,failed:true,post:[1000000000n-5000n,7n,1n]})).toMatchObject({status:"failed",sinkAfter:7n});
});
it("rejects sink evidence when keys, signature or fee payer do not line up",()=>{
  const ctx={wallet:"alice",sink:"9sink",signature:"sig",refreshed:0n};
  expect(()=>sinkEvidence({...ctx,wallet:"bob"},sinkTx)).toThrow();
  expect(()=>sinkEvidence({...ctx,sink:"elsewhere"},sinkTx)).toThrow();
  expect(()=>sinkEvidence({...ctx,signature:"other"},sinkTx)).toThrow();
  expect(()=>sinkEvidence(ctx,{...sinkTx,keys:["bob","alice","9sink"]})).toThrow();
  expect(()=>sinkEvidence(ctx,{...sinkTx,post:[1n]})).toThrow();
  expect(()=>sinkEvidence(ctx,{...sinkTx,keys:["alice","9sink","9sink"]})).toThrow();
});
it("rejects incomplete evidence and surfaces failed transaction fees",()=>{
  expect(()=>nativeReceipt("other",transfer)).toThrow();
  expect(()=>nativeReceipt("recipient",{...transfer,post:[0n]})).toThrow();
  expect(nativeReceipt("sender",{...transfer,failed:true,post:[4999988640n,0n]}))
    .toMatchObject({failed:true,net:"-0.00001136"});
});

import {orcaEvidence} from "./index";
const MINT="BRjpCHtyQLNCo8gqRUr8jtdAj5AjPYQaoqbvcZiHok1k";
const wsolTx={keys:["alice","ata","11111111111111111111111111111111"],slot:88n,signature:"sig",
  pre:[1000000000n,0n,1n],post:[1000000000n-10000000n-5000n-754475n,754475n,1n],fee:5000n,failed:false};
const entry=(accountIndex:number,owner:string,mint:string,amount:string)=>({accountIndex,owner,mint,amount});
const tokens={pre:[] as ReturnType<typeof entry>[],post:[entry(1,"alice",MINT,"223653")]};
const ctx={wallet:"alice",mint:MINT,signature:"sig",refreshed:{lamports:989240525n,token:223653n}};
it("extracts wallet SOL and devUSDC evidence, with null before a new token account",()=>{
  expect(orcaEvidence(ctx,wsolTx,tokens)).toEqual({
    network:"devnet",wallet:"alice",signature:"sig",slot:88,status:"finalized",fee:5000n,
    walletBefore:1000000000n,walletAfter:989240525n,walletRefreshed:989240525n,
    tokenBefore:null,tokenAfter:223653n,tokenRefreshed:223653n});
  expect(orcaEvidence({...ctx,refreshed:{lamports:0n,token:0n}},{...wsolTx,failed:true},
    {pre:[entry(1,"alice",MINT,"7")],post:[entry(1,"alice",MINT,"7")]}))
    .toMatchObject({status:"failed",tokenBefore:7n,tokenAfter:7n});
});
it("ignores other owners and mints but rejects ambiguous or misaligned evidence",()=>{
  const other=entry(2,"bob",MINT,"5"), otherMint=entry(2,"alice","So11111111111111111111111111111111111111112","9");
  expect(orcaEvidence(ctx,wsolTx,{pre:[other,otherMint],post:[...tokens.post,other,otherMint]}).tokenAfter).toBe(223653n);
  expect(()=>orcaEvidence(ctx,wsolTx,{pre:[],post:[...tokens.post,entry(2,"alice",MINT,"1")]})).toThrow();
  expect(()=>orcaEvidence({...ctx,wallet:"bob"},wsolTx,tokens)).toThrow();
  expect(()=>orcaEvidence({...ctx,signature:"other"},wsolTx,tokens)).toThrow();
  expect(()=>orcaEvidence(ctx,{...wsolTx,keys:["bob","alice","ata"]},tokens)).toThrow();
  expect(()=>orcaEvidence(ctx,wsolTx,{pre:[],post:[entry(1,"alice",MINT,"-1")]})).toThrow();
});

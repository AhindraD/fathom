import { address, isAddress } from "@solana/addresses";
import { createSolanaRpc } from "@solana/kit";
import { TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { TOKEN_2022_PROGRAM_ADDRESS } from "@solana-program/token-2022";
import { formatUnits } from "@fathom/contracts";
import { z } from "zod";

export const mainnet = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
export const devnet = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
export const programs = [TOKEN_PROGRAM_ADDRESS, TOKEN_2022_PROGRAM_ADDRESS] as const;
const key = z.string().refine(isAddress);
const account = z.object({
  pubkey: key,
  account: z.object({
    owner: key,
    data: z.object({ parsed: z.object({
      type: z.literal("account"),
      info: z.object({
        owner: key, mint: key,
        tokenAmount: z.object({ amount: z.string().regex(/^(0|[1-9]\d{0,19})$/), decimals: z.int().min(0).max(255) }),
      }),
    }) }),
  }),
});

export function summarize(owner: string, genesis: string, lamports: bigint, groups: readonly unknown[][], expected: "mainnet" | "devnet" = "mainnet") {
  address(owner);
  if (genesis !== (expected === "mainnet" ? mainnet : devnet) || groups.length !== programs.length) throw new Error("Invalid network or partial read");
  const seen = new Map<string,string>();
  const totals = new Map<string,{ program:string; decimals:number; raw:bigint }>();
  for (const [i, rows] of groups.entries()) {
    for (const raw of rows) {
      const row = account.parse(raw);
      const info = row.account.data.parsed.info;
      const { amount, decimals } = info.tokenAmount;
      const program = programs[i];
      if (info.owner !== owner || row.account.owner !== program) throw new Error("Owner mismatch");
      const signature = [program, info.mint, decimals, amount].join("/");
      if (seen.has(row.pubkey)) {
        if (seen.get(row.pubkey) !== signature) throw new Error("Conflicting account");
        continue;
      }
      seen.set(row.pubkey, signature);
      const total = totals.get(info.mint) ?? { program, decimals, raw: 0n };
      if (total.decimals !== decimals || total.program !== program) throw new Error("Conflicting mint");
      total.raw += BigInt(amount);
      totals.set(info.mint,total);
    }
  }
  return {
    owner, sol: formatUnits(lamports.toString(),9),
    tokens: [...totals].map(([mint,t]) => ({
      mint, amount:formatUnits(t.raw.toString(), t.decimals),
      program:t.program === programs[0] ? "SPL" : "Token-2022",
    })),
  };
}
export type Balances = ReturnType<typeof summarize>;

export async function readBalances(endpoint:string, owner:string, expected: "mainnet" | "devnet") {
  const ownerKey = address(owner);
  const rpc = createSolanaRpc(endpoint);
  const options = { abortSignal: AbortSignal.timeout(9000) };
  const genesis = await rpc.getGenesisHash().send(options);
  if (String(genesis) !== (expected === "mainnet" ? mainnet : devnet)) throw new Error("Unexpected cluster");
  const [native, ...tokens] = await Promise.all([
    rpc.getBalance(ownerKey,{ commitment:"finalized" }).send(options),
    ...programs.map(programId => rpc.getTokenAccountsByOwner(ownerKey,{programId},{
      encoding:"jsonParsed", commitment:"finalized",
    }).send(options)),
  ]);
  return summarize(owner, genesis, native.value, tokens.map(r=>[...r.value]), expected);
}
export { isAddress };

type NativeEvidence={
  keys:readonly string[]; pre:readonly bigint[]; post:readonly bigint[];
  fee:bigint; failed:boolean; slot:bigint; signature:string;
};

export function nativeReceipt(owner:string,e:NativeEvidence){
  const i=e.keys.indexOf(owner);
  if(i<0 || e.keys.lastIndexOf(owner)!==i || e.keys.length!==e.pre.length ||
     e.pre.length!==e.post.length || e.fee<0n) throw Error("Incomplete receipt");
  const delta=e.post[i]-e.pre[i];
  return {
    owner,signature:e.signature,slot:String(e.slot),failed:e.failed,
    before:formatUnits(String(e.pre[i]),9),after:formatUnits(String(e.post[i]),9),
    net:(delta<0n?"-":delta>0n?"+":"")+formatUnits(String(delta<0n?-delta:delta),9),
    feeLamports:String(e.fee),paidByOwner:i===0,
  };
}
export type NativeReceipt=ReturnType<typeof nativeReceipt>;

export async function latestReceipt(endpoint:string,owner:string,expected:"mainnet"|"devnet"){
  const rpc=createSolanaRpc(endpoint);
  const options={abortSignal:AbortSignal.timeout(9000)};
  const commitment="finalized";
  const genesis=await rpc.getGenesisHash().send(options);
  if(String(genesis)!==(expected==="mainnet"?mainnet:devnet)) throw Error("Unexpected cluster");
  const [latest]=await rpc.getSignaturesForAddress(address(owner),{limit:1,commitment}).send(options);
  if(!latest) return null;
  const tx=await rpc.getTransaction(latest.signature,{encoding:"json",commitment,maxSupportedTransactionVersion:0}).send(options);
  if(!tx?.meta || tx.transaction.signatures[0]!==latest.signature || tx.slot!==latest.slot)
    throw Error("Incomplete receipt");
  const extra=tx.meta.loadedAddresses;
  return nativeReceipt(owner,{
    signature:latest.signature,slot:tx.slot,failed:tx.meta.err!==null,fee:tx.meta.fee,
    keys:[...tx.transaction.message.accountKeys,...(extra?.writable??[]),...(extra?.readonly??[])],
    pre:tx.meta.preBalances,post:tx.meta.postBalances,
  });
}

// CP-14c-b. Wallet and sink balance evidence for one devnet attempt signature.
export function sinkEvidence(
  ctx:{wallet:string;sink:string;signature:string;refreshed:bigint},e:NativeEvidence,
){
  const w=e.keys.indexOf(ctx.wallet), s=e.keys.indexOf(ctx.sink);
  if(e.signature!==ctx.signature || w!==0 || s<1 || e.keys.lastIndexOf(ctx.wallet)!==w ||
     e.keys.lastIndexOf(ctx.sink)!==s || e.keys.length!==e.pre.length ||
     e.pre.length!==e.post.length || e.fee<0n || e.slot>BigInt(Number.MAX_SAFE_INTEGER))
    throw Error("Incomplete receipt");
  return {
    network:"devnet" as const,wallet:ctx.wallet,sink:ctx.sink,signature:ctx.signature,
    slot:Number(e.slot),status:e.failed?"failed" as const:"finalized" as const,fee:e.fee,
    walletBefore:e.pre[w],walletAfter:e.post[w],sinkBefore:e.pre[s],sinkAfter:e.post[s],
    walletRefreshed:ctx.refreshed,
  };
}
export type SinkEvidence=ReturnType<typeof sinkEvidence>;

/** Returns null while the signature is not finalized. */
export async function readSinkEvidence(endpoint:string,wallet:string,sink:string,signature:string){
  const walletKey=address(wallet);
  const rpc=createSolanaRpc(endpoint);
  const options={abortSignal:AbortSignal.timeout(9000)};
  const commitment="finalized";
  const genesis=await rpc.getGenesisHash().send(options);
  if(String(genesis)!==devnet) throw Error("Unexpected cluster");
  const tx=await rpc.getTransaction(signature as Parameters<typeof rpc.getTransaction>[0],
    {encoding:"json",commitment,maxSupportedTransactionVersion:0}).send(options);
  if(!tx) return null;
  if(!tx.meta || tx.transaction.signatures[0]!==signature) throw Error("Incomplete receipt");
  const extra=tx.meta.loadedAddresses;
  const keys:string[]=[...tx.transaction.message.accountKeys,...(extra?.writable??[]),...(extra?.readonly??[])];
  const index=keys.indexOf(wallet);
  if(index<0 || index>=tx.meta.postBalances.length) throw Error("Incomplete receipt");
  // The refreshed balance is only comparable when no later finalized activity exists for the wallet.
  const [latest]=await rpc.getSignaturesForAddress(walletKey,{limit:1,commitment}).send(options);
  const refreshed=latest?.signature===signature
    ?(await rpc.getBalance(walletKey,{commitment}).send(options)).value
    :tx.meta.postBalances[index];
  return sinkEvidence({wallet,sink,signature,refreshed},{
    signature,slot:tx.slot,failed:tx.meta.err!==null,fee:tx.meta.fee,keys,
    pre:tx.meta.preBalances,post:tx.meta.postBalances,
  });
}

// CP-12c-c. Wallet SOL and devUSDC evidence for one devnet swap signature.
type TokenEntry={accountIndex:number;owner:string;mint:string;amount:string};
export function orcaEvidence(
  ctx:{wallet:string;mint:string;signature:string;refreshed:{lamports:bigint;token:bigint}},
  e:NativeEvidence,tokens:{pre:readonly TokenEntry[];post:readonly TokenEntry[]},
){
  const w=e.keys.indexOf(ctx.wallet);
  if(e.signature!==ctx.signature || w!==0 || e.keys.lastIndexOf(ctx.wallet)!==w ||
     e.keys.length!==e.pre.length || e.pre.length!==e.post.length || e.fee<0n ||
     e.slot>BigInt(Number.MAX_SAFE_INTEGER)) throw Error("Incomplete receipt");
  const mine=(list:readonly TokenEntry[])=>list.filter(t=>t.owner===ctx.wallet && t.mint===ctx.mint);
  const [pre,post]=[mine(tokens.pre),mine(tokens.post)];
  if(pre.length>1 || post.length>1) throw Error("Incomplete receipt");
  const amount=(t:TokenEntry)=>{
    if(!/^(0|[1-9]\d{0,19})$/.test(t.amount)) throw Error("Incomplete receipt");
    return BigInt(t.amount);
  };
  const tokenAfter=post[0]?amount(post[0]):0n;
  return {
    network:"devnet" as const,wallet:ctx.wallet,signature:ctx.signature,slot:Number(e.slot),
    status:e.failed?"failed" as const:"finalized" as const,fee:e.fee,
    walletBefore:e.pre[w],walletAfter:e.post[w],walletRefreshed:ctx.refreshed.lamports,
    tokenBefore:pre[0]?amount(pre[0]):null,tokenAfter,tokenRefreshed:ctx.refreshed.token,
  };
}
export type OrcaEvidence=ReturnType<typeof orcaEvidence>;

/** Returns null while the signature is not finalized. */
export async function readOrcaEvidence(endpoint:string,wallet:string,mint:string,signature:string){
  const walletKey=address(wallet);
  const rpc=createSolanaRpc(endpoint);
  const options={abortSignal:AbortSignal.timeout(9000)};
  const commitment="finalized";
  const genesis=await rpc.getGenesisHash().send(options);
  if(String(genesis)!==devnet) throw Error("Unexpected cluster");
  const tx=await rpc.getTransaction(signature as Parameters<typeof rpc.getTransaction>[0],
    {encoding:"json",commitment,maxSupportedTransactionVersion:0}).send(options);
  if(!tx) return null;
  if(!tx.meta || tx.transaction.signatures[0]!==signature) throw Error("Incomplete receipt");
  const extra=tx.meta.loadedAddresses;
  const keys:string[]=[...tx.transaction.message.accountKeys,...(extra?.writable??[]),...(extra?.readonly??[])];
  const index=keys.indexOf(wallet);
  if(index<0 || index>=tx.meta.postBalances.length) throw Error("Incomplete receipt");
  const entries=(list:typeof tx.meta.preTokenBalances)=>(list??[]).map(t=>({
    accountIndex:t.accountIndex,owner:String(t.owner??""),mint:String(t.mint),amount:t.uiTokenAmount.amount}));
  const tokens={pre:entries(tx.meta.preTokenBalances),post:entries(tx.meta.postTokenBalances)};
  const postToken=tokens.post.find(t=>t.owner===wallet && t.mint===mint);
  // Refreshed balances are only comparable when no later finalized activity exists for the wallet.
  const [latest]=await rpc.getSignaturesForAddress(walletKey,{limit:1,commitment}).send(options);
  const latestIsThis=latest?.signature===signature;
  const lamports=latestIsThis?(await rpc.getBalance(walletKey,{commitment}).send(options)).value:tx.meta.postBalances[index];
  let token=postToken?BigInt(postToken.amount):0n;
  if(latestIsThis && postToken){
    const account=address(keys[postToken.accountIndex]);
    token=BigInt((await rpc.getTokenAccountBalance(account,{commitment}).send(options)).value.amount);
  }
  return orcaEvidence({wallet,mint,signature,refreshed:{lamports,token}},{
    signature,slot:tx.slot,failed:tx.meta.err!==null,fee:tx.meta.fee,keys,
    pre:tx.meta.preBalances,post:tx.meta.postBalances,
  },tokens);
}

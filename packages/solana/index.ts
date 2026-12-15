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

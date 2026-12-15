import { EventV1, type LedgerEvent } from "./index";

type SpotBalance = { SOL: bigint; USDC: bigint };
type Identity = {network:string; wallet:string; signature:string};
export type ExpectedSwap = Identity & {
  input:keyof SpotBalance; spend:bigint; minimum:bigint; feeLimit:bigint;
};
export type FinalEvidence = Identity & {
  slot:number; status:"finalized"|"failed"|"pending";
  before:SpotBalance; after:SpotBalance; refreshed:SpotBalance; fee:bigint;
};

// Strict scope: native SOL and USDC only, wallet pays fees, no account creation or rent.
export function receipt(order:ExpectedSwap,e:FinalEvidence) {
  if(!order.wallet || !order.signature || !order.network ||
      order.wallet!==e.wallet || order.signature!==e.signature || order.network!==e.network)
    throw Error("Unrelated evidence");
  if(e.status==="pending") return null;
  if(e.status!=="finalized" && e.status!=="failed") throw Error("Unsupported status");
  if(e.fee<0n || e.fee>order.feeLimit || order.spend<=0n || order.minimum<=0n)
    throw Error("Invalid terms or fee");
  for(const asset of ["SOL","USDC"] as const){
    if(e.before[asset]<0n || e.after[asset]<0n || e.refreshed[asset]!==e.after[asset])
      throw Error("Balance mismatch");
  }
  const delta = {
    SOL:e.after.SOL-e.before.SOL+e.fee,
    USDC:e.after.USDC-e.before.USDC,
  };
  const output=order.input==="SOL"?"USDC":"SOL";
  const events:LedgerEvent[]=[];
  function add(asset:keyof SpotBalance,amount:bigint,kind:"swap"|"fee"){
    events.push(EventV1.parse({version:1,slot:e.slot,signature:e.signature,index:events.length,
      kind,asset,delta:amount.toString(),usd:null}));
  }
  if(e.status==="finalized"){
    if(delta[order.input]!==-order.spend || delta[output]<order.minimum) throw Error("Unexpected fill");
    add(order.input,delta[order.input],"swap");
    add(output,delta[output],"swap");
  } else if(delta.SOL!==0n || delta.USDC!==0n) throw Error("Unexpected failed transaction movement");
  if(e.fee) add("SOL",-e.fee,"fee");
  return {status:e.status==="failed"?"fee-only":"reconciled",events};
}

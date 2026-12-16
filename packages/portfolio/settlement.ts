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

// CP-14c-a. Interim devnet route fathom-devnet-sol-sink-v1 moves SOL to a pinned sink.
// It is not a swap: the wallet receives no output asset, so spend is a withdrawal.
export type SinkOrder = {
  network:"devnet"; wallet:string; signature:string; sink:string; spend:bigint; feeLimit:bigint;
};
export type SinkEvidence = {
  network:string; wallet:string; signature:string; sink:string; slot:number;
  status:"finalized"|"failed"|"pending"; fee:bigint;
  walletBefore:bigint; walletAfter:bigint; sinkBefore:bigint; sinkAfter:bigint;
  walletRefreshed:bigint;
};
export function sinkReceipt(order:SinkOrder,e:SinkEvidence) {
  if(order.network!=="devnet" || e.network!=="devnet") throw Error("Devnet only");
  if(!order.wallet || !order.signature || !order.sink ||
      order.wallet!==e.wallet || order.signature!==e.signature || order.sink!==e.sink)
    throw Error("Unrelated evidence");
  if(e.status==="pending") return null;
  if(e.status!=="finalized" && e.status!=="failed") throw Error("Unsupported status");
  if(order.spend<=0n || e.fee<0n || e.fee>order.feeLimit) throw Error("Invalid terms or fee");
  if(e.walletBefore<0n || e.walletAfter<0n || e.sinkBefore<0n || e.sinkAfter<0n ||
      e.walletRefreshed!==e.walletAfter) throw Error("Balance mismatch");
  const walletMove=e.walletAfter-e.walletBefore+e.fee;
  const sinkMove=e.sinkAfter-e.sinkBefore;
  const events:LedgerEvent[]=[];
  function add(delta:bigint,kind:"withdrawal"|"fee"){
    events.push(EventV1.parse({version:1,slot:e.slot,signature:e.signature,index:events.length,
      kind,asset:"SOL",delta:delta.toString(),usd:null}));
  }
  if(e.status==="finalized"){
    if(walletMove!==-order.spend || sinkMove!==order.spend) throw Error("Unexpected sink movement");
    add(-order.spend,"withdrawal");
  } else if(walletMove!==0n || sinkMove!==0n) throw Error("Unexpected failed transaction movement");
  if(e.fee) add(-e.fee,"fee");
  return {status:e.status==="failed"?"fee-only":"reconciled",events};
}

// CP-12c-c. Devnet SOL to devUSDC through the pinned Orca pool (fathom-devnet-orca-swap-v1).
// The wallet pays the spend, the network fee and, only when the swap created the devUSDC account, its rent.
// side "buy" spends `spend` devUSDC base units and must return at least `minimum` lamports. It never pays rent.
export type OrcaOrder = {
  network:"devnet"; wallet:string; signature:string; spend:bigint; minimum:bigint;
  feeLimit:bigint; side?:"sell"|"buy";
  /** Rent the swap pays when it creates the devUSDC account. */
  rent:bigint;
};
export type OrcaEvidence = {
  network:string; wallet:string; signature:string; slot:number;
  status:"finalized"|"failed"|"pending"; fee:bigint;
  walletBefore:bigint; walletAfter:bigint; walletRefreshed:bigint;
  /** devUSDC base units held before, or null when the account did not exist. */
  tokenBefore:bigint|null; tokenAfter:bigint; tokenRefreshed:bigint;
};
export function orcaReceipt(order:OrcaOrder,e:OrcaEvidence) {
  if(order.network!=="devnet" || e.network!=="devnet") throw Error("Devnet only");
  if(!order.wallet || !order.signature || order.wallet!==e.wallet || order.signature!==e.signature)
    throw Error("Unrelated evidence");
  if(e.status==="pending") return null;
  if(e.status!=="finalized" && e.status!=="failed") throw Error("Unsupported status");
  if(order.spend<=0n || order.minimum<=0n || e.fee<0n || e.fee>order.feeLimit) throw Error("Invalid terms or fee");
  if(e.walletBefore<0n || e.walletAfter<0n || (e.tokenBefore??0n)<0n || e.tokenAfter<0n ||
      e.walletRefreshed!==e.walletAfter || e.tokenRefreshed!==e.tokenAfter) throw Error("Balance mismatch");
  const walletMove=e.walletAfter-e.walletBefore+e.fee;
  const received=e.tokenAfter-(e.tokenBefore??0n);
  const events:LedgerEvent[]=[];
  function add(asset:string,delta:bigint,kind:"swap"|"fee"|"rent"){
    events.push(EventV1.parse({version:1,slot:e.slot,signature:e.signature,index:events.length,
      kind,asset,delta:delta.toString(),usd:null}));
  }
  if(order.side==="buy"){
    if(e.status==="finalized"){
      const sold=(e.tokenBefore??0n)-e.tokenAfter;
      if(e.tokenBefore===null || sold!==order.spend || walletMove<order.minimum) throw Error("Unexpected fill");
      add("devUSDC",-order.spend,"swap");
      add("SOL",walletMove,"swap");
      if(e.fee) add("SOL",-e.fee,"fee");
      return {status:"reconciled" as const,events};
    }
    if(walletMove!==0n || received!==0n) throw Error("Unexpected failed transaction movement");
    if(e.fee) add("SOL",-e.fee,"fee");
    return {status:"fee-only" as const,events};
  }
  if(e.status==="finalized"){
    const rent=e.tokenBefore===null?order.rent:0n;
    if(order.rent<0n || walletMove!==-order.spend-rent || received<order.minimum) throw Error("Unexpected fill");
    add("SOL",-order.spend,"swap");
    add("devUSDC",received,"swap");
    if(e.fee) add("SOL",-e.fee,"fee");
    if(rent) add("SOL",-rent,"rent");
    return {status:"reconciled" as const,events};
  }
  if(walletMove!==0n || received!==0n) throw Error("Unexpected failed transaction movement");
  if(e.fee) add("SOL",-e.fee,"fee");
  return {status:"fee-only" as const,events};
}

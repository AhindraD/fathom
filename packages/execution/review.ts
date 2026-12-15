import { address, appendTransactionMessageInstruction, blockhash, compileTransaction,
  createTransactionMessage, getTransactionEncoder, getTransactionDecoder,
  setTransactionMessageFeePayer, setTransactionMessageLifetimeUsingBlockhash } from "@solana/kit";

export type Review = {
  network:"devnet"; wallet:string; input:string; output:string; spend:string;
  minimum:string; expires:number; blockhash:string; lastHeight:bigint;
};

// The only admitted rehearsal instruction is a memo. No arbitrary router bytes can pass.
export function rehearsal(r:Review) {
  const payer=setTransactionMessageFeePayer(address(r.wallet),createTransactionMessage({version:0}));
  const message=setTransactionMessageLifetimeUsingBlockhash({
    blockhash:blockhash(r.blockhash),lastValidBlockHeight:r.lastHeight,
  },payer);
  const memo=JSON.stringify(["fathom-rehearsal-v1",r.network,r.wallet,r.input,r.output,r.spend,r.minimum,r.expires]);
  return compileTransaction(appendTransactionMessageInstruction({
    programAddress:address("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
    data:new TextEncoder().encode(memo),
  },message));
}

export function validateReview(bytes:Uint8Array,expected:Review,session:{wallet:string;network:string;now:number;height:bigint}) {
  if(expected.network!=="devnet" || session.network!==expected.network || expected.wallet!==session.wallet ||
    !Number.isSafeInteger(expected.expires) || session.now>=expected.expires || session.height>expected.lastHeight)
    throw Error("Review expired or account changed");
  const intended=getTransactionEncoder().encode(rehearsal(expected));
  if(bytes.length!==intended.length || bytes.some((v,i)=>v!==intended[i])) throw Error("Unexpected transaction effects");
  return getTransactionDecoder().decode(bytes);
}

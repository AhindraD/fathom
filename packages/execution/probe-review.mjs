import { rehearsal, validateReview } from "./review.ts";
import { createSolanaRpc, getTransactionEncoder, getBase64EncodedWireTransaction } from "@solana/kit";

try {
  const rpc=createSolanaRpc(process.env.SOLANA_RPC_URL);
  const options={abortSignal:AbortSignal.timeout(12000)};
  if(await rpc.getGenesisHash().send(options)!=="EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG") throw Error();
  const {value}=await rpc.getLatestBlockhash({commitment:"confirmed"}).send(options);
  const wallet=process.argv[2];
  const review={network:"devnet",wallet,input:"SOL",output:"USDC",spend:"10000000",minimum:"995000",
    expires:Date.now()+15000,blockhash:value.blockhash,lastHeight:value.lastValidBlockHeight};
  const bytes=Uint8Array.from(getTransactionEncoder().encode(rehearsal(review)));
  validateReview(bytes,review,{wallet,network:"devnet",now:Date.now(),height:await rpc.getBlockHeight().send(options)});
  const result=await rpc.simulateTransaction(getBase64EncodedWireTransaction(rehearsal(review)),
    {encoding:"base64",sigVerify:false,commitment:"confirmed"}).send(options);
  if(result.value.err) throw Error();
  console.log("PASS unsigned devnet memo simulation");
} catch {console.log("FAIL devnet simulation"); process.exitCode=1;}

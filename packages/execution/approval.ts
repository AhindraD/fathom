import { createHash } from "node:crypto";
import { address, getBase58Decoder, getPublicKeyFromAddress, getTransactionDecoder,
  getTransactionEncoder, verifySignature } from "@solana/kit";

type Context={network:string;wallet:string;messageHash:string};
type Review=Context & {expires:number;lastHeight:bigint};
type Session=Context & {height:bigint;now:number};

// The caller supplies an independently reviewed message hash and current wallet state.
// Never keep wallet responses in the database. Revalidate immediately before relay.
export async function verifyApproval(wire:Uint8Array,review:Review,current:()=>Session) {
  review={...review};
  if(review.network!=="devnet") throw Error("Devnet approval only");
  const bytes=Uint8Array.from(wire);
  if(bytes.length>1232) throw Error("Oversized transaction");
  const tx=getTransactionDecoder().decode(bytes);
  const message=Uint8Array.from(tx.messageBytes);
  const messageHash=createHash("sha256").update(message).digest("hex");
  const wallet=address(review.wallet);
  const signature=tx.signatures[wallet];
  if(!signature || Object.keys(tx.signatures).length!==1 ||
    !Buffer.from(getTransactionEncoder().encode(tx)).equals(bytes) ||
    review.messageHash!==messageHash ||
    !await verifySignature(await getPublicKeyFromAddress(wallet),signature,message)) {
    throw Error("Invalid approval");
  }
  const check=()=>{
    const session=current();
    if(!Number.isSafeInteger(session.now)||!Number.isSafeInteger(review.expires)||
      session.now>=review.expires || session.height>review.lastHeight ||
      session.wallet!==wallet || session.network!==review.network || session.messageHash!==messageHash)
      throw Error("Review again");
  };
  check();
  let used=false;
  return {
    signature:getBase58Decoder().decode(signature),
    async deliver(send:(data:Uint8Array)=>Promise<void>){
      check();
      if(used) throw Error("Already delivered");
      used=true;
      try {await send(bytes);} finally {bytes.fill(0);}
    },
  };
}

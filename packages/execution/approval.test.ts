import { createHash } from "node:crypto";
import { generateKeyPair,getAddressFromPublicKey,getTransactionEncoder,signTransaction } from "@solana/kit";
import { expect,it,vi } from "vitest";
import { rehearsal } from "./review";
import { verifyApproval } from "./approval";

async function fixture(){
  // Disposable test keys and a synthetic blockhash only. No wallet files or RPC.
  const key=await generateKeyPair();
  const wallet=await getAddressFromPublicKey(key.publicKey);
  const params={network:"devnet",wallet,input:"SOL",output:"USDC",spend:"10",minimum:"1",expires:1000,
    blockhash:"11111111111111111111111111111111",lastHeight:42n} as const;
  const tx=rehearsal(params);
  const messageHash=createHash("sha256").update(Buffer.from(tx.messageBytes)).digest("hex");
  const review={...params,messageHash};
  const session={...review,now:500,height:40n};
  const wire=Uint8Array.from(getTransactionEncoder().encode(await signTransaction([key],tx)));
  return {review,session,wire};
}
it("authenticates exact bytes and permits one delivery even after timeout",async()=>{
  const {wire,review,session}=await fixture();
  const approval=await verifyApproval(wire,review,()=>session);
  const send=vi.fn(async(data:Uint8Array)=>{
    expect(data).toEqual(wire);
    throw Error("timeout");
  });
  await expect(approval.deliver(send)).rejects.toThrow("timeout");
  await expect(approval.deliver(send)).rejects.toThrow("Already delivered");
  expect(send).toHaveBeenCalledTimes(1);
});
it("rejects a forged signature, mutated message, changed digest or extra bytes",async()=>{
  const {wire,review,session}=await fixture();
  for(const offset of [1,wire.length-1]){
    const bad=wire.slice();bad[offset]^=1;
    await expect(verifyApproval(bad,review,()=>session)).rejects.toThrow();
  }
  await expect(verifyApproval(wire,{...review,messageHash:"mismatch"},()=>session)).rejects.toThrow();
  await expect(verifyApproval(new Uint8Array([...wire,1]),review,()=>session)).rejects.toThrow();
});
it("rechecks wallet, chain and lifetime immediately before delivery",async()=>{
  const {wire,review,session}=await fixture();
  for(const change of [{wallet:"other"},{network:"mainnet"},{now:1000},{height:43n}]){
    const state={...session};
    const approval=await verifyApproval(wire,review,()=>state);
    Object.assign(state,change);
    const send=vi.fn();
    await expect(approval.deliver(send)).rejects.toThrow("Review again");
    expect(send).not.toHaveBeenCalled();
  }
});
it("rejects matching non-devnet review and session",async()=>{
  const {wire,review,session}=await fixture();
  for(const network of ["mainnet","mainnet-beta","testnet","fixture"])
    await expect(verifyApproval(wire,{...review,network},()=>({...session,network}))).rejects.toThrow("Devnet");
});

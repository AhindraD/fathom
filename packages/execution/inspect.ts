import { createHash } from "node:crypto";
import * as k from "@solana/kit";
import { z } from "zod";
import { assets, intent, type Asset } from "./index.ts";

/** Execution inspection targets Solana devnet only (D14). */
const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";

const token="TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const ata="ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
const system="11111111111111111111111111111111";
const jup="JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";
const ray="CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK";
const compute="ComputeBudget111111111111111111111111111111";
const instruction=z.object({
  programId:z.string(), data:z.base64().max(2048),
  accounts:z.array(z.object({pubkey:z.string(),isSigner:z.boolean(),isWritable:z.boolean()})).max(48),
});
const raw=z.string().regex(/^[1-9]\d{0,19}$/);
const build=z.object({
  inputMint:z.string(),outputMint:z.string(),inAmount:raw,outAmount:raw,otherAmountThreshold:raw,
  swapMode:z.literal("ExactIn"),slippageBps:z.literal(50),transactionVersion:z.union([z.literal(0),z.literal("0")]),
  computeBudgetInstructions:z.array(instruction).length(1),setupInstructions:z.array(instruction).max(4),
  swapInstruction:instruction,cleanupInstruction:instruction,otherInstructions:z.array(z.never()).max(0),
  tipInstruction:z.nullish(z.never()),addressesByLookupTableAddress:z.record(z.string(),z.unknown()).nullable(),
  routePlan:z.array(z.object({bps:z.literal(10000),swapInfo:z.object({label:z.literal("Raydium CLMM"),ammKey:z.string()})})).length(1),
});
type Ix=z.infer<typeof instruction>;
function check(ok:unknown):asserts ok { if(!ok) throw Error("Unsupported instruction or quote"); }
export async function accounts(wallet:string) {
  const enc=k.getAddressEncoder();
  async function derive(mint:string) {
    return (await k.getProgramDerivedAddress({programAddress:k.address(ata),
      seeds:[wallet,token,mint].map(s=>enc.encode(k.address(s)))}))[0];
  }
  return {SOL:await derive(assets.SOL.mint),USDC:await derive(assets.USDC.mint)};
}
function exact(ix:Ix,program:string,keys:string[],data:string) {
  check(ix.programId===program && ix.accounts.length===keys.length &&
    keys.every((v,i)=>v===ix.accounts[i].pubkey) && Buffer.from(ix.data,"base64").toString("hex")===data);
}
export async function decodeRoute(wallet:string,asset:Asset,amount:string,payload:unknown){
  const d=build.parse(payload);
  const {params,output}=intent(asset,amount);
  check(params.inputMint===d.inputMint && params.outputMint===d.outputMint && params.amount===d.inAmount);
  const min=BigInt(d.otherAmountThreshold);
  check(min<=BigInt(d.outAmount) && min>=BigInt(d.outAmount)*9950n/10000n);
  const a=await accounts(wallet);
  const [budget]=d.computeBudgetInstructions;
  const b=Buffer.from(budget.data,"base64");
  check(budget.programId===compute && !budget.accounts.length && b.length===9 && b[0]===3 && b.readBigUInt64LE(1)<=500000n);
  const setup=[...d.setupInstructions];
  function create(which:Asset) {
    if(setup[0]?.programId===ata && setup[0].accounts[1]?.pubkey===a[which])
      exact(setup.shift()!,ata,[wallet,a[which],wallet,assets[which].mint,system,token],"01");
  }
  create("SOL");
  if(asset==="SOL"){
    const amountBytes=Buffer.alloc(8);amountBytes.writeBigUInt64LE(BigInt(params.amount));
    check(setup.length>=2);
    exact(setup.shift()!,system,[wallet,a.SOL],"02000000"+amountBytes.toString("hex"));
    exact(setup.shift()!,token,[a.SOL],"11");
    create("USDC");
  }
  check(!setup.length);
  exact(d.cleanupInstruction,token,[a.SOL,wallet,wallet],"09");
  const swap=d.swapInstruction;
  const data=Buffer.from(swap.data,"base64");
  check(swap.programId===jup && data.length===39 && data.subarray(0,8).toString("hex")==="bb64facc31c4af14" &&
    data.readBigUInt64LE(8)===BigInt(d.inAmount) && data.readBigUInt64LE(16)===BigInt(d.outAmount) &&
    data.subarray(24).toString("hex")==="320000000000010000001a10270001");
  const keys=swap.accounts.map(ac=>ac.pubkey);
  const expected=[wallet,a[asset],a[output],d.inputMint,d.outputMint,token,token,jup,
    "D8cy77BBepLMngZx6ZukaTff5hCt1HrWyKk3Hnd9oitf",jup,ray,wallet];
  check(expected.every((v,i)=>keys[i]===v) && keys[13]===d.routePlan[0].swapInfo.ammKey &&
    keys[14]===a[asset] && keys[15]===a[output] && keys[19]===token && keys.at(-1)===jup);
  const instructions=[budget,...d.setupInstructions,swap,d.cleanupInstruction].map(ix=>({
    programAddress:k.address(ix.programId),data:Uint8Array.from(Buffer.from(ix.data,"base64")),
    accounts:ix.accounts.map(ac=>{
      check(!ac.isSigner || ac.pubkey===wallet);
      return {address:k.address(ac.pubkey),role:(Number(ac.isWritable)+2*Number(ac.isSigner)) as k.AccountRole};
    }),
  }));
  const tables=Object.keys(d.addressesByLookupTableAddress??{}).map(s=>k.address(s));
  check(tables.length<=4);
  return {instructions,tables,a,output,min,expected:BigInt(d.outAmount),input:BigInt(d.inAmount)};
}

export function verifyEffects(asset:Asset,input:bigint,min:bigint,fee:bigint,rent:bigint,
  before:{sol:bigint;usdc:bigint},after:{sol:bigint;usdc:bigint}) {
  check(fee>=0n && fee<=1000000n && rent>=0n && rent<=3000000n && input>0n && min>0n);
  const sol=after.sol-before.sol+fee+rent;
  const usdc=after.usdc-before.usdc;
  check(asset==="SOL"?sol===-input && usdc>=min:usdc===-input && sol>=min);
  return {sol:sol.toString(),usdc:usdc.toString()};
}

export async function inspect(wallet:string,asset:Asset,amount:string,key:string,endpoint:string){
  const owner=k.address(wallet);
  const req=intent(asset,amount);
  const params=new URLSearchParams({...req.params,taker:wallet,dexes:"Raydium CLMM",maxAccounts:"24"});
  const signal=AbortSignal.timeout(12000);
  const response=await fetch("https://api.jup.ag/swap/v2/build?"+params,{
    signal,cache:"no-store",redirect:"error",headers:{"x-api-key":key},
  });
  check(response.ok);
  const route=await decodeRoute(wallet,asset,amount,await response.json());
  const rpc=k.createSolanaRpc(endpoint);
  const opts={abortSignal:signal};
  const commitment="confirmed";
  check(String(await rpc.getGenesisHash().send(opts)) === DEVNET_GENESIS);
  const watched=[owner,route.a.SOL,route.a.USDC];
  const [tables,block,pre]=await Promise.all([
    k.fetchAddressesForLookupTables(route.tables,rpc,{commitment,abortSignal:signal}),
    rpc.getLatestBlockhash({commitment}).send(opts),
    rpc.getMultipleAccounts(watched,{encoding:"base64",commitment}).send(opts),
  ]);
  // Resolve account indexes from the chain, never from provider-supplied table contents.
  const message=k.pipe(k.createTransactionMessage({version:0}),
    m=>k.setTransactionMessageFeePayer(owner,m),
    m=>k.setTransactionMessageLifetimeUsingBlockhash(block.value,m),
    m=>k.appendTransactionMessageInstructions(route.instructions,m),
    m=>k.compressTransactionMessageUsingAddressLookupTables(m,tables));
  const tx=k.compileTransaction(message);
  check(Object.keys(tx.signatures).length===1 && tx.signatures[owner]===null && k.getTransactionEncoder().encode(tx).length<=1232);
  const encoded=Buffer.from(tx.messageBytes).toString("base64") as k.TransactionMessageBytesBase64;
  const [cost,sim]=await Promise.all([
    rpc.getFeeForMessage(encoded,{commitment}).send(opts),
    rpc.simulateTransaction(k.getBase64EncodedWireTransaction(tx),{
      encoding:"base64",sigVerify:false,commitment,minContextSlot:pre.context.slot,
      accounts:{encoding:"base64",addresses:watched},
    }).send(opts),
  ]);
  const fee=cost.value;
  check(fee!==null && fee<=1000000n);
  const details={
    wallet,asset,output:route.output,amount,estimatedRaw:route.expected.toString(),minimumRaw:route.min.toString(),
    feeLamports:fee.toString(),messageHash:createHash("sha256").update(Buffer.from(tx.messageBytes)).digest("hex"),
    tables:route.tables.length,instructions:route.instructions.length,slot:sim.context.slot.toString(),
    lastValidBlockHeight:block.value.lastValidBlockHeight.toString(),signingEnabled:false,
  };
  if(sim.value.err || !sim.value.accounts) return {...details,status:"simulation-failed" as const};
  const [walletBefore,wrappedBefore,usdBefore]=pre.value;
  const [walletAfter,wrappedAfter,usdAfter]=sim.value.accounts;
  check(walletBefore && walletAfter && !wrappedBefore && !wrappedAfter && usdAfter);
  check(walletBefore.owner===system && walletAfter.owner===system);
  function balance(account:{owner:string;data:readonly [string,string]}) {
    check(account.owner===token);
    const bytes=Buffer.from(account.data[0],"base64");
    const decode=k.getAddressDecoder();
    check(bytes.length===165 && decode.decode(bytes.subarray(0,32))===assets.USDC.mint &&
      decode.decode(bytes.subarray(32,64))===owner && bytes.readUInt32LE(72)===0 &&
      bytes[108]===1 && bytes.readUInt32LE(129)===0);
    return bytes.readBigUInt64LE(64);
  }
  const before={sol:walletBefore.lamports,usdc:usdBefore?balance(usdBefore):0n};
  const after={sol:walletAfter.lamports,usdc:balance(usdAfter)};
  const rent=BigInt(usdAfter.lamports)-(usdBefore?.lamports??0n);
  const delta=verifyEffects(asset,route.input,route.min,fee,rent,before,after);
  return {...details,status:"simulated" as const,delta,rentLamports:rent.toString(),
    remainingSol:after.sol.toString(),remainingUsdc:after.usdc.toString()};
}

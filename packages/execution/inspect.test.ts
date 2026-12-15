import { expect,it } from "vitest";
import { accounts,decodeRoute,verifyEffects } from "./inspect";
import { assets } from "./index";

const wallet="11111111111111111111111111111112";
const token="TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const system="11111111111111111111111111111111";
const jup="JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";
function ix(programId:string,keys:string[],hex:string) {
  return {programId,accounts:keys.map(pubkey=>({pubkey,isSigner:pubkey===wallet,isWritable:pubkey===wallet})),
    data:Buffer.from(hex,"hex").toString("base64")};
}
async function fixture(){
  const a=await accounts(wallet);
  return {
    inputMint:assets.SOL.mint,outputMint:assets.USDC.mint,inAmount:"10000000",outAmount:"558983",
    otherAmountThreshold:"556189",slippageBps:50,swapMode:"ExactIn",transactionVersion:0,
    routePlan:[{bps:10000,swapInfo:{label:"Raydium CLMM",ammKey:token}}],
    addressesByLookupTableAddress:null,otherInstructions:[],
    computeBudgetInstructions:[ix("ComputeBudget111111111111111111111111111111",[],"038206000000000000")],
    setupInstructions:[ix(system,[wallet,a.SOL],"020000008096980000000000"),ix(token,[a.SOL],"11")],
    swapInstruction:ix(jup,[wallet,a.SOL,a.USDC,assets.SOL.mint,assets.USDC.mint,token,token,jup,
      "D8cy77BBepLMngZx6ZukaTff5hCt1HrWyKk3Hnd9oitf",jup,"CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK",
      wallet,token,token,a.SOL,a.USDC,token,token,token,token,jup],
      "bb64facc31c4af1480969800000000008787080000000000320000000000010000001a10270001"),
    cleanupInstruction:ix(token,[a.SOL,wallet,wallet],"09"),
  };
}
it("checks instruction bytes, token destinations and permitted setup",async()=>{
  const original=await fixture();
  const decode=(value:unknown)=>decodeRoute(wallet,"SOL","0.01",value);
  expect((await decode(original)).min).toBe(556189n);
  for(const mutate of [
    (d:typeof original)=>{d.setupInstructions[0].accounts[1].pubkey=wallet;},
    (d:typeof original)=>{d.swapInstruction.accounts[2].pubkey=token;},
    (d:typeof original)=>{d.cleanupInstruction.accounts[1].pubkey=token;},
    (d:typeof original)=>{d.setupInstructions.push(d.setupInstructions[0]);},
    (d:typeof original)=>{d.outAmount="558984";},
    (d:typeof original)=>{d.computeBudgetInstructions[0].data=Buffer.from("03ffffffffffffffff","hex").toString("base64");},
  ]){
    const changed=structuredClone(original); mutate(changed);
    await expect(decode(changed)).rejects.toThrow();
  }
});
it("blocks excess fees, extra debit, short proceeds and counts rent once",()=>{
  const before={sol:5000000n,usdc:0n};
  const after={sol:2994000n,usdc:120n};
  const sell=(fee:bigint,end=after)=>verifyEffects("SOL",1000n,100n,fee,2000000n,before,end);
  expect(sell(5000n)).toEqual({sol:"-1000",usdc:"120"});
  expect(()=>sell(5000n,{...after,sol:2993999n})).toThrow();
  expect(()=>sell(5000n,{...after,usdc:99n})).toThrow();
  expect(()=>sell(1000001n)).toThrow();
  expect(verifyEffects("USDC",120n,1000n,5000n,0n,after,{sol:2990000n,usdc:0n}).sol).toBe("1000");
});

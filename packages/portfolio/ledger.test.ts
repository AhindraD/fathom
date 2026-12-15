import { expect, it } from "vitest";
import { reconcile, type LedgerEvent } from "./index";

const deposit:LedgerEvent={version:1,signature:"in",index:0,slot:1,asset:"USDC",delta:"100000000",kind:"deposit",usd:"100"};
const fee:LedgerEvent={...deposit,kind:"fee",delta:"-10000",usd:"0.01",index:1};
it("does not promote incomplete or mismatched history",()=>{
  expect(reconcile([deposit],{},false).status).toBe("partial");
  expect(reconcile([deposit],{},true).differences).toEqual(["USDC"]);
  expect(reconcile([deposit,fee],{USDC:"99990000"},true).externalFlows).toBe("100");
});

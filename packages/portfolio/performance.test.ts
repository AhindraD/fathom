import { expect,it } from "vitest";
import { performance } from "./index";

const point=(equity:string,flow="0")=>({equity,flow,benchmark:"100"});
it("chains returns across a deposit and subsequent drawdown",()=>{
  expect(performance([point("100"),point("160","50"),point("144")])).toMatchObject({
    percent:"-1.00",gain:"-6.00",drawdown:"-10.00",
  });
});
it("withholds performance without an opening value",()=>{
  expect(performance([point("0"),point("100","100")])).toBeNull();
});

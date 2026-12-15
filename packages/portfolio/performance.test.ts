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

import { stress } from "./index";
it("applies identical shocks to baseline and proposed SOL with fee",()=>{
  const result=stress(600,400,100,-10,65);
  expect(result?.baseline).toMatchObject({stressed:"940.00",breach:false,change:"-60.00"});
  expect(result?.proposed).toMatchObject({stressed:"929.90",breach:true,cost:"0.10"});
  expect(stress(600,400,400,-10,65)).toBeNull();
  expect(stress(null,400,100,-10,65)).toBeNull();
});

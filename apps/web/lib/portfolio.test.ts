import {expect,it} from "vitest";
import {samplePortfolio} from "./fixtures/portfolio";

it("reconciles $550 in deposits with a $40 open gain and $1 fee",()=>{
  expect(samplePortfolio(14)).toMatchObject({equity:589,holding:292,unrealized:40,
    stats:{gain:"39.00",percent:"7.80"}});
  expect(samplePortfolio(7).stats.gain).toBe("22.00");
});

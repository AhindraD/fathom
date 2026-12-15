import { it, expect } from "vitest";
import { replay } from "./replay";
const buy={side:"buy",units:1};
it("uses next tick, applies costs and reproduces adverse history",()=>{
  const path=[90,100,80];
  const first=replay(path,[buy]);
  expect(first.fills[0].price).toBe("100.200");
  expect(first.cash).toBe("899.70");
  const loss=replay(path,[buy,null]);
  expect(loss.gain).toBe("-20.30");
  expect(replay(path,JSON.parse(JSON.stringify(loss.steps)))).toEqual(loss);
  expect(replay(path,[buy,{...buy,side:"sell"}]).units).toBe(0);
});
it("rejects overdrafts, shorts, gaps, malformed and out-of-range orders",()=>{
  for(const history of [[{...buy,units:11}],[{...buy,side:"sell"}],[{...buy,live:true}],[buy,buy]]) {
    expect(()=>replay([100,100],history)).toThrow();
  }
  expect(()=>replay([100,null],[buy])).toThrow();
});

import { Decimal } from "decimal.js";
import { z } from "zod";

const step=z.strictObject({side:z.enum(["buy","sell"]),units:z.int().positive().max(1000)}).nullable();
export type Step=z.infer<typeof step>;

export function replay(prices:readonly (number|null)[], history:unknown) {
  const steps=z.array(step).max(prices.length-1).parse(history);
  let cash=new Decimal(1000), units=0;
  const fills=[];
  for (const [i,trade] of steps.entries()) {
    if (!trade) continue;
    const mark=prices[i+1];
    if (mark==null || !Number.isFinite(mark) || mark<=0) throw Error("Missing fill price");
    const sign=trade.side==="buy"?1:-1;
    const price=new Decimal(mark).times(sign===1?"1.002":"0.998");
    const gross=price.times(trade.units);
    const fee=gross.times("0.001");
    cash=cash.minus(gross.times(sign)).minus(fee);
    units+=sign*trade.units;
    if (cash.lt(0)||units<0) throw Error("Insufficient virtual funds");
    fills.push({day:i+2,...trade,price:price.toFixed(3),fee:fee.toFixed(2)});
  }
  const mark=prices[steps.length];
  const value=mark==null ? null : cash.plus(new Decimal(mark).times(units));
  return {steps,fills,day:steps.length+1,units,cash:cash.toFixed(2),mark,
    value:value?.toFixed(2),gain:value?.minus(1000).toFixed(2),done:steps.length===prices.length-1};
}

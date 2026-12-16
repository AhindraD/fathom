import { z } from "zod";
import { Decimal } from "decimal.js";

export const EventV1 = z.strictObject({
  version:z.literal(1), signature:z.string().min(1), index:z.int().nonnegative(),
  slot:z.int().nonnegative(), asset:z.string().min(1),
  kind:z.enum(["deposit","withdrawal","swap","fee","rent","transfer-in","funding"]),
  delta:z.string().regex(/^-?[1-9]\d*$|^0$/),
  usd:z.string().regex(/^(0|[1-9]\d*)(\.\d+)?$/).nullable(),
}).refine(e=> {
  if (e.kind==="deposit" || e.kind==="transfer-in") return BigInt(e.delta)>0n;
  if (e.kind==="withdrawal" || e.kind==="fee" || e.kind==="rent") return BigInt(e.delta)<0n;
  return BigInt(e.delta)!==0n;
},"Invalid direction");
export type LedgerEvent = z.infer<typeof EventV1>;

export function reconcile(events: LedgerEvent[], expected: Record<string,string>, complete:boolean) {
  const balances = new Map<string,bigint>();
  let fees = new Decimal(0), flows = new Decimal(0);
  const unknown = new Set<string>();
  let missingFlows=false, missingFees=false;
  for (const event of events) {
    const e=EventV1.parse(event);
    const amount=BigInt(e.delta);
    balances.set(e.asset,(balances.get(e.asset)??0n)+amount);
    if (amount>0n && (e.kind==="transfer-in" || e.usd===null)) unknown.add(e.asset);
    if (e.kind==="fee") {
      if (e.usd===null) missingFees=true;
      else fees=fees.plus(e.usd);
    }
    if (["deposit","withdrawal","transfer-in"].includes(e.kind)) {
      if (e.usd===null) missingFlows=true;
      else flows=flows.plus(new Decimal(e.usd).times(amount<0n?-1:1));
    }
  }
  const differences = [...new Set([...Object.keys(expected),...balances.keys()])]
    .filter(asset=>(balances.get(asset)??0n)!==BigInt(Object.hasOwn(expected,asset)?expected[asset]:"0"));
  return {
    status: !complete?"partial":differences.length?"mismatch":"matched",
    differences, unknownBasis:[...unknown],
    fees:missingFees?null:fees.toString(), externalFlows:missingFlows?null:flows.toString(),
    balances:Object.fromEntries([...balances].map(([asset,n])=>[asset,n.toString()])),
  };
}

// Each external flow is applied after that point's market valuation.
export function performance(points: { equity:string; flow:string; benchmark:string }[]) {
  if (points.length<2) return null;
  let growth=new Decimal(1), peak=growth, drawdown=new Decimal(0), gain=new Decimal(0);
  const series=[0];
  const first=new Decimal(points[0].benchmark);
  if (!first.isPositive() || first.isZero()) return null;
  for (let i=1;i<points.length;i++) {
    const previous=new Decimal(points[i-1].equity);
    const beforeFlow=new Decimal(points[i].equity).minus(points[i].flow);
    if (!previous.gt(0) || beforeFlow.lt(0)) return null;
    growth=growth.times(beforeFlow.div(previous));
    gain=gain.plus(beforeFlow.minus(previous));
    peak=Decimal.max(growth,peak);
    drawdown=Decimal.min(drawdown,growth.div(peak).minus(1));
    series.push(growth.minus(1).times(100).toNumber());
  }
  return {
    series, gain:gain.toFixed(2), percent:growth.minus(1).times(100).toFixed(2),
    drawdown:drawdown.times(100).toFixed(2),
    benchmark:new Decimal(points[points.length-1].benchmark).div(first).minus(1).times(100).toFixed(2),
  };
}

export function stress(holding:number|null,cash:number|null,buy:number,shock:number,limit:number) {
  if (holding===null || cash===null || ![holding,cash,buy,shock,limit].every(Number.isFinite) ||
      holding<0 || cash<0 || buy<0 || shock < -100 || shock>100 || limit<0 || limit>100 || holding+cash<=0) return null;
  function scenario(order:number) {
    const amount=new Decimal(order);
    const cost=amount.times("0.001").toDecimalPlaces(2);
    const exposure=new Decimal(holding!).plus(amount);
    const equity=new Decimal(holding!).plus(cash!).minus(cost);
    const change=exposure.times(shock).div(100);
    const weight=exposure.div(equity).times(100);
    return {
      cost:cost.toFixed(2), weight:weight.toFixed(1), breach:weight.gt(limit),
      change:change.toFixed(2), stressed:equity.plus(change).toFixed(2),
    };
  }
  const proposed=scenario(buy);
  if(new Decimal(buy).plus(proposed.cost).gt(cash)) return null;
  return {baseline:scenario(0),proposed};
}
export { replay, type Step } from "./replay";
export { valueHoldings, STABLE_MINTS, type Valuation, type PriceInput } from "./valuation";

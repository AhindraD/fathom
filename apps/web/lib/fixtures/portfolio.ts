import { performance, reconcile, type LedgerEvent } from "@fathom/portfolio";
import { formatUnits } from "@fathom/contracts";
import { samples, snapshot, type RangeDays } from "./discovery";

const events:LedgerEvent[] = [
  {signature:"fund",index:0,slot:1,asset:"USDC",delta:"500000000",kind:"deposit",usd:"500.00",version:1},
  {signature:"trade",index:0,slot:2,asset:"USDC",delta:"-252000000",kind:"swap",usd:"252.00",version:1},
  {signature:"trade",index:1,slot:2,asset:"SOL",delta:"2000000000",kind:"swap",usd:"252.00",version:1},
  {signature:"trade",index:2,slot:2,asset:"USDC",delta:"-1000000",kind:"fee",usd:"1.00",version:1},
  {signature:"topup",index:0,slot:3,asset:"USDC",delta:"50000000",kind:"deposit",usd:"50.00",version:1},
];

export function samplePortfolio(days:RangeDays) {
  const report=reconcile(events,{SOL:"2000000000",USDC:"297000000"},true);
  if(report.status!=="matched") throw Error("Sample ledger mismatch");
  const sol=Number(formatUnits(report.balances.SOL,9));
  const cash=Number(formatUnits(report.balances.USDC,6));
  const market=snapshot(samples[0],days);
  const holding=sol*market.last!;
  const equity=holding+cash;
  const points=market.points.map(({day,usd})=>{
    // Dec 1 begins with funded cash, Dec 15 ends after the $50 deposit.
    const value=day===1 ? 500 : sol*usd!+cash-(day<15?50:0);
    return {day,equity:String(value),flow:day===15?"50":"0",benchmark:String(usd)};
  });
  const stats=performance(points)!;
  return {days,sol,cash,holding,equity,stats,points,events,fees:report.fees,
    solWeight:(100*holding/equity).toFixed(1),cashWeight:(100*cash/equity).toFixed(1),
    unrealized:holding-252};
}

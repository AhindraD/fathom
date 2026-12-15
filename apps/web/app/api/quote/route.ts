import { intent,parseQuote } from "@fathom/execution";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

let available=0;
export async function GET(request:Request) {
  const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"no-store"}});
  const query=new URL(request.url).searchParams;
  const asset=query.get("asset");
  if(asset!=="SOL" && asset!=="USDC") return reply(null,400);
  let review;
  try { review=intent(asset,query.get("amount")??""); }
  catch { return reply(null,400); }
  const file=resolve(process.cwd(),"../../.env.local");
  if(!process.env.JUPITER_API_KEY && existsSync(file)) process.loadEnvFile(file);
  const key=process.env.JUPITER_API_KEY;
  if(!key) return reply(null,503);
  if(Date.now()<available) return reply(null,429);
  available=Date.now()+1100;
  const params=new URLSearchParams(review.params);
  try {
    const result=await fetch("https://api.jup.ag/swap/v2/order?"+params,{
      headers:{"x-api-key":key},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(7000),
    });
    if(!result.ok) return reply(null,result.status===429?429:502);
    return reply(parseQuote(review,await result.json(),Date.now()));
  } catch { return reply(null,502); }
}

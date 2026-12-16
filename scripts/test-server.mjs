import { spawn } from "node:child_process";
import { createECDH } from "node:crypto";
import { createServer } from "node:http";
import { resolve } from "node:path";

process.loadEnvFile(resolve("../../.env.local"));
const test=new URL(process.env.DATABASE_URL);
if(test.hostname!=="127.0.0.1" || test.pathname!=="/fathom") throw Error("Expected local Docker PostgreSQL");
test.pathname="/fathom_test";

// Loopback CoinGecko stand-in. The app under test never reaches the real provider or sees the real key.
// Only the paper-trading price path is served: anything else returns 404 so an unexpected provider call fails loudly.
const closes=[126,128,125,132,130,131,137,135,133,136,142,139,143,141,146];
const stub=createServer((request,response)=>{
  const url=new URL(request.url,"http://127.0.0.1");
  const from=Number(url.searchParams.get("from"))*1000;
  if(url.pathname==="/api/v3/coins/solana/market_chart/range" && Number.isSafeInteger(from)){
    response.setHeader("content-type","application/json");
    response.end(JSON.stringify({prices:closes.map((usd,i)=>[from+i*86_400_000,usd]),market_caps:[],total_volumes:[]}));
    return;
  }
  // Gemini stand-in: restates the first evidence item's display text, which always passes the evidence check.
  if(request.method==="POST" && /^\/v1beta\/models\/[\w.-]+:generateContent$/.test(url.pathname)){
    let raw="";
    request.on("data",chunk=>{raw+=chunk;});
    request.on("end",()=>{
      response.setHeader("content-type","application/json");
      try{
        const prompt=JSON.parse(raw).contents[0].parts[0].text;
        const data=JSON.parse(prompt.slice(6,-7));
        const first=data.evidence[0];
        const text=JSON.stringify({sentences:[{text:"The first reading was "+first.display+".",evidence:[first.id]}]});
        response.end(JSON.stringify({candidates:[{finishReason:"STOP",content:{parts:[{text}]}}]}));
      }catch{
        response.statusCode=400;
        response.end("{}");
      }
    });
    return;
  }
  response.statusCode=404;
  response.end("{}");
});
await new Promise(done=>stub.listen(0,"127.0.0.1",done));
const base="http://127.0.0.1:"+stub.address().port;

const vapid=createECDH("prime256v1");vapid.generateKeys();
const server=spawn("pnpm",["start"],{stdio:"inherit",env:{
  ...process.env,DATABASE_URL:test.href,
  VAPID_SUBJECT:"mailto:e2e@example.org",VAPID_PUBLIC_KEY:vapid.getPublicKey().toString("base64url"),
  VAPID_PRIVATE_KEY:Buffer.from(vapid.getPrivateKey().toString("hex").padStart(64,"0"),"hex").toString("base64url"),
  COINGECKO_API_KEY:"stub-key",COINGECKO_API_PLAN:"demo",ALERTS_TICK_TOKEN:"test-only-alert-tick-token-0123456789abcdef",AUTH_RATE_PER_MINUTE:"1000",FATHOM_TEST_COINGECKO_BASE:base,
  GOOGLE_API_KEY:"stub-key",FATHOM_TEST_GEMINI_BASE:base,
}});
server.on("exit",code=>{stub.close();process.exit(code??1);});

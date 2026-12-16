import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { paperStore } from "@fathom/portfolio/db";
import { replay } from "@fathom/portfolio";
import { paperPrices } from "@/lib/paper-prices";

const cookie = "fathom-paper";
let store: ReturnType<typeof paperStore> | undefined;
function database(){
  if (!store) {
    if (!process.env.DATABASE_URL) process.loadEnvFile(resolve(process.cwd(),"../../.env.local"));
    if (!process.env.DATABASE_URL) throw Error("Database unavailable");
    store=paperStore(process.env.DATABASE_URL);
  }
  return store;
}
function reply(data:unknown,status=200) {
  return NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
}

export async function POST(request:NextRequest) {
  if (request.headers.get("content-type")!=="application/json" ||
      request.headers.get("sec-fetch-site")==="cross-site") return reply(null,403);
  const input=await request.json().catch(()=>null);
  if (!input || !Number.isSafeInteger(input.revision)) return reply(null,400);
  const current=request.cookies.get(cookie)?.value;
  const valid=current && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(current);
  const id=valid ? current : randomUUID();
  const initial=input.revision===-1;
  if (!initial && !valid) return reply(null,409);
  let path;
  try { path=(await paperPrices()).prices; }
  catch { return reply(null,503); }
  let steps;
  try { steps=replay(path,input.steps).steps; }
  catch { return reply(null,400); }
  try {
    const db=database();
    const existing=initial && valid ? await db.load(id) : undefined;
    const row=existing ?? await db.save(id,input.revision,steps);
    if (!row) return reply(null,409);
    const response=reply(row);
    if (initial) response.cookies.set(cookie,id,{
      httpOnly:true,sameSite:"strict",secure:request.nextUrl.protocol==="https:",
      path:"/api/paper",maxAge:60*60*24*365,
    });
    return response;
  } catch { return reply(null,503); }
}

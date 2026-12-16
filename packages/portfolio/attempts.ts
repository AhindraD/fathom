import { createHash } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { attempts } from "./schema";
import { connect } from "./db";

export type ReviewIntent = {
  id:string; network:"fixture"|"devnet"; wallet:string;
  messageHash:string; expires:number;
};
type Approval = {signature:string; relay:()=>Promise<void>};
type Result = typeof attempts.$inferSelect;

// Signing stays outside the database. Persist the signature before the only relay call.
export function attemptStore(url:string) {
  const {db,close}=connect(url);
  async function read(id:string):Promise<Result|undefined>{
    return (await db.select().from(attempts).where(eq(attempts.id,id)))[0];
  }
  const digestOf=(i:ReviewIntent)=>createHash("sha256")
    .update(JSON.stringify([i.wallet,i.network,i.messageHash,i.expires])).digest("hex");
  /** Returns the stored attempt only when the intent terms match what was claimed. */
  async function find(intent:ReviewIntent):Promise<Result|undefined>{
    const row=await read(intent.id);
    return row && row.digest===digestOf(intent) ? row : undefined;
  }
  async function submit(intent:ReviewIntent, approval:Approval|null,
    session:{wallet:string;network:string;messageHash:string}, now:()=>number) {
    const {id,wallet,network,messageHash,expires}=intent;
    if(network!=="devnet" && network!=="fixture") throw Error("Devnet or fixture only");
    const digest=digestOf(intent);
    if(!id || !wallet || !messageHash || session.wallet!==wallet || session.network!==network ||
        session.messageHash!==messageHash || !Number.isSafeInteger(expires) || now()>=expires ||
        (approval && !approval.signature)) throw Error("Review again");
    const [claimed]=await db.insert(attempts).values({
      id,digest,status:approval?"pending":"rejected",signature:approval?.signature??null,
    }).onConflictDoNothing().returning();
    if(!claimed){
      const prior=await read(id);
      if(!prior || prior.digest!==digest || prior.signature!==(approval?.signature??null)) throw Error("Attempt conflict");
      return prior;
    }
    if(!approval) return claimed;
    let status:"submitted"|"unknown"|"failed"="failed";
    if(now()<expires){
      try { await approval.relay(); status="submitted"; }
      catch { status="unknown"; }
    }
    await db.update(attempts).set({status}).where(and(eq(attempts.id,id),eq(attempts.status,"pending")));
    return read(id);
  }
  async function recover(id:string,lookup:(signature:string)=>Promise<"finalized"|"failed"|null>){
    const row=await read(id);
    if(!row?.signature || row.status==="failed" || row.status==="finalized") return row;
    const result=await lookup(row.signature);
    if(result==="finalized"||result==="failed"){
      await db.update(attempts).set({status:result}).where(and(eq(attempts.id,id),
        inArray(attempts.status,["pending","unknown","submitted"])));
    }
    return read(id);
  }
  return {read,find,submit,recover,close};
}

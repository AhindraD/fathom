import { and, eq, sql } from "drizzle-orm";
import { connect } from "./db";
import { ledger, cursors } from "./schema";
import { EventV1, type LedgerEvent } from "./index";

export function openLedger(url:string) {
  const {db,close}=connect(url);
  function account(network:"mainnet"|"devnet"|"fixture", owner:string) {
    const scope=JSON.stringify([network,owner]);
    async function snapshot() {
      const rows=await db.select({body:ledger.body,cursor:cursors.cursor}).from(cursors)
        .leftJoin(ledger,eq(ledger.scope,cursors.scope)).where(eq(cursors.scope,scope))
        .orderBy(sql`(${ledger.body}->>'slot')::bigint`,ledger.signature,ledger.ordinal);
      return {events:rows.flatMap(r=>r.body?[EventV1.parse(r.body)]:[]),
        started:rows.length>0,cursor:rows[0]?.cursor??null};
    }
    async function sync(fetchPage:(cursor:string|null)=>Promise<{events:LedgerEvent[];next:string|null}>,limit=10) {
      if(!Number.isInteger(limit)||limit<1||limit>100) throw Error("Invalid page limit");
      let {started,cursor}=await snapshot();
      const seen=new Set<string|null>();
      for(let i=0;i<limit&&(!started||cursor!==null);i++){
        seen.add(cursor);
        const page=await fetchPage(cursor);
        if(page.next!==null&&(!page.next||seen.has(page.next))) throw Error("Repeated cursor");
        if(page.events.length>1000) throw Error("Oversized page");
        await db.transaction(async tx=>{
          await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${scope}))`);
          const current=await tx.select().from(cursors).where(eq(cursors.scope,scope));
          if(current.length!==Number(started)||(current[0]?.cursor??null)!==cursor) throw Error("Concurrent sync");
          for(const raw of page.events){
            const e=EventV1.parse(raw);
            const result=await tx.insert(ledger).values({scope,signature:e.signature,ordinal:e.index,body:e})
              .onConflictDoUpdate({target:[ledger.scope,ledger.signature,ledger.ordinal],
                set:{body:e},setWhere:sql`${ledger.body} = excluded.body`})
              .returning({ordinal:ledger.ordinal});
            if(!result.length) throw Error("Conflicting event");
          }
          await tx.insert(cursors).values({scope,cursor:page.next})
            .onConflictDoUpdate({target:cursors.scope,set:{cursor:page.next}});
        });
        cursor=page.next;
        started=true;
      }
      return snapshot();
    }
    // Idempotent append for single reconciled attempts. Identical events are skipped; differing ones abort.
    async function append(events:LedgerEvent[]) {
      if(events.length>100) throw Error("Oversized page");
      await db.transaction(async tx=>{
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${scope}))`);
        for(const raw of events){
          const e=EventV1.parse(raw);
          await tx.insert(ledger).values({scope,signature:e.signature,ordinal:e.index,body:e})
            .onConflictDoNothing();
          const [row]=await tx.select({body:ledger.body}).from(ledger).where(and(eq(ledger.scope,scope),
            eq(ledger.signature,e.signature),eq(ledger.ordinal,e.index)));
          if(JSON.stringify(EventV1.parse(row.body))!==JSON.stringify(e)) throw Error("Conflicting event");
        }
        await tx.insert(cursors).values({scope,cursor:null}).onConflictDoNothing();
      });
      return snapshot();
    }
    return {snapshot,sync,append};
  }
  return {account,close};
}

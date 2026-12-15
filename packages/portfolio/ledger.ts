import { PGlite } from "@electric-sql/pglite";
import { EventV1, type LedgerEvent } from "./index";

export async function openLedger(path:string) {
  const db=new PGlite(path);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS ledger_v1 (
      scope text, signature text, ordinal integer, body jsonb NOT NULL,
      PRIMARY KEY(scope, signature, ordinal)
    );
    CREATE TABLE IF NOT EXISTS progress_v1 (scope text PRIMARY KEY, cursor_id text);
  `);
  function account(network:"mainnet"|"devnet"|"fixture", owner:string) {
    const scope=JSON.stringify([network,owner]);
    async function snapshot() {
      const {rows}=await db.query<{body:LedgerEvent|null; cursor_id:string|null}>(`
        SELECT body, cursor_id FROM progress_v1 LEFT JOIN ledger_v1 USING(scope)
        WHERE scope=$1 ORDER BY (body->>'slot')::bigint,signature,ordinal`,[scope]);
      return { events:rows.flatMap(r=>r.body?[EventV1.parse(r.body)]:[]),
        started:rows.length>0, cursor:rows[0]?.cursor_id??null };
    }
    async function sync(fetchPage:(cursor:string|null)=>Promise<{events:LedgerEvent[];next:string|null}>, limit=10) {
      if (!Number.isInteger(limit)||limit<1||limit>100) throw Error("Invalid page limit");
      let {started,cursor}=await snapshot();
      const seen=new Set<string|null>();
      for(let i=0;i<limit && (!started||cursor!==null);i++){
        seen.add(cursor);
        const page=await fetchPage(cursor);
        if(page.next!==null && (!page.next||seen.has(page.next))) throw Error("Repeated cursor");
        if(page.events.length>1000) throw Error("Oversized page");
        await db.transaction(async tx=>{
          const current=await tx.query<{cursor_id:string|null}>("SELECT cursor_id FROM progress_v1 WHERE scope=$1",[scope]);
          if(current.rows.length!==Number(started) || (current.rows[0]?.cursor_id??null)!==cursor) throw Error("Concurrent sync");
          for(const raw of page.events){
            const e=EventV1.parse(raw);
            const result=await tx.query(`
              INSERT INTO ledger_v1 VALUES ($1,$2,$3,$4::jsonb)
              ON CONFLICT(scope,signature,ordinal) DO UPDATE SET body=ledger_v1.body
              WHERE ledger_v1.body=excluded.body RETURNING ordinal`,[scope,e.signature,e.index,JSON.stringify(e)]);
            if(!result.rows.length) throw Error("Conflicting event");
          }
          await tx.query("INSERT INTO progress_v1 VALUES ($1,$2) ON CONFLICT(scope) DO UPDATE SET cursor_id=excluded.cursor_id",[scope,page.next]);
        });
        cursor=page.next;
        started=true;
      }
      return snapshot();
    }
    return {snapshot,sync};
  }
  return {account, close:()=>db.close()};
}

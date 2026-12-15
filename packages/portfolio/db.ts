import { drizzle } from "drizzle-orm/postgres-js";
import { and, eq } from "drizzle-orm";
import postgres from "postgres";
import { paper } from "./schema";
import type { Step } from "./replay";

export function connect(url:string) {
  const client=postgres(url,{max:4,idle_timeout:20,connect_timeout:5,onnotice:()=>{}});
  const db=drizzle(client);
  return {db,close:()=>client.end()};
}

export function paperStore(url:string) {
  const {db,close}=connect(url);
  const fields={steps:paper.steps,revision:paper.revision};
  return {
    close,
    async load(id:string) {
      return (await db.select(fields).from(paper).where(eq(paper.id,id)))[0];
    },
    async save(id:string,revision:number,steps:Step[]) {
      if(revision===-1) {
        return (await db.insert(paper).values({id,steps}).onConflictDoNothing().returning(fields))[0];
      }
      return (await db.update(paper).set({steps,revision:revision+1,updated:new Date()})
        .where(and(eq(paper.id,id),eq(paper.revision,revision))).returning(fields))[0];
    },
  };
}

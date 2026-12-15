import { pgTable, text, integer, jsonb, primaryKey, timestamp } from "drizzle-orm/pg-core";
import type { LedgerEvent, Step } from "./index";

export const ledger = pgTable("ledger_v1", {
  scope: text().notNull(),
  signature: text().notNull(),
  ordinal: integer().notNull(),
  body: jsonb().$type<LedgerEvent>().notNull(),
}, t => [primaryKey({columns:[t.scope,t.signature,t.ordinal]})]);

export const cursors = pgTable("progress_v1", {
  scope: text().primaryKey(),
  cursor: text("cursor_id"),
});

export const paper = pgTable("paper_sol_dec26_v1", {
  id: text().primaryKey(),
  revision: integer().notNull().default(0),
  steps: jsonb().$type<Step[]>().notNull(),
  updated: timestamp({withTimezone:true}).notNull().defaultNow(),
});

export const attempts = pgTable("order_attempt_v1", {
  id:text().primaryKey(),
  digest:text().notNull(),
  status:text().$type<"rejected"|"pending"|"unknown"|"submitted"|"finalized"|"failed">().notNull(),
  signature:text().unique(),
});

import { pgTable, text, integer, jsonb, primaryKey, timestamp, boolean, index } from "drizzle-orm/pg-core";
import type { LedgerEvent, Step } from "./index";
import type { Store as AlertStore } from "./alerts";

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

export const challenges = pgTable("auth_challenge_v1", {
  nonce: text().primaryKey(),
  address: text().notNull(),
  message: text().notNull(),
  expires: timestamp({withTimezone:true}).notNull(),
});

export const sessions = pgTable("auth_session_v1", {
  tokenHash: text().primaryKey(),
  address: text().notNull(),
  expires: timestamp({withTimezone:true}).notNull(),
  created: timestamp({withTimezone:true}).notNull().defaultNow(),
});

export const alertStores = pgTable("alert_store_v1", {
  owner: text().primaryKey(),
  revision: integer().notNull().default(0),
  body: jsonb().$type<AlertStore>().notNull(),
  updated: timestamp({withTimezone:true}).notNull().defaultNow(),
});

export const pushSubscriptions = pgTable("push_subscription_v1", {
  endpoint: text().primaryKey(),
  owner: text().notNull(),
  p256dh: text().notNull(),
  auth: text().notNull(),
  detail: boolean().notNull().default(false),
  created: timestamp({withTimezone:true}).notNull().defaultNow(),
}, t => [index("push_subscription_owner_idx").on(t.owner)]);

import { and, asc, eq, gt, lt, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { connect } from "./db";
import { alertStores, challenges, pushSubscriptions, sessions } from "./schema";
import type { Store } from "./alerts";

const MAX_PENDING_CHALLENGES = 3;
const MAX_SESSIONS = 10;
const MAX_PUSH = 5;

export type PushSubscriptionRow = { endpoint: string; p256dh: string; auth: string; detail: boolean };
const pushFields = {
  endpoint: pushSubscriptions.endpoint,
  p256dh: pushSubscriptions.p256dh,
  auth: pushSubscriptions.auth,
  detail: pushSubscriptions.detail,
};

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Wallet sign-in state and per-owner alert storage. Every method takes the owner from the caller's verified session. */
export function openAccounts(url: string, clock: () => number = Date.now) {
  const { db, close } = connect(url);
  const at = (ms: number) => new Date(ms);

  return {
    close,

    async issueChallenge(input: { nonce: string; address: string; message: string; expiresAt: number }) {
      await db.delete(challenges).where(lt(challenges.expires, at(clock())));
      const pending = await db.select({ nonce: challenges.nonce }).from(challenges).where(eq(challenges.address, input.address)).orderBy(asc(challenges.expires));
      for (const old of pending.slice(0, Math.max(0, pending.length - (MAX_PENDING_CHALLENGES - 1)))) {
        await db.delete(challenges).where(eq(challenges.nonce, old.nonce));
      }
      await db.insert(challenges).values({ nonce: input.nonce, address: input.address, message: input.message, expires: at(input.expiresAt) });
    },

    /** One use only: the row is deleted whether or not the signature later verifies. */
    async consumeChallenge(nonce: string, address: string): Promise<string | null> {
      const rows = await db
        .delete(challenges)
        .where(and(eq(challenges.nonce, nonce), eq(challenges.address, address), gt(challenges.expires, at(clock()))))
        .returning({ message: challenges.message });
      return rows[0]?.message ?? null;
    },

    async createSession(address: string, tokenHash: string, ttlMs: number) {
      const now = clock();
      await db.delete(sessions).where(lt(sessions.expires, at(now)));
      const live = await db.select({ tokenHash: sessions.tokenHash }).from(sessions).where(eq(sessions.address, address)).orderBy(asc(sessions.created));
      for (const old of live.slice(0, Math.max(0, live.length - (MAX_SESSIONS - 1)))) {
        await db.delete(sessions).where(eq(sessions.tokenHash, old.tokenHash));
      }
      await db.insert(sessions).values({ tokenHash, address, expires: at(now + ttlMs), created: at(now) });
      return { expiresAt: now + ttlMs };
    },

    async resolveSession(tokenHash: string): Promise<string | null> {
      const rows = await db.select({ address: sessions.address }).from(sessions).where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expires, at(clock()))));
      return rows[0]?.address ?? null;
    },

    async revokeSession(tokenHash: string) {
      await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
    },

    push: {
      /** One row per browser endpoint. An endpoint another wallet held moves to this owner, so a shared browser follows whoever signed in last. */
      async save(owner: string, sub: PushSubscriptionRow) {
        await db
          .insert(pushSubscriptions)
          .values({ ...sub, owner, created: at(clock()) })
          .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { owner, p256dh: sub.p256dh, auth: sub.auth, detail: sub.detail } });
        const mine = await db.select({ endpoint: pushSubscriptions.endpoint }).from(pushSubscriptions).where(eq(pushSubscriptions.owner, owner)).orderBy(asc(pushSubscriptions.created));
        for (const old of mine.slice(0, Math.max(0, mine.length - MAX_PUSH))) {
          if (old.endpoint !== sub.endpoint) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, old.endpoint));
        }
      },

      async list(owner: string): Promise<PushSubscriptionRow[]> {
        return db.select(pushFields).from(pushSubscriptions).where(eq(pushSubscriptions.owner, owner)).orderBy(asc(pushSubscriptions.created));
      },

      async get(owner: string, endpoint: string): Promise<PushSubscriptionRow | null> {
        const rows = await db.select(pushFields).from(pushSubscriptions).where(and(eq(pushSubscriptions.owner, owner), eq(pushSubscriptions.endpoint, endpoint)));
        return rows[0] ?? null;
      },

      /** Removes one of the owner's own subscriptions. False when it was not theirs or did not exist. */
      async remove(owner: string, endpoint: string): Promise<boolean> {
        const rows = await db
          .delete(pushSubscriptions)
          .where(and(eq(pushSubscriptions.owner, owner), eq(pushSubscriptions.endpoint, endpoint)))
          .returning({ endpoint: pushSubscriptions.endpoint });
        return rows.length > 0;
      },

      /** For endpoints the push service reports as gone, whoever held them. */
      async removeGone(endpoint: string) {
        await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
      },
    },

    alerts: {
      async load(owner: string): Promise<{ store: Store; revision: number } | null> {
        const rows = await db.select({ store: alertStores.body, revision: alertStores.revision }).from(alertStores).where(eq(alertStores.owner, owner));
        return rows[0] ?? null;
      },

      /** Compare and set. Use revision -1 for the first write. Returns the new revision, or null when another writer got there first. */
      async save(owner: string, revision: number, store: Store): Promise<number | null> {
        if (revision === -1) {
          const rows = await db.insert(alertStores).values({ owner, body: store }).onConflictDoNothing().returning({ revision: alertStores.revision });
          return rows[0]?.revision ?? null;
        }
        const rows = await db
          .update(alertStores)
          .set({ body: store, revision: revision + 1, updated: at(clock()) })
          .where(and(eq(alertStores.owner, owner), eq(alertStores.revision, revision)))
          .returning({ revision: alertStores.revision });
        return rows[0]?.revision ?? null;
      },

      async remove(owner: string) {
        await db.delete(alertStores).where(eq(alertStores.owner, owner));
      },

      /** Owners that have at least one rule and alerts switched on, in stable order, for the background check. */
      async activeOwners(after: string | null, limit: number): Promise<string[]> {
        const rows = await db
          .select({ owner: alertStores.owner })
          .from(alertStores)
          .where(and(sql`jsonb_array_length(${alertStores.body}->'rules') > 0`, sql`${alertStores.body}->>'consent' = 'on'`, after === null ? undefined : gt(alertStores.owner, after)))
          .orderBy(asc(alertStores.owner))
          .limit(limit);
        return rows.map((r) => r.owner);
      },
    },
  };
}

export type Accounts = ReturnType<typeof openAccounts>;

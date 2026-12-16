import { createHash } from "node:crypto";
import { address, getAddressEncoder, type Rpc, type SolanaRpcApi } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { DEVUSDC_MINT, ORCA_ROUTE, WSOL_MINT } from "./orca.ts";
import { orcaRehearsal } from "./orca-rehearse.ts";

const WALLET = "3LESzooUojjdCmGMyAdo2uWLDCHvgiLSsZoyU3Dm4L6H";
const VAULT_A = "C9zLV5zWF66j3rZj3uuhDqvfuA8esJyWnruGzDW9qEj2";
const VAULT_B = "7DM3RMz2yzUB8yPRQM3FMZgdFrwZGMsabsfsKopWktoX";
const enc = getAddressEncoder();
const RENT = 2_039_280n;
const SPEND = 10_000_000n;

function pool() {
  const data = Buffer.alloc(653);
  createHash("sha256").update("account:Whirlpool").digest().copy(data, 0, 0, 8);
  data.writeUInt16LE(64, 41);
  data.writeBigUInt64LE(858530710314n, 49);
  data.writeInt32LE(-37985, 81);
  Buffer.from(enc.encode(address(WSOL_MINT))).copy(data, 101);
  Buffer.from(enc.encode(address(VAULT_A))).copy(data, 133);
  Buffer.from(enc.encode(address(DEVUSDC_MINT))).copy(data, 181);
  Buffer.from(enc.encode(address(VAULT_B))).copy(data, 213);
  return data.toString("base64");
}

function token(amount: bigint) {
  const data = Buffer.alloc(165);
  data.writeBigUInt64LE(amount, 64);
  return [data.toString("base64"), "base64"];
}

type Sim = { err: unknown; lamports: bigint; out: bigint; wrapped: bigint };

function chain(opts: { sims: Sim[]; usdcExists?: boolean; fee?: bigint | null; before?: bigint }) {
  let call = 0;
  const before = opts.before ?? 5_000_000_000n;
  const send = <T,>(value: T) => ({ send: async () => value });
  const rpc = {
    getAccountInfo: () => send({ value: { data: [pool(), "base64"] } }),
    getMinimumBalanceForRentExemption: () => send(RENT),
    getMultipleAccounts: () =>
      send({
        context: { slot: 100n },
        value: [{ lamports: before }, opts.usdcExists ? { data: token(50n) } : null],
      }),
    simulateTransaction: () => {
      const s = opts.sims[call++]!;
      return send({
        context: { slot: 101n },
        value: {
          err: s.err,
          accounts: [{ lamports: s.lamports }, { data: token(s.out + (opts.usdcExists ? 50n : 0n)) }, { lamports: s.wrapped }],
        },
      });
    },
    getFeeForMessage: () => send({ value: opts.fee === undefined ? 5000n : opts.fee }),
  } as unknown as Rpc<SolanaRpcApi>;
  return {
    rpc,
    opts: { abortSignal: AbortSignal.timeout(5000) },
    blockhash: "Fz7aWmhzWpXwQy1BjTqNtbVYbxCkzdqB3k4W2Yy1Jv5X",
    lastHeight: 1000n,
    simulations: () => call,
  };
}

const landed = 5_000_000_000n - SPEND - 5000n - RENT;

describe("orcaRehearsal", () => {
  it("estimates with a probe, reviews a minimum 1% below it and enables signing", async () => {
    const c = chain({
      sims: [
        { err: null, lamports: landed, out: 223_653n, wrapped: 0n },
        { err: null, lamports: landed, out: 223_653n, wrapped: 0n },
      ],
    });
    const r = await orcaRehearsal(c, WALLET, SPEND, 1_000);
    expect(r).toMatchObject({
      status: "simulated",
      kind: ORCA_ROUTE,
      output: "devUSDC",
      estimated: "223653",
      minimum: "221416",
      spend: "10000000",
      signingEnabled: true,
      feeLamports: "5000",
      delta: { wallet: "-12044280", token: "223653", rent: "2039280" },
    });
    expect(r.transaction).toBeTruthy();
    expect(r.intentId).toBe(r.messageHash);
    expect(r.intentId).toMatch(/^[a-f0-9]{64}$/);
    expect(c.simulations()).toBe(2);
  });

  it("charges no rent when the devUSDC account already exists", async () => {
    const lamports = 5_000_000_000n - SPEND - 5000n;
    const c = chain({
      usdcExists: true,
      sims: [
        { err: null, lamports, out: 100_000n, wrapped: 0n },
        { err: null, lamports, out: 100_000n, wrapped: 0n },
      ],
    });
    expect(await orcaRehearsal(c, WALLET, SPEND, 1_000)).toMatchObject({
      status: "simulated",
      delta: { wallet: "-10005000", token: "100000", rent: "0" },
    });
  });

  it("blocks signing when the probe fails, the pool returns nothing or the fee is unknown", async () => {
    const fail = await orcaRehearsal(chain({ sims: [{ err: { InstructionError: [3, "x"] }, lamports: 0n, out: 0n, wrapped: 0n }] }), WALLET, SPEND, 1);
    expect(fail).toMatchObject({ status: "simulation-failed", signingEnabled: false });
    expect(fail.transaction).toBeUndefined();

    const empty = await orcaRehearsal(chain({ sims: [{ err: null, lamports: landed, out: 0n, wrapped: 0n }] }), WALLET, SPEND, 1);
    expect(empty.status).toBe("simulation-failed");

    const noFee = await orcaRehearsal(
      chain({ fee: null, sims: [{ err: null, lamports: landed, out: 5000n, wrapped: 0n }, { err: null, lamports: landed, out: 5000n, wrapped: 0n }] }),
      WALLET, SPEND, 1);
    expect(noFee).toMatchObject({ status: "simulation-failed", signingEnabled: false });
  });

  it("blocks signing when the final simulation moves more SOL than reviewed or leaves the wrap open", async () => {
    const extra = await orcaRehearsal(
      chain({ sims: [{ err: null, lamports: landed, out: 5000n, wrapped: 0n }, { err: null, lamports: landed - 1n, out: 5000n, wrapped: 0n }] }),
      WALLET, SPEND, 1);
    expect(extra).toMatchObject({ status: "simulation-failed", signingEnabled: false });
    const open = await orcaRehearsal(
      chain({ sims: [{ err: null, lamports: landed, out: 5000n, wrapped: 0n }, { err: null, lamports: landed, out: 5000n, wrapped: 7n }] }),
      WALLET, SPEND, 1);
    expect(open.signingEnabled).toBe(false);
  });
});

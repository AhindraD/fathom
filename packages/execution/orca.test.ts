import { createHash } from "node:crypto";
import { getAddressEncoder, getTransactionEncoder, address } from "@solana/kit";
import { describe, expect, it } from "vitest";
import {
  DEVUSDC_MINT,
  ORCA_POOL,
  WHIRLPOOL_PROGRAM,
  WSOL_MINT,
  decodePool,
  minimumFor,
  onlyAllowedPrograms,
  orcaSwapTransaction,
  seededAccount,
  swapInstructions,
  tickArrayAddress,
  tickArrayStarts,
  tokenAmount,
  verifyOrcaEffects,
  wrapSeed,
} from "./orca.ts";

const WALLET = "3LESzooUojjdCmGMyAdo2uWLDCHvgiLSsZoyU3Dm4L6H";
const VAULT_A = "C9zLV5zWF66j3rZj3uuhDqvfuA8esJyWnruGzDW9qEj2";
const VAULT_B = "7DM3RMz2yzUB8yPRQM3FMZgdFrwZGMsabsfsKopWktoX";
const HASH = "Fz7aWmhzWpXwQy1BjTqNtbVYbxCkzdqB3k4W2Yy1Jv5X";
const enc = getAddressEncoder();

function poolData(over: { liquidity?: bigint; mintB?: string; spacing?: number } = {}) {
  const data = Buffer.alloc(653);
  createHash("sha256").update("account:Whirlpool").digest().copy(data, 0, 0, 8);
  data.writeUInt16LE(over.spacing ?? 64, 41);
  data.writeUInt16LE(2000, 45);
  data.writeBigUInt64LE(over.liquidity ?? 858530710314n, 49);
  data.writeBigUInt64LE(2761483521456774431n, 65);
  data.writeInt32LE(-37985, 81);
  Buffer.from(enc.encode(address(WSOL_MINT))).copy(data, 101);
  Buffer.from(enc.encode(address(VAULT_A))).copy(data, 133);
  Buffer.from(enc.encode(address(over.mintB ?? DEVUSDC_MINT))).copy(data, 181);
  Buffer.from(enc.encode(address(VAULT_B))).copy(data, 213);
  return new Uint8Array(data);
}

const terms = {
  wallet: WALLET,
  spend: 10_000_000n,
  minimum: 200_000n,
  blockhash: HASH,
  lastHeight: 1000n,
  tick: -37985,
  wrapRent: 2_039_280n,
};

describe("pool decoding", () => {
  it("reads the pinned SOL/devUSDC pool", () => {
    expect(decodePool(poolData())).toMatchObject({
      tickSpacing: 64,
      liquidity: 858530710314n,
      tick: -37985,
      mintA: WSOL_MINT,
      mintB: DEVUSDC_MINT,
      vaultA: VAULT_A,
      vaultB: VAULT_B,
    });
  });

  it("rejects other pairs, spacings, empty pools and foreign accounts", () => {
    expect(() => decodePool(poolData({ mintB: WSOL_MINT }))).toThrow("Unexpected pool");
    expect(() => decodePool(poolData({ spacing: 8 }))).toThrow("Unexpected pool");
    expect(() => decodePool(poolData({ liquidity: 0n }))).toThrow("no liquidity");
    expect(() => decodePool(new Uint8Array(653))).toThrow("Not a whirlpool account");
  });
});

describe("addresses", () => {
  it("walks three tick arrays downward from the current one", () => {
    expect(tickArrayStarts(-37985)).toEqual([-39424, -45056, -50688]);
    expect(tickArrayStarts(0)).toEqual([0, -5632, -11264]);
    expect(() => tickArrayStarts(-443000)).toThrow("Tick range unsupported");
  });

  it("derives distinct tick array addresses per start index", async () => {
    const [a, b] = await Promise.all([tickArrayAddress(-39424), tickArrayAddress(-45056)]);
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
  });

  it("derives a stable one-use wrapped account per blockhash", () => {
    expect(wrapSeed(HASH)).toBe("fx" + HASH.slice(0, 24));
    expect(wrapSeed(HASH).length).toBeLessThanOrEqual(32);
    const a = seededAccount(WALLET, wrapSeed(HASH));
    expect(a).toBe(seededAccount(WALLET, wrapSeed(HASH)));
    expect(a).not.toBe(seededAccount(WALLET, wrapSeed("Other" + HASH)));
  });
});

describe("swap message", () => {
  it("wraps, creates the token account, swaps with the exact terms and closes the wrap", async () => {
    const ix = await swapInstructions(terms, { vaultA: VAULT_A, vaultB: VAULT_B });
    expect(ix.map((i) => i.programAddress)).toEqual([
      "11111111111111111111111111111111",
      "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
      "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
      WHIRLPOOL_PROGRAM,
      "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    ]);
    const create = Buffer.from(ix[0].data);
    expect(create.readUInt32LE(0)).toBe(3);
    expect(create.readBigUInt64LE(create.length - 48)).toBe(2_039_280n + 10_000_000n);
    expect(create.readBigUInt64LE(create.length - 40)).toBe(165n);

    const swap = Buffer.from(ix[3].data);
    expect(swap.length).toBe(42);
    expect(swap.subarray(0, 8).toString("hex")).toBe(createHash("sha256").update("global:swap").digest().subarray(0, 8).toString("hex"));
    expect(swap.readBigUInt64LE(8)).toBe(10_000_000n);
    expect(swap.readBigUInt64LE(16)).toBe(200_000n);
    expect(swap.readBigUInt64LE(24)).toBe(4295048016n);
    expect([...swap.subarray(40)]).toEqual([1, 1]);

    const accounts = ix[3].accounts.map((a) => a.address);
    expect(accounts[2]).toBe(ORCA_POOL);
    expect(accounts[3]).toBe(seededAccount(WALLET, wrapSeed(HASH)));
    expect(accounts[4]).toBe(VAULT_A);
    expect(accounts[6]).toBe(VAULT_B);
    expect(accounts).toHaveLength(11);
    expect(ix[4].accounts[1].address).toBe(WALLET);
    expect([...ix[4].data]).toEqual([9]);
  });

  it("only references the allowed programs and fits one transaction", async () => {
    const ix = await swapInstructions(terms, { vaultA: VAULT_A, vaultB: VAULT_B });
    expect(onlyAllowedPrograms(ix.map((i) => i.programAddress))).toBe(true);
    expect(onlyAllowedPrograms([...ix.map((i) => i.programAddress), "Stake11111111111111111111111111111111111111"])).toBe(false);
    const tx = await orcaSwapTransaction(terms, { vaultA: VAULT_A, vaultB: VAULT_B });
    expect(getTransactionEncoder().encode(tx).length).toBeLessThanOrEqual(1232);
  });

  it("refuses empty or zero terms", async () => {
    const pool = { vaultA: VAULT_A, vaultB: VAULT_B };
    await expect(swapInstructions({ ...terms, spend: 0n }, pool)).rejects.toThrow("Invalid swap terms");
    await expect(swapInstructions({ ...terms, minimum: 0n }, pool)).rejects.toThrow("Invalid swap terms");
  });
});

describe("simulated effects", () => {
  const base = {
    spend: 10_000_000n,
    fee: 5000n,
    feeCap: 1_000_000n,
    minimum: 220_000n,
    rent: 2_039_280n,
    before: { lamports: 5_000_000_000n, token: 0n },
    after: { lamports: 5_000_000_000n - 10_000_000n - 5000n - 2_039_280n, token: 225_000n, wrappedOpen: false },
  };

  it("accepts the exact expected movement and reports it", () => {
    expect(verifyOrcaEffects(base)).toEqual({ wallet: "-12044280", token: "225000", rent: "2039280" });
  });

  it("charges no rent when the token account already exists", () => {
    expect(
      verifyOrcaEffects({
        ...base,
        rent: 0n,
        before: { lamports: 5_000_000_000n, token: 50n },
        after: { lamports: 5_000_000_000n - 10_005_000n, token: 225_050n, wrappedOpen: false },
      }),
    ).toMatchObject({ wallet: "-10005000", token: "225000" });
  });

  it("rejects extra loss, a short fill, a left-open wrap and a high fee", () => {
    expect(() => verifyOrcaEffects({ ...base, after: { ...base.after, lamports: base.after.lamports - 1n } })).toThrow("delta mismatch");
    expect(() => verifyOrcaEffects({ ...base, after: { ...base.after, token: 219_999n } })).toThrow("less than the minimum");
    expect(() => verifyOrcaEffects({ ...base, after: { ...base.after, wrappedOpen: true } })).toThrow("left open");
    expect(() => verifyOrcaEffects({ ...base, fee: 1_000_001n })).toThrow("out of bounds");
  });

  it("derives the minimum with the slippage tolerance and reads token amounts", () => {
    expect(minimumFor(225_000n)).toBe(222_750n);
    const data = new Uint8Array(165);
    new DataView(data.buffer).setBigUint64(64, 777n, true);
    expect(tokenAmount(data)).toBe(777n);
    expect(tokenAmount(null)).toBe(0n);
    expect(() => tokenAmount(new Uint8Array(10))).toThrow("Invalid token account");
  });
});

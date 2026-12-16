import { createHash } from "node:crypto";
import {
  AccountRole,
  address,
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  createTransactionMessage,
  getAddressDecoder,
  getAddressEncoder,
  getProgramDerivedAddress,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
} from "@solana/kit";

/**
 * CP-12c. Devnet SOL to devUSDC swap through one pinned Orca Whirlpool (SOL/devUSDC, tick spacing 64).
 * The whirlpool program is the same on every cluster. Only this pool, these mints and this instruction
 * layout are built. Anything else is outside the route.
 */
export const ORCA_ROUTE = "fathom-devnet-orca-swap-v1";
export const WHIRLPOOL_PROGRAM = "whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc";
export const ORCA_POOL = "3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt";
export const WSOL_MINT = "So11111111111111111111111111111111111111112";
export const DEVUSDC_MINT = "BRjpCHtyQLNCo8gqRUr8jtdAj5AjPYQaoqbvcZiHok1k";
export const DEVUSDC_DECIMALS = 6;
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const ATA_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
const SYSTEM_PROGRAM = "11111111111111111111111111111111";
export const TICK_SPACING = 64;
const TICKS_PER_ARRAY = 88;
const MIN_TICK = -443636;
const MAX_TICK = 443636;
const MIN_SQRT_PRICE_X64 = 4295048016n;
const MAX_SQRT_PRICE_X64 = 79226673515401279992447579055n;
/** sell: SOL in, devUSDC out (price falls). buy: devUSDC in, SOL out (price rises). */
export type Side = "sell" | "buy";
export const SLIPPAGE_BPS = 100n;
export const TOKEN_ACCOUNT_SIZE = 165n;
/** Programs a built swap message may reference. */
export const ORCA_PROGRAMS = [SYSTEM_PROGRAM, TOKEN_PROGRAM, ATA_PROGRAM, WHIRLPOOL_PROGRAM] as const;

const sha = (text: string) => createHash("sha256").update(text).digest();
const SWAP = sha("global:swap").subarray(0, 8);
const WHIRLPOOL_ACCOUNT = sha("account:Whirlpool").subarray(0, 8);

export type Pool = {
  tickSpacing: number;
  feeRate: number;
  liquidity: bigint;
  sqrtPrice: bigint;
  tick: number;
  mintA: string;
  vaultA: string;
  mintB: string;
  vaultB: string;
};

function u128(view: DataView, offset: number) {
  return view.getBigUint64(offset, true) + (view.getBigUint64(offset + 8, true) << 64n);
}

/** Reads the fields the route needs and rejects any account that is not the pinned SOL/devUSDC pool layout. */
export function decodePool(data: Uint8Array): Pool {
  if (data.length < 245 || !Buffer.from(data.subarray(0, 8)).equals(WHIRLPOOL_ACCOUNT)) throw Error("Not a whirlpool account");
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const decoder = getAddressDecoder();
  const pool: Pool = {
    tickSpacing: view.getUint16(41, true),
    feeRate: view.getUint16(45, true),
    liquidity: u128(view, 49),
    sqrtPrice: u128(view, 65),
    tick: view.getInt32(81, true),
    mintA: decoder.decode(data.subarray(101, 133)),
    vaultA: decoder.decode(data.subarray(133, 165)),
    mintB: decoder.decode(data.subarray(181, 213)),
    vaultB: decoder.decode(data.subarray(213, 245)),
  };
  if (pool.mintA !== WSOL_MINT || pool.mintB !== DEVUSDC_MINT || pool.tickSpacing !== TICK_SPACING)
    throw Error("Unexpected pool");
  if (pool.liquidity <= 0n) throw Error("Pool has no liquidity");
  return pool;
}

/** Start indexes of the three tick arrays a swap may cross: downward when selling SOL, upward when buying it. */
export function tickArrayStarts(tick: number, spacing = TICK_SPACING, side: Side = "sell") {
  const width = TICKS_PER_ARRAY * spacing;
  const first = Math.floor(tick / width) * width;
  const step = side === "sell" ? -width : width;
  const starts = [first, first + step, first + 2 * step];
  if (starts.some((s) => s < Math.floor(MIN_TICK / width) * width || s > Math.floor(MAX_TICK / width) * width))
    throw Error("Tick range unsupported");
  return starts;
}

async function pda(program: string, seeds: (string | Uint8Array)[]) {
  const [found] = await getProgramDerivedAddress({ programAddress: address(program), seeds });
  return found;
}

const bytes = (a: string) => new Uint8Array(getAddressEncoder().encode(address(a)));

export const tickArrayAddress = (start: number) => pda(WHIRLPOOL_PROGRAM, ["tick_array", bytes(ORCA_POOL), String(start)]);
export const oracleAddress = () => pda(WHIRLPOOL_PROGRAM, ["oracle", bytes(ORCA_POOL)]);
export const tokenAccountAddress = (owner: string, mint: string) =>
  pda(ATA_PROGRAM, [bytes(owner), bytes(TOKEN_PROGRAM), bytes(mint)]);

/** Address of a one-use wrapped SOL account, derived from the wallet and a seed. Not a PDA. */
export function seededAccount(wallet: string, seed: string): string {
  const hash = createHash("sha256")
    .update(Buffer.concat([Buffer.from(bytes(wallet)), Buffer.from(seed), Buffer.from(bytes(TOKEN_PROGRAM))]))
    .digest();
  return getAddressDecoder().decode(new Uint8Array(hash));
}

export const wrapSeed = (recentBlockhash: string) => ("fx" + recentBlockhash).slice(0, 26);

const u64 = (n: bigint) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(n);
  return b;
};

export type SwapTerms = {
  wallet: string;
  /** Exact input: lamports when selling SOL, devUSDC base units when buying SOL. */
  spend: bigint;
  /** Smallest output the swap may return: devUSDC base units when selling, lamports when buying. */
  minimum: bigint;
  /** Defaults to "sell" (SOL to devUSDC). */
  side?: Side;
  blockhash: string;
  lastHeight: bigint;
  tick: number;
  /** Rent for the one-use wrapped SOL account, returned when it is closed. */
  wrapRent: bigint;
};

type Ix = { programAddress: Address; accounts: { address: Address; role: AccountRole }[]; data: Uint8Array };
const W = AccountRole.WRITABLE;
const R = AccountRole.READONLY;
const WS = AccountRole.WRITABLE_SIGNER;
const RS = AccountRole.READONLY_SIGNER;

/** Ordered instructions: wrap, create the devUSDC account if needed, swap, close the wrap. */
export async function swapInstructions(t: SwapTerms, pool: Pick<Pool, "vaultA" | "vaultB">): Promise<Ix[]> {
  if (t.spend <= 0n || t.minimum <= 0n || t.wrapRent <= 0n) throw Error("Invalid swap terms");
  const wallet = address(t.wallet);
  const wrapped = address(seededAccount(t.wallet, wrapSeed(t.blockhash)));
  const usdc = await tokenAccountAddress(t.wallet, DEVUSDC_MINT);
  const buy = t.side === "buy";
  const arrays = await Promise.all(tickArrayStarts(t.tick, TICK_SPACING, buy ? "buy" : "sell").map(tickArrayAddress));
  const oracle = await oracleAddress();
  const seed = Buffer.from(wrapSeed(t.blockhash));

  const create = Buffer.concat([
    Buffer.from([3, 0, 0, 0]),
    Buffer.from(bytes(t.wallet)),
    u64(BigInt(seed.length)),
    seed,
    u64(buy ? t.wrapRent : t.wrapRent + t.spend),
    u64(TOKEN_ACCOUNT_SIZE),
    Buffer.from(bytes(TOKEN_PROGRAM)),
  ]);
  const swap = Buffer.concat([
    SWAP,
    u64(t.spend),
    u64(t.minimum),
    (() => {
      const limit = buy ? MAX_SQRT_PRICE_X64 : MIN_SQRT_PRICE_X64;
      const b = Buffer.alloc(16);
      b.writeBigUInt64LE(limit & 0xffffffffffffffffn);
      b.writeBigUInt64LE(limit >> 64n, 8);
      return b;
    })(),
    Buffer.from([1, buy ? 0 : 1]),
  ]);
  const createToken: Ix = {
    programAddress: address(ATA_PROGRAM),
    accounts: [
      { address: wallet, role: WS },
      { address: usdc, role: W },
      { address: wallet, role: R },
      { address: address(DEVUSDC_MINT), role: R },
      { address: address(SYSTEM_PROGRAM), role: R },
      { address: address(TOKEN_PROGRAM), role: R },
    ],
    data: new Uint8Array([1]),
  };
  const all: Ix[] = [
    {
      programAddress: address(SYSTEM_PROGRAM),
      accounts: [
        { address: wallet, role: WS },
        { address: wrapped, role: W },
      ],
      data: new Uint8Array(create),
    },
    {
      programAddress: address(TOKEN_PROGRAM),
      accounts: [
        { address: wrapped, role: W },
        { address: address(WSOL_MINT), role: R },
      ],
      data: new Uint8Array(Buffer.concat([Buffer.from([18]), Buffer.from(bytes(t.wallet))])),
    },
    createToken,
    {
      programAddress: address(WHIRLPOOL_PROGRAM),
      accounts: [
        { address: address(TOKEN_PROGRAM), role: R },
        { address: wallet, role: RS },
        { address: address(ORCA_POOL), role: W },
        { address: wrapped, role: W },
        { address: address(pool.vaultA), role: W },
        { address: usdc, role: W },
        { address: address(pool.vaultB), role: W },
        ...arrays.map((a) => ({ address: a, role: W })),
        { address: oracle, role: R },
      ],
      data: new Uint8Array(swap),
    },
    {
      programAddress: address(TOKEN_PROGRAM),
      accounts: [
        { address: wrapped, role: W },
        { address: wallet, role: W },
        { address: wallet, role: RS },
      ],
      data: new Uint8Array([9]),
    },
  ];
  // Buying SOL spends an existing devUSDC balance, so there is no token account to create.
  return buy ? all.filter((ix) => ix !== createToken) : all;
}

/** Unsigned v0 transaction for the pinned swap. */
export async function orcaSwapTransaction(t: SwapTerms, pool: Pick<Pool, "vaultA" | "vaultB">) {
  const timed = setTransactionMessageLifetimeUsingBlockhash(
    { blockhash: blockhash(t.blockhash), lastValidBlockHeight: t.lastHeight },
    setTransactionMessageFeePayer(address(t.wallet), createTransactionMessage({ version: 0 })),
  );
  const instructions = await swapInstructions(t, pool);
  if (!onlyAllowedPrograms(instructions.map((i) => i.programAddress))) throw Error("Unexpected program in swap");
  return compileTransaction(appendTransactionMessageInstructions(instructions, timed));
}

/**
 * Checks the simulated outcome of the swap. The wallet must lose exactly spend, fee and any new
 * token account rent, receive at least the minimum devUSDC, and leave no wrapped SOL account behind.
 */
export function verifyOrcaEffects(i: {
  spend: bigint;
  fee: bigint;
  feeCap: bigint;
  minimum: bigint;
  rent: bigint;
  before: { lamports: bigint; token: bigint };
  after: { lamports: bigint; token: bigint; wrappedOpen: boolean };
  // wrappedOpen is true when the one-use wrapped account still holds lamports after the swap.
}) {
  if (i.fee < 0n || i.fee > i.feeCap || i.spend <= 0n || i.minimum <= 0n || i.rent < 0n) throw Error("Fee or spend out of bounds");
  if (i.after.wrappedOpen) throw Error("Wrapped SOL account left open");
  if (i.after.lamports !== i.before.lamports - i.spend - i.fee - i.rent) throw Error("Wallet SOL delta mismatch");
  const received = i.after.token - i.before.token;
  if (received < i.minimum) throw Error("Received less than the minimum");
  return { wallet: (-i.spend - i.fee - i.rent).toString(), token: received.toString(), rent: i.rent.toString() };
}

/**
 * Checks the simulated outcome of buying SOL with devUSDC. The wallet must spend exactly the devUSDC input,
 * receive at least the minimum lamports net of the fee (the wrap's rent comes back when it is closed),
 * and leave no wrapped SOL account behind. No token account is created, so there is no rent.
 */
export function verifyOrcaBuyEffects(i: {
  spend: bigint;
  fee: bigint;
  feeCap: bigint;
  minimum: bigint;
  before: { lamports: bigint; token: bigint };
  after: { lamports: bigint; token: bigint; wrappedOpen: boolean };
}) {
  if (i.fee < 0n || i.fee > i.feeCap || i.spend <= 0n || i.minimum <= 0n) throw Error("Fee or spend out of bounds");
  if (i.after.wrappedOpen) throw Error("Wrapped SOL account left open");
  if (i.before.token < i.spend) throw Error("Insufficient devUSDC");
  if (i.before.token - i.after.token !== i.spend) throw Error("devUSDC delta mismatch");
  const received = i.after.lamports - i.before.lamports + i.fee;
  if (received < i.minimum) throw Error("Received less than the minimum");
  return { wallet: (received - i.fee).toString(), token: (-i.spend).toString(), rent: "0" };
}

/** Floor of the estimate reduced by the slippage tolerance. */
export const minimumFor = (estimate: bigint) => (estimate * (10000n - SLIPPAGE_BPS)) / 10000n;

/** Reads the u64 amount of an SPL token account's base64 data. */
export function tokenAmount(data: Uint8Array | null | undefined): bigint {
  if (!data) return 0n;
  if (data.length < 72) throw Error("Invalid token account");
  return new DataView(data.buffer, data.byteOffset, data.byteLength).getBigUint64(64, true);
}

/** True when every instruction of an unsigned message only targets the allowed programs. */
export function onlyAllowedPrograms(programIds: readonly string[]) {
  return programIds.length > 0 && programIds.every((p) => (ORCA_PROGRAMS as readonly string[]).includes(p));
}

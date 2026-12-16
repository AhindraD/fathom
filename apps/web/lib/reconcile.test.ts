import { expect, it, vi } from "vitest";
import { reconcileAttempt, type ReconcileDeps } from "./reconcile";

const sink = "9GUKEPAcvhCYA5wYG5xcAqxeRCsteXVBdyHAc8yowv25";
const input = {
  intentId: "a".repeat(64), wallet: "alice", messageHash: "a".repeat(64), expires: 5, spend: "10000000",
};
const evidence = {
  network: "devnet" as const, wallet: "alice", sink, signature: "sig", slot: 9, status: "finalized" as const,
  fee: 5000n, walletBefore: 1000000000n, walletAfter: 989995000n, sinkBefore: 0n, sinkAfter: 10000000n,
  walletRefreshed: 989995000n,
};
function deps(over: Partial<ReconcileDeps> = {}): ReconcileDeps {
  return {
    sink,
    feeLimit: 1_000_000n,
    find: vi.fn(async () => ({ id: input.intentId, status: "submitted", signature: "sig" })),
    readEvidence: vi.fn(async () => evidence),
    append: vi.fn(async (events) => events.length),
    mark: vi.fn(async () => {}),
    ...over,
  };
}

it("appends one withdrawal and one fee, then marks the attempt finalized", async () => {
  const d = deps();
  await expect(reconcileAttempt(d, input)).resolves.toMatchObject({
    state: "reconciled", signature: "sig", events: [{ kind: "withdrawal" }, { kind: "fee" }],
  });
  expect(d.append).toHaveBeenCalledOnce();
  expect(d.mark).toHaveBeenCalledWith(input.intentId, "finalized");
});

it("reports pending without writing events or changing status", async () => {
  const d = deps({ readEvidence: vi.fn(async () => null) });
  await expect(reconcileAttempt(d, input)).resolves.toEqual({ state: "pending", signature: "sig" });
  expect(d.append).not.toHaveBeenCalled();
  expect(d.mark).not.toHaveBeenCalled();
});

it("keeps only the fee for a failed transaction", async () => {
  const d = deps({
    readEvidence: vi.fn(async () => ({
      ...evidence, status: "failed" as const, walletAfter: 999995000n, walletRefreshed: 999995000n, sinkAfter: 0n,
    })),
  });
  await expect(reconcileAttempt(d, input)).resolves.toMatchObject({ state: "fee-only", events: [{ kind: "fee" }] });
  expect(d.mark).toHaveBeenCalledWith(input.intentId, "failed");
});

it("refuses unknown attempts, missing signatures, rejected attempts and mismatching evidence", async () => {
  await expect(reconcileAttempt(deps({ find: vi.fn(async () => undefined) }), input)).rejects.toThrow("Unknown attempt");
  await expect(reconcileAttempt(deps({ find: vi.fn(async () => ({ id: "x", status: "rejected", signature: null })) }), input))
    .rejects.toThrow("No submitted signature");
  const wrong = deps({ readEvidence: vi.fn(async () => ({ ...evidence, sinkAfter: 1n })) });
  await expect(reconcileAttempt(wrong, input)).rejects.toThrow();
  expect(wrong.append).not.toHaveBeenCalled();
  await expect(reconcileAttempt(deps(), { ...input, spend: "0" })).rejects.toThrow("Invalid spend");
  await expect(reconcileAttempt(deps(), { ...input, spend: "1.5" })).rejects.toThrow("Invalid spend");
});

import { reconcileOrcaAttempt, type OrcaReconcileDeps } from "./reconcile";

const orcaInput = { ...input, minimum: "220000" };
const orcaEvidence = {
  network: "devnet" as const, wallet: "alice", signature: "sig", slot: 9, status: "finalized" as const, fee: 5000n,
  walletBefore: 1000000000n, walletAfter: 1000000000n - 10000000n - 5000n - 754475n,
  walletRefreshed: 1000000000n - 10000000n - 5000n - 754475n,
  tokenBefore: null, tokenAfter: 223653n, tokenRefreshed: 223653n,
};
function orcaDeps(over: Partial<OrcaReconcileDeps> = {}): OrcaReconcileDeps {
  return {
    feeLimit: 1_000_000n,
    rent: 754475n,
    find: vi.fn(async () => ({ id: input.intentId, status: "submitted", signature: "sig" })),
    readEvidence: vi.fn(async () => orcaEvidence),
    append: vi.fn(async (events) => events.length),
    mark: vi.fn(async () => {}),
    ...over,
  };
}

it("orca: appends both swap legs, the fee and the new account rent, then marks finalized", async () => {
  const d = orcaDeps();
  const result = await reconcileOrcaAttempt(d, orcaInput);
  expect(result).toMatchObject({ state: "reconciled", signature: "sig" });
  expect(result.state === "reconciled" && result.events.map((e) => [e.kind, e.asset, e.delta])).toEqual([
    ["swap", "SOL", "-10000000"], ["swap", "devUSDC", "223653"], ["fee", "SOL", "-5000"], ["rent", "SOL", "-754475"],
  ]);
  expect(d.mark).toHaveBeenCalledWith(input.intentId, "finalized");
});

it("orca: pending writes nothing, unknown attempts and mismatches are refused", async () => {
  const pending = orcaDeps({ readEvidence: vi.fn(async () => null) });
  await expect(reconcileOrcaAttempt(pending, orcaInput)).resolves.toEqual({ state: "pending", signature: "sig" });
  expect(pending.append).not.toHaveBeenCalled();
  await expect(reconcileOrcaAttempt(orcaDeps({ find: vi.fn(async () => undefined) }), orcaInput)).rejects.toThrow("Unknown attempt");
  const short = orcaDeps();
  await expect(reconcileOrcaAttempt(short, { ...orcaInput, minimum: "300000" })).rejects.toThrow();
  expect(short.append).not.toHaveBeenCalled();
  await expect(reconcileOrcaAttempt(orcaDeps(), { ...orcaInput, minimum: "0" })).rejects.toThrow("Invalid minimum");
  await expect(reconcileOrcaAttempt(orcaDeps(), { ...orcaInput, spend: "x" })).rejects.toThrow("Invalid spend");
});

it("orca buy: appends the devUSDC spent, the SOL received and the fee without rent", async () => {
  const after = 1000000000n + 8900000n - 5000n;
  const evidence = {
    ...orcaEvidence, walletAfter: after, walletRefreshed: after,
    tokenBefore: 223654n, tokenAfter: 23654n, tokenRefreshed: 23654n,
  };
  const d = orcaDeps({ readEvidence: vi.fn(async () => evidence) });
  const buy = { ...input, spend: "200000", minimum: "8800000", side: "buy" as const };
  const result = await reconcileOrcaAttempt(d, buy);
  expect(result.state === "reconciled" && result.events.map((e) => [e.kind, e.asset, e.delta])).toEqual([
    ["swap", "devUSDC", "-200000"], ["swap", "SOL", "8900000"], ["fee", "SOL", "-5000"],
  ]);
  await expect(reconcileOrcaAttempt(orcaDeps({ readEvidence: vi.fn(async () => evidence) }), { ...buy, spend: "199999" })).rejects.toThrow();
  await expect(reconcileOrcaAttempt(orcaDeps({ readEvidence: vi.fn(async () => evidence) }), { ...buy, minimum: "9000000" })).rejects.toThrow();
});

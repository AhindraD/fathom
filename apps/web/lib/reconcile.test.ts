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

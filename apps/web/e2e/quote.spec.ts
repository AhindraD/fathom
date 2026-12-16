import { test, expect } from "@playwright/test";

test("indicative price expires and changes invalidate review", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.clock.install();
  await page.route("**/api/quote?*", async (r) => {
    const received = await page.evaluate(() => Date.now());
    await r.fulfill({
      json: {
        estimated: "1.01",
        minimum: "1.005",
        route: "fixture",
        amount: "0.01",
        impact: 0.1,
        feeBps: 2,
        networkEstimate: "0",
        rent: "0",
        slippageBps: 50,
        received,
        expires: received + 15000,
      },
    });
  });
  await page.goto("/trade");
  const refresh = page.getByRole("button", { name: "Get quote" });
  await refresh.press("Enter");
  await expect(page.getByText("1.005 USDC")).toBeVisible();
  await page.clock.fastForward(16000);
  await expect(page.getByText(/Quote expired/)).toBeVisible();
  await refresh.click();
  await expect(page.getByText("1.005 USDC")).toBeVisible();
  await page.getByLabel("Spend SOL").fill("1");
  await expect(page.getByText("1.005 USDC")).toHaveCount(0);
  await page.getByRole("button", { name: "Buy SOL" }).click();
  await expect(page.getByLabel("Spend USDC")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Devnet rehearsal" }).getByText(/Signing unavailable/),
  ).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("unsigned devnet rehearsal shows simulation and clears on change", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.route("**/api/quote?*", async (r) => {
    const received = await page.evaluate(() => Date.now());
    await r.fulfill({
      json: {
        estimated: "1.01",
        minimum: "1.005",
        route: "fixture",
        amount: "0.01",
        impact: 0.1,
        feeBps: 2,
        networkEstimate: "0",
        rent: "0",
        slippageBps: 50,
        received,
        expires: received + 60000,
      },
    });
  });
  await page.route("**/api/rehearse", (r) =>
    r.fulfill({
      json: {
        status: "simulated",
        network: "devnet",
        wallet: "11111111111111111111111111111112",
        input: "SOL",
        output: "devUSDC",
        spend: "10000000",
        minimum: "221416",
        estimated: "223653",
        expires: Date.now() + 15000,
        slot: "42",
        lastValidBlockHeight: "99",
        messageHash: "abc",
        feeLamports: "5000",
        signingEnabled: false,
        kind: "fathom-devnet-orca-swap-v1",
        pool: "3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt",
        delta: { wallet: "-12044280", token: "223653", rent: "2039280" },
      },
    }),
  );
  await page.goto("/trade");
  await page.getByRole("button", { name: "Get quote" }).click();
  await expect(page.getByRole("region", { name: "Portfolio impact" })).toBeVisible();
  const address = page.getByLabel("Devnet public address");
  await address.fill("11111111111111111111111111111112");
  await page.getByRole("button", { name: "Rehearse unsigned review" }).press("Enter");
  await expect(page.getByText(/Rehearsal simulated/)).toBeVisible();
  await expect(page.getByText(/fathom-devnet-orca-swap-v1/)).toBeVisible();
  await expect(page.getByText(/Pool estimate 0\.223653 devUSDC/)).toBeVisible();
  await expect(page.getByText(/Minimum 0\.221416 devUSDC/)).toBeVisible();
  await expect(page.getByText(/receive \+0\.223653 devUSDC/)).toBeVisible();
  await expect(page.getByText(/2039280 lamports of refundable-on-close token account rent/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Devnet rehearsal" }).getByText(/Signing unavailable/)).toBeDisabled();
  await address.fill("other");
  await expect(page.getByText(/Rehearsal simulated/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("devnet approval signs exact bytes and relays once", async ({ page }) => {
  const errors: string[] = [];
  const approveBodies: unknown[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const wallet = "11111111111111111111111111111112";
  const messageHash = "a".repeat(64);
  const unsigned = new Uint8Array(64).fill(7);
  const signed = new Uint8Array(64).fill(9);
  await page.addInitScript(
    ({ wallet: owner, unsignedB64, signedB64 }) => {
      const unsignedBytes = Uint8Array.from(atob(unsignedB64), (c) => c.charCodeAt(0));
      const signedBytes = Uint8Array.from(atob(signedB64), (c) => c.charCodeAt(0));
      const account = {
        address: owner,
        chains: ["solana:devnet"],
        features: ["solana:signTransaction"],
      };
      const walletObj = {
        name: "Fixture",
        version: "1.0.0",
        chains: ["solana:devnet"],
        accounts: [],
        features: {
          "standard:connect": {
            version: "1.0.0",
            connect: async () => ({ accounts: [account] }),
          },
          "standard:events": {
            version: "1.0.0",
            on: () => () => {},
          },
          "solana:signTransaction": {
            version: "1.0.0",
            supportedTransactionVersions: ["legacy", 0],
            signTransaction: async (...inputs: { transaction: Uint8Array }[]) => {
              const tx = inputs[0]?.transaction;
              if (!tx || tx.length !== unsignedBytes.length || tx.some((v, i) => v !== unsignedBytes[i]))
                throw new Error("mutated");
              return [{ signedTransaction: signedBytes }];
            },
          },
        },
      };
      window.addEventListener("wallet-standard:app-ready", (event) =>
        (event as CustomEvent).detail.register(walletObj),
      );
    },
    {
      wallet,
      unsignedB64: Buffer.from(unsigned).toString("base64"),
      signedB64: Buffer.from(signed).toString("base64"),
    },
  );
  await page.route("**/api/quote?*", async (r) => {
    const received = await page.evaluate(() => Date.now());
    await r.fulfill({
      json: {
        estimated: "1.01",
        minimum: "1.005",
        route: "fixture",
        amount: "0.01",
        impact: 0.1,
        feeBps: 2,
        networkEstimate: "0",
        rent: "0",
        slippageBps: 50,
        received,
        expires: received + 60000,
      },
    });
  });
  await page.route("**/api/rehearse", (r) =>
    r.fulfill({
      json: {
        status: "simulated",
        network: "devnet",
        wallet,
        input: "SOL",
        output: "devUSDC",
        spend: "10000000",
        minimum: "221416",
        estimated: "223653",
        expires: Date.now() + 60000,
        slot: "42",
        lastValidBlockHeight: "99",
        messageHash,
        feeLamports: "5000",
        signingEnabled: true,
        kind: "fathom-devnet-orca-swap-v1",
        pool: "3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt",
        delta: { wallet: "-12044280", token: "223653", rent: "2039280" },
        transaction: Buffer.from(unsigned).toString("base64"),
        intentId: messageHash,
      },
    }),
  );
  await page.route("**/api/approve", async (r) => {
    approveBodies.push(r.request().postDataJSON());
    await r.fulfill({
      json: {
        status: "submitted",
        signature: "FixtureSignature1111111111111111111111111111111",
        intentId: messageHash,
        network: "devnet",
      },
    });
  });
  const reconcileBodies: unknown[] = [];
  const states = ["pending", "reconciled"];
  await page.route("**/api/reconcile", async (r) => {
    reconcileBodies.push(r.request().postDataJSON());
    await r.fulfill({ json: { state: states.shift(), signature: "FixtureSignature", network: "devnet" } });
  });
  await page.goto("/trade");
  await page.getByRole("button", { name: "Connect Fixture" }).click();
  await expect(page.getByRole("region", { name: "Wallet" })).toContainText("Devnet");
  await page.getByRole("button", { name: "Get quote" }).click();
  await expect(page.getByLabel(/Devnet public address/)).toHaveValue(wallet);
  await expect(page.getByLabel(/Devnet public address/)).toBeDisabled();
  await page.getByRole("button", { name: "Rehearse unsigned review" }).click();
  await expect(page.getByRole("region", { name: "Devnet approval" })).toBeVisible();
  await page.getByRole("button", { name: "Approve and relay once" }).click();
  await expect(page.getByText(/Submitted once/)).toBeVisible();
  await page.getByRole("button", { name: "Check fill on-chain" }).click();
  await expect(page.getByRole("status", { name: "Fill reconciliation" })).toContainText("Not finalized yet");
  await page.getByRole("button", { name: "Check fill on-chain" }).click();
  await expect(page.getByRole("status", { name: "Fill reconciliation" })).toContainText("Reconciled");
  expect(reconcileBodies[1]).toMatchObject({
    intentId: messageHash, wallet, spend: "10000000", route: "orca", minimum: "221416",
  });
  await expect(page.getByRole("link", { name: /FixtureSignature/ })).toHaveAttribute(
    "href",
    /cluster=devnet/,
  );
  expect(approveBodies).toHaveLength(1);
  const body = approveBodies[0] as { wire: string; intentId: string; network: string };
  expect(body.network).toBe("devnet");
  expect(body.intentId).toBe(messageHash);
  expect(body.wire).toBe(Buffer.from(signed).toString("base64"));
  expect(errors).toEqual([]);
});

test("without a wallet the page explains how to connect and nothing can be approved", async ({ page }) => {
  await page.goto("/trade");
  const bar = page.getByRole("region", { name: "Wallet" });
  await expect(bar).toContainText("No Solana wallet was found");
  await expect(bar.getByRole("button", { name: /Connect/ })).toHaveCount(0);
  await expect(page.getByLabel(/Devnet public address/)).toBeEnabled();
  await expect(page.getByRole("button", { name: "Approve and relay once" })).toHaveCount(0);
});

test("a disconnect or account switch clears the connected address and any rehearsal", async ({ page }) => {
  await page.addInitScript(() => {
    const account = (address: string) => ({ address, chains: ["solana:devnet"], features: ["solana:signTransaction"] });
    let listener: (event: unknown) => void = () => {};
    const wallet = {
      name: "Fixture", version: "1.0.0", chains: ["solana:devnet"], accounts: [],
      features: {
        "standard:connect": { version: "1.0.0", connect: async () => ({ accounts: [account("alpha1111111111111111111111111111")] }) },
        "standard:events": { version: "1.0.0", on: (_: string, fn: typeof listener) => { listener = fn; return () => {}; } },
        "solana:signTransaction": { version: "1.0.0", supportedTransactionVersions: ["legacy", 0], signTransaction: async () => [] },
      },
    };
    window.addEventListener("wallet-standard:app-ready", (event) => (event as CustomEvent).detail.register(wallet));
    window.addEventListener("fixture-switch", () => listener({ accounts: [account("beta2222222222222222222222222222")] }));
    window.addEventListener("fixture-lose-devnet", () => listener({ accounts: [{ address: "alpha1111111111111111111111111111", chains: ["solana:mainnet"] }] }));
  });
  await page.goto("/trade");
  await page.getByRole("button", { name: "Connect Fixture" }).click();
  await expect(page.getByLabel(/Devnet public address/)).toHaveValue("alpha1111111111111111111111111111");
  await page.evaluate(() => window.dispatchEvent(new Event("fixture-switch")));
  await expect(page.getByLabel(/Devnet public address/)).toHaveValue("beta2222222222222222222222222222");
  await page.evaluate(() => window.dispatchEvent(new Event("fixture-lose-devnet")));
  await expect(page.getByRole("alert").filter({ hasText: "network changed" })).toBeVisible();
  await expect(page.getByLabel(/Devnet public address/)).toBeEnabled();
  await expect(page.getByLabel(/Devnet public address/)).toHaveValue("");
});

test("buy SOL rehearses a devUSDC to SOL swap and reconciles it with the buy side", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const wallet = "11111111111111111111111111111112";
  const messageHash = "b".repeat(64);
  const unsigned = new Uint8Array(64).fill(5);
  const signed = new Uint8Array(64).fill(6);
  await page.addInitScript(
    ({ owner, unsignedB64, signedB64 }) => {
      const unsignedBytes = Uint8Array.from(atob(unsignedB64), (c) => c.charCodeAt(0));
      const signedBytes = Uint8Array.from(atob(signedB64), (c) => c.charCodeAt(0));
      const account = { address: owner, chains: ["solana:devnet"], features: ["solana:signTransaction"] };
      const walletObj = {
        name: "Fixture", version: "1.0.0", chains: ["solana:devnet"], accounts: [],
        features: {
          "standard:connect": { version: "1.0.0", connect: async () => ({ accounts: [account] }) },
          "standard:events": { version: "1.0.0", on: () => () => {} },
          "solana:signTransaction": {
            version: "1.0.0",
            supportedTransactionVersions: ["legacy", 0],
            signTransaction: async (...inputs: { transaction: Uint8Array }[]) => {
              const tx = inputs[0]?.transaction;
              if (!tx || tx.length !== unsignedBytes.length || tx.some((v, i) => v !== unsignedBytes[i])) throw new Error("mutated");
              return [{ signedTransaction: signedBytes }];
            },
          },
        },
      };
      window.addEventListener("wallet-standard:app-ready", (event) => (event as CustomEvent).detail.register(walletObj));
    },
    { owner: wallet, unsignedB64: Buffer.from(unsigned).toString("base64"), signedB64: Buffer.from(signed).toString("base64") },
  );
  const rehearseBodies: unknown[] = [];
  await page.route("**/api/quote?*", async (r) => {
    const received = await page.evaluate(() => Date.now());
    await r.fulfill({
      json: {
        estimated: "0.0089", minimum: "0.0088", route: "fixture", amount: "0.2", impact: 0.1, feeBps: 2,
        networkEstimate: "0", rent: "0", slippageBps: 50, received, expires: received + 60000,
      },
    });
  });
  await page.route("**/api/rehearse", async (r) => {
    rehearseBodies.push(r.request().postDataJSON());
    await r.fulfill({
      json: {
        status: "simulated", network: "devnet", wallet, side: "buy", input: "devUSDC", output: "SOL",
        spend: "200000", minimum: "8811000", estimated: "8900000", expires: Date.now() + 60000, slot: "42",
        lastValidBlockHeight: "99", messageHash, feeLamports: "5000", signingEnabled: true,
        kind: "fathom-devnet-orca-swap-v1", pool: "3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt",
        delta: { wallet: "8895000", token: "-200000", rent: "0" },
        transaction: Buffer.from(unsigned).toString("base64"), intentId: messageHash,
      },
    });
  });
  await page.route("**/api/approve", (r) =>
    r.fulfill({ json: { status: "submitted", signature: "FixtureSignature1111111111111111111111111111111", intentId: messageHash, network: "devnet" } }),
  );
  const reconcileBodies: unknown[] = [];
  await page.route("**/api/reconcile", async (r) => {
    reconcileBodies.push(r.request().postDataJSON());
    await r.fulfill({ json: { state: "reconciled", signature: "FixtureSignature", network: "devnet" } });
  });
  await page.goto("/trade");
  await page.getByRole("button", { name: "Connect Fixture" }).click();
  await page.getByRole("button", { name: "Buy SOL" }).click();
  await page.getByLabel("Spend USDC").fill("0.2");
  await page.getByRole("button", { name: "Get quote" }).click();
  await expect(page.getByText("0.0088 SOL")).toBeVisible();
  await page.getByRole("button", { name: "Rehearse unsigned review" }).click();
  expect(rehearseBodies[0]).toMatchObject({ asset: "USDC", amount: "0.2", wallet });
  await expect(page.getByText(/Buy SOL route/)).toBeVisible();
  await expect(page.getByText(/Spend 0\.2 devUSDC · Pool estimate 0\.0089 SOL · Minimum 0\.008811 SOL/)).toBeVisible();
  await expect(page.getByText(/wallet \+8895000 lamports after the fee · spend 0\.2 devUSDC/)).toBeVisible();
  await page.getByRole("button", { name: "Approve and relay once" }).click();
  await expect(page.getByText(/Submitted once/)).toBeVisible();
  await page.getByRole("button", { name: "Check fill on-chain" }).click();
  await expect(page.getByRole("status", { name: "Fill reconciliation" })).toContainText("Reconciled");
  expect(reconcileBodies[0]).toMatchObject({ spend: "200000", route: "orca", minimum: "8811000", side: "buy" });
  expect(errors).toEqual([]);
});

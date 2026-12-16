# Fathom · Blockers and owner actions

Last updated 16 December 2026. This page lists what the agent cannot finish alone, what it needs from the owner and what is already unblocked. Status words follow [PROGRESS](PROGRESS.md). Scope stays devnet-only for execution ([D14](DECISIONS.md)).

## Summary

| ID | Slice | Blocked by | Who acts | Unblocks |
|---|---|---|---|---|
| B1 | CP-13 real wallet pass | Needs the owner's browser extension and funded devnet account | Owner | CP-13 real-extension proof, CP-21b sign-in proof |
| B2 | CP-21c real push | `VAPID_SUBJECT` blank and a real browser permission grant | Owner | CP-21c VERIFIED |
| B3 | CP-17b, CP-18 Phoenix rehearsal | No Phoenix devnet found, and eligibility unknown | Owner decision | Cancel, exit, withdrawal rehearsal and live perps |
| B4 | CP-15b tracker execution | No devnet market for a tokenized share | Nobody yet (external) | Tracker trade rehearsal |
| B5 | CP-19 fund overlap | No chosen data source for ETF holdings | Owner decision | CP-19, then CP-20 basket execution |
| B6 | CP-22b assistant summaries | None. Done and VERIFIED | Nobody | Optional AI summaries (shipped) |
| B7 | CP-23 release rehearsal | Agent gates done and VERIFIED. Owner-side proofs remain | Owner | A release decision |

## B1 · Real wallet extension pass (owner run)

- **Why blocked.** Every wallet flow is proven with a stand-in wallet that holds a real key, or with a key-file signer. Whether Phantom, Solflare or Backpack shows the right prompt text is not proven, and a mocked wallet cannot prove it ([AGENTS.md](../AGENTS.md) definition of done).
- **Owner does.** Follow the runbook "Real wallet extension pass" in [TESTING](TESTING.md): switch the extension to devnet, open `/trade`, rehearse, approve one SOL to devUSDC sell of 0.01 SOL, then the buy back with 0.1 devUSDC. Also open `/alerts`, press the wallet's sign-in button and confirm the prompt shows the "does not authorize any transaction" sentence.
- **Needs.** A funded devnet account (at least 0.05 SOL) in the owner's own extension. Never share a seed or private key.
- **Evidence to record.** Wallet name, both signatures, ledger rows, what the prompt displayed for fees and text, and a rejected prompt leaving nothing relayed.
- **Agent does after.** Marks CP-13 and CP-21b real-extension items PASS and records the evidence.

## B2 · Real browser push (owner run)

- **Why blocked.** Push is built and proven with a stand-in PushManager. A real delivery needs the browser vendor's push service, a permission grant and a contact.
- **Owner does.** Set `VAPID_SUBJECT=mailto:you@example.org` in `.env.local` (keys are already generated, never printed), restart the app, then follow "Browser push for alerts" in [TESTING](TESTING.md): turn on, Send a test, cross an alert with `pnpm alerts:worker`, tick the detail option, click the notification, then block permission and confirm nothing arrives.
- **Evidence to record.** Browser and OS, what the lock screen showed, and that a stale subscription was removed.
- **Not covered until later.** iOS home-screen install, HTTPS on a deployed host, more than one app instance.

## B3 · Phoenix eligibility and environment (CP-17b, CP-18)

- **Why blocked.** Phoenix perps are read-only today (market state, account health). No devnet deployment of Phoenix was found. Trading it means mainnet, which is out of scope ([D14](DECISIONS.md)). Eligibility of the owner's jurisdiction and account for a live venue is unknown.
- **Owner decides, one of.**
  1. Keep perps research and paper simulation only. CP-17b and CP-18 stay NOT_STARTED and are documented as out of scope for this release.
  2. Provide a Phoenix environment that is a real devnet or a documented test deployment. Then the agent builds the cancel, exit and withdrawal rehearsal against it.
  3. Reverse D14 for a tiny, capped mainnet pass. This needs a wallet, asset, size, total fee cap and recovery plan agreed first, per the custody rules.
- **Agent does after.** For option 2, adds the venue adapter behind the existing review and approval gates with decoded-effect and reconciliation checks. For option 1, closes the rows with that decision.

## B4 · Devnet tracker market (CP-15b)

- **Why blocked.** CP-15a verifies the NVDAx mint and the routes on mainnet, read-only. Executing a tracker trade needs a market on devnet and none exists, so a rehearsal cannot be run without leaving devnet.
- **Options.** Accept that tracker execution stays unavailable (the product says so honestly), or deploy a test token plus pool on devnet purely to rehearse the flow. The second proves the code path but not the real asset, and would be labeled that way.
- **Owner decides.** Which option. No action is needed for the first.

## B5 · Fund overlap data source (CP-19)

- **Why blocked.** Showing that a stock is held both directly and through an ETF needs holdings data (issuer files or a data vendor). Which one, its licence and its refresh cadence are undecided.
- **Owner decides.** Pick a source (for example CoinGecko tokenized ETF data if available on the plan, an issuer holdings file, or a paid data API). The agent then probes it read-only, writes the adapter and fixtures and builds the overlap view.

## B6 · Assistant summaries (CP-22b)

- **State.** Done ([D28](DECISIONS.md)). `GOOGLE_API_KEY` is configured (status only, never printed) and the live summary worked in 3 of 3 runs. Summaries are shown only if they pass the evidence check.
- **Owner watch item.** Provider availability changes. If summaries start failing with "did not respond", set `GEMINI_MODEL` to another model and re-run the live check in [TESTING](TESTING.md).

## B7 · Release rehearsal (CP-23)

- **State.** The agent-runnable gates are done and recorded in [RELEASE](RELEASE.md): clean-clone rehearsal 10 of 10, accessibility scan, secret and bundle scan, restore check, outage and exposure drill, demo reproduction. CP-23 is VERIFIED for those ([D29](DECISIONS.md)).
- **Still owner-side.** B1 and B2 results, HTTPS and more than one instance on a deployed host (repeat the drill and scan against that build), a screen reader pass, a provider terms and attribution review (L1 in RELEASE), and the decision to deploy, push or publish. Each item is listed as NOT RUN with its FT and US IDs in RELEASE.

## Already unblocked and in the agent's queue

Nothing feature-level is left for the agent that does not need an owner decision or action. CP-22a and CP-22b are done. What remains for the agent is housekeeping: write the limitations and rollback procedure for CP-23 early so B7 is shorter, and keep the docs current.

## Standing limits to remember

- No mainnet execution or funding is required. Mainnet is research-only.
- Alerts are checked only by a running worker or an open signed-in page. A wallet that loses its key loses its stored alerts by design.
- Provider rate limits (CoinGecko plan) apply to every live read. Tests never fall back to the network silently.

# Fathom · Progress ledger

## Baseline · 16 December 2026

Unborn Git branch. Existing untracked FATHOM_IMPLEMENTATION_PLAN.md preserved. Planning only. Added AGENTS.md, the seven living documents under docs, .gitignore and private blank .env.local. No dependencies installed, provider probes made, tests executed against an app or orders placed.

[Checkpoint details](LOI.md) · [Requirements](SPECS.md) · [User stories](USER_STORIES.md) · [Test gates](TESTING.md)

| CP | Scope | Status | Proof |
|---|---|---|---|
| 00 | Host and pins | VERIFIED | Host inventory + credential name check |
| 01 | Workspace bootstrap | VERIFIED | Install, unit, lint, typecheck, build, e2e |
| 02 | Identity and units | IN_PROGRESS | FT-02, US-02. Offline contracts, ambiguity, units and observation tests pending. |
| 03 | Market reader | NOT_STARTED | NOT RUN |
| 04 | Discovery and chart | NOT_STARTED | NOT RUN |
| 05 | Tracker and reference | NOT_STARTED | NOT RUN |
| 06 | Market comparison | NOT_STARTED | NOT RUN |
| 07 | Wallet balances | NOT_STARTED | NOT RUN |
| 08 | Ledger | NOT_STARTED | NOT RUN |
| 09 | Portfolio | NOT_STARTED | NOT RUN |
| 10 | Risk and scenarios | NOT_STARTED | NOT RUN |
| 11 | Paper execution | NOT_STARTED | NOT RUN |
| 12 | Spot review | NOT_STARTED | NOT RUN |
| 13 | Approval and relay | NOT_STARTED | NOT RUN |
| 14 | Settlement | NOT_STARTED | NOT RUN |
| 15 | Tracker execution | NOT_STARTED | NOT RUN |
| 16 | Perp research | NOT_STARTED | NOT RUN |
| 17 | Margin and exit rehearsal | NOT_STARTED | NOT RUN |
| 18 | Live perps | NOT_STARTED | NOT RUN |
| 19 | Fund overlap | NOT_STARTED | NOT RUN |
| 20 | Basket execution | NOT_STARTED | NOT RUN |
| 21 | Alerts | NOT_STARTED | NOT RUN |
| 22 | Reports and assistant | NOT_STARTED | NOT RUN |
| 23 | Release rehearsal | NOT_STARTED | NOT RUN |

Next action: CP-02 instrument identity and units. At CP-04, replace landing fixtures listed in `apps/web/lib/fixtures/landing.ts` (`LANDING_DATA_HANDOFF`).

## 16 December 2026 · CP-01 workspace and landing

Status: VERIFIED. Baseline: working tree on `main` with pnpm lockfile.

- FT / US: 01, 17 / 01, 13
- Intended: pnpm workspace, `@fathom/web` shell, depth-clarity marketing landing with DepthField WebGL, continuity scroll, NVIDIA honesty fixtures, Explore/Paper/Live modes, capability doors
- Negative: reduced-motion still frame; honesty premium hidden without reference; no wallet on Explore paths; no live quote claims
- Changed: `apps/web/**`, root `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.env.example`, scripts, living docs
- Commands (exit 0): `pnpm install --strict-peer-dependencies`; `pnpm test:unit` (2 passed); `pnpm typecheck`; `pnpm lint`; `pnpm build`; `pnpm test:e2e` (8 passed, chromium + mobile)
- Browser: brand-first hero “Fathom”; fixture honesty; keyboard focus; reduced-motion DepthField canvas present
- Next: CP-02 identity contracts; CP-04 swaps landing fixtures to live research

## 16 December 2026 · CP-00 host and pins

Status: VERIFIED. Baseline: working tree on `main`.

- FT / US: 01 / 01
- Intended: inventory host, ignore rules, credential names only, pin Node/pnpm and offline scope
- Negative: do not print secret values; do not track `.env.local`
- Changed: `docs/TECH_STACK.md` compatibility record, `scripts/cp00-inventory.sh`, this ledger
- Commands: `bash scripts/cp00-inventory.sh` → exit 0. Node v24.23.0, pnpm 12.26.0. All eleven config names blank. `.env.local` ignored and untracked.
- Missing services: every provider and database key blank → offline fixtures only for CP-01
- Next: CP-01 workspace and marketing landing

## 16 December 2026 · Design system docs (pre-CP-00)

Status: VERIFIED for documentation only. Working tree unborn; no packages installed yet.

- FT / US: 01, 17 / 01, 13
- Decisions: D08 depth clarity design system and CP-01 marketing landing; D09 fixture-only landing claims
- Changed: `docs/DECISIONS.md`, `docs/TECH_STACK.md`, `docs/LOI.md` (CP-01), `docs/TESTING.md`, `docs/SPECS.md` (FT-17), this ledger
- Proof: documentation pass only. No install, build or browser smoke.
- Next: CP-00 host and pin inventory, then CP-01 shell and landing.

## Entry format

Append one entry per slice and turn. Update the summary row without overwriting previous evidence.

- Date, checkpoint and child ID, status, baseline revision or working tree
- FT and US IDs, intended result and negative case
- Changed files and decisions
- Exact commands, exit codes, passed/failed/skipped counts
- Browser, fixture, provider or transaction evidence and redacted artifact paths
- Missing proofs, reason, affected requirements and next action

# Fathom · Decision record

Initial design assumptions, 16 December 2026. Implementation evidence is pending. Append decisions with date, affected IDs, alternatives, choice, trade-off and verification trigger. Supersede earlier entries explicitly.

| ID | Decision and reason | Consequence and revisit point |
|---|---|---|
| D01 | One workspace with shared analytics instead of separate research and trading calculations. | Snapshot parity across screens must pass CP-10. |
| D02 | Begin with SOL/USDC and a parallel NVIDIA identity case. | Broaden the tradable universe only after per-instrument proof at CP-15. |
| D03 | Modular TypeScript app and worker with PostgreSQL. Defer independent services and Redis until justified. | Review queue lag, rate limits and measured query costs before scaling. |
| D04 | Wallet-signed managed spot orders first. Defer custodial automated spot orders. | Any custody change needs a separate product decision and lifecycle tests. |
| D05 | Separate venue state, market observations and independent reference data. | Degrade comparisons when rights or freshness fail. Revisit on provider change. |
| D06 | Use deterministic analytics and optional evidence-bound explanations. | No autonomous trading. Validate citations and refusal behavior at CP-22. |
| D07 | Keep domain and UI tests offline by default. | Independent network and settlement proof required before making live claims. |
| D08 | Own a “depth clarity” design system: dark near-black canvas, teal brand, expressive grotesk plus mono. Marketing landing ships in CP-01 with stepped parabolic DepthField WebGL. Scroll motion and stage graphs are presentation-only and must still-frame under reduced motion. | Revisit palette or motion budget if accessibility or performance fails browser smoke or FT-17. Supersedes the earlier mist/light canvas assumption. |
| D09 | Landing may show labeled fixture scenarios for continuity and the NVIDIA honesty case. It must not claim live quotes, executable prices or Live mode until later checkpoints prove those capabilities. | Replace fixture blocks with real discovery and research data at CP-04+ under the same tokens. |
| D10 | Owner permits fixtures during development. CP-04 uses one synthetic historical universe, with separate on-demand SOL aggregate. | Never splice a current quote into dated sample history. NVIDIA landing comparison stays labeled through CP-05/06. Live series and licensing remain independent release gates. |
| D11 | Use PGlite 0.6.3 for disposable PostgreSQL ledger replay with no hosted database. | Verifies transaction rollback and restart locally. Hosted database migration, production concurrency and live transaction parsing remain separate checks. |
| D12 | Supersede D11 with Docker PostgreSQL 17 and Drizzle. Use a named persistent volume and isolate integration and browser checks in fathom_test. | Validate paper action lists server-side and reject conflicting revisions. No browser balance persistence. |
| D13 | Use Google Gemini with GOOGLE_API_KEY for the planned CP-22 assistant. | Server-side only. Validate model outputs against source data and retain deterministic fallback. No model access to signing or order submission. |
| D13b | Use Jupiter V2 build for optional unsigned direct Raydium CLMM inspection, independent from managed indicative quotes. | The inspector accepts a narrow instruction layout, checks primary accounts, fetches on-chain lookup tables and simulates without signing. No signing clearance, full venue account proof or live execution claim. |
| D14 | Limit execution development to Solana devnet at the owner's request. Retain read-only mainnet research. | Matching network strings alone previously admitted mainnet. Reject before approval and attempt persistence. Only offline storage tests may use fixture intents. Revisit mainnet only after explicit scope change and separate review of routes, custody and limits. |
| D15 | Pin interim devnet spot effect as SOL→sink transfer plus memo (fathom-devnet-sol-sink-v1) because Jupiter lacks reliable devnet pools. Indicative SOL/USDC quotes stay on Jupiter. CP-13c approves and relays those same bytes on solana:devnet only. | Replace with a real devnet DEX pair when liquidity and program IDs are proven. Revisit before claiming a Jupiter fill. |

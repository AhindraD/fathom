# Fathom · User stories

Acceptance is evaluated per mode. The [checkpoint ledger](PROGRESS.md) owns status. See [specs](SPECS.md) for the underlying contracts.

| ID | As a user, I want to… | Given / when | Observable acceptance | FT |
|---|---|---|---|---|
| US-01 | Explore opportunities without connecting a wallet | From Discover, select SOL in a heatmap and change the time range | The chart, volume and table agree. A delayed feed shows its age. No wallet prompt appears. | 01,03,04 |
| US-02 | Understand what I would own | Open NVIDIA and compare its reference share, tracker and perp during a weekend | Separate units, sessions, issuer, funding and leverage appear. A missing reference hides the spread. An unsupported product has no active Buy control. | 02,04,05 |
| US-03 | Inspect holdings safely | Watch an address, connect another wallet, then disconnect | Public lookup does not authenticate. Private positions and pending previews cannot cross accounts. | 06 |
| US-04 | Distinguish investment gains from transfers | Import a wallet with a deposit, swap, fee and unknown inherited lot | The portfolio separates cash flows from gains, labels coverage, and opens the holding's research with the same period. | 07,08 |
| US-05 | Decide what to investigate next | Set a concentration threshold and preview an additional investment | See current and proposed allocation, unchanged alternative, stress loss, costs and evidence. No action executes on selection. | 09 |
| US-06 | Practice before committing funds | Enter a paper amount and replay a falling market | Simulated costs and drawdown update the virtual ledger only. Reload preserves it. An oversized order fails without a wallet request. | 10 |
| US-07 | Review a devnet test order before signing | Try a mainnet review with a matching session (blocked without a record or relay). On devnet, change the wallet, amount or expiry | A fresh review is required. Rejecting a signature leaves the order unsent. Approval matches displayed terms. | 11,12 |
| US-08 | Know whether a devnet order landed | Lose connectivity after submitting and reopen Activity | The original signature is checked. One fill and actual fees appear once. Unresolved outcomes remain visible without automatic replacement. | 12 |
| US-09 | Understand leveraged risk and exit | Compare a spot holding and perp, inspect funding, then reduce a position | Health uses the full account. Partial fills, remaining size and costs are visible. Stale input prevents fresh exposure. | 13 |
| US-10 | See hidden overlap and invest in a basket | Hold a company directly and through an ETF, then fail the second basket leg | The dated look-through reconciles weights, shows unknown coverage and preserves completed purchases. | 14 |
| US-11 | Monitor changes without notification noise | Save an alert, cross its threshold twice during cooldown, then opt out | One inbox event appears. Delivery respects consent and avoids lock-screen balances. | 15 |
| US-12 | Check why a report made a claim | Open a generated explanation and follow its sources | Every number links to a dated input. Missing evidence produces an explicit limitation. Shared reports omit private account data. | 16 |
| US-13 | Use the workspace reliably on a phone or keyboard | Navigate a narrow screen while market data is interrupted | Focus remains visible, tables convey chart information, stale prices are labeled and recovery preserves context. | 17 |

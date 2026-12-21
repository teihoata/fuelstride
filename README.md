# Fuelstride

Training and food, planned together. Fuelstride gathers your workout and recovery data from the
sources you already use (Apple Health, Health Connect, and cloud services such as Oura, WHOOP,
Polar, Withings, Garmin and Strava), and gives it to AI agents that build a training plan, a meal
plan and a grocery list for the goal you set. Groceries are modelled for New Zealand supermarkets.

- **Native apps**: SwiftUI on iOS and Jetpack Compose on Android, in a design language that
  crosses Material You with Liquid Glass (`docs/DESIGN_LANGUAGE.md`).
- **Server**: TypeScript (Hono, Postgres), with the Claude API for the coach and plan generators,
  and an MCP endpoint so your own agents can read your data with a token you control.
- **Your data, your rules**: nothing reaches a model without your consent, each source's terms are
  enforced in code, and you can export or delete everything.

## Status

In active build. `docs/PLAN.md` tracks every task; `docs/ARCHITECTURE.md` and `docs/DECISIONS.md`
explain how it fits together and why.

## Licence

MIT. See `LICENSE`.

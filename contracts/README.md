# Contract files

Everything in this folder except this README is generated from `packages/core/src/api/` by
`npm run contracts`. Do not edit the generated JSON by hand.

| File | What it is |
| --- | --- |
| `openapi.json` | OpenAPI 3.1 for every route in `docs/ARCHITECTURE.md` §4, built from the route table and Zod's JSON Schema output (`docs/DECISIONS.md` D-06). |
| `fixtures/<route-name>.request.json` | A valid request for one route, shaped `{ params?, query?, body? }` with only the parts that route accepts. |
| `fixtures/<route-name>.response.json` | A valid response body for one route. For `POST /v1/coach/threads/:id/messages` the live wire format is Server-Sent Events (`data:` frames), each carrying one `CoachStreamEvent` payload. `CoachStreamEvents` is the ordered array of those payloads used by the OpenAPI `text/event-stream` schema and the golden fixture. |
| `fixtures/index.json` | Lists every fixture with its route, method, path, kind and the name of the schema it validates against. |

The source of truth is the typed route table in `packages/core/src/api/routes.ts`, the request and
response Zod schemas beside it, and the invented examples in `packages/core/src/api/examples.ts`.
Route names are kebab-case (for example `list-workouts`). Request fixtures wrap the route's
path params, query and body in one object so a test can validate it against the generated
`<RouteName>Request` schema; response fixtures are the response body itself.

## How the apps use the fixtures

The Android and iOS model tests mirror the contract in hand-written Kotlin and Swift models
(decision D-06: no generated client code).

1. Read `fixtures/index.json`.
2. For each entry, load `fixtures/<file>` and decode it into the model for `schema`, rejecting
   unknown and missing fields. The request fixture validates the app's request encoding (path
   params, query, body) and the response fixture validates its response decoding. For the coach
   stream, each SSE `data:` frame carries one `CoachStreamEvent` payload and the OpenAPI
   `text/event-stream` schema is `CoachStreamEvents`, the ordered array of those payloads; decode
   every event in the response fixture against the discriminated union (`text_delta`,
   `tool_activity`, `proposal`, `done`, `error`).
3. Use `openapi.json` for route methods, paths, auth (`sessionAuth` bearer JWT or
   `accessTokenAuth` bearer personal access token), status codes, error codes and cursor paginated
   list envelopes `{ items, nextCursor }`.

The test suite in `packages/core/test/contracts.test.ts` validates every fixture against the schema
named in the index, checks that every route with a request or response has its fixture, and checks
that the OpenAPI document has an operation and resolvable schema references for every route.

## Changing the contract

Change the Zod schemas or route table in `packages/core/src/api/`, update the examples in
`packages/core/src/api/examples.ts`, then run:

```sh
npm run contracts
```

Commit the changed `contracts/` files with the core change and update both apps' models and model
tests in the same change. `npm run verify` runs `npm run contracts:check`, which fails when the
committed files differ from freshly generated ones. Fixtures are invented; never put real personal
or health data in them.

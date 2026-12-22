# Security policy

Fuelstride handles health and training data, so please report security problems privately
rather than opening a public issue.

## Reporting a problem

Use GitHub's private vulnerability reporting for this repository (the **Security** tab, then
**Report a vulnerability**). If private reporting is not available, contact the repository owner
directly through their GitHub profile and ask for a private channel before sharing details.

Please include:

- what is affected (the API, an app, or a package) and the version or commit;
- the steps to reproduce the problem, or a small proof of concept;
- what an attacker could do with it, and any conditions needed;
- a suggested fix if you have one.

Use invented accounts, tokens and health records in screenshots and logs. Never include real
personal data, health data, API keys or live secrets in a report.

## Scope

This policy covers the server in `apps/api`, the shared packages in `packages/`, the generated
contract in `contracts/`, and the Android and iOS apps. Configuration that deliberately weakens
security (for example enabling an operator-only provider, or running with a short-lived
development key) is not a vulnerability in itself; a way to bypass authentication, read another
person's data, change data without permission or leak a secret is.

We will review the report and reply as soon as we can. Only the latest release and the current
`main` branch receive fixes.

## Personal AI keys

A person can add their own Anthropic or Gemini API key for Fuelstride's AI features
(`GET/PUT/DELETE /v1/settings/ai`). Keys are secrets and are handled like provider tokens:

- a personal key is checked once with a small models-list request to the provider before it is
  stored; rejected keys are not stored and provider outages leave the previous state unchanged;
- it is encrypted at rest with AES-256-GCM under `TOKEN_ENCRYPTION_KEY`, with the derived key id kept
  beside the ciphertext in `personal_ai_keys` so the key can be rotated later, and one row is kept
  per person (deleted with the account);
- no route returns the key: `GET` and `PUT /v1/settings/ai` return only the last four characters as
  `keyHint`, and keys never appear in error messages, logs, fixtures or exports;
- the routes require a signed-in session and are not available to personal access tokens or `/mcp`;
- a personal key is used only for that person's AI calls, after AI consent, and never falls back
  across people. A stored key does not bypass `aiProcessing` consent.

Report a suspected leak using the private process above; do not include a real key in the report.

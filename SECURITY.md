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

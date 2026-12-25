# Security policy

Sahakari Ledger stores personal and financial information about cooperative
members. We take security problems seriously.

## Reporting a vulnerability

**Please do not open a public issue for security problems.**

Report vulnerabilities privately through
[GitHub security advisories](https://github.com/lucyfer-cmd/sahakari-ledger/security/advisories/new).

Include:

- a description of the problem and its impact,
- steps to reproduce it, and
- the version or commit you tested.

You can expect an acknowledgement within a few days. Once the problem is confirmed
we will work on a fix and credit you in the release notes unless you prefer otherwise.

## Supported versions

Only the latest version on the `main` branch receives security fixes.

## Deployment checklist

- Set a long, random `JWT_SECRET` (at least 32 characters) for every environment.
- Serve the app over HTTPS only.
- Use a dedicated PostgreSQL user with access to the Sahakari database only.
- Keep `LOGIN_RATE_LIMIT_MAX` low in production.
- Take regular database backups and test restoring them.

# Authentication-Security-Labs

A practical, intentionally vulnerable authentication-security laboratory for
bug bounty hunters and web application penetration testers. This is a
collection of realistic vulnerable applications and challenges — not a
learning-management system, not a course, and not gamified.

> **Status:** Category A (Password-Based Authentication), Category B
> (Multi-Factor Authentication), and Category C (Session Management) are
> fully implemented across all four difficulty levels each, inside three
> realistic applications, with automated regression tests — **24
> challenges total**. The project's target is 50+ challenges; Categories
> D–H (JWT, OAuth/OIDC, SAML, Password Recovery & Account Lifecycle,
> Authentication Logic) are planned but not yet built. See
> [docs/CHALLENGES.md](docs/CHALLENGES.md) for exactly what exists today.

## What's inside

| Component | What it is |
|---|---|
| `packages/dashboard` | React + TypeScript challenge directory — filter by category/difficulty, search, launch, reset, track completion |
| `packages/lab-api` | Small Express service the dashboard talks to: catalog, live status, reset proxying |
| `packages/apps/meridian-bank` | A realistic online-banking portal — carries every Category A challenge |
| `packages/apps/pulsewave-analytics` | A realistic SaaS analytics product — carries every Category B challenge |
| `packages/apps/northwind-workspace` | A realistic corporate intranet — carries every Category C challenge |
| `packages/shared` | The challenge catalog (single source of truth for every challenge's metadata) |
| `tests/regression` | Automated tests that exploit every challenge's intended vulnerability and verify success detection + reset |

## Quick start (Docker)

```bash
git clone https://github.com/bhaktabsharma/Authentication-Security-Labs.git
cd Authentication-Security-Labs
docker compose up --build
```

Then open the dashboard at **http://localhost:4002**. Everything is bound to
`127.0.0.1` by default — nothing here is reachable from your network. See
[docs/INSTALLATION.md](docs/INSTALLATION.md) for a non-Docker setup and
[docs/SECURITY.md](docs/SECURITY.md) before changing that.

## Quick start (without Docker)

```bash
npm install
npm run dev:meridian-bank        # terminal 1 — http://localhost:4001
npm run dev:northwind-workspace  # terminal 2 — http://localhost:4003
npm run dev:pulsewave-analytics  # terminal 3 — http://localhost:4004
npm run dev:lab-api              # terminal 4 — http://localhost:4000
npm run dev:dashboard            # terminal 5 — http://localhost:5173
```

## Resetting challenges

Every challenge is independently resettable from the dashboard, or in bulk:

```bash
scripts/reset-all.sh
```

## Running the regression suite

```bash
npm run test:regression
```

This spins up each vulnerable app in turn, exploits every implemented
challenge the intended way, confirms the server-side success condition
fires, and confirms reset restores the original state.

## Documentation

- [docs/INSTALLATION.md](docs/INSTALLATION.md) — Docker and local setup, troubleshooting install issues
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — how the pieces fit together and why
- [docs/CHALLENGES.md](docs/CHALLENGES.md) — full challenge inventory
- [docs/SECURITY.md](docs/SECURITY.md) — isolation model and what not to change
- [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)
- [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) — adding a new vulnerable app or challenge

## License

MIT — see [LICENSE](LICENSE).

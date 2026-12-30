# Installation

## Requirements

- **Docker path:** Docker Engine with the Compose plugin (`docker compose version`).
- **Local path:** Node.js **22.5 or newer** (the apps use the built-in
  `node:sqlite` module, which does not need a native build step or any
  system SQLite package), and npm 10+.

## Option A — Docker (recommended)

```bash
git clone https://github.com/bhaktabsharma/Authentication-Security-Labs.git
cd Authentication-Security-Labs
docker compose up --build
```

This builds and starts five containers on an isolated bridge network, each
publishing only to `127.0.0.1`:

| Service | URL | Purpose |
|---|---|---|
| `dashboard` | http://localhost:4002 | Challenge directory |
| `lab-api` | http://localhost:4000 | Catalog, status, reset API |
| `meridian-bank` | http://localhost:4001 | Vulnerable app — Category A (Password-Based Authentication) |
| `northwind-workspace` | http://localhost:4003 | Vulnerable app — Category C (Session Management) |
| `pulsewave-analytics` | http://localhost:4004 | Vulnerable app — Category B (Multi-Factor Authentication) |

Stop everything with `docker compose down`. Add `-v` to also drop the named
volumes (`meridian_bank_data`, `lab_api_data`) and fully reset all state,
including the reset-history audit log.

To use non-default ports, copy `.env.example` to `.env` and edit it — see the
comments in that file and [docs/SECURITY.md](SECURITY.md) before doing so.

## Option B — Local (no Docker)

```bash
npm install
```

This installs all six workspaces (`shared`, `lab-api`, `dashboard`,
`apps/meridian-bank`, `apps/northwind-workspace`, `apps/pulsewave-analytics`)
in one pass. Then, in five separate terminals:

```bash
npm run dev:meridian-bank        # http://localhost:4001
npm run dev:northwind-workspace  # http://localhost:4003
npm run dev:pulsewave-analytics  # http://localhost:4004
npm run dev:lab-api              # http://localhost:4000
npm run dev:dashboard            # http://localhost:5173 (Vite dev server)
```

The dashboard's dev server proxies nothing itself — it calls `lab-api`
directly at `http://localhost:4000` (overridable via `VITE_LAB_API_URL` in
`packages/dashboard/.env`).

## Verifying a clean install

```bash
npm run test:regression
```

If this passes, every implemented challenge (Category A in Meridian Bank,
Category B in Pulsewave Analytics, Category C in Northwind Workspace) is
reachable, exploitable the intended way, and resettable.

## Adding more vulnerable applications later

Each app under `packages/apps/` is an independent npm workspace with its own
`package.json`, `Dockerfile`, and SQLite data directory. Adding one does not
require changing any other app — only `packages/shared/catalog.json` (to
register its challenges) and `docker-compose.yml` (to add its service).

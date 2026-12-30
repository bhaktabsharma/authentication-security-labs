# Architecture

## Layout

```
packages/
  shared/            catalog.json — single source of truth for every
                      challenge's metadata (id, category, difficulty,
                      scenario, test accounts, objectives, success
                      condition, status/reset endpoints)
  lab-api/            Express service the dashboard talks to. Never touches
                      challenge logic directly — it reads the catalog and
                      proxies status/reset calls to the owning app.
  dashboard/          React + TypeScript + Vite. The only React/TS frontend
                      in this repository (see "Frontend stack" below).
  apps/
    meridian-bank/    First vulnerable application. Express + node:sqlite +
                      bcryptjs, server-rendered pages. Carries every
                      Category A (Password-Based Authentication) challenge.
    northwind-workspace/
                      Second vulnerable application — a synthetic corporate
                      intranet, same backend stack, deliberately different
                      visual language (see "Why each app looks different"
                      below). Carries every Category C (Session Management)
                      challenge.
    pulsewave-analytics/
                      Third vulnerable application — a synthetic SaaS
                      analytics product, again its own visual language.
                      Carries every Category B (Multi-Factor
                      Authentication) challenge.
tests/regression/      node:test suite — exploits every implemented
                      challenge the intended way and checks reset behavior.
```

## Why the vulnerable apps aren't React

The brief suggested React + TypeScript for the frontend generally. For the
**dashboard** — one app, built once, that needs client-side filtering and
state — that's the right tool, and it's what's used.

For **vulnerable applications themselves**, this build uses server-rendered
HTML with small vanilla-JS `fetch` calls instead. Reasons:

- Most real-world authentication bugs (the ones this lab teaches) live in
  server-rendered flows and plain REST endpoints, not client bundles — the
  realism isn't reduced by skipping a build step.
- Every additional vulnerable app is a separate Docker service. A build
  pipeline (and its own `node_modules`) per app multiplies install time and
  image size for no testing benefit.
- It keeps each challenge's entire implementation (route + vulnerable logic
  + the exact HTML it serves) in one small file, which matters for a
  project whose whole point is that every file needs to be reviewable and
  exploitable on purpose.

If you'd rather have full React apps per target, that's a reasonable
alternative — flag it and the next app can be built that way instead.

## Why each app looks different

Meridian Bank (retail banking, top nav, navy/brass, serif wordmark),
Northwind Workspace (corporate intranet, sidebar nav, slate/indigo, no
serif at all) and Pulsewave Analytics (SaaS product, top bar + tab strip,
near-white/violet, tighter grotesk) each use an unrelated visual design —
different palette, different type pairing, different layout shell — rather
than the same template reskinned. Two reasons: realism (a bank, an internal
HR tool, and a SaaS dashboard don't look alike in the real world), and so
contributors adding a fourth app have three different working examples of
*not* reusing a previous app's CSS file by default.

## Multiple apps sharing one database engine, never one database file

Each app gets its own SQLite file under its own `data/` directory and its
own Docker volume. Nothing is shared between apps except the
`catalog.json` metadata and the lab-api proxy contract — an app can be
added, rebuilt, or deleted without touching any other app's data or code.

## Challenge module contract

Every challenge in `packages/apps/*/src/challenges/*.js` exports:

```js
export default {
  id,          // matches shared/catalog.json
  router,      // express.Router(), mounted at the challenge's startPath
  status(),    // → { completed, completedAt }
  reset(),     // restores seeded state for this challenge only
  mountExtra?, // optional: registers routes OUTSIDE startPath (used by
               // challenges that model a separate internal tool)
};
```

The app's `server.js` mounts every module's router, exposes two internal
routes per challenge (`GET /internal/challenges/:id/status`,
`POST /internal/challenges/:id/reset`), and calls `mountExtra` where present.
`lab-api` never reimplements this logic — it only calls those two internal
routes, keyed off `catalog.json`.

## Isolation between challenges

All challenges in one app share a single SQLite database (`users`,
`sessions`, `challenge_state`, `reset_flows`), but each challenge:

- Uses its own session **scope** and cookie name, so logging in to solve one
  challenge never creates or clears a session for another.
- Mutates only the one "victim" account (or, for Northwind's session
  challenges, only its own `scope`'s session rows) its own scenario names.
  No two challenges in the same app write to the same user row, so
  resetting one challenge can never corrupt another's state.
- Has its own row in `challenge_state`, so completion tracking is per
  challenge, not per app.

This means challenges can be reset independently and in any order.

## Status and reset flow

```
dashboard → GET  lab-api:/api/status
                → for each challenge: GET  app:/internal/challenges/:id/status
dashboard → POST lab-api:/api/challenges/:id/reset
                → POST app:/internal/challenges/:id/reset
```

`lab-api` also keeps a small SQLite audit log (`reset_log`) of when each
challenge was last reset, purely for the dashboard's "last reset" display —
it is not involved in deciding whether a challenge is solved; that always
comes straight from the owning app.

## Networking: dev vs. Docker

The browser always reaches an app at its published `localhost` port — this
is the same in both dev and Docker, so `catalog.json`'s `devUrl`/`dockerUrl`
are deliberately identical. Server-to-server calls (`lab-api` → an app's
internal status/reset routes) differ: in Docker, `lab-api` reaches
`meridian-bank` over the compose network by service name
(`MERIDIAN_BANK_INTERNAL_URL=http://meridian-bank:4001`); outside Docker,
both processes run on the host, so the default (`http://localhost:4001`)
already works.

## Why node:sqlite and bcryptjs

Both ship as pure JavaScript / built into Node — no native compilation step,
no system SQLite package, no Python/build-essential dependency in the Docker
images. For a project whose containers should build reproducibly on any
machine, this matters more than the (small) maturity trade-off of
`node:sqlite` still being an experimental API. If that API changes in a
future Node release, only `src/db.js` in each app needs updating — it's the
only file that touches it.

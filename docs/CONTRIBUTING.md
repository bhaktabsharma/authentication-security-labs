# Contributing

## Adding a challenge to an existing app

1. Add a module at `packages/apps/<app>/src/challenges/<slug>.js` exporting
   `{ id, router, status(), reset(), mountExtra? }` (see
   `docs/ARCHITECTURE.md` for the contract).
2. Register it in that app's `src/challenges/index.js`.
3. Add its full metadata to `packages/shared/catalog.json` — every field
   listed in the Challenge Structure section of the project brief is
   required (id, category, difficulty, scenario, objectives, success
   condition, etc.).
4. Document the intended exploit in that app's `docs/SOLUTIONS.md`
   (maintainer-only — never link it from the app itself).
5. Add a regression test to `tests/regression/` that exercises the
   legitimate path, the exploit path, the success condition, and reset.
6. Update `docs/CHALLENGES.md`.

A challenge isn't done until all six of these exist. A route that "looks
vulnerable" but has no passing regression test demonstrating the exploit is
not acceptable — see the project's Final Acceptance Criteria.

## Adding a new vulnerable application

1. Create `packages/apps/<new-app>/` as its own npm workspace (own
   `package.json`, own `Dockerfile`, own `data/` directory for its SQLite
   file — never share a database file between apps).
2. Register its base URL in `packages/shared/catalog.json`'s `apps` array.
3. Add its service to `docker-compose.yml`, bound to `127.0.0.1` on a free
   port, on the `aslabs-net` network, with a `mem_limit`/`cpus` entry.
3. Follow the same per-challenge isolation rules as Meridian Bank: one
   session scope/cookie per challenge, one "victim" account mutated per
   challenge, independent reset.
4. If the app's frontend doesn't need client-side interactivity beyond
   forms and fetch calls, prefer plain server-rendered HTML over a React
   build — see `docs/ARCHITECTURE.md` for why.

## Design constraints that apply to every challenge

- No placeholder or "coming soon" challenges — every challenge listed in
  the catalog must actually be exploitable and have a passing test.
- Don't hide a vulnerability behind an artificially obscure difficulty
  bump that isn't really about the vulnerability (e.g., don't make EASY
  harder by minifying the HTML — make a genuinely harder flaw instead).
- Difficulty should come from the vulnerability's real complexity: how many
  conditions have to line up, whether it requires scripting/concurrency,
  how many components are involved — not from withholding documentation
  that a real attacker would have anyway (e.g., realistic recon artifacts
  like the `/support` page breadcrumb are fine; deliberately broken tooling
  is not).

## Code style

- Plain modern JavaScript (ESM) for backends — no build step, no
  TypeScript compile step for vulnerable apps (see `docs/ARCHITECTURE.md`).
  TypeScript is used only in `packages/dashboard`.
- No dependency that requires native compilation (this is why
  `node:sqlite` and `bcryptjs` were chosen over `better-sqlite3`/`bcrypt`).
- Keep each challenge's entire vulnerable logic in its own file. Reviewers
  and contributors should be able to read one file and know exactly what's
  wrong and why.

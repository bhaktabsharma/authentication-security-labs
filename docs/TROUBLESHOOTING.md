# Troubleshooting

### `docker compose up` fails to build with a Node version error
Make sure you're on a recent Docker Engine — the images pin `node:22-slim`,
which requires Docker to be able to pull multi-arch manifests (any Docker
release from the last few years can). If you're behind a restrictive
registry mirror, confirm it can reach `docker.io`.

### Dashboard shows "Could not reach lab-api"
- Confirm `lab-api` is actually running: `docker compose ps`, or in local
  dev mode check the `npm run dev:lab-api` terminal for a listening message.
- If you changed `LAB_API_PORT` in `.env`, you must also rebuild the
  dashboard image — `VITE_LAB_API_URL` is baked in at build time, not read
  at runtime (see `docs/ARCHITECTURE.md`).

### A challenge's status always shows "app unreachable"
`lab-api` couldn't reach that challenge's app over the internal URL. In
Docker, check `MERIDIAN_BANK_INTERNAL_URL` in `docker-compose.yml` matches
the service name. In local dev, confirm the app's own `npm run dev:*`
terminal shows it listening on the expected port.

### Regression tests hang or time out
Each test file spawns its own app on a fixed port and polls for it to come
up: Meridian Bank on `4057`, Northwind Workspace on `4058`, Pulsewave
Analytics on `4059`. If something else on your machine is already using one
of those ports, free it or edit that file's `PORT` constant. Two tests
(`SESS-C-MED-01`, and `MFA-B-EASY-02`'s and `AUTH-A-MED-01`'s full-keyspace
brute-force loops) deliberately take several seconds — that's expected, not
a hang. The full suite normally finishes in under 30 seconds.

### `node:sqlite` warnings on startup
`(node:…) ExperimentalWarning: SQLite is an experimental feature…` is
expected and harmless — it's Node telling you about an API still marked
experimental upstream, not an error in this project. See
`docs/ARCHITECTURE.md` for why it's used anyway.

### I reset a challenge but it still shows "solved"
The dashboard polls status every few seconds; give it a moment, or refresh
the page. If it's still wrong, check the specific app's logs — each
challenge's `reset()` only clears state for that one challenge, so a bug in
one `reset()` function won't affect others, but check the app's own
`/internal/challenges/<id>/status` endpoint directly to confirm what the
server actually thinks.

### I want a completely clean slate
```bash
docker compose down -v   # drops both named volumes
docker compose up --build
```

### Still stuck
Open an issue with: what you ran, what you expected, what you got (including
any container logs — `docker compose logs <service>`), and your OS/Docker
version.

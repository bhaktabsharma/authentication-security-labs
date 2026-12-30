# Security and Isolation

This repository contains **intentionally vulnerable software**. Every
vulnerability is deliberate, documented, and scoped to synthetic data. Read
this before changing anything related to networking or exposure.

## What's already in place

- **Localhost-only by default.** Every port in `docker-compose.yml` is bound
  as `127.0.0.1:<port>:<port>`, not `0.0.0.0`. Nothing here is reachable from
  your LAN or the internet unless you deliberately change that.
- **Isolated Docker network.** All services share a single bridge
  network (`aslabs-net`) created for this project; they are not attached to
  any other container or network on your machine.
- **No real identities.** Every account (`alice@meridian.lab`,
  `maria@northwind.lab`, etc.) is synthetic, seeded on startup, and scoped
  to the `.lab` fake TLD. There is no real OAuth provider, no real email
  delivery, and no production credential anywhere in this codebase.
- **Per-service resource limits.** Each container has a memory and CPU cap
  set in `docker-compose.yml` (`mem_limit`, `cpus`), so a runaway process in
  one vulnerable app can't starve the others or the host.
- **Request body limits.** Express's default JSON body-size limit (100 kB)
  applies to every endpoint; nothing here needs a larger payload.
- **Independent, scoped reset.** Every challenge resets only the one row (or
  rows) its own scenario owns — see `docs/ARCHITECTURE.md` — so there's no
  path by which solving or resetting one challenge corrupts another.

## What you should not do

- **Do not** change a `127.0.0.1:` port binding to `0.0.0.0:` (or drop the
  host part entirely) to make this reachable from another machine. These
  applications have no production-grade protections against the
  vulnerabilities they intentionally contain — that's the whole point — and
  exposing them is exposing real, working exploits.
- **Do not** point any challenge at a real external target, real OAuth/SAML
  identity provider, or real email account. Nothing in this lab is designed
  to send real network traffic outward beyond package installation during
  the Docker build.
- **Do not** reuse any seeded password, token format, or session-cookie
  scheme from this repository in a real application. They are deliberately
  weak.

## If you want to expose this to a team

If you specifically want a shared, multi-user version of this lab (e.g. for
a training session), put it behind your own reverse proxy with
authentication in front of it, on a network segment you control, and treat
every container as if it were already compromised — because by design, it's
supposed to be.

## Reporting a problem with this repository itself

If you find a vulnerability in the lab's *infrastructure* (not a challenge's
intended vulnerability, but something like a way to escape a container, or
a way for one challenge to corrupt another's data undetected), please open
an issue rather than a pull request with exploit details, so it can be
triaged first.

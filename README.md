<div align="center">

# Authentication Security Labs

**A hands-on, local-first playground for finding authentication flaws.**
Practice against three realistic web apps and 24 intentionally vulnerable challenges—from login edge cases to race conditions.

[![License: MIT](https://img.shields.io/badge/License-MIT-4fb3a9.svg)](LICENSE)
[![Challenges](https://img.shields.io/badge/challenges-24-4fb3a9.svg)](#challenge-map)
[![Difficulty](https://img.shields.io/badge/difficulty-easy%20%E2%86%92%20expert-4fb3a9.svg)](#difficulty-levels)
[![Node.js](https://img.shields.io/badge/Node.js-22.5%2B-43853d.svg)](#requirements)

<a href="https://www.buymeacoffee.com/bhaktabsharma">
  <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy me a coffee" height="48">
</a>

</div>

> **Safety first:** This project is deliberately vulnerable. Run it only on a machine and network you control. By default, every service binds to localhost; do not expose it to the internet or a shared network. See [Security & isolation](docs/SECURITY.md).

## At a glance

| | |
|---|---|
| **24 working challenges** | Eight each for password authentication, MFA, and session management |
| **Four difficulty levels** | Easy, Medium, Hard, and Expert |
| **Three target apps** | A retail bank, an analytics SaaS, and a corporate workspace |
| **Local dashboard** | Search, filter, launch, reset, and track challenge completion |
| **Resettable labs** | Reset an individual challenge or restore all challenge state |
| **Regression tested** | Automated tests verify the intended vulnerability, success signal, and reset behavior |

## Dashboard

Start the stack, then open [http://localhost:4002](http://localhost:4002). The dashboard shows app availability and solve status, and lets you search or filter by category and difficulty.

![Authentication Security Labs challenge dashboard](docs/images/dashboard.png)

## Quick start

### Docker (recommended)

Requirements: Docker Engine and the Docker Compose plugin.

```bash
git clone https://github.com/bhaktabsharma/authentication-security-labs.git
cd authentication-security-labs
docker compose up --build
```

Open the dashboard at **http://localhost:4002**. The first build may take a little while. Stop the services with `Ctrl+C`, or run `docker compose down` from another terminal.

### Local Node.js setup

Requirements: Node.js **22.5+** and npm 10+.

```bash
git clone https://github.com/bhaktabsharma/authentication-security-labs.git
cd authentication-security-labs
npm install
```

Start each service in its own terminal:

```bash
npm run dev:meridian-bank        # http://localhost:4001
npm run dev:northwind-workspace  # http://localhost:4003
npm run dev:pulsewave-analytics  # http://localhost:4004
npm run dev:lab-api              # http://localhost:4000
npm run dev:dashboard            # http://localhost:5173
```

The local dashboard uses the API at `http://localhost:4000` by default. To change ports, copy `.env.example` to `.env` and read [Security & isolation](docs/SECURITY.md) before changing any host binding.

## Using a lab

1. **Start the stack** with Docker or the local commands above. Wait for the dashboard to load all 24 challenges.
2. **Choose a challenge** from the map below or filter in the dashboard by category, difficulty, title, or ID.
3. **Open its target** with **Launch**. Each challenge page describes the scenario, starting information, and what counts as a successful solve. Use only the supplied synthetic accounts and data.
4. **Investigate and verify** the behavior with your browser’s developer tools or your preferred HTTP client. Expert challenges may require scripting and concurrent requests; those cannot be completed by clicking through the UI alone.
5. **Check the result** in the dashboard. The lab records completion when the challenge’s server-side success condition is met.
6. **Reset when needed** with a challenge’s **Reset** button. Use **Reset all challenges** in the dashboard or `scripts/reset-all.sh` for a clean run.

The challenge pages and [full challenge inventory](docs/CHALLENGES.md) document test accounts and exact success conditions. This is a practice environment, not a course platform or a production security scanner.

## Challenge map

All challenges are implemented and runnable. Paths below are relative to the relevant target app’s localhost URL. The inventory includes test accounts and detailed success conditions.

### A · Password-based authentication — Meridian Bank

Target: [http://localhost:4001](http://localhost:4001) · synthetic online banking portal

| ID | Level | Challenge | What to investigate |
|---|---|---|---|
| `AUTH-A-EASY-01` | Easy | Account Enumeration via Login Errors | Different login errors reveal which candidate accounts exist. |
| `AUTH-A-EASY-02` | Easy | No Rate Limiting on Login | Repeated login attempts are not throttled or locked out. |
| `AUTH-A-MED-01` | Medium | Predictable Password Reset Token | A short reset code can be guessed because confirmation is not rate-limited. |
| `AUTH-A-MED-02` | Medium | Inconsistent Authentication Responses | Compare login behavior to identify an account in a different state. |
| `AUTH-A-HARD-01` | Hard | Password Change Without Ownership Verification | A client-supplied user identifier is trusted instead of session ownership. |
| `AUTH-A-HARD-02` | Hard | Multi-Step Reset Flow — Step Skipping | The final recovery step does not enforce prior OTP verification. |
| `AUTH-A-EXPERT-01` | Expert | Reset Token Reuse via Race Condition | Concurrent reset confirmations can race token invalidation. |
| `AUTH-A-EXPERT-02` | Expert | Unauthenticated Internal Support Tool | A client-controlled header is used as the “internal” trust check. |

### B · Multi-factor authentication — Pulsewave Analytics

Target: [http://localhost:4004](http://localhost:4004) · synthetic analytics SaaS

| ID | Level | Challenge | What to investigate |
|---|---|---|---|
| `MFA-B-EASY-01` | Easy | Session Usable Before MFA Verification | A protected endpoint may accept a session before MFA is complete. |
| `MFA-B-EASY-02` | Easy | No Rate Limiting on MFA Code Verification | Repeated attempts can guess a four-digit MFA code. |
| `MFA-B-MED-01` | Medium | Recovery Code Reusable After Use | A recovery code may authenticate more than once. |
| `MFA-B-MED-02` | Medium | Recovery Codes Regenerable Without Reauthentication | New standalone login credentials may be issued without reauthentication. |
| `MFA-B-HARD-01` | Hard | Insecure Fallback Bypasses Both Factors | The authenticator fallback may skip both password and MFA checks. |
| `MFA-B-HARD-02` | Hard | Trusted-Device MFA Skip via a Guessable Value | A guessable trusted-device value may suppress MFA. |
| `MFA-B-EXPERT-01` | Expert | MFA Code Replay via a Verify/Consume Race | Concurrent verification requests may both consume the same code. |
| `MFA-B-EXPERT-02` | Expert | Recovery-Code Regeneration IDOR | A recovery-code endpoint may accept another account’s identifier. |

### C · Session management — Northwind Workspace

Target: [http://localhost:4003](http://localhost:4003) · synthetic corporate intranet

| ID | Level | Challenge | What to investigate |
|---|---|---|---|
| `SESS-C-EASY-01` | Easy | Session Fixation | A client-chosen session token may survive authentication. |
| `SESS-C-EASY-02` | Easy | Logout Doesn't Invalidate the Session | A captured token may remain valid after logout. |
| `SESS-C-MED-01` | Medium | Session Expiration Not Enforced | A session may work after its documented lifetime. |
| `SESS-C-MED-02` | Medium | “Sign Out Other Devices” Doesn't Invalidate Anything | A second session may survive the sign-out-others action. |
| `SESS-C-HARD-01` | Hard | Stale Role Cached in the Session | An existing session may retain a role that has since changed. |
| `SESS-C-HARD-02` | Hard | Logout Invalidates Only One of Two Session Tokens | One token scheme may remain usable after logout. |
| `SESS-C-EXPERT-01` | Expert | Session Resurrected via a Renew/Logout Race | Concurrent renewal and logout operations may restore a session. |
| `SESS-C-EXPERT-02` | Expert | Concurrent-Session Quota Bypass via Race Condition | Concurrent logins may exceed the intended session limit. |

**Planned, not yet implemented:** JWT, OAuth/OIDC, SAML, broader account lifecycle, and authentication-logic categories are not part of the current 24 challenges and do not appear in the dashboard.

### Difficulty levels

| Level | Typical work |
|---|---|
| **Easy** | Identify one direct weakness in a single control or response. |
| **Medium** | Compare responses or follow a short flow to confirm the weakness. |
| **Hard** | Understand how multiple steps or controls interact. |
| **Expert** | Use scripting, concurrency, or combined recon and exploitation. |

Difficulty reflects the complexity of the behavior—not hidden documentation.

## What’s in the repository

| Path | Purpose |
|---|---|
| `packages/dashboard/` | React + TypeScript challenge directory |
| `packages/lab-api/` | Catalog, status, and reset API used by the dashboard |
| `packages/apps/meridian-bank/` | Password-authentication challenge app |
| `packages/apps/pulsewave-analytics/` | MFA challenge app |
| `packages/apps/northwind-workspace/` | Session-management challenge app |
| `packages/shared/catalog.json` | Challenge metadata used by the API and dashboard |
| `tests/regression/` | Automated end-to-end challenge and reset checks |
| `docs/` | Setup, architecture, challenge, security, troubleshooting, and contribution guides |

## Tests

Run the complete regression suite:

```bash
npm run test:regression
```

The tests exercise the intended behavior for all implemented challenges, verify completion detection, and check that reset restores the challenge state. Build the dashboard with:

```bash
npm run build:dashboard
```

## Documentation

- [Installation and setup](docs/INSTALLATION.md)
- [Challenge inventory, test accounts, and success conditions](docs/CHALLENGES.md)
- [Architecture and challenge lifecycle](docs/ARCHITECTURE.md)
- [Security and isolation model](docs/SECURITY.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Contributing a lab or challenge](docs/CONTRIBUTING.md)

## Support the project

If these labs are useful to you, you can [buy me a coffee](https://www.buymeacoffee.com/bhaktabsharma). Thanks for supporting the time that goes into building and maintaining the project.

## License

MIT — see [LICENSE](LICENSE).

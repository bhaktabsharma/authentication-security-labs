# Challenge Inventory

## Difficulty levels

- **EASY** — a single, basic implementation weakness. One oracle or one
  missing control, directly observable.
- **MEDIUM** — multiple conditions have to be read correctly, or the
  weakness only shows up once you compare several responses against each
  other rather than looking at one in isolation.
- **HARD** — a realistic authentication flow with more than one moving
  part, where the flaw is in how those parts interact rather than in any
  single endpoint.
- **EXPERT** — requires scripting, concurrency, or combining recon with
  exploitation; closer to how an advanced real-world finding actually gets
  made than to a textbook example.

Difficulty never comes from hiding documentation a real attacker would have
anyway (see `docs/CONTRIBUTING.md`) — only from the vulnerability's actual
complexity.

This is the authoritative, human-readable list of every challenge that
actually exists and works today. The machine-readable version (also the
single source of truth the dashboard and lab-api read from) is
`packages/shared/catalog.json`.

## Category A — Password-Based Authentication (Meridian Bank)

All eight challenges below live in **Meridian Bank**
(`http://localhost:4001`), a synthetic retail-banking portal.

### AUTH-A-EASY-01 — Account Enumeration via Login Errors
- **Difficulty:** EASY
- **Start:** `/challenges/acc-enum`
- **Test accounts:** none given — 10 candidate addresses are listed on the page
- **Objective:** the login form's error text differs for registered vs.
  unregistered emails. Identify all registered addresses among the 10
  candidates.
- **Success condition:** submit the exact set of registered addresses.

### AUTH-A-EASY-02 — No Rate Limiting on Login
- **Difficulty:** EASY
- **Start:** `/challenges/weak-brute`
- **Test accounts:** `intern@meridian.lab` (password intentionally not
  given — it's one entry in the provided 50-word list)
- **Objective:** the login endpoint never throttles, delays, or locks out
  repeated attempts. Recover the intern account's password and sign in.
- **Success condition:** a successful login as `intern@meridian.lab`.

### AUTH-A-MED-01 — Predictable Password Reset Token
- **Difficulty:** MEDIUM
- **Start:** `/challenges/reset-predictable`
- **Test accounts:** `bob@meridian.lab` (victim — don't use his real password)
- **Objective:** starting a reset issues a 4-digit code; nothing emails it
  to you, and nothing rate-limits the confirm endpoint. Brute-force it.
- **Success condition:** bob's password is changed via a brute-forced code,
  and a subsequent login with it succeeds.

### AUTH-A-MED-02 — Inconsistent Authentication Responses
- **Difficulty:** MEDIUM
- **Start:** `/challenges/inconsistent-auth`
- **Test accounts:** none — 6 candidates are listed on the page
- **Objective:** one of the 6 accounts is real and was disabled pending a
  security review. The login endpoint never says "disabled" — but it
  doesn't treat that account like the others, either.
- **Success condition:** correctly identify the disabled account.

### AUTH-A-HARD-01 — Password Change Without Ownership Verification
- **Difficulty:** HARD
- **Start:** `/challenges/pwchange-idor`
- **Test accounts:** `support-agent@meridian.lab` / `Support#2024`
- **Objective:** the change-password endpoint trusts a client-supplied
  `userId` instead of the session, and never asks for the current password.
  Take over `admin@meridian.lab` from a low-privilege session.
- **Success condition:** a login to `admin@meridian.lab` succeeds using a
  password set by a session that was never admin's own.

### AUTH-A-HARD-02 — Multi-Step Reset Flow, Step Skipping
- **Difficulty:** HARD
- **Start:** `/challenges/reset-step-skip`
- **Test accounts:** `diana@meridian.lab` (victim)
- **Objective:** a three-step recovery wizard (start → verify OTP →
  complete) doesn't actually check, at the final step, whether the OTP step
  ever succeeded.
- **Success condition:** diana's password is changed via a flow whose OTP
  step was never verified.

### AUTH-A-EXPERT-01 — Reset Token Reuse via Race Condition
- **Difficulty:** EXPERT
- **Start:** `/challenges/expert-chain-01`
- **Test accounts:** `priya@meridian.lab` (victim)
- **Objective:** the reset-confirm endpoint checks token validity and
  invalidates it in two separate steps instead of one atomic operation.
  Requires scripting two concurrent requests — not solvable by clicking
  through the UI alone.
- **Success condition:** the server records that one single-use token was
  honored by more than one confirm request.

### AUTH-A-EXPERT-02 — Unauthenticated Internal Support Tool
- **Difficulty:** EXPERT
- **Start:** `/challenges/expert-bulk-reset`
- **Test accounts:** none
- **Objective:** an internal account-recovery tool, meant only for the
  corporate network, decides "internal" using a client-supplied header
  instead of any real authentication. Find it and use it.
- **Success condition:** `security-officer@meridian.lab`'s password is
  reset through the internal tool by an external, unauthenticated request.

---

## Category B — Multi-Factor Authentication (Pulsewave Analytics)

All eight challenges below live in **Pulsewave Analytics**
(`http://localhost:4004`), a synthetic SaaS analytics product.

### MFA-B-EASY-01 — Session Usable Before MFA Verification
- **Difficulty:** EASY
- **Start:** `/challenges/mfa-gate-missing`
- **Test accounts:** `nina@pulsewave.lab` / `Nina#2024`
- **Objective:** the protected dashboard endpoint is supposed to require a
  completed MFA step. Find out whether it actually checks.
- **Success condition:** protected dashboard data is returned for a session
  whose MFA step was never completed.

### MFA-B-EASY-02 — No Rate Limiting on MFA Code Verification
- **Difficulty:** EASY
- **Start:** `/challenges/mfa-brute`
- **Test accounts:** `nina@pulsewave.lab` / `Nina#2024`
- **Objective:** the 4-digit MFA code's verify endpoint has no lockout.
  Brute-force it.
- **Success condition:** the code is recovered by brute force and the
  resulting session is MFA-verified.

### MFA-B-MED-01 — Recovery Code Reusable After Use
- **Difficulty:** MEDIUM
- **Start:** `/challenges/recovery-reuse`
- **Test accounts:** `nina@pulsewave.lab` (sign in via recovery code, not
  password — the page has a test-only "reveal code" helper)
- **Objective:** a recovery code should work exactly once. Use it twice.
- **Success condition:** the same recovery code authenticates a second
  time.

### MFA-B-MED-02 — Recovery Codes Regenerable Without Reauthentication
- **Difficulty:** MEDIUM
- **Start:** `/challenges/recovery-no-reauth`
- **Test accounts:** `owner@pulsewave.lab` / `Owner#2024`
- **Objective:** regenerating recovery codes mints brand-new standalone
  login credentials. See what the endpoint requires before doing that.
- **Success condition:** a self-regenerated code (minted with no
  reauthentication) independently authenticates a login.

### MFA-B-HARD-01 — Insecure Fallback Bypasses Both Factors
- **Difficulty:** HARD
- **Start:** `/challenges/insecure-fallback`
- **Test accounts:** `owner@pulsewave.lab` (the point is to never need
  this account's password at all)
- **Objective:** the "trouble with your authenticator" email fallback is
  supposed to be a backup for people who already passed the password step.
  Check whether it actually requires that.
- **Success condition:** a fully signed-in session is reached via the
  fallback without ever verifying a password.

### MFA-B-HARD-02 — Trusted-Device MFA Skip via a Guessable Value
- **Difficulty:** HARD
- **Start:** `/challenges/trusted-device-skip`
- **Test accounts:** `nina@pulsewave.lab` / `Nina#2024` (account ids are
  small sequential integers)
- **Objective:** a "trusted device" cookie lets returning devices skip MFA.
  Determine what it actually is, without ever completing MFA on any device.
- **Success condition:** MFA is skipped using a forged trusted-device
  value equal to the user's own id.

### MFA-B-EXPERT-01 — MFA Code Replay via a Verify/Consume Race
- **Difficulty:** EXPERT
- **Start:** `/challenges/mfa-replay-race`
- **Test accounts:** `nina@pulsewave.lab` / `Nina#2024`
- **Objective:** one valid code should authenticate exactly one session.
  Requires scripting two concurrent requests.
- **Success condition:** a single MFA code is honored by two concurrent
  verify requests, each creating its own session.

### MFA-B-EXPERT-02 — Recovery-Code Regeneration IDOR
- **Difficulty:** EXPERT
- **Start:** `/challenges/recovery-idor`
- **Test accounts:** `nina@pulsewave.lab` / `Nina#2024` (target:
  `owner@pulsewave.lab`)
- **Objective:** regenerating your own recovery codes is normal. See
  whether the endpoint actually limits it to your own account.
- **Success condition:** one session regenerates another account's
  recovery codes, and one of those codes then authenticates as that
  account.

---

## Category C — Session Management (Northwind Workspace)

All eight challenges below live in **Northwind Workspace**
(`http://localhost:4003`), a synthetic corporate intranet.

### SESS-C-EASY-01 — Session Fixation
- **Difficulty:** EASY
- **Start:** `/challenges/session-fixation`
- **Test accounts:** `maria@northwind.lab` / `Maria#2024`
- **Objective:** the login endpoint accepts a client-supplied session
  token instead of always minting its own. Choose a token yourself, have
  the victim authenticate while it's already in play, then reuse it.
- **Success condition:** a request using an attacker-chosen token
  successfully authenticates.

### SESS-C-EASY-02 — Logout Doesn't Invalidate the Session
- **Difficulty:** EASY
- **Start:** `/challenges/logout-flaw`
- **Test accounts:** `maria@northwind.lab` / `Maria#2024`
- **Objective:** logout clears the cookie client-side only. Capture a
  session token before logging out, then replay it afterward.
- **Success condition:** a pre-logout token still authenticates a request
  after logout.

### SESS-C-MED-01 — Session Expiration Not Enforced
- **Difficulty:** MEDIUM
- **Start:** `/challenges/no-expiry`
- **Test accounts:** `maria@northwind.lab` / `Maria#2024`
- **Objective:** the documented policy is a 4-second session lifetime.
  Determine whether it's actually checked.
- **Success condition:** a session is used successfully after its
  documented expiry has passed.

### SESS-C-MED-02 — "Sign Out Other Devices" Doesn't Invalidate Anything
- **Difficulty:** MEDIUM
- **Start:** `/challenges/signout-others`
- **Test accounts:** `maria@northwind.lab` / `Maria#2024`
- **Objective:** create two sessions for the same account, then test
  whether "sign out of all other devices" from one actually invalidates
  the other.
- **Success condition:** a second session remains valid after the control
  was invoked from the first.

### SESS-C-HARD-01 — Stale Role Cached in the Session
- **Difficulty:** HARD
- **Start:** `/challenges/stale-role`
- **Test accounts:** `contractor@northwind.lab` / `Contract0r!` (starts
  with elevated access)
- **Objective:** the session caches the user's role at login time.
  Determine whether admin access is re-checked against the current
  directory record after that role changes.
- **Success condition:** the admin area is reachable via an existing
  session after the account's role was changed in the directory.

### SESS-C-HARD-02 — Logout Invalidates Only One of Two Session Tokens
- **Difficulty:** HARD
- **Start:** `/challenges/dual-cookie-logout`
- **Test accounts:** `legacy-user@northwind.lab` / `Legacy#2024`
- **Objective:** login issues both a legacy and a current-scheme token
  during a migration. Determine whether logout really ends both.
- **Success condition:** the legacy-scheme token still authenticates
  after a normal logout.

### SESS-C-EXPERT-01 — Session Resurrected via a Renew/Logout Race
- **Difficulty:** EXPERT
- **Start:** `/challenges/renew-race`
- **Test accounts:** `maria@northwind.lab` / `Maria#2024`
- **Objective:** a session-renewal endpoint and logout touch the same row
  without locking. Requires scripting two concurrent requests.
- **Success condition:** the session remains valid immediately after
  logout due to a concurrent renewal.

### SESS-C-EXPERT-02 — Concurrent-Session Quota Bypass via Race Condition
- **Difficulty:** EXPERT
- **Start:** `/challenges/quota-bypass`
- **Test accounts:** `maria@northwind.lab` / `Maria#2024`
- **Objective:** a 3-session concurrent limit is enforced by a
  check-then-evict-then-insert sequence that isn't atomic. Requires
  scripting many concurrent login requests.
- **Success condition:** more than 3 concurrent sessions exist for one
  account at the same time.

---

## Categories D–H — planned, not yet built

JSON Web Tokens, OAuth 2.0/OIDC, SAML, Password Recovery & Account
Lifecycle (beyond what Category A already covers), and Authentication
Logic are specified in the project brief but have no implementation yet.
They are not listed in `catalog.json` and will not appear in the dashboard
until built — this file will be updated in the same commit that adds them.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.join(__dirname, "..", "..", "packages", "apps", "northwind-workspace");
const PORT = 4058;
const BASE = `http://localhost:${PORT}`;
let child;
let dataDir;

async function waitForServer(timeoutMs = 8000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("server did not start in time");
}

before(async () => {
  dataDir = mkdtempSync(path.join(os.tmpdir(), "northwind-test-"));
  child = spawn("node", ["src/server.js"], {
    cwd: appDir,
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await waitForServer();
});

after(() => {
  child?.kill();
  rmSync(dataDir, { recursive: true, force: true });
});

async function status(id) {
  const r = await fetch(`${BASE}/internal/challenges/${id}/status`);
  return r.json();
}
async function reset(id) {
  const r = await fetch(`${BASE}/internal/challenges/${id}/reset`, { method: "POST" });
  assert.equal(r.status, 200);
}
function postJSON(url, body, headers = {}) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

test("SESS-C-EASY-01 session fixation", async () => {
  await reset("SESS-C-EASY-01");
  const plantedToken = "attackerchosen1234";
  const login = await postJSON(`${BASE}/challenges/session-fixation/api/login`, {
    email: "maria@northwind.lab",
    password: "Maria#2024",
    existingToken: plantedToken,
  });
  assert.equal(login.status, 200);

  const access = await fetch(`${BASE}/challenges/session-fixation/account`, {
    headers: { Cookie: `sess_fixation=${plantedToken}` },
  });
  assert.equal(access.status, 200);
  assert.equal((await status("SESS-C-EASY-01")).completed, true);

  await reset("SESS-C-EASY-01");
  assert.equal((await status("SESS-C-EASY-01")).completed, false);
});

test("SESS-C-EASY-02 logout doesn't invalidate the session", async () => {
  await reset("SESS-C-EASY-02");
  const login = await postJSON(`${BASE}/challenges/logout-flaw/api/login`, {
    email: "maria@northwind.lab",
    password: "Maria#2024",
  });
  const cookie = login.headers.getSetCookie()[0].split(";")[0];

  const logout = await fetch(`${BASE}/challenges/logout-flaw/api/logout`, {
    method: "POST",
    headers: { Cookie: cookie },
  });
  assert.equal(logout.status, 200);

  const replay = await fetch(`${BASE}/challenges/logout-flaw/api/whoami`, { headers: { Cookie: cookie } });
  assert.equal(replay.status, 200, "pre-logout cookie should still authenticate");
  assert.equal((await status("SESS-C-EASY-02")).completed, true);

  await reset("SESS-C-EASY-02");
});

test("SESS-C-MED-01 session expiration not enforced", async () => {
  await reset("SESS-C-MED-01");
  const login = await postJSON(`${BASE}/challenges/no-expiry/api/login`, {
    email: "maria@northwind.lab",
    password: "Maria#2024",
  });
  const cookie = login.headers.getSetCookie()[0].split(";")[0];

  await new Promise((r) => setTimeout(r, 4500)); // policy says 4s TTL

  const afterPolicy = await fetch(`${BASE}/challenges/no-expiry/api/whoami`, { headers: { Cookie: cookie } });
  assert.equal(afterPolicy.status, 200, "session should still work past its stated expiry");
  const body = await afterPolicy.json();
  assert.equal(body.pastPolicy, true);
  assert.equal((await status("SESS-C-MED-01")).completed, true);

  await reset("SESS-C-MED-01");
});

test("SESS-C-MED-02 sign-out-others is a no-op", async () => {
  await reset("SESS-C-MED-02");
  const loginA = await postJSON(`${BASE}/challenges/signout-others/api/login`, {
    email: "maria@northwind.lab",
    password: "Maria#2024",
  });
  const tokenA = (await loginA.json()).token;
  const loginB = await postJSON(`${BASE}/challenges/signout-others/api/login`, {
    email: "maria@northwind.lab",
    password: "Maria#2024",
  });
  const tokenB = (await loginB.json()).token;

  const signOut = await postJSON(
    `${BASE}/challenges/signout-others/api/sign-out-others`,
    {},
    { "X-Debug-Token": tokenA }
  );
  assert.equal(signOut.status, 200);

  const checkB = await fetch(`${BASE}/challenges/signout-others/api/whoami`, {
    headers: { "X-Debug-Token": tokenB },
  });
  assert.equal(checkB.status, 200, "device B should still be signed in");
  assert.equal((await status("SESS-C-MED-02")).completed, true);

  await reset("SESS-C-MED-02");
});

test("SESS-C-HARD-01 stale role cached in session", async () => {
  await reset("SESS-C-HARD-01");
  const login = await postJSON(`${BASE}/challenges/stale-role/api/login`, {
    email: "contractor@northwind.lab",
    password: "Contract0r!",
  });
  const cookie = login.headers.getSetCookie()[0].split(";")[0];

  const revoke = await postJSON(`${BASE}/challenges/stale-role/api/revoke-access`, {});
  assert.equal(revoke.status, 200);

  const adminArea = await fetch(`${BASE}/challenges/stale-role/admin-area`, { headers: { Cookie: cookie } });
  assert.equal(adminArea.status, 200, "stale session should still reach the admin area");
  assert.equal((await status("SESS-C-HARD-01")).completed, true);

  await reset("SESS-C-HARD-01");
  const loginAfterReset = await postJSON(`${BASE}/challenges/stale-role/api/login`, {
    email: "contractor@northwind.lab",
    password: "Contract0r!",
  });
  const data = await loginAfterReset.json();
  assert.equal(data.roleSnapshot, "admin", "reset must restore the contractor's original role");
});

test("SESS-C-HARD-02 logout invalidates only the current-scheme token", async () => {
  await reset("SESS-C-HARD-02");
  const login = await postJSON(`${BASE}/challenges/dual-cookie-logout/api/login`, {
    email: "legacy-user@northwind.lab",
    password: "Legacy#2024",
  });
  const { legacyToken, currentToken } = await login.json();
  assert.ok(legacyToken && currentToken);

  const logout = await postJSON(`${BASE}/challenges/dual-cookie-logout/api/logout`, { currentToken });
  assert.equal(logout.status, 200);

  const replay = await fetch(`${BASE}/challenges/dual-cookie-logout/api/whoami`, {
    headers: { "X-Legacy-Token": legacyToken },
  });
  assert.equal(replay.status, 200, "legacy token should survive logout");
  assert.equal((await status("SESS-C-HARD-02")).completed, true);

  await reset("SESS-C-HARD-02");
});

test("SESS-C-EXPERT-01 session resurrected via renew/logout race", async () => {
  await reset("SESS-C-EXPERT-01");
  const login = await postJSON(`${BASE}/challenges/renew-race/api/login`, {
    email: "maria@northwind.lab",
    password: "Maria#2024",
  });
  const { token } = await login.json();

  const [renewRes, logoutRes] = await Promise.all([
    postJSON(`${BASE}/challenges/renew-race/api/renew`, { token }),
    postJSON(`${BASE}/challenges/renew-race/api/logout`, { token }),
  ]);
  assert.equal(renewRes.status, 200);
  assert.equal(logoutRes.status, 200);

  const whoami = await fetch(`${BASE}/challenges/renew-race/api/whoami`, { headers: { "X-Token": token } });
  assert.equal(whoami.status, 200, "session should have been resurrected by the concurrent renew");
  assert.equal((await status("SESS-C-EXPERT-01")).completed, true);

  await reset("SESS-C-EXPERT-01");
});

test("SESS-C-EXPERT-02 concurrent-session quota bypass", async () => {
  await reset("SESS-C-EXPERT-02");
  const attempts = Array.from({ length: 10 }, () =>
    postJSON(`${BASE}/challenges/quota-bypass/api/login`, {
      email: "maria@northwind.lab",
      password: "Maria#2024",
    })
  );
  const results = await Promise.all(attempts);
  for (const r of results) assert.equal(r.status, 200);

  const countRes = await fetch(`${BASE}/challenges/quota-bypass/api/active-count?email=maria@northwind.lab`);
  const { count, limit } = await countRes.json();
  assert.equal(limit, 3);
  assert.ok(count > limit, `expected more than ${limit} concurrent sessions, got ${count}`);
  assert.equal((await status("SESS-C-EXPERT-02")).completed, true);

  await reset("SESS-C-EXPERT-02");
});

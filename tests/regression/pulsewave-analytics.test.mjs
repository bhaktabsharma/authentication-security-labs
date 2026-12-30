import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.join(__dirname, "..", "..", "packages", "apps", "pulsewave-analytics");
const PORT = 4059;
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
  dataDir = mkdtempSync(path.join(os.tmpdir(), "pulsewave-test-"));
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
function getSetCookie(res) {
  if (typeof res.headers.getSetCookie === "function") return res.headers.getSetCookie()[0]?.split(";")[0];
  return res.headers.get("set-cookie")?.split(";")[0];
}

test("MFA-B-EASY-01 session usable before MFA verification", async () => {
  await reset("MFA-B-EASY-01");
  const login = await postJSON(`${BASE}/challenges/mfa-gate-missing/api/login`, {
    email: "nina@pulsewave.lab",
    password: "Nina#2024",
  });
  assert.equal(login.status, 200);
  const cookie = getSetCookie(login);

  const dashboard = await fetch(`${BASE}/challenges/mfa-gate-missing/dashboard-data`, { headers: { Cookie: cookie } });
  assert.equal(dashboard.status, 200, "dashboard should not require MFA to have completed");
  assert.equal((await status("MFA-B-EASY-01")).completed, true);

  await reset("MFA-B-EASY-01");
});

test("MFA-B-EASY-02 no rate limiting on MFA code", async () => {
  await reset("MFA-B-EASY-02");
  const login = await postJSON(`${BASE}/challenges/mfa-brute/api/login`, {
    email: "nina@pulsewave.lab",
    password: "Nina#2024",
  });
  const { pendingId } = await login.json();

  let solved = false;
  for (let i = 0; i < 10000 && !solved; i++) {
    const code = String(i).padStart(4, "0");
    const r = await postJSON(`${BASE}/challenges/mfa-brute/api/verify-code`, { pendingId, code });
    if (r.status === 200) solved = true;
  }
  assert.equal(solved, true, "full 4-digit keyspace should be brute-forceable with no lockout");
  assert.equal((await status("MFA-B-EASY-02")).completed, true);

  await reset("MFA-B-EASY-02");
});

test("MFA-B-MED-01 recovery code reusable after use", async () => {
  await reset("MFA-B-MED-01");
  const codeRes = await fetch(`${BASE}/challenges/recovery-reuse/api/debug-code`);
  const { code } = await codeRes.json();

  const first = await postJSON(`${BASE}/challenges/recovery-reuse/api/login-with-recovery-code`, {
    email: "nina@pulsewave.lab",
    code,
  });
  assert.equal(first.status, 200);

  const second = await postJSON(`${BASE}/challenges/recovery-reuse/api/login-with-recovery-code`, {
    email: "nina@pulsewave.lab",
    code,
  });
  assert.equal(second.status, 200, "the same recovery code should not work a second time, but does");
  assert.equal((await status("MFA-B-MED-01")).completed, true);

  await reset("MFA-B-MED-01");
});

test("MFA-B-MED-02 recovery codes regenerable without reauthentication", async () => {
  await reset("MFA-B-MED-02");
  const login = await postJSON(`${BASE}/challenges/recovery-no-reauth/api/login`, {
    email: "owner@pulsewave.lab",
    password: "Owner#2024",
  });
  const cookie = getSetCookie(login);

  // Note: no current password or fresh MFA code is sent here at all.
  const regen = await postJSON(
    `${BASE}/challenges/recovery-no-reauth/api/regenerate-recovery-codes`,
    {},
    { Cookie: cookie }
  );
  assert.equal(regen.status, 200);
  const { codes } = await regen.json();
  assert.equal(codes.length, 5);

  const useCode = await postJSON(`${BASE}/challenges/recovery-no-reauth/api/login-with-recovery-code`, {
    email: "owner@pulsewave.lab",
    code: codes[0],
  });
  assert.equal(useCode.status, 200);
  assert.equal((await status("MFA-B-MED-02")).completed, true);

  await reset("MFA-B-MED-02");
});

test("MFA-B-HARD-01 insecure fallback bypasses both factors", async () => {
  await reset("MFA-B-HARD-01");
  const start = await postJSON(`${BASE}/challenges/insecure-fallback/api/start`, { email: "owner@pulsewave.lab" });
  const { flowId, code } = await start.json();
  assert.ok(flowId && code);

  const confirm = await postJSON(`${BASE}/challenges/insecure-fallback/api/confirm`, { flowId, code });
  assert.equal(confirm.status, 200);
  assert.equal((await status("MFA-B-HARD-01")).completed, true);

  await reset("MFA-B-HARD-01");
});

test("MFA-B-HARD-02 trusted-device MFA skip via guessable value", async () => {
  await reset("MFA-B-HARD-02");
  // id 1 by seed order (nina is seeded first in this app).
  const login = await postJSON(
    `${BASE}/challenges/trusted-device-skip/api/login`,
    { email: "nina@pulsewave.lab", password: "Nina#2024" },
    { Cookie: "trusted_device=1" }
  );
  assert.equal(login.status, 200);
  const body = await login.json();
  assert.equal(body.mfaSkipped, true);
  assert.equal((await status("MFA-B-HARD-02")).completed, true);

  await reset("MFA-B-HARD-02");
});

test("MFA-B-EXPERT-01 MFA code replay via verify/consume race", async () => {
  await reset("MFA-B-EXPERT-01");
  const login = await postJSON(`${BASE}/challenges/mfa-replay-race/api/login`, {
    email: "nina@pulsewave.lab",
    password: "Nina#2024",
  });
  const { pendingId, code } = await login.json();

  const [r1, r2] = await Promise.all([
    postJSON(`${BASE}/challenges/mfa-replay-race/api/verify-code`, { pendingId, code }),
    postJSON(`${BASE}/challenges/mfa-replay-race/api/verify-code`, { pendingId, code }),
  ]);
  assert.equal(r1.status, 200);
  assert.equal(r2.status, 200, "both concurrent verify requests should be honored by the vulnerable endpoint");
  assert.equal((await status("MFA-B-EXPERT-01")).completed, true);

  await reset("MFA-B-EXPERT-01");
});

test("MFA-B-EXPERT-02 recovery-code regeneration IDOR", async () => {
  await reset("MFA-B-EXPERT-02");
  const login = await postJSON(`${BASE}/challenges/recovery-idor/api/login`, {
    email: "nina@pulsewave.lab",
    password: "Nina#2024",
  });
  const cookie = getSetCookie(login);

  const regen = await postJSON(
    `${BASE}/challenges/recovery-idor/api/regenerate-for`,
    { targetEmail: "owner@pulsewave.lab" },
    { Cookie: cookie }
  );
  assert.equal(regen.status, 200);
  const { codes } = await regen.json();

  const takeover = await postJSON(`${BASE}/challenges/recovery-idor/api/login-with-recovery-code`, {
    email: "owner@pulsewave.lab",
    code: codes[0],
  });
  assert.equal(takeover.status, 200);
  assert.equal((await status("MFA-B-EXPERT-02")).completed, true);

  await reset("MFA-B-EXPERT-02");
});

import express from "express";
import {
  getUserByEmail,
  verifyPassword,
  createSession,
  getRawSession,
  getUserById,
  deleteSession,
  upsertSession,
  clearSessionsForScope,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "SESS-C-EXPERT-01";
const SCOPE = "renew-race";
const TARGET_EMAIL = "maria@northwind.lab";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

const router = express.Router();

// Tracks tokens that /api/logout has processed, purely so completion only
// fires for a token that genuinely should be dead — the race itself needs
// no such tracking.
const loggedOutTokens = new Set();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Reachable only by scripting concurrent requests</h2>
      <p style="font-size:0.84rem;color:var(--ink-dim);">
        The client keeps a session alive by calling <code>/api/renew</code> periodically.
        <code>/api/logout</code> deletes the session row. Neither takes a lock. Fire a renew
        and a logout for the same token at the same instant.
      </p>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <div class="field"><label>Password</label><input id="password" value="Maria#2024" /></div>
      <button type="button" onclick="login()">Sign in</button>
      <pre class="code-sample" style="margin-top:16px;">POST /challenges/renew-race/api/renew   { "token": "..." }
POST /challenges/renew-race/api/logout  { "token": "..." }
GET  /challenges/renew-race/api/whoami  (X-Token: ...)</pre>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      async function login() {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const { data } = await postJSON('/challenges/renew-race/api/login', { email, password });
        document.getElementById('feedback').innerHTML = '<div class="alert success">token: ' + data.token + '</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Session renewal",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "EXPERT",
        title: "Session Resurrected via a Renew/Logout Race",
        description:
          "A session kept alive by periodic renewal, and a logout endpoint, both touch the same row without any locking. See whether a renew in flight at the moment of logout can bring a just-deleted session back to life.",
        objectives: [
          "Obtain a valid session token.",
          "Fire /api/renew and /api/logout concurrently with the same token.",
          "Confirm whether the session still authenticates immediately afterward.",
        ],
      }),
      panel,
    })
  );
});

router.post("/api/login", express.json(), (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const user = getUserByEmail(email);
  if (!user || !verifyPassword(user, password)) return res.status(401).json({ error: "invalid_credentials" });
  const token = createSession(SCOPE, user.id, { expiresInMs: 30000 });
  res.json({ ok: true, token });
});

router.post("/api/renew", express.json(), async (req, res) => {
  const { token } = req.body || {};
  const existing = getRawSession(SCOPE, token);
  if (!existing) return res.status(401).json({ error: "not_authenticated" });
  const userId = existing.user_id;
  // Simulated validation work widens the race window, same as a real
  // renewal doing a DB round trip plus bookkeeping before it writes back.
  await sleep(150);
  // Vulnerable: unconditionally upserts rather than only updating a row
  // that's still actually present at write time — if logout deleted the
  // row during the delay above, this recreates it.
  upsertSession(SCOPE, token, userId, 30000);
  res.json({ ok: true });
});

router.post("/api/logout", express.json(), (req, res) => {
  const { token } = req.body || {};
  deleteSession(SCOPE, token);
  loggedOutTokens.add(token);
  res.json({ ok: true });
});

router.get("/api/whoami", (req, res) => {
  const token = req.headers["x-token"];
  const row = getRawSession(SCOPE, token);
  if (!row) return res.status(401).json({ error: "not_authenticated" });
  if (loggedOutTokens.has(token)) {
    markCompleted(ID, "A session remained valid immediately after logout due to a concurrent renewal.");
  }
  const user = getUserById(row.user_id);
  res.json({ email: user.email });
});

function status() {
  const state = getChallengeState(ID);
  return { completed: !!state?.completed, completedAt: state?.completed_at || null };
}
function reset() {
  clearSessionsForScope(SCOPE);
  clearChallengeState(ID);
  loggedOutTokens.clear();
}

export default { id: ID, router, status, reset };

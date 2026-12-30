import express from "express";
import {
  getUserByEmail,
  verifyPassword,
  createSession,
  getRawSession,
  getUserById,
  clearSessionsForScope,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { parseCookies, setCookie } from "../cookies.js";
import { layout, scenarioBlock, accountPanel } from "../views.js";

const ID = "SESS-C-MED-01";
const SCOPE = "no-expiry";
const COOKIE = "sess_no_expiry";
const TARGET_EMAIL = "maria@northwind.lab";
const POLICY_TTL_MS = 4000; // documented policy: sessions expire 4 seconds after login

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Sign in</h2>
      <p style="font-size:0.82rem;color:var(--ink-dim);">Policy: sessions expire <strong>4 seconds</strong> after login.</p>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <div class="field"><label>Password</label><input id="password" value="Maria#2024" /></div>
      <button type="button" onclick="login()">Sign in</button>
      <div id="feedback" style="margin-top:14px;"></div>
      <p style="font-size:0.82rem;margin-top:16px;">
        After signing in, wait at least 5 seconds, then call
        <code>GET /challenges/no-expiry/api/whoami</code> with the same cookie and see whether the
        4-second policy was actually enforced.
      </p>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      async function login() {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const { data, ok } = await postJSON('/challenges/no-expiry/api/login', { email, password });
        document.getElementById('feedback').innerHTML = (ok && data.ok)
          ? '<div class="alert success">Signed in. expiresAt: ' + data.expiresAt + '</div>'
          : '<div class="alert error">Invalid credentials.</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Sign in",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "MEDIUM",
        title: "Session Expiration Not Enforced",
        description:
          "The stated policy is a 4-second session lifetime. Determine whether the server actually checks that, or only records it.",
        objectives: [
          "Sign in and note the returned expiresAt time.",
          "Wait past that time.",
          "Confirm whether the session still authenticates requests.",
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
  const token = createSession(SCOPE, user.id, { expiresInMs: POLICY_TTL_MS });
  setCookie(res, COOKIE, token, { path: "/challenges/no-expiry" });
  const row = getRawSession(SCOPE, token);
  res.json({ ok: true, expiresAt: row.expires_at });
});

router.get("/api/whoami", (req, res) => {
  const token = parseCookies(req)[COOKIE];
  const row = getRawSession(SCOPE, token);
  if (!row) return res.status(401).json({ error: "not_authenticated" });
  // Vulnerable: expires_at is stored and even handed back to the client at
  // login, but this check never compares it against the current time.
  const user = getUserById(row.user_id);
  const pastPolicy = row.expires_at && new Date(row.expires_at).getTime() < Date.now();
  if (pastPolicy) {
    markCompleted(ID, "A session was used successfully after its documented 4-second policy window had elapsed.");
  }
  res.json({ email: user.email, role: user.role, expiresAt: row.expires_at, pastPolicy });
});

function status() {
  const state = getChallengeState(ID);
  return { completed: !!state?.completed, completedAt: state?.completed_at || null };
}
function reset() {
  clearSessionsForScope(SCOPE);
  clearChallengeState(ID);
}

export default { id: ID, router, status, reset };

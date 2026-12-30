import express from "express";
import crypto from "node:crypto";
import {
  db,
  getUserByEmail,
  verifyPassword,
  getUserById,
  clearSessionsForScope,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { parseCookies } from "../cookies.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "SESS-C-HARD-02";
const SCOPE = "dual-cookie-logout";
const TARGET_EMAIL = "legacy-user@northwind.lab";

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Sign in</h2>
      <p style="font-size:0.82rem;color:var(--ink-dim);">
        Northwind is mid-migration to a new session scheme. This login response includes
        both the legacy token and the current token for debugging purposes.
      </p>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <div class="field"><label>Password</label><input id="password" value="Legacy#2024" /></div>
      <button type="button" onclick="login()">Sign in</button>
      <pre class="code-sample" id="tokens" style="display:none;margin-top:16px;"></pre>
      <button type="button" style="margin-top:14px;" onclick="logout()">Log out (current token)</button>
      <button type="button" class="secondary" style="margin-top:10px;" onclick="replayLegacy()">Replay request using the legacy token</button>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      let legacyToken = null, currentToken = null;
      async function login() {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const { data } = await postJSON('/challenges/dual-cookie-logout/api/login', { email, password });
        legacyToken = data.legacyToken; currentToken = data.currentToken;
        document.getElementById('tokens').style.display = 'block';
        document.getElementById('tokens').textContent = JSON.stringify(data, null, 2);
      }
      async function logout() {
        const { data } = await postJSON('/challenges/dual-cookie-logout/api/logout', { currentToken });
        document.getElementById('feedback').innerHTML = '<div class="alert success">' + data.message + '</div>';
      }
      async function replayLegacy() {
        const res = await fetch('/challenges/dual-cookie-logout/api/whoami', { headers: { 'X-Legacy-Token': legacyToken } });
        document.getElementById('feedback').innerHTML = res.ok
          ? '<div class="alert error">Legacy token still authenticates after logout.</div>'
          : '<div class="alert success">Correctly rejected (' + res.status + ').</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Sign in",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "HARD",
        title: "Logout Invalidates Only One of Two Session Tokens",
        description:
          "During the session-scheme migration, login issues both a legacy token and a current token. Determine whether logout actually ends both, or just the one the UI uses.",
        objectives: [
          "Sign in and capture both tokens.",
          "Log out using the normal flow.",
          "Replay a request using the legacy token.",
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
  const legacyToken = crypto.randomBytes(16).toString("hex");
  const currentToken = crypto.randomBytes(16).toString("hex");
  db.prepare("INSERT INTO sessions (token, scope, user_id, kind) VALUES (?, ?, ?, 'legacy')").run(legacyToken, SCOPE, user.id);
  db.prepare("INSERT INTO sessions (token, scope, user_id, kind) VALUES (?, ?, ?, 'current')").run(currentToken, SCOPE, user.id);
  res.json({ ok: true, legacyToken, currentToken });
});

router.post("/api/logout", express.json(), (req, res) => {
  const { currentToken } = req.body || {};
  // Vulnerable: only deletes the "current" scheme's row. The "legacy" row
  // for the same login is left untouched.
  db.prepare("DELETE FROM sessions WHERE scope = ? AND token = ? AND kind = 'current'").run(SCOPE, currentToken);
  res.json({ ok: true, message: "You've been logged out." });
});

router.get("/api/whoami", (req, res) => {
  const token = req.headers["x-legacy-token"] || parseCookies(req)["sess_legacy"];
  const row = db.prepare("SELECT * FROM sessions WHERE scope = ? AND token = ?").get(SCOPE, token);
  if (!row) return res.status(401).json({ error: "not_authenticated" });
  const user = getUserById(row.user_id);
  if (row.kind === "legacy") {
    markCompleted(ID, "Legacy-scheme token still authenticated after a normal logout.");
  }
  res.json({ email: user.email });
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

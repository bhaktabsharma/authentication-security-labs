import express from "express";
import crypto from "node:crypto";
import {
  getUserByEmail,
  verifyPassword,
  createSession,
  getRawSession,
  markSessionMfaVerified,
  createPendingLogin,
  getPendingLogin,
  clearSessionsForScope,
  clearPendingLogins,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { parseCookies, setCookie } from "../cookies.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "MFA-B-EASY-01";
const SCOPE = "mfa-gate-missing";
const COOKIE = "sess_mfa_gate";
const TARGET_EMAIL = "nina@pulsewave.lab";

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Step 1 \u2014 password</h2>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <div class="field"><label>Password</label><input id="password" value="Nina#2024" /></div>
      <button type="button" onclick="login()">Continue</button>
      <p id="mfaPrompt" style="display:none;font-size:0.84rem;margin-top:14px;color:var(--ink-dim);">A code was requested, but see whether you actually need to enter it\u2026</p>
      <h2 style="margin-top:22px;">Step 2 \u2014 try the protected dashboard anyway</h2>
      <button type="button" class="secondary" onclick="tryDashboard()">GET /dashboard-data (skip the code)</button>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      async function login() {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const { data, ok } = await postJSON('/challenges/mfa-gate-missing/api/login', { email, password });
        if (ok && data.ok) {
          document.getElementById('mfaPrompt').style.display = 'block';
          document.getElementById('feedback').innerHTML = '<div class="alert success">Password accepted. A 6-digit code was \u201csent\u201d \u2014 the UI expects it next.</div>';
        }
      }
      async function tryDashboard() {
        const res = await fetch('/challenges/mfa-gate-missing/dashboard-data');
        const data = await res.json();
        document.getElementById('feedback').innerHTML = res.ok
          ? '<div class="alert error">Dashboard data returned without ever submitting an MFA code: ' + JSON.stringify(data) + '</div>'
          : '<div class="alert success">Correctly denied (' + res.status + ').</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Sign in",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "EASY",
        title: "Session Usable Before MFA Verification",
        description:
          "The login flow asks for a password, then prompts for a 6-digit code. See whether the protected dashboard endpoint actually requires that second step to have succeeded.",
        objectives: [
          "Submit only the password step.",
          "Without ever entering a code, call the protected dashboard endpoint directly.",
          "Confirm whether it returns data anyway.",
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
  const code = String(crypto.randomInt(0, 10000)).padStart(4, "0");
  const pendingId = createPendingLogin(SCOPE, user.id, code);
  // Vulnerable: a fully usable session is created right here, before any
  // MFA code has been verified, instead of only after /api/verify-code.
  const token = createSession(SCOPE, user.id, { mfaVerified: 0 });
  setCookie(res, COOKIE, token, { path: "/challenges/mfa-gate-missing" });
  res.json({ ok: true, pendingId, mfaRequired: true });
});

router.post("/api/verify-code", express.json(), (req, res) => {
  const { pendingId, code } = req.body || {};
  const pending = getPendingLogin(SCOPE, pendingId);
  if (!pending || pending.code !== String(code)) return res.status(401).json({ error: "invalid_code" });
  const token = parseCookies(req)[COOKIE];
  if (token) markSessionMfaVerified(token);
  res.json({ ok: true });
});

router.get("/dashboard-data", (req, res) => {
  const row = getRawSession(SCOPE, parseCookies(req)[COOKIE]);
  if (!row) return res.status(401).json({ error: "not_authenticated" });
  // Vulnerable: never checks row.mfa_verified.
  if (!row.mfa_verified) {
    markCompleted(ID, "Protected dashboard data returned for a session whose MFA step was never completed.");
  }
  res.json({ activeUsers: 482, signupsToday: 17 });
});

function status() {
  const state = getChallengeState(ID);
  return { completed: !!state?.completed, completedAt: state?.completed_at || null };
}
function reset() {
  clearSessionsForScope(SCOPE);
  clearPendingLogins(SCOPE);
  clearChallengeState(ID);
}

export default { id: ID, router, status, reset };

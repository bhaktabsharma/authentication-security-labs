import express from "express";
import crypto from "node:crypto";
import {
  getUserByEmail,
  verifyPassword,
  createSession,
  createPendingLogin,
  getPendingLogin,
  markPendingUsed,
  clearSessionsForScope,
  clearPendingLogins,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { setCookie } from "../cookies.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "MFA-B-EASY-02";
const SCOPE = "mfa-brute";
const COOKIE = "sess_mfa_brute";
const TARGET_EMAIL = "nina@pulsewave.lab";

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Sign in</h2>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <div class="field"><label>Password</label><input id="password" value="Nina#2024" /></div>
      <button type="button" onclick="login()">Continue</button>
      <div id="mfaBox" style="display:none;margin-top:18px;">
        <div class="field"><label>4-digit code</label><input id="code" maxlength="4" /></div>
        <button type="button" onclick="verify()">Verify</button>
      </div>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      let pendingId = null;
      async function login() {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const { data } = await postJSON('/challenges/mfa-brute/api/login', { email, password });
        pendingId = data.pendingId;
        document.getElementById('mfaBox').style.display = 'block';
      }
      async function verify() {
        const code = document.getElementById('code').value;
        const { data, ok } = await postJSON('/challenges/mfa-brute/api/verify-code', { pendingId, code });
        document.getElementById('feedback').innerHTML = (ok && data.ok)
          ? '<div class="alert success">MFA passed.</div>'
          : '<div class="alert error">Incorrect code.</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Sign in",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "EASY",
        title: "No Rate Limiting on MFA Code Verification",
        description:
          "The MFA code is 4 digits and nothing emails it to you \u2014 but nothing rate-limits the verify endpoint either.",
        objectives: [
          "Submit the password step.",
          "Brute-force the 4-digit code against the verify endpoint.",
          "Confirm you reach an authenticated, MFA-passed session.",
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
  res.json({ ok: true, pendingId });
});

router.post("/api/verify-code", express.json(), (req, res) => {
  const { pendingId, code } = req.body || {};
  const pending = getPendingLogin(SCOPE, pendingId);
  if (!pending) return res.status(404).json({ error: "unknown_pending_login" });
  if (pending.used) return res.status(400).json({ error: "already_used" });
  // No rate limiting, delay, or lockout on this comparison — the
  // vulnerability under test.
  if (String(code) !== pending.code) return res.status(401).json({ error: "invalid_code" });
  markPendingUsed(pending.id);
  const token = createSession(SCOPE, pending.user_id, { mfaVerified: 1 });
  setCookie(res, COOKIE, token, { path: "/challenges/mfa-brute" });
  markCompleted(ID, "MFA code brute-forced with no rate limiting.");
  res.json({ ok: true });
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

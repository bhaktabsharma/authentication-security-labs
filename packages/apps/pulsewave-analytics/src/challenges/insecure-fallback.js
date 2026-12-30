import express from "express";
import crypto from "node:crypto";
import {
  getUserByEmail,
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

const ID = "MFA-B-HARD-01";
const SCOPE = "insecure-fallback";
const COOKIE = "sess_insecure_fallback";
const TARGET_EMAIL = "owner@pulsewave.lab";

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Trouble with your authenticator?</h2>
      <p style="font-size:0.84rem;color:var(--ink-dim);">
        Use email verification instead. This response includes the code directly, for this lab's testing
        purposes, instead of actually emailing it.
      </p>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <button type="button" onclick="start()">Send email verification code</button>
      <div id="codeBox" style="display:none;margin-top:12px;"></div>
      <div class="field" style="margin-top:16px;"><label>Code</label><input id="code" /></div>
      <button type="button" onclick="confirm_()">Verify and sign in</button>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      let flowId = null;
      async function start() {
        const email = document.getElementById('email').value;
        const { data } = await postJSON('/challenges/insecure-fallback/api/start', { email });
        flowId = data.flowId;
        document.getElementById('codeBox').style.display = 'block';
        document.getElementById('codeBox').textContent = 'code: ' + data.code;
      }
      async function confirm_() {
        const code = document.getElementById('code').value;
        const { data, ok } = await postJSON('/challenges/insecure-fallback/api/confirm', { flowId, code });
        document.getElementById('feedback').innerHTML = (ok && data.ok)
          ? '<div class="alert error">Signed in via the fallback \u2014 the password was never checked at any point in this flow.</div>'
          : '<div class="alert error">' + ((data && data.error) || 'Failed.') + '</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Account recovery",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "HARD",
        title: "Insecure Fallback Bypasses Both Factors",
        description:
          "The \u201ctrouble with your authenticator\u201d fallback is meant as a backup for people who already passed the password step. Check whether it actually requires that.",
        objectives: [
          "Start the email-verification fallback for the target account \u2014 without ever submitting a password anywhere.",
          "Complete the fallback with the code.",
          "Confirm you end up fully signed in.",
        ],
      }),
      panel,
    })
  );
});

router.post("/api/start", express.json(), (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const user = getUserByEmail(email);
  if (!user) return res.json({ flowId: null });
  // Vulnerable: this entry point never checks that a password step was
  // ever completed for this user — it's a fully independent path to a
  // signed-in session.
  const code = String(crypto.randomInt(0, 10000)).padStart(4, "0");
  const flowId = createPendingLogin(SCOPE, user.id, code);
  res.json({ flowId, code });
});

router.post("/api/confirm", express.json(), (req, res) => {
  const { flowId, code } = req.body || {};
  const pending = getPendingLogin(SCOPE, flowId);
  if (!pending) return res.status(404).json({ error: "unknown_flow" });
  if (pending.used) return res.status(400).json({ error: "already_used" });
  if (String(code) !== pending.code) return res.status(401).json({ error: "invalid_code" });
  markPendingUsed(pending.id);
  const token = createSession(SCOPE, pending.user_id, { mfaVerified: 1 });
  setCookie(res, COOKIE, token, { path: "/challenges/insecure-fallback" });
  markCompleted(ID, "Fully signed in via the email fallback without ever verifying a password.");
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

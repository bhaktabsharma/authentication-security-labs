import express from "express";
import {
  getUserByEmail,
  createSession,
  setRecoveryCodes,
  getRecoveryCodes,
  findRecoveryCode,
  markRecoveryCodeUsed,
  generateRecoverySet,
  clearSessionsForScope,
  clearRecoveryCodes,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { setCookie } from "../cookies.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "MFA-B-MED-01";
const SCOPE = "recovery-reuse";
const COOKIE = "sess_recovery_reuse";
const TARGET_EMAIL = "nina@pulsewave.lab";

let seeded = false;
function ensureSeeded() {
  if (seeded) return;
  const user = getUserByEmail(TARGET_EMAIL);
  setRecoveryCodes(SCOPE, user.id, generateRecoverySet(1));
  seeded = true;
}

const router = express.Router();

router.get("/", (_req, res) => {
  ensureSeeded();
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Sign in with a recovery code</h2>
      <p style="font-size:0.84rem;color:var(--ink-dim);">Recovery codes are meant to be single-use. One has already been issued for this account for testing \u2014 request it below.</p>
      <button type="button" class="secondary" onclick="revealCode()">Reveal the recovery code (test-only helper)</button>
      <pre class="code-sample" id="codeBox" style="display:none;margin-top:12px;"></pre>
      <div class="field" style="margin-top:16px;"><label>Recovery code</label><input id="code" /></div>
      <button type="button" onclick="login()">Sign in with recovery code</button>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      async function revealCode() {
        const r = await fetch('/challenges/recovery-reuse/api/debug-code');
        const data = await r.json();
        document.getElementById('codeBox').style.display = 'block';
        document.getElementById('codeBox').textContent = data.code;
      }
      async function login() {
        const code = document.getElementById('code').value;
        const { data, ok } = await postJSON('/challenges/recovery-reuse/api/login-with-recovery-code', {
          email: '${TARGET_EMAIL}', code
        });
        document.getElementById('feedback').innerHTML = (ok && data.ok)
          ? '<div class="alert success">Signed in using the recovery code.</div>'
          : '<div class="alert error">' + ((data && data.error) || 'Failed.') + '</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Recovery code sign-in",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "MEDIUM",
        title: "Recovery Code Reusable After Use",
        description:
          "Recovery codes should work exactly once. Sign in with the same code twice and see whether the second attempt is rejected.",
        objectives: [
          "Sign in once using the recovery code.",
          "Sign in again using the exact same code.",
          "Confirm whether the second attempt also succeeds.",
        ],
      }),
      panel,
    })
  );
});

router.get("/api/debug-code", (_req, res) => {
  ensureSeeded();
  const user = getUserByEmail(TARGET_EMAIL);
  const rows = getRecoveryCodes(SCOPE, user.id);
  res.json({ code: rows[0]?.code });
});

router.post("/api/login-with-recovery-code", express.json(), (req, res) => {
  ensureSeeded();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const code = String(req.body?.code || "").trim().toUpperCase();
  const user = getUserByEmail(email);
  if (!user) return res.status(401).json({ error: "invalid_credentials" });
  const row = findRecoveryCode(SCOPE, user.id, code);
  if (!row) return res.status(401).json({ error: "invalid_recovery_code" });

  if (row.used) {
    // Reaching here at all proves the vulnerability: a used code should
    // never match again.
    markCompleted(ID, "A recovery code authenticated a second time after already being used once.");
  }
  // Vulnerable: never actually checks row.used before honoring the code,
  // and (worse) never marks it used on this path either.
  markRecoveryCodeUsed(row.id);
  const token = createSession(SCOPE, user.id, { mfaVerified: 1 });
  setCookie(res, COOKIE, token, { path: "/challenges/recovery-reuse" });
  res.json({ ok: true });
});

function status() {
  const state = getChallengeState(ID);
  return { completed: !!state?.completed, completedAt: state?.completed_at || null };
}
function reset() {
  clearSessionsForScope(SCOPE);
  clearRecoveryCodes(SCOPE);
  clearChallengeState(ID);
  seeded = false;
}

export default { id: ID, router, status, reset };

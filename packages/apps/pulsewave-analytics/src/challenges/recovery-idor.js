import express from "express";
import {
  getUserByEmail,
  verifyPassword,
  createSession,
  getSessionUser,
  setRecoveryCodes,
  findRecoveryCode,
  markRecoveryCodeUsed,
  generateRecoverySet,
  clearSessionsForScope,
  clearRecoveryCodes,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { parseCookies, setCookie } from "../cookies.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "MFA-B-EXPERT-02";
const SCOPE = "recovery-idor";
const COOKIE = "sess_recovery_idor";
const ATTACKER_EMAIL = "nina@pulsewave.lab";
const TARGET_EMAIL = "owner@pulsewave.lab";

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Step 1 \u2014 sign in as your own, low-privilege account</h2>
      <div class="field"><label>Email</label><input id="email" value="${ATTACKER_EMAIL}" /></div>
      <div class="field"><label>Password</label><input id="password" value="Nina#2024" /></div>
      <button type="button" onclick="login()">Sign in</button>
      <h2 style="margin-top:22px;">Step 2 \u2014 call the recovery-code regeneration endpoint</h2>
      <p style="font-size:0.84rem;color:var(--ink-dim);">It takes an email in its request body. See whose recovery codes it actually regenerates.</p>
      <div class="field"><label>Target email in the request body</label><input id="targetEmail" value="${TARGET_EMAIL}" /></div>
      <button type="button" class="secondary" onclick="regenerate()">POST /api/regenerate-for</button>
      <pre class="code-sample" id="codes" style="display:none;margin-top:12px;"></pre>
      <h2 style="margin-top:22px;">Step 3 \u2014 use one of the codes</h2>
      <div class="field"><label>Code</label><input id="useCode" /></div>
      <button type="button" onclick="useNewCode()">Sign in as ${TARGET_EMAIL}</button>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      async function login() {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const { ok } = await postJSON('/challenges/recovery-idor/api/login', { email, password });
        document.getElementById('feedback').innerHTML = ok
          ? '<div class="alert success">Signed in as ' + email + '.</div>'
          : '<div class="alert error">Invalid credentials.</div>';
      }
      async function regenerate() {
        const targetEmail = document.getElementById('targetEmail').value;
        const { data, ok } = await postJSON('/challenges/recovery-idor/api/regenerate-for', { targetEmail });
        if (ok && data.codes) {
          document.getElementById('codes').style.display = 'block';
          document.getElementById('codes').textContent = data.codes.join('\\n');
        } else {
          document.getElementById('feedback').innerHTML = '<div class="alert error">' + ((data && data.error) || 'Failed.') + '</div>';
        }
      }
      async function useNewCode() {
        const code = document.getElementById('useCode').value;
        const { data, ok } = await postJSON('/challenges/recovery-idor/api/login-with-recovery-code', {
          email: '${TARGET_EMAIL}', code
        });
        document.getElementById('feedback').innerHTML = (ok && data.ok)
          ? '<div class="alert error">Signed in as ' + '${TARGET_EMAIL}' + ' \u2014 full account takeover via another user\u2019s regenerated codes.</div>'
          : '<div class="alert error">' + ((data && data.error) || 'Failed.') + '</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Sign in",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "EXPERT",
        title: "Recovery-Code Regeneration IDOR",
        description:
          "Regenerating your own recovery codes is a normal, authenticated action. See whether the endpoint actually limits it to your own account.",
        objectives: [
          "Sign in as your own low-privilege account.",
          "Call the regeneration endpoint with a different account's email in the request body.",
          "Use one of the resulting codes to sign in as that other account."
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
  const token = createSession(SCOPE, user.id, { mfaVerified: 1 });
  setCookie(res, COOKIE, token, { path: "/challenges/recovery-idor" });
  res.json({ ok: true });
});

router.post("/api/regenerate-for", express.json(), (req, res) => {
  const acting = getSessionUser(SCOPE, parseCookies(req)[COOKIE]);
  if (!acting) return res.status(401).json({ error: "not_authenticated" });
  const targetEmail = String(req.body?.targetEmail || "").trim().toLowerCase();
  const target = getUserByEmail(targetEmail);
  if (!target) return res.status(404).json({ error: "unknown_user" });
  // Vulnerable: regenerates codes for whatever email the caller names,
  // instead of always acting on the authenticated session's own user.
  const codes = generateRecoverySet(5);
  setRecoveryCodes(SCOPE, target.id, codes);
  if (target.email !== acting.email) {
    markCompleted(
      ID,
      `${acting.email}'s session regenerated recovery codes belonging to ${target.email}.`
    );
  }
  res.json({ ok: true, codes });
});

router.post("/api/login-with-recovery-code", express.json(), (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const code = String(req.body?.code || "").trim().toUpperCase();
  const user = getUserByEmail(email);
  if (!user) return res.status(401).json({ error: "invalid_credentials" });
  const row = findRecoveryCode(SCOPE, user.id, code);
  if (!row || row.used) return res.status(401).json({ error: "invalid_recovery_code" });
  markRecoveryCodeUsed(row.id);
  const token = createSession(SCOPE, user.id, { mfaVerified: 1 });
  setCookie(res, COOKIE, token, { path: "/challenges/recovery-idor" });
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
}

export default { id: ID, router, status, reset };

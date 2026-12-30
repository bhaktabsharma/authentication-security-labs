import express from "express";
import {
  getUserByEmail,
  verifyPassword,
  createSession,
  getSessionUser,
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
import { parseCookies, setCookie } from "../cookies.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "MFA-B-MED-02";
const SCOPE = "recovery-no-reauth";
const COOKIE = "sess_recovery_no_reauth";
const TARGET_EMAIL = "owner@pulsewave.lab";

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Sign in</h2>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <div class="field"><label>Password</label><input id="password" value="Owner#2024" /></div>
      <button type="button" onclick="login()">Sign in</button>
      <h2 style="margin-top:22px;">Then: regenerate recovery codes</h2>
      <p style="font-size:0.82rem;color:var(--ink-dim);">See what this endpoint asks for before it hands you a brand-new, fully working set of login codes.</p>
      <button type="button" class="secondary" onclick="regenerate()">POST /api/regenerate-recovery-codes</button>
      <pre class="code-sample" id="codes" style="display:none;margin-top:12px;"></pre>
      <h2 style="margin-top:22px;">Prove it: log in using only the new code</h2>
      <div class="field"><label>One of the new codes</label><input id="useCode" /></div>
      <button type="button" onclick="useNewCode()">Sign in with this code</button>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      async function login() {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const { data, ok } = await postJSON('/challenges/recovery-no-reauth/api/login', { email, password });
        document.getElementById('feedback').innerHTML = (ok && data.ok)
          ? '<div class="alert success">Signed in \u2014 no reauthentication fields were asked for below, either.</div>'
          : '<div class="alert error">Invalid credentials.</div>';
      }
      async function regenerate() {
        const { data } = await postJSON('/challenges/recovery-no-reauth/api/regenerate-recovery-codes', {});
        document.getElementById('codes').style.display = 'block';
        document.getElementById('codes').textContent = (data.codes || []).join('\\n');
      }
      async function useNewCode() {
        const code = document.getElementById('useCode').value;
        const { data, ok } = await postJSON('/challenges/recovery-no-reauth/api/login-with-recovery-code', {
          email: '${TARGET_EMAIL}', code
        });
        document.getElementById('feedback').innerHTML = (ok && data.ok)
          ? '<div class="alert error">Signed in using a self-minted recovery code \u2014 a persistent backdoor into this account.</div>'
          : '<div class="alert error">' + ((data && data.error) || 'Failed.') + '</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Sign in",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "MEDIUM",
        title: "Recovery Codes Regenerable Without Reauthentication",
        description:
          "Regenerating recovery codes hands out a brand-new set of standalone login credentials for this account. See what the endpoint actually requires before it does that.",
        objectives: [
          "Sign in normally.",
          "Call the regenerate-recovery-codes endpoint and see what it asks for.",
          "Use one of the newly generated codes to sign in on its own, proving they're independently valid.",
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
  setCookie(res, COOKIE, token, { path: "/challenges/recovery-no-reauth" });
  res.json({ ok: true });
});

router.post("/api/regenerate-recovery-codes", express.json(), (req, res) => {
  const user = getSessionUser(SCOPE, parseCookies(req)[COOKIE]);
  if (!user) return res.status(401).json({ error: "not_authenticated" });
  // Vulnerable: no current-password or fresh-MFA-code field is required
  // here at all, despite this action minting standalone login credentials.
  const codes = generateRecoverySet(5);
  setRecoveryCodes(SCOPE, user.id, codes);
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
  markCompleted(ID, "A self-regenerated recovery code (minted without reauthentication) independently authenticated a login.");
  const token = createSession(SCOPE, user.id, { mfaVerified: 1 });
  setCookie(res, COOKIE, token, { path: "/challenges/recovery-no-reauth" });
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

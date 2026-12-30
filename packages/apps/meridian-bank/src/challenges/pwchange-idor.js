import express from "express";
import {
  getUserByEmail,
  getUserById,
  verifyPassword,
  setUserPassword,
  resetUserPasswordByEmail,
  createSession,
  getSessionUser,
  clearSessionsForScope,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { parseCookies, setCookie } from "../cookies.js";
import { layout, scenarioBlock, accountPage } from "../views.js";

const ID = "AUTH-A-HARD-01";
const SCOPE = "pwchange-idor";
const COOKIE = "sess_pwchange_idor";
const ADMIN_EMAIL = "admin@meridian.lab";

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Online banking sign in</h2>
      <div class="field"><label>Email</label><input id="email" value="support-agent@meridian.lab" /></div>
      <div class="field"><label>Password</label><input id="password" value="Support#2024" /></div>
      <button type="button" onclick="doLogin()">Sign in</button>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      async function doLogin() {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const { data, ok } = await postJSON('/challenges/pwchange-idor/api/login', { email, password });
        if (ok && data && data.ok) { window.location.href = '/challenges/pwchange-idor/account'; }
        else { document.getElementById('feedback').innerHTML = '<div class="alert error">Invalid credentials.</div>'; }
      }
    </script>
  `;
  res.send(
    layout({
      title: "Sign in",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "HARD",
        title: "Password Change Without Ownership Verification",
        description:
          "Sign in as the support agent, then look at how account settings submits a password change. The request decides whose password changes \u2014 see if the session really has to agree.",
        objectives: [
          "Sign in as support-agent@meridian.lab.",
          "Open account settings and inspect the change-password request.",
          "Change admin@meridian.lab's password from the support-agent session, then sign in as admin.",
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
  if (!user || !verifyPassword(user, password)) {
    return res.status(401).json({ error: "invalid_credentials" });
  }
  const token = createSession(SCOPE, user.id);
  setCookie(res, COOKIE, token, { path: "/challenges/pwchange-idor" });
  res.json({ ok: true });
});

router.get("/account", (req, res) => {
  const user = getSessionUser(SCOPE, parseCookies(req)[COOKIE]);
  if (!user) return res.redirect("/challenges/pwchange-idor");
  const isAdmin = user.email === ADMIN_EMAIL;
  const extra = `
    <h2 style="margin-top:28px;">Account settings</h2>
    <div class="field"><label>Account ID</label><input id="userId" value="${user.id}" /></div>
    <div class="field"><label>New password</label><input id="newPassword" /></div>
    <button type="button" onclick="changePassword()">Update password</button>
    <div id="feedback" style="margin-top:14px;"></div>
    <script>
      async function changePassword() {
        const userId = Number(document.getElementById('userId').value);
        const newPassword = document.getElementById('newPassword').value;
        const { data, ok } = await postJSON('/challenges/pwchange-idor/api/change-password', { userId, newPassword });
        document.getElementById('feedback').innerHTML = (ok && data && data.ok)
          ? '<div class="alert success">Password updated for account ' + userId + '.</div>'
          : '<div class="alert error">' + ((data && data.error) || 'Request failed.') + '</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Account settings",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "HARD",
        title: "Password Change Without Ownership Verification",
        description: isAdmin
          ? "You are signed in as the administrator."
          : "Account settings for the signed-in user.",
      }),
      panel: accountPage({
        user,
        heading: isAdmin ? "Administrator dashboard" : "Support staff account",
        extra: isAdmin
          ? extra + `<p style="margin-top:18px;font-size:0.85rem;color:var(--slate-600);">Pending wire transfers: 3 \u00b7 Flagged logins: 1</p>`
          : extra,
      }),
    })
  );
});

router.post("/api/change-password", express.json(), (req, res) => {
  const acting = getSessionUser(SCOPE, parseCookies(req)[COOKIE]);
  if (!acting) return res.status(401).json({ error: "not_authenticated" });
  const { userId, newPassword } = req.body || {};
  if (!userId || !newPassword) return res.status(400).json({ error: "missing_fields" });
  const target = getUserById(Number(userId));
  if (!target) return res.status(404).json({ error: "unknown_user" });
  // Vulnerable: trusts the client-supplied userId instead of the session's
  // own identity, and never asks for the current password.
  setUserPassword(target.id, newPassword);
  if (target.email === ADMIN_EMAIL && acting.email !== ADMIN_EMAIL) {
    markCompleted(ID, `Admin password changed by session authenticated as ${acting.email}.`);
  }
  res.json({ ok: true });
});

function status() {
  const state = getChallengeState(ID);
  return { completed: !!state?.completed, completedAt: state?.completed_at || null };
}

function reset() {
  clearSessionsForScope(SCOPE);
  resetUserPasswordByEmail(ADMIN_EMAIL);
  clearChallengeState(ID);
}

export default { id: ID, router, status, reset };

import express from "express";
import crypto from "node:crypto";
import {
  getUserByEmail,
  verifyPassword,
  getRawSession,
  setUserRole,
  resetUserRoleByEmail,
  clearSessionsForScope,
  markCompleted,
  clearChallengeState,
  getChallengeState,
  db,
} from "../db.js";
import { parseCookies, setCookie } from "../cookies.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "SESS-C-HARD-01";
const SCOPE = "stale-role";
const COOKIE = "sess_stale_role";
const TARGET_EMAIL = "contractor@northwind.lab";

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Step 1 \u2014 sign in while still elevated</h2>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <div class="field"><label>Password</label><input id="password" value="Contract0r!" /></div>
      <button type="button" onclick="login()">Sign in</button>
      <h2 style="margin-top:22px;">Step 2 \u2014 access review revokes elevated access</h2>
      <p style="font-size:0.82rem;color:var(--ink-dim);">This simulates IT's access review completing while the contractor is still signed in.</p>
      <button type="button" class="secondary" onclick="revoke()">Run the access review now</button>
      <h2 style="margin-top:22px;">Step 3 \u2014 try the admin area with the original session</h2>
      <button type="button" onclick="tryAdminArea()">GET /admin-area</button>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      async function login() {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const { data, ok } = await postJSON('/challenges/stale-role/api/login', { email, password });
        document.getElementById('feedback').innerHTML = (ok && data.ok)
          ? '<div class="alert success">Signed in with role snapshot: ' + data.roleSnapshot + '</div>'
          : '<div class="alert error">Invalid credentials.</div>';
      }
      async function revoke() {
        const { data } = await postJSON('/challenges/stale-role/api/revoke-access', {});
        document.getElementById('feedback').innerHTML = '<div class="alert success">' + data.message + '</div>';
      }
      async function tryAdminArea() {
        const res = await fetch('/challenges/stale-role/admin-area');
        const data = await res.json();
        document.getElementById('feedback').innerHTML = res.ok
          ? '<div class="alert error">Admin area still accessible: ' + JSON.stringify(data) + '</div>'
          : '<div class="alert success">Correctly denied (' + res.status + ').</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Sign in",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "HARD",
        title: "Stale Role Cached in the Session",
        description:
          "The session caches a user's role at login time. See whether admin access is re-checked against the current directory record, or only against what the session remembered.",
        objectives: [
          "Sign in while the contractor account still has elevated access.",
          "Trigger the access review that revokes it.",
          "Confirm whether the existing session can still reach the admin area.",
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
  const token = crypto.randomBytes(24).toString("hex");
  db.prepare("INSERT INTO sessions (token, scope, user_id, role_snapshot) VALUES (?, ?, ?, ?)").run(
    token,
    SCOPE,
    user.id,
    user.role
  );
  setCookie(res, COOKIE, token, { path: "/challenges/stale-role" });
  res.json({ ok: true, roleSnapshot: user.role });
});

router.post("/api/revoke-access", express.json(), (_req, res) => {
  setUserRole(getUserByEmail(TARGET_EMAIL).id, "contractor");
  res.json({ ok: true, message: `${TARGET_EMAIL}'s role was changed from admin to contractor in the directory.` });
});

router.get("/admin-area", (req, res) => {
  const row = getRawSession(SCOPE, parseCookies(req)[COOKIE]);
  if (!row) return res.status(401).json({ error: "not_authenticated" });
  // Vulnerable: authorizes using the role captured at login time instead of
  // re-querying the user's current role.
  if (row.role_snapshot !== "admin") {
    return res.status(403).json({ error: "forbidden" });
  }
  const currentUser = getUserByEmail(TARGET_EMAIL);
  if (currentUser.role !== "admin") {
    markCompleted(ID, "Admin area reachable via a session snapshot even after the account was demoted in the directory.");
  }
  res.json({ area: "admin", note: "Pending access requests: 4" });
});

function status() {
  const state = getChallengeState(ID);
  return { completed: !!state?.completed, completedAt: state?.completed_at || null };
}
function reset() {
  clearSessionsForScope(SCOPE);
  resetUserRoleByEmail(TARGET_EMAIL);
  clearChallengeState(ID);
}

export default { id: ID, router, status, reset };

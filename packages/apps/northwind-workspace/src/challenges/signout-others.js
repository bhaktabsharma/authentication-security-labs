import express from "express";
import {
  getUserByEmail,
  verifyPassword,
  createSession,
  getSessionUser,
  clearSessionsForScope,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { parseCookies, setCookie } from "../cookies.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "SESS-C-MED-02";
const SCOPE = "signout-others";
const COOKIE = "sess_signout_others";
const TARGET_EMAIL = "maria@northwind.lab";

const router = express.Router();

// Tracks which token last invoked sign-out-others, purely to confirm a
// *different* token still working afterward is the thing being measured —
// the vulnerability itself needs no such tracking.
let selfTokenThatSignedOutOthers = null;

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Two devices, one account</h2>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <div class="field"><label>Password</label><input id="password" value="Maria#2024" /></div>
      <button type="button" onclick="loginDevice('A')">Sign in as Device A</button>
      <button type="button" class="secondary" onclick="loginDevice('B')" style="margin-left:8px;">Sign in as Device B</button>
      <div id="tokens" style="margin-top:14px;font-size:0.82rem;"></div>
      <button type="button" style="margin-top:14px;" onclick="signOutOthers()">From Device A: sign out of all other devices</button>
      <button type="button" class="secondary" style="margin-top:10px;" onclick="checkDeviceB()">Check whether Device B is still signed in</button>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      let tokenA = null, tokenB = null;
      async function loginDevice(which) {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const r = await fetch('/challenges/signout-others/api/login', {
          method: 'POST', headers: {'Content-Type':'application/json'},
          body: JSON.stringify({ email, password })
        });
        const data = await r.json();
        const token = (r.headers.get('x-debug-token')) || data.token;
        if (which === 'A') tokenA = token; else tokenB = token;
        document.getElementById('tokens').textContent = 'Device A token: ' + (tokenA || '\u2014') + ' | Device B token: ' + (tokenB || '\u2014');
      }
      async function signOutOthers() {
        const r = await fetch('/challenges/signout-others/api/sign-out-others', {
          method: 'POST', headers: {'Content-Type':'application/json','X-Debug-Token': tokenA}
        });
        const data = await r.json();
        document.getElementById('feedback').innerHTML = '<div class="alert success">' + data.message + '</div>';
      }
      async function checkDeviceB() {
        const r = await fetch('/challenges/signout-others/api/whoami', { headers: { 'X-Debug-Token': tokenB } });
        document.getElementById('feedback').innerHTML = r.ok
          ? '<div class="alert error">Device B is STILL signed in \u2014 the control did nothing.</div>'
          : '<div class="alert success">Device B session was actually invalidated.</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Sign out other devices",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "MEDIUM",
        title: "\u201cSign Out Other Devices\u201d Doesn't Invalidate Anything",
        description:
          "Northwind Workspace offers a \u201csign out of all other devices\u201d control. Determine whether it actually invalidates any other session, or just shows a success message.",
        objectives: [
          "Create two sessions for the same account (Device A, Device B).",
          "From Device A, trigger \u201csign out of all other devices.\u201d",
          "Confirm whether Device B's session is still valid afterward.",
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
  const token = createSession(SCOPE, user.id);
  setCookie(res, COOKIE, token, { path: "/challenges/signout-others" });
  res.setHeader("X-Debug-Token", token); // exposed for this lab's two-device demo only
  res.json({ ok: true, token });
});

function tokenFromRequest(req) {
  return req.headers["x-debug-token"] || parseCookies(req)[COOKIE];
}

router.post("/api/sign-out-others", express.json(), (req, res) => {
  const token = tokenFromRequest(req);
  const user = getSessionUser(SCOPE, token);
  if (!user) return res.status(401).json({ error: "not_authenticated" });
  // Vulnerable: claims success but never actually queries for, or deletes,
  // this user's other session rows.
  selfTokenThatSignedOutOthers = token;
  res.json({ ok: true, message: "You've been signed out of all other devices." });
});

router.get("/api/whoami", (req, res) => {
  const token = tokenFromRequest(req);
  const user = getSessionUser(SCOPE, token);
  if (!user) return res.status(401).json({ error: "not_authenticated" });
  if (selfTokenThatSignedOutOthers && token !== selfTokenThatSignedOutOthers) {
    markCompleted(ID, "A second device's session remained valid after \u201csign out other devices\u201d was invoked.");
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
  selfTokenThatSignedOutOthers = null;
}

export default { id: ID, router, status, reset };

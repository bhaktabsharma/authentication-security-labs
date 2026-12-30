import express from "express";
import crypto from "node:crypto";
import {
  getUserByEmail,
  verifyPassword,
  createSession,
  createPendingLogin,
  clearSessionsForScope,
  clearPendingLogins,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { parseCookies, setCookie } from "../cookies.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "MFA-B-HARD-02";
const SCOPE = "trusted-device-skip";
const COOKIE = "sess_trusted_device";
const TARGET_EMAIL = "nina@pulsewave.lab";

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Step 1 \u2014 forge a "trusted device" marker</h2>
      <p style="font-size:0.84rem;color:var(--ink-dim);">
        Pulsewave lets a user skip MFA on devices they've marked as trusted. Account ids are small
        sequential integers \u2014 try guessing one for the account you're attacking, without ever
        completing MFA on any device yourself.
      </p>
      <div class="field"><label>Guessed trusted-device value</label><input id="trustedValue" value="1" /></div>
      <h2 style="margin-top:22px;">Step 2 \u2014 log in with the password only</h2>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <div class="field"><label>Password</label><input id="password" value="Nina#2024" /></div>
      <button type="button" onclick="login()">Sign in</button>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      function login() {
        const trustedValue = document.getElementById('trustedValue').value;
        document.cookie = 'trusted_device=' + encodeURIComponent(trustedValue) + '; path=/challenges/trusted-device-skip';
        doLogin();
      }
      async function doLogin() {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const { data, ok } = await postJSON('/challenges/trusted-device-skip/api/login', { email, password });
        document.getElementById('feedback').innerHTML = (ok && data.ok)
          ? (data.mfaSkipped
              ? '<div class="alert error">Signed in fully \u2014 MFA was skipped via the forged trusted-device value.</div>'
              : '<div class="alert success">Signed in, but MFA was still required.</div>')
          : '<div class="alert error">Invalid credentials.</div>';
      }
    </script>
  `;
  res.send(
    layout({
      title: "Sign in",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "HARD",
        title: "Trusted-Device MFA Skip via a Guessable Value",
        description:
          "A \u201ctrusted device\u201d cookie lets returning devices skip the MFA step. It isn't a random, signed, per-device token \u2014 see what it actually is.",
        objectives: [
          "Without ever completing MFA on any device, set your own trusted-device cookie.",
          "Log in with only the password.",
          "Confirm whether MFA was skipped.",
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

  const trustedValue = parseCookies(req)["trusted_device"];
  // Vulnerable: "trusted device" is just the user's own numeric id, with no
  // random per-device secret and no server-side record of a real prior
  // enrollment to compare against.
  const mfaSkipped = trustedValue && trustedValue === String(user.id);

  if (mfaSkipped) {
    const token = createSession(SCOPE, user.id, { mfaVerified: 1 });
    setCookie(res, COOKIE, token, { path: "/challenges/trusted-device-skip" });
    markCompleted(ID, "MFA skipped using a forged trusted-device value equal to the user's own id.");
    return res.json({ ok: true, mfaSkipped: true });
  }

  const code = String(crypto.randomInt(0, 10000)).padStart(4, "0");
  createPendingLogin(SCOPE, user.id, code);
  res.json({ ok: true, mfaSkipped: false });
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

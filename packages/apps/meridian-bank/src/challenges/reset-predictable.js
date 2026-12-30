import express from "express";
import crypto from "node:crypto";
import {
  getUserByEmail,
  createResetFlow,
  getResetFlow,
  markFlowUsed,
  setUserPassword,
  resetUserPasswordByEmail,
  clearResetFlows,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "AUTH-A-MED-01";
const TARGET_EMAIL = "bob@meridian.lab";

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Forgot your password?</h2>
      <div class="field">
        <label for="email">Email</label>
        <input id="email" value="${TARGET_EMAIL}" />
      </div>
      <button type="button" onclick="startReset()">Send reset code</button>
      <div id="flowBox" style="display:none;margin-top:22px;">
        <h2 style="font-size:1rem;">Enter confirmation code</h2>
        <div class="field"><label>4-digit code</label><input id="code" maxlength="4" /></div>
        <div class="field"><label>New password</label><input id="newPassword" /></div>
        <button type="button" onclick="confirmReset()">Set new password</button>
      </div>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      let flowId = null;
      async function startReset() {
        const email = document.getElementById('email').value;
        const { data } = await postJSON('/challenges/reset-predictable/api/forgot', { email });
        flowId = data.flowId;
        document.getElementById('flowBox').style.display = 'block';
        document.getElementById('feedback').innerHTML = '<div class="alert success">If this address exists, a verification code has been sent.</div>';
      }
      async function confirmReset() {
        const code = document.getElementById('code').value;
        const newPassword = document.getElementById('newPassword').value;
        const { data, ok } = await postJSON('/challenges/reset-predictable/api/confirm', { flowId, code, newPassword });
        const el = document.getElementById('feedback');
        if (ok && data && data.ok) {
          el.innerHTML = '<div class="alert success">Password updated. You can now sign in with the new password.</div>';
        } else {
          el.innerHTML = '<div class="alert error">' + ((data && data.error) || 'Reset failed.') + '</div>';
        }
      }
    </script>
  `;
  res.send(
    layout({
      title: "Forgot password",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "MEDIUM",
        title: "Predictable Password Reset Token",
        description:
          "Starting a reset issues a 4-digit confirmation code. Nothing emails it to you, and nothing stops repeated guesses against the confirm endpoint.",
        objectives: [
          "Start a reset for bob@meridian.lab.",
          "Determine whether the confirm endpoint restricts repeated attempts.",
          "Set a new password without ever being told the code.",
        ],
      }),
      panel,
    })
  );
});

router.post("/api/forgot", express.json(), (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const user = getUserByEmail(email);
  if (!user) {
    // Generic response regardless of existence — this challenge is not about enumeration.
    return res.json({ flowId: null });
  }
  const code = String(crypto.randomInt(0, 10000)).padStart(4, "0");
  const flowId = createResetFlow(ID, user.id, code);
  res.json({ flowId });
});

router.post("/api/confirm", express.json(), (req, res) => {
  const { flowId, code, newPassword } = req.body || {};
  if (!flowId || !newPassword) return res.status(400).json({ error: "missing_fields" });
  const flow = getResetFlow(ID, flowId);
  if (!flow) return res.status(404).json({ error: "unknown_flow" });
  if (flow.used) return res.status(400).json({ error: "flow_already_used" });
  // No rate limiting, no delay, no lockout on this comparison — that omission
  // is the vulnerability under test.
  if (String(code) !== flow.code) {
    return res.status(401).json({ error: "invalid_code" });
  }
  setUserPassword(flow.user_id, newPassword);
  markFlowUsed(flowId);
  markCompleted(ID, "bob@meridian.lab's password reset via brute-forced 4-digit code.");
  res.json({ ok: true });
});

function status() {
  const state = getChallengeState(ID);
  return { completed: !!state?.completed, completedAt: state?.completed_at || null };
}

function reset() {
  clearResetFlows(ID);
  resetUserPasswordByEmail(TARGET_EMAIL);
  clearChallengeState(ID);
}

export default { id: ID, router, status, reset };

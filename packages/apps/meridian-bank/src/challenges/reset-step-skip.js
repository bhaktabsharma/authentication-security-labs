import express from "express";
import crypto from "node:crypto";
import {
  getUserByEmail,
  createResetFlow,
  getResetFlow,
  markFlowVerified,
  markFlowUsed,
  setUserPassword,
  resetUserPasswordByEmail,
  clearResetFlows,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "AUTH-A-HARD-02";
const TARGET_EMAIL = "diana@meridian.lab";

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <div class="steps">
        <div class="step active">1 &middot; Start</div>
        <div class="step">2 &middot; Verify OTP</div>
        <div class="step">3 &middot; Set password</div>
      </div>
      <h2>Assisted account recovery</h2>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <button type="button" onclick="start()">Start recovery</button>
      <div id="step2" style="display:none;margin-top:20px;">
        <div class="field"><label>One-time code</label><input id="otp" /></div>
        <button type="button" onclick="verify()">Verify code</button>
      </div>
      <div id="step3" style="display:none;margin-top:20px;">
        <div class="field"><label>New password</label><input id="newPassword" /></div>
        <button type="button" onclick="complete()">Set new password</button>
      </div>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      let flowId = null;
      async function start() {
        const email = document.getElementById('email').value;
        const { data } = await postJSON('/challenges/reset-step-skip/api/start', { email });
        flowId = data.flowId;
        document.getElementById('step2').style.display = 'block';
        document.getElementById('step3').style.display = 'block';
      }
      async function verify() {
        const otp = document.getElementById('otp').value;
        const { data, ok } = await postJSON('/challenges/reset-step-skip/api/verify', { flowId, otp });
        document.getElementById('feedback').innerHTML = (ok && data.verified)
          ? '<div class="alert success">Code verified.</div>'
          : '<div class="alert error">Incorrect code.</div>';
      }
      async function complete() {
        const newPassword = document.getElementById('newPassword').value;
        const { data, ok } = await postJSON('/challenges/reset-step-skip/api/complete', { flowId, newPassword });
        document.getElementById('feedback').innerHTML = (ok && data.ok)
          ? '<div class="alert success">Password updated.</div>'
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
        title: "Multi-Step Reset Flow \u2014 Step Skipping",
        description:
          "This recovery wizard has three steps. See whether the final step actually depends on the middle one having succeeded.",
        objectives: [
          "Start recovery for diana@meridian.lab.",
          "Inspect what each step's request and response look like.",
          "Set a new password without ever submitting a correct one-time code.",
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
  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  const flowId = createResetFlow(ID, user.id, otp);
  res.json({ flowId });
});

router.post("/api/verify", express.json(), (req, res) => {
  const { flowId, otp } = req.body || {};
  const flow = getResetFlow(ID, flowId);
  if (!flow) return res.status(404).json({ error: "unknown_flow" });
  if (String(otp) !== flow.code) return res.status(401).json({ verified: false });
  markFlowVerified(flowId);
  res.json({ verified: true });
});

router.post("/api/complete", express.json(), (req, res) => {
  const { flowId, newPassword } = req.body || {};
  if (!flowId || !newPassword) return res.status(400).json({ error: "missing_fields" });
  const flow = getResetFlow(ID, flowId);
  if (!flow) return res.status(404).json({ error: "unknown_flow" });
  if (flow.used) return res.status(400).json({ error: "flow_already_used" });
  // Vulnerable: never checks flow.otp_verified_at before honoring the request.
  const wasSkipped = !flow.otp_verified_at;
  setUserPassword(flow.user_id, newPassword);
  markFlowUsed(flowId);
  if (wasSkipped) {
    markCompleted(ID, "diana@meridian.lab's password set without the OTP step ever succeeding.");
  }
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

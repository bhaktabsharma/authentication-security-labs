import express from "express";
import crypto from "node:crypto";
import {
  getUserByEmail,
  createResetFlow,
  getResetFlow,
  markFlowUsed,
  incrementFlowConsumed,
  setUserPassword,
  resetUserPasswordByEmail,
  clearResetFlows,
  markCompleted,
  clearChallengeState,
  getChallengeState,
} from "../db.js";
import { layout, scenarioBlock } from "../views.js";

const ID = "AUTH-A-EXPERT-01";
const TARGET_EMAIL = "priya@meridian.lab";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

const router = express.Router();

router.get("/", (_req, res) => {
  const state = getChallengeState(ID);
  const panel = `
    <div class="panel">
      <h2>Reset \u2014 staging diagnostics build</h2>
      <p style="font-size:0.85rem;color:var(--slate-600);">
        This environment echoes the reset token in the API response for QA purposes.
        The form below only supports one request at a time \u2014 solving this challenge
        requires sending concurrent requests directly to the API (e.g. two parallel
        <code>curl</code> processes, or Burp's "send group in parallel").
      </p>
      <div class="field"><label>Email</label><input id="email" value="${TARGET_EMAIL}" /></div>
      <button type="button" onclick="start()">Request reset token</button>
      <pre class="code-sample" id="tokenBox" style="display:none;margin-top:16px;"></pre>
      <pre class="code-sample" style="margin-top:16px;">POST /challenges/expert-chain-01/api/confirm
{ "flowId": "...", "token": "...", "newPassword": "..." }</pre>
      <div id="feedback" style="margin-top:14px;"></div>
      ${state?.completed ? '<div class="alert success">Already solved for this environment.</div>' : ""}
    </div>
    <script>
      async function start() {
        const email = document.getElementById('email').value;
        const { data } = await postJSON('/challenges/expert-chain-01/api/forgot', { email });
        document.getElementById('tokenBox').style.display = 'block';
        document.getElementById('tokenBox').textContent = JSON.stringify(data, null, 2);
      }
    </script>
  `;
  res.send(
    layout({
      title: "Reset diagnostics",
      scenario: scenarioBlock({
        id: ID,
        difficulty: "EXPERT",
        title: "Reset Token Reuse via Race Condition",
        description:
          "A single reset token should never be honored by more than one confirm request. Check whether the token is actually invalidated before \u2014 or only after \u2014 the password change completes.",
        objectives: [
          "Obtain a reset token for priya@meridian.lab.",
          "Fire two concurrent confirm requests with the same token.",
          "Demonstrate that both were honored.",
        ],
      }),
      panel,
    })
  );
});

router.post("/api/forgot", express.json(), (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const user = getUserByEmail(email);
  if (!user) return res.json({ flowId: null });
  const token = crypto.randomBytes(4).toString("hex");
  const flowId = createResetFlow(ID, user.id, token);
  res.json({ flowId, token });
});

router.post("/api/confirm", express.json(), async (req, res) => {
  const { flowId, token, newPassword } = req.body || {};
  if (!flowId || !newPassword) return res.status(400).json({ error: "missing_fields" });
  const flow = getResetFlow(ID, flowId);
  if (!flow) return res.status(404).json({ error: "unknown_flow" });
  if (flow.used) return res.status(409).json({ error: "token_already_used" });
  if (String(token) !== flow.code) return res.status(401).json({ error: "invalid_token" });

  // Simulated work (password hashing, audit logging, etc.) widens the race
  // window — realistic, since real hashing cost does the same thing.
  await sleep(150);

  setUserPassword(flow.user_id, newPassword);
  const consumedCount = incrementFlowConsumed(flowId);
  markFlowUsed(flowId);

  if (consumedCount >= 2) {
    markCompleted(ID, "Same reset token was honored by two concurrent confirm requests.");
  }
  res.json({ ok: true, consumedCount });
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

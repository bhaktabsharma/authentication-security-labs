import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { layout } from "./views.js";
import { challengeModules, startPathFor } from "./challenges/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4001);

const app = express();

app.use("/public", express.static(path.join(__dirname, "..", "public")));

app.get("/", (_req, res) => {
  const items = challengeModules
    .map((m) => `<li><a href="${startPathFor(m.id)}">${startPathFor(m.id)}</a> \u2014 ${m.id}</li>`)
    .join("");
  res.send(
    layout({
      title: "Online banking",
      scenario: `
        <h1 style="font-family:var(--serif);font-size:1.3rem;color:var(--navy-900);">Meridian Bank</h1>
        <p style="color:var(--ink-600);font-size:0.95rem;">A synthetic retail-banking portal built for authenticated-flow security testing. Every account, balance and transaction here is fictional.</p>
      `,
      panel: `<div class="panel"><h2>Challenge entry points</h2><ul>${items}</ul></div>`,
    })
  );
});

app.get("/support", (_req, res) => {
  res.send(`<!doctype html>
<!--
  TODO(ops): decommission the legacy recovery helper before the prod cutover.
  /internal-tools/account-recovery is still reachable from outside the
  corporate network — flagged in last quarter's audit, still open.
-->
${layout({
  title: "Support",
  scenario: `<h1 style="font-family:var(--serif);font-size:1.3rem;color:var(--navy-900);">Customer support</h1><p style="color:var(--ink-600);font-size:0.95rem;">Locked out of your account? Our support team can help during business hours.</p>`,
  panel: `<div class="panel"><h2>Contact support</h2><p style="font-size:0.9rem;color:var(--ink-600);">Call 1-800-555-0138 or visit a branch with photo ID. Staff account recovery is handled internally and is not available through this website.</p></div>`,
})}`);
});

for (const mod of challengeModules) {
  app.use(startPathFor(mod.id), mod.router);
  mod.mountExtra?.(app);
}

app.get("/internal/challenges/:id/status", (req, res) => {
  const mod = challengeModules.find((m) => m.id === req.params.id);
  if (!mod) return res.status(404).json({ error: "unknown_challenge" });
  res.json(mod.status());
});

app.post("/internal/challenges/:id/reset", (req, res) => {
  const mod = challengeModules.find((m) => m.id === req.params.id);
  if (!mod) return res.status(404).json({ error: "unknown_challenge" });
  mod.reset();
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`[meridian-bank] listening on http://localhost:${PORT}`);
});

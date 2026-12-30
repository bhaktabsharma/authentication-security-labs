import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { layout } from "./views.js";
import { challengeModules, startPathFor } from "./challenges/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4003);

const app = express();
app.use("/public", express.static(path.join(__dirname, "..", "public")));

app.get("/", (_req, res) => {
  const items = challengeModules
    .map((m) => `<li><a href="${startPathFor(m.id)}">${startPathFor(m.id)}</a> \u2014 ${m.id}</li>`)
    .join("");
  res.send(
    layout({
      title: "Challenge index",
      scenario: `<h1>Northwind Workspace</h1><p style="color:var(--ink-dim);font-size:0.88rem;">A synthetic internal employee portal built for session-management security testing.</p>`,
      panel: `<div class="panel"><h2>Challenge entry points</h2><ul style="font-size:0.88rem;">${items}</ul></div>`,
    })
  );
});

function placeholderPage(title, body) {
  return (_req, res) =>
    res.send(
      layout({
        title,
        scenario: `<h1>${title}</h1><p style="color:var(--ink-dim);font-size:0.88rem;">${body}</p>`,
        panel: `<div class="panel"><p style="font-size:0.88rem;color:var(--ink-dim);">This section isn't part of any challenge \u2014 it exists for realism only.</p></div>`,
      })
    );
}
app.get("/directory", placeholderPage("Employee directory", "Internal staff directory."));
app.get("/benefits", placeholderPage("Benefits", "Health, retirement and time-off information."));
app.get("/it-support", placeholderPage("IT Support", "Password resets, equipment requests and access issues."));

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
  console.log(`[northwind-workspace] listening on http://localhost:${PORT}`);
});

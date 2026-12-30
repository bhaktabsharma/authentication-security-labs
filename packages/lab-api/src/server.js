import express from "express";
import { apps, categories, challenges, getChallenge, getApp } from "@aslabs/shared";
import { recordReset, lastResetAt } from "./db.js";

const PORT = Number(process.env.PORT || 4000);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "http://localhost:5173";

const app = express();
app.use(express.json());

// Minimal manual CORS — the dashboard (a different origin in dev) needs to
// call this API from the browser. No external origins are ever allowed.
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

function internalUrlFor(appId) {
  const envKey = `${appId.toUpperCase().replace(/-/g, "_")}_INTERNAL_URL`;
  const found = getApp(appId);
  return process.env[envKey] || found?.devUrl;
}

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.get("/api/catalog", (_req, res) => {
  const enriched = challenges.map((c) => {
    const appInfo = getApp(c.app);
    return { ...c, launchUrl: `${appInfo.devUrl}${c.startPath}`, appName: appInfo.name };
  });
  res.json({ apps, categories, challenges: enriched });
});

app.get("/api/status", async (_req, res) => {
  const results = {};
  await Promise.all(
    challenges.map(async (c) => {
      const base = internalUrlFor(c.app);
      try {
        const r = await fetch(`${base}${c.statusEndpoint}`, { signal: AbortSignal.timeout(2500) });
        if (!r.ok) throw new Error(`status ${r.status}`);
        const body = await r.json();
        results[c.id] = { ...body, lastResetAt: lastResetAt(c.id), reachable: true };
      } catch (err) {
        results[c.id] = {
          completed: false,
          reachable: false,
          error: err.message,
          lastResetAt: lastResetAt(c.id),
        };
      }
    })
  );
  res.json(results);
});

app.post("/api/challenges/:id/reset", async (req, res) => {
  const challenge = getChallenge(req.params.id);
  if (!challenge) return res.status(404).json({ error: "unknown_challenge" });
  const base = internalUrlFor(challenge.app);
  try {
    const r = await fetch(`${base}${challenge.resetEndpoint}`, {
      method: "POST",
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) throw new Error(`reset failed with status ${r.status}`);
    recordReset(challenge.id);
    res.json({ ok: true, challengeId: challenge.id });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

app.post("/api/reset-all", async (_req, res) => {
  const outcomes = await Promise.all(
    challenges.map(async (c) => {
      const base = internalUrlFor(c.app);
      try {
        const r = await fetch(`${base}${c.resetEndpoint}`, {
          method: "POST",
          signal: AbortSignal.timeout(5000),
        });
        if (!r.ok) throw new Error(`status ${r.status}`);
        recordReset(c.id);
        return { id: c.id, ok: true };
      } catch (err) {
        return { id: c.id, ok: false, error: err.message };
      }
    })
  );
  res.json({ outcomes });
});

app.listen(PORT, () => {
  console.log(`[lab-api] listening on http://localhost:${PORT}`);
});

export function layout({ title, scenario, panel, extraHead = "" }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} \u2014 Pulsewave Analytics</title>
<link rel="stylesheet" href="/public/css/pulsewave.css" />
<script src="/public/js/common.js" defer></script>
${extraHead}
</head>
<body>
<div class="lab-ribbon"><strong>Authentication-Security-Labs</strong> &middot; synthetic SaaS product, synthetic data only</div>
<header class="topbar">
  <a class="wordmark" href="/">Pulse<span>wave</span></a>
  <div style="font-size:0.78rem;color:var(--ink-dim);">Analytics workspace</div>
</header>
<nav class="tabs">
  <a href="/" class="active">Challenges</a>
  <a href="/dashboard-preview">Dashboards</a>
  <a href="/reports">Reports</a>
  <a href="/settings">Settings</a>
</nav>
<main class="layout">
  <section class="scenario">${scenario}</section>
  <section>${panel}</section>
</main>
<footer class="app-footer">Pulsewave Analytics is a fictional product created for Authentication-Security-Labs.</footer>
</body>
</html>`;
}

export function scenarioBlock({ id, difficulty, title, description, objectives = [] }) {
  return `
    <div class="meta"><span class="chip">${id}</span><span class="chip">${difficulty}</span></div>
    <h1>${title}</h1>
    <p>${description}</p>
    ${objectives.length ? `<ol>${objectives.map((o) => `<li>${o}</li>`).join("")}</ol>` : ""}
  `;
}

export function accountPanel({ user, heading, extra = "" }) {
  return `
    <div class="panel">
      <h2>${heading || "Workspace"}</h2>
      <dl class="summary">
        <dt>Name</dt><dd>${user.display_name}</dd>
        <dt>Email</dt><dd>${user.email}</dd>
        <dt>Role</dt><dd>${user.role}</dd>
      </dl>
      ${extra}
    </div>
  `;
}

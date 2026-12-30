export function layout({ title, scenario, panel, extraHead = "" }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} \u2014 Northwind Workspace</title>
<link rel="stylesheet" href="/public/css/workspace.css" />
<script src="/public/js/common.js" defer></script>
${extraHead}
</head>
<body>
<div class="lab-ribbon"><strong>Authentication-Security-Labs</strong> &middot; synthetic company, synthetic data only</div>
<div class="app-shell">
  <aside class="sidebar">
    <div class="brand">Northwind Workspace<small>internal employee portal</small></div>
    <nav>
      <a href="/" class="active">Challenge index</a>
      <a href="/directory">Directory</a>
      <a href="/benefits">Benefits</a>
      <a href="/it-support">IT Support</a>
    </nav>
  </aside>
  <main class="content">
    <section class="scenario">${scenario}</section>
    <section>${panel}</section>
  </main>
</div>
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
      <h2>${heading || "My profile"}</h2>
      <dl class="summary">
        <dt>Name</dt><dd>${user.display_name}</dd>
        <dt>Email</dt><dd>${user.email}</dd>
        <dt>Role</dt><dd><span class="badge">${user.role}</span></dd>
      </dl>
      ${extra}
    </div>
  `;
}

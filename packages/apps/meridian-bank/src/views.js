export function layout({ title, scenario, panel, extraHead = "" }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} \u2014 Meridian Bank</title>
<link rel="stylesheet" href="/public/css/bank.css" />
<script src="/public/js/common.js" defer></script>
${extraHead}
</head>
<body>
<div class="lab-ribbon"><strong>Authentication-Security-Labs</strong> &middot; synthetic data only &middot; not a real financial institution</div>
<header class="bank-header">
  <a class="wordmark" href="/">Meridian<span>Bank</span></a>
  <nav class="bank-nav">
    <a href="/">Personal</a>
    <a href="/">Business</a>
    <a href="/support">Support</a>
  </nav>
</header>
<main class="layout">
  <section class="scenario">${scenario}</section>
  <section>${panel}</section>
</main>
<footer class="bank-footer">Meridian Bank is a fictional institution created for Authentication-Security-Labs. No real accounts, funds or personal data exist here.</footer>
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

export function alert(message, kind = "error") {
  if (!message) return "";
  return `<div class="alert ${kind}">${message}</div>`;
}

export function accountPage({ user, heading, extra = "" }) {
  return `
    <div class="panel">
      <h2>${heading || "Account overview"}</h2>
      <dl class="account-summary">
        <dt>Name</dt><dd>${user.display_name}</dd>
        <dt>Email</dt><dd>${user.email}</dd>
        <dt>Role</dt><dd>${user.role}</dd>
      </dl>
      ${extra}
    </div>
  `;
}

export function parseCookies(req) {
  const header = req.headers.cookie;
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    out[name] = decodeURIComponent(value);
  }
  return out;
}

export function setCookie(res, name, value, { path = "/" } = {}) {
  res.append("Set-Cookie", `${name}=${encodeURIComponent(value)}; Path=${path}; HttpOnly; SameSite=Lax`);
}

export function clearCookie(res, name, { path = "/" } = {}) {
  res.append("Set-Cookie", `${name}=; Path=${path}; HttpOnly; SameSite=Lax; Max-Age=0`);
}

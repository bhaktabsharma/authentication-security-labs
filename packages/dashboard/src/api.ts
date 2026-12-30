import type { Catalog, StatusMap } from "./types";

const LAB_API_URL =
  (import.meta as any).env?.VITE_LAB_API_URL || "http://localhost:4000";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
}

export const api = {
  getCatalog: () => fetch(`${LAB_API_URL}/api/catalog`).then((r) => json<Catalog>(r)),
  getStatus: () => fetch(`${LAB_API_URL}/api/status`).then((r) => json<StatusMap>(r)),
  resetChallenge: (id: string) =>
    fetch(`${LAB_API_URL}/api/challenges/${id}/reset`, { method: "POST" }).then((r) =>
      json<{ ok: boolean }>(r)
    ),
  resetAll: () =>
    fetch(`${LAB_API_URL}/api/reset-all`, { method: "POST" }).then((r) => json<unknown>(r)),
};

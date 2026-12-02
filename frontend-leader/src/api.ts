const API_BASE = import.meta.env.VITE_API_BASE || "";

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    if (res.status === 401 && (!path.startsWith("/api/auth/") || path === "/api/auth/profile")) window.dispatchEvent(new Event("sakhi:expired"));
    const detail = Array.isArray(body.detail) ? body.detail.map((item: {msg: string}) => item.msg).join(". ") : body.detail;
    throw new Error(detail || `Request failed (${res.status})`);
  }
  return res.json();
}

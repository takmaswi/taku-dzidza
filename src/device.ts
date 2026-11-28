/**
 * A random id for this browser, kept in localStorage and sent with the few
 * calls that need it (convex/accounts/devices.ts): buying, studying a bought
 * notebook, reviewing and starting a trial. The server stores only its hash.
 */

const KEY = "takudzidza-device";
let memory: string | null = null;

function fresh(): string {
  const raw = new Uint8Array(18);
  crypto.getRandomValues(raw);
  return btoa(String.fromCharCode(...raw)).replace(/\+/g, "_").replace(/\//g, "_").replace(/=+$/, "");
}

export function deviceId(): string {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved !== null && saved.length >= 16) return saved;
    const id = fresh();
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    // Private mode: one id for this visit.
    memory ??= fresh();
    return memory;
  }
}

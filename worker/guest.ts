import { SECURITY_HEADERS } from "./headers";

/**
 * Guest questions on /try (convex/plans/guest.ts). The page is the app's
 * index.html with a policy that also lets Cloudflare Turnstile load; every
 * other page keeps the strict one. POST /api/guest checks the Turnstile
 * token here, then passes the question to Convex with GUEST_PROXY_SECRET and
 * hashes of the device id and the network address. The address itself never
 * leaves the Worker. Without TURNSTILE_SECRET_KEY or GUEST_PROXY_SECRET it
 * answers 404, so the try page stays shut until both are set.
 */

export type GuestEnv = { CONVEX_SITE_URL?: string; TURNSTILE_SECRET_KEY?: string; GUEST_PROXY_SECRET?: string };

const TURNSTILE = "https://challenges.cloudflare.com";
const VERIFY_URL = `${TURNSTILE}/turnstile/v0/siteverify`;
const MAX_BODY = 8000;

/** The app's policy with Turnstile's script and frame allowed, for /try only. */
export function guestPolicy(): string {
  const policy = SECURITY_HEADERS.find(([name]) => name === "Content-Security-Policy")?.[1] ?? "";
  return policy.replace("script-src 'self'", `script-src 'self' ${TURNSTILE}`).replace("frame-ancestors", `frame-src ${TURNSTILE}; frame-ancestors`);
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function guestReady(env: GuestEnv): boolean {
  return [env.CONVEX_SITE_URL, env.TURNSTILE_SECRET_KEY, env.GUEST_PROXY_SECRET].every((v) => v !== undefined && v !== "");
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

async function turnstileOk(env: GuestEnv, token: string, ip: string): Promise<boolean> {
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET_KEY ?? "");
  form.append("response", token);
  if (ip !== "") form.append("remoteip", ip);
  try {
    const res = await fetch(VERIFY_URL, { method: "POST", body: form });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

/** POST /api/guest with { question, token, device }. */
export async function guestAsk(request: Request, env: GuestEnv): Promise<Response> {
  if (!guestReady(env)) return new Response("Not found", { status: 404 });
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ ok: false, message: "That is too long.", left: 0 }, 413);
  let body: { question?: unknown; token?: unknown; device?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return json({ ok: false, message: "Something went wrong. Try again.", left: 0 }, 400);
  }
  const { question, token, device } = body;
  if (typeof question !== "string" || typeof token !== "string" || typeof device !== "string" || !/^[A-Za-z0-9_-]{16,100}$/.test(device)) {
    return json({ ok: false, message: "Something went wrong. Try again.", left: 0 }, 400);
  }
  const ip = request.headers.get("CF-Connecting-IP") ?? "";
  if (!(await turnstileOk(env, token, ip))) return json({ ok: false, message: "Taku could not check you are a person. Try again.", left: 0 }, 403);
  const res = await fetch(`${env.CONVEX_SITE_URL}/guest`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-guest-proxy": env.GUEST_PROXY_SECRET ?? "" },
    body: JSON.stringify({ question, deviceHash: await sha256Hex(`device:${device}`), networkHash: await sha256Hex(`net:${ip}:${env.GUEST_PROXY_SECRET ?? ""}`) }),
  });
  if (!res.ok) return json({ ok: false, message: "Taku could not answer just now. Try again in a moment.", left: 0 }, 502);
  return json(await res.json());
}

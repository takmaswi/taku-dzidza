import { SECURITY_HEADERS } from "./headers";

/**
 * Guests on /try (convex/plans/guest.ts). The page is the app's index.html
 * with a policy that also lets Cloudflare Turnstile load; every other page
 * keeps the strict one. POST /api/guest is a form (question, token, device,
 * chat token, answer and study mode, and an optional file). It checks the
 * Turnstile token here, then passes the form to Convex with
 * GUEST_PROXY_SECRET and hashes of the device id and the network address. The
 * address itself never leaves the Worker. Without TURNSTILE_SECRET_KEY or
 * GUEST_PROXY_SECRET it answers 404, so the try page stays shut until both
 * are set.
 */

export type GuestEnv = { CONVEX_SITE_URL?: string; TURNSTILE_SECRET_KEY?: string; GUEST_PROXY_SECRET?: string };

const TURNSTILE = "https://challenges.cloudflare.com";
const VERIFY_URL = `${TURNSTILE}/turnstile/v0/siteverify`;
/** The longest question (convex/plans/config.ts, QUESTION_MAX_CHARS) with room to spare; Convex refuses longer. */
const MAX_QUESTION = 7000;
/** The largest attachment (convex/sources/limits.ts, ATTACH_LIMITS), and the whole form around it. */
export const MAX_FILE = 10 * 1024 * 1024;
const MAX_FORM = MAX_FILE + 64 * 1024;
const PASSED = ["chatToken", "answerMode", "studyMode"] as const;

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

const refused = (message: string, status: number) => json({ ok: false, message, left: 0, fileLeft: 0 }, status);
const GENERIC = "Something went wrong. Try again.";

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

/** POST /api/guest. */
export async function guestAsk(request: Request, env: GuestEnv): Promise<Response> {
  if (!guestReady(env)) return new Response("Not found", { status: 404 });
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (Number(request.headers.get("Content-Length") ?? "0") > MAX_FORM) return refused("That file is too big. Files can be up to 10 MB.", 413);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return refused(GENERIC, 400);
  }
  const question = form.get("question") ?? "";
  const token = form.get("token");
  const device = form.get("device");
  const file = form.get("file");
  if (typeof question !== "string" || typeof token !== "string" || typeof device !== "string" || !/^[A-Za-z0-9_-]{16,100}$/.test(device)) return refused(GENERIC, 400);
  if (question.length > MAX_QUESTION) return refused("That is too long.", 413);
  const upload = file !== null && typeof file !== "string" && file.size > 0 ? file : null;
  if (upload !== null && upload.size > MAX_FILE) return refused("That file is too big. Files can be up to 10 MB.", 413);
  const ip = request.headers.get("CF-Connecting-IP") ?? "";
  if (!(await turnstileOk(env, token, ip))) return refused("Taku could not check you are a person. Try again.", 403);

  const out = new FormData();
  out.append("question", question);
  out.append("deviceHash", await sha256Hex(`device:${device}`));
  out.append("networkHash", await sha256Hex(`net:${ip}:${env.GUEST_PROXY_SECRET ?? ""}`));
  for (const name of PASSED) {
    const value = form.get(name);
    if (typeof value === "string" && value.length <= 100) out.append(name, value);
  }
  if (upload !== null) out.append("file", upload, upload.name);
  const res = await fetch(`${env.CONVEX_SITE_URL}/guest`, { method: "POST", headers: { "x-guest-proxy": env.GUEST_PROXY_SECRET ?? "" }, body: out });
  if (!res.ok) return refused("Taku could not answer just now. Try again in a moment.", 502);
  return json(await res.json());
}

/** The guest try page (/try) is open in this build: VITE_GUEST_MODE "on" and a Turnstile site key (src/plans/GuestTry.tsx). */
export const TURNSTILE_SITE_KEY = ((import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) ?? "").trim();
export const GUEST_OPEN = (import.meta.env.VITE_GUEST_MODE as string | undefined) === "on" && TURNSTILE_SITE_KEY !== "";

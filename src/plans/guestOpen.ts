/** The guest try page (/try) is open in this build: VITE_GUEST_MODE "on" and a Turnstile site key (src/plans/GuestTry.tsx). */
export const TURNSTILE_SITE_KEY = ((import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) ?? "").trim();
export const GUEST_OPEN = (import.meta.env.VITE_GUEST_MODE as string | undefined) === "on" && TURNSTILE_SITE_KEY !== "";

/** Where a guest's chat is found (src/plans/GuestTry.tsx): the token the server knows it by, and this browser's copy to show. */
export const GUEST_TOKEN_KEY = "takudzidza-guest-token";
export const GUEST_CHAT_KEY = "takudzidza-guest-chat";

/** "Start studying" on the landing page: the app itself for a guest when /try is open, else sign up. /try is a plain link (it loads afresh, worker/guest.ts). */
export const START_HREF = GUEST_OPEN ? "/try" : "/signin?mode=signUp";

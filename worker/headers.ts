/**
 * The security headers of public/_headers, for pages the Worker writes
 * (worker/index.ts): Cloudflare applies _headers only to assets it serves
 * itself. tests/unit/worker.test.ts fails when the two drift apart.
 */
export const SECURITY_HEADERS: readonly (readonly [string, string])[] = [
  ["Content-Security-Policy", "default-src 'self'; script-src 'self' 'sha256-qOlTtmRsnT+xWciZVw3y1u+z4zDskZbEMvKo6lEdVic=' 'sha256-jOn4Ezqqfwy4csQGLglBqtCDqwqcq661IO85NbB6HzU='; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.convex.cloud https://*.convex.site; font-src 'self' data:; connect-src 'self' https://*.convex.cloud https://*.convex.site wss://*.convex.cloud https://*.sentry.io; media-src 'self' blob:; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"],
  ["Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload"],
  ["X-Content-Type-Options", "nosniff"],
  ["X-Frame-Options", "DENY"],
  ["Referrer-Policy", "no-referrer"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()"],
  ["Cross-Origin-Opener-Policy", "same-origin"],
];

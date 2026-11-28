/**
 * Share previews for public pages (DECISIONS.md, 28 November 2026). WhatsApp,
 * LinkedIn and other link previewers do not run JavaScript, so the Worker
 * (worker/index.ts) writes the page's own title, description and image into
 * the static index.html before it is sent. Pure string work, unit tested.
 */

export type Og = { title: string; description: string; image: string };

/** The paths that get their own preview. Everything else is served untouched. */
export const SHARE_PATH = /^\/(u|notes|badge)\/[A-Za-z0-9]{1,64}\/?$/;

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function setMeta(html: string, attr: "name" | "property", key: string, value: string): string {
  const tag = `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`;
  const re = new RegExp(`<meta ${attr}="${key.replace(/[.:]/g, (c) => `\\${c}`)}" content="[^"]*"\\s*/?>`);
  return re.test(html) ? html.replace(re, () => tag) : html.replace("</head>", () => `    ${tag}\n  </head>`);
}

/**
 * The page with its preview: title, description, Open Graph and Twitter tags
 * and the canonical address, and without the prerendered landing copy, which
 * belongs to the home page only.
 */
export function withPreview(html: string, og: Og, pageUrl: string, imageUrl: string): string {
  let out = html.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(og.title)}</title>`);
  out = out.replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, () => `<link rel="canonical" href="${escapeHtml(pageUrl)}" />`);
  out = setMeta(out, "name", "description", og.description);
  out = setMeta(out, "property", "og:type", "website");
  out = setMeta(out, "property", "og:url", pageUrl);
  out = setMeta(out, "property", "og:title", og.title);
  out = setMeta(out, "property", "og:description", og.description);
  out = setMeta(out, "property", "og:image", imageUrl);
  out = setMeta(out, "property", "og:image:alt", og.title);
  out = setMeta(out, "name", "twitter:title", og.title);
  out = setMeta(out, "name", "twitter:description", og.description);
  out = setMeta(out, "name", "twitter:image", imageUrl);
  return withoutLanding(out);
}

/** Takes out the prerendered landing copy (scripts/prerender.mjs), so a shared page never flashes the home page. */
export function withoutLanding(html: string): string {
  const start = html.indexOf('<div id="prerender">');
  const root = html.indexOf('<div id="root"></div>');
  if (start === -1 || root === -1 || root < start) return html;
  return html.slice(0, start) + html.slice(root);
}

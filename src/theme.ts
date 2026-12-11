import type { Doc } from "../convex/_generated/dataModel";

/** Light is the default. Dark is only ever the learner's own choice, kept on this device. */
export type ThemeMode = "light" | "dark";
const THEME_KEY = "takudzidza-theme";
const THEME_EVENT = "takudzidza-theme";

export function getThemeMode(): ThemeMode {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

/**
 * Switches light and dark. Given the point the learner pressed (the sun and moon button), the new look opens as a
 * circle from there (src/styles/motion.css, .look-circle); otherwise the page crossfades (src/styles/polish.css).
 */
export function setThemeMode(mode: ThemeMode, origin?: { x: number; y: number }): void {
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // Storage can be blocked; the choice still holds for this visit.
  }
  const apply = () => {
    document.documentElement.dataset.theme = mode;
    window.dispatchEvent(new Event(THEME_EVENT));
  };
  const root = document.documentElement;
  const still = root.dataset.motion === "off" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
  if (still || typeof document.startViewTransition !== "function") {
    apply();
    return;
  }
  if (origin !== undefined) {
    root.style.setProperty("--look-x", `${origin.x}px`);
    root.style.setProperty("--look-y", `${origin.y}px`);
    root.classList.add("look-circle");
  }
  const transition = document.startViewTransition(apply);
  void transition.finished.finally(() => root.classList.remove("look-circle"));
}

/**
 * The surface under light or dark: clean (Kyoto, the default) or textured
 * (the cotton paper and charcoal linen looks). Kept on this device, like light and dark.
 */
export type Surface = "clean" | "textured";
const SURFACE_KEY = "takudzidza-surface";

export function getSurface(): Surface {
  try {
    return localStorage.getItem(SURFACE_KEY) === "textured" ? "textured" : "clean";
  } catch {
    return "clean";
  }
}

export function setSurface(surface: Surface): void {
  try {
    localStorage.setItem(SURFACE_KEY, surface);
  } catch {
    // Storage can be blocked; the choice still holds for this visit.
  }
  document.documentElement.dataset.surface = surface;
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function onThemeChange(listener: () => void): () => void {
  window.addEventListener(THEME_EVENT, listener);
  return () => window.removeEventListener(THEME_EVENT, listener);
}

/** Applies a profile's accessibility settings to <html> (src/styles/tokens.css). */
export function applyTheme(profile: Pick<Doc<"profiles">, "accessibility"> | null): void {
  const root = document.documentElement;
  const a = profile?.accessibility;
  root.dataset.theme = root.dataset.theme ?? getThemeMode();
  root.dataset.surface = root.dataset.surface ?? getSurface();
  root.dataset.dyslexia = String(a?.dyslexia ?? false);
  root.dataset.large = String(a?.largeText ?? false);
  root.dataset.contrast = String(a?.highContrast ?? false);
  root.dataset.motion = a?.reducedMotion ? "off" : "on";
  rememberContrast(a?.highContrast ?? false);
}

/** High contrast lives on the account; this device keeps a copy so the look script in index.html can show it before the first paint. */
const CONTRAST_KEY = "takudzidza-contrast";
function rememberContrast(on: boolean): void {
  try {
    localStorage.setItem(CONTRAST_KEY, String(on));
  } catch {
    // Storage blocked: the account's setting still applies once it loads.
  }
}

/**
 * The look script in index.html (LOOK_SCRIPT, scripts/lib/security-headers.mjs)
 * marks the app shell for a signed in visit, so the loading screen paints in
 * the learner's look. An app page takes the mark over (useAppShellMarker in
 * src/components/Layout.tsx); any other first page loses it before it paints.
 */
export function endBootShell(): void {
  const html = document.documentElement;
  const root = document.getElementById("root");
  if (html.dataset.boot !== "app" || root === null) return;
  // Still loading while #root shows nothing but "Loading" (React can hold more than one while it switches).
  const loading = () => Array.from(root.querySelectorAll(".app-loading")).reduce((text, p) => text.replace(p.textContent ?? "", ""), root.textContent ?? "").trim() === "";
  const watch = new MutationObserver(() => {
    if (html.dataset.boot !== "app") return watch.disconnect();
    if (loading()) return;
    delete html.dataset.boot;
    delete html.dataset.shell;
    watch.disconnect();
  });
  watch.observe(root, { childList: true, subtree: true, characterData: true });
}

/**
 * The four looks: light or dark, on a clean or a textured surface.
 * High contrast is not a look: it is an accessibility setting on the account that sits on top of any of them.
 */
export type Look = "kyoto-light" | "kyoto-obsidian" | "paper" | "linen";
export const LOOKS: readonly { look: Look; mode: ThemeMode; surface: Surface }[] = [
  { look: "kyoto-light", mode: "light", surface: "clean" },
  { look: "kyoto-obsidian", mode: "dark", surface: "clean" },
  { look: "paper", mode: "light", surface: "textured" },
  { look: "linen", mode: "dark", surface: "textured" },
];

export function lookOf(mode: ThemeMode, surface: Surface): Look {
  return LOOKS.find((l) => l.mode === mode && l.surface === surface)?.look ?? "kyoto-light";
}

const PICKED_KEY = "takudzidza-look-chosen";

/** True once the learner has chosen a look on this device (the first run picker shows until then). */
export function lookPicked(): boolean {
  try {
    return localStorage.getItem(PICKED_KEY) === "yes";
  } catch {
    return true;
  }
}

export function markLookPicked(): void {
  try {
    localStorage.setItem(PICKED_KEY, "yes");
  } catch {
    // Storage blocked: the picker may show again next visit, which is harmless.
  }
}

/** Shows high contrast at once, before the account copy comes back. */
export function previewContrast(on: boolean): void {
  document.documentElement.dataset.contrast = String(on);
  rememberContrast(on);
}

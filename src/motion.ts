/**
 * Kyoto motion primitives that need script: a radial click ripple from the
 * pointer on pills, chips, rail and dock items and anything marked
 * data-ripple. The rest (springs, the honey underline, floating art, the
 * orbital ring) is CSS in src/styles/motion.css.
 *
 * Every effect is off when the learner turns motion off (data-motion="off")
 * or the device asks for less motion.
 */

const TARGETS = ".pill, .chip, .rail-items a, .rail-items button, .tabbar a, .tabbar button, [data-ripple]";
const RIPPLE_MS = 600;

export function motionAllowed(): boolean {
  if (document.documentElement.dataset.motion === "off") return false;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches !== true;
}

function ripple(event: PointerEvent): void {
  if (event.button !== 0 || !motionAllowed()) return;
  const target = event.target instanceof Element ? event.target.closest<HTMLElement>(TARGETS) : null;
  if (target === null || target.matches(":disabled, [aria-disabled='true']")) return;
  const box = target.getBoundingClientRect();
  const size = Math.hypot(box.width, box.height) * 2;
  // A clipping layer of its own, so the host keeps its overflow and its badges.
  const layer = document.createElement("span");
  layer.className = "ripple-layer";
  layer.setAttribute("aria-hidden", "true");
  const dot = document.createElement("span");
  dot.className = "ripple";
  dot.style.width = dot.style.height = `${size}px`;
  dot.style.left = `${event.clientX - box.left - size / 2}px`;
  dot.style.top = `${event.clientY - box.top - size / 2}px`;
  layer.appendChild(dot);
  if (getComputedStyle(target).position === "static") target.style.position = "relative";
  target.appendChild(layer);
  window.setTimeout(() => layer.remove(), RIPPLE_MS);
}

let started = false;

/** Called once at boot (src/main.tsx). */
export function startMotion(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  document.addEventListener("pointerdown", ripple, { passive: true });
}

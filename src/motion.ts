/**
 * Motion that needs script (docs/UI_RESCUE_PLAN.md section 7):
 * - a honey tinted click ripple from the pointer on tiles, cards, the rail,
 *   the dock, chips and anything marked data-ripple;
 * - a pointer spotlight: .spotlight cards get --mx and --my, the pointer's
 *   place on the card, and the CSS draws a soft glow there.
 * The rest is CSS (src/styles/motion.css) and Motion for React
 * (src/components/motion/).
 *
 * Every effect is off when the learner turns motion off (data-motion="off")
 * or the device asks for less motion.
 */

const TARGETS = ".pill, .chip, .lift, .queue-tile, .rail-items a, .rail-items button, .tabbar a, .tabbar button, [data-ripple]";
// The ripple leaves when its animation ends; this is only the fallback if no animationend comes.
const RIPPLE_FALLBACK_MS = 3000;

export function motionAllowed(): boolean {
  if (document.documentElement.dataset.motion === "off") return false;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches !== true;
}

function ripple(event: PointerEvent): void {
  if (event.button !== 0 || !motionAllowed()) return;
  const target = event.target instanceof Element ? event.target.closest<HTMLElement>(TARGETS) : null;
  if (target === null || target.matches(":disabled, [aria-disabled='true'], .no-ripple")) return;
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
  dot.addEventListener("animationend", () => layer.remove(), { once: true });
  window.setTimeout(() => layer.remove(), RIPPLE_FALLBACK_MS);
}

let lit: HTMLElement | null = null;
let frame = 0;
let last: PointerEvent | null = null;

function spotlight(event: PointerEvent): void {
  if (event.pointerType !== "mouse") return;
  last = event;
  if (frame !== 0) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    const e = last;
    if (e === null) return;
    const card = e.target instanceof Element ? e.target.closest<HTMLElement>(".spotlight") : null;
    if (card !== lit) lit = card;
    if (card === null || !motionAllowed()) return;
    const box = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - box.left}px`);
    card.style.setProperty("--my", `${e.clientY - box.top}px`);
  });
}

let started = false;

/** Called once at boot (src/main.tsx). */
export function startMotion(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  document.addEventListener("pointerdown", ripple, { passive: true });
  document.addEventListener("pointermove", spotlight, { passive: true });
}

import { useEffect } from "react";

/**
 * Inputs that bring up a keyboard. Ticks, choices, buttons, sliders and file
 * pickers do not, and dates and times open the phone's own picker instead: a
 * picked date keeps focus, so counting it would leave the dock hidden.
 */
const NO_KEYBOARD = new Set(["checkbox", "radio", "button", "submit", "reset", "range", "file", "color", "image", "hidden", "date", "time", "month", "week", "datetime-local"]);

export function isTextField(target: EventTarget | null): target is HTMLElement {
  if (target instanceof HTMLTextAreaElement) return !target.readOnly;
  if (target instanceof HTMLInputElement) return !NO_KEYBOARD.has(target.type) && !target.readOnly;
  return target instanceof HTMLElement && target.isContentEditable;
}

/** Text fields in the same form (or the same card) after this one, in page order. */
function fieldsAfter(el: HTMLElement): HTMLElement[] {
  const scope = (el instanceof HTMLInputElement ? el.form : null) ?? el.closest("form, section, .panel, main") ?? document.body;
  const all = [...scope.querySelectorAll<HTMLElement>("input, textarea, [contenteditable='true']")].filter((f) => isTextField(f) && !(f as HTMLInputElement).disabled && f.offsetParent !== null);
  return all.slice(all.indexOf(el) + 1);
}

/**
 * The label of the keyboard's Enter key for a field that does not set one:
 * a new line in a text box, Search in a search box, Next when another field
 * follows in the same form, otherwise Done.
 */
export function enterHintFor(el: HTMLElement): string {
  if (el instanceof HTMLTextAreaElement || el.isContentEditable) return "enter";
  if (el instanceof HTMLInputElement && el.type === "search") return "search";
  return fieldsAfter(el).length > 0 ? "next" : "done";
}

/** Below this width the dock is on screen (src/styles/shell.css). */
const PHONE = "(max-width: 899px)";
/** How long a phone keyboard takes to slide up before the field is brought into view. */
const KEYBOARD_MS = 320;
/** How long after a field loses focus the dock comes back: long enough for the tap that moved focus to land. */
const DOCK_BACK_MS = 250;

/**
 * Phone keyboard (docs/FIX_ROUND_2.md section 4). While a text field has
 * focus, <html> carries data-typing, which hides the bottom dock and the round
 * Ask Taku button in it. On a phone the field is then brought to the middle of
 * what the keyboard leaves of the screen, and again whenever that space
 * changes size (the keyboard opening, or a suggestion bar appearing). A field
 * with no Enter key label gets one (enterHintFor), and Next moves on.
 */
export function useTyping(): void {
  useEffect(() => {
    const root = document.documentElement;
    const phone = window.matchMedia(PHONE);
    let field: HTMLElement | null = null;
    let timer: number | undefined;
    let back: number | undefined;

    const centre = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (field !== null && document.activeElement === field && phone.matches) field.scrollIntoView({ block: "center", inline: "nearest" });
      }, KEYBOARD_MS);
    };
    const onIn = (e: FocusEvent) => {
      if (!isTextField(e.target)) return;
      field = e.target;
      if (!field.hasAttribute("enterkeyhint")) field.setAttribute("enterkeyhint", enterHintFor(field));
      root.dataset.typing = "true";
      centre();
    };
    const onOut = (e: FocusEvent) => {
      if (isTextField(e.relatedTarget)) return;
      field = null;
      // The dock takes room in the page, so it comes back once the tap that moved focus has landed, as the keyboard slides away.
      window.clearTimeout(back);
      back = window.setTimeout(() => {
        if (!isTextField(document.activeElement)) delete root.dataset.typing;
      }, DOCK_BACK_MS);
    };
    const onResize = () => {
      if (field !== null) centre();
    };
    // A key labelled Next moves to the next field instead of sending the form. Fields that handle Enter themselves win.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.isComposing || e.defaultPrevented || e.shiftKey) return;
      if (!(e.target instanceof HTMLInputElement) || e.target.getAttribute("enterkeyhint") !== "next") return;
      const next = fieldsAfter(e.target)[0];
      if (next === undefined) return;
      e.preventDefault();
      next.focus();
    };

    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(back);
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
      delete root.dataset.typing;
    };
  }, []);
}

/**
 * The orbital ring from the reference mock's welcome button: a faint full
 * track, a long honey arc over the top right and a short cobalt arc low on
 * the left (src/styles/motion.css, .orbit-ring). It turns on hover and press
 * where motion is allowed. Decoration only: the control it sits on carries
 * the name.
 */
export function OrbitRing({ className = "" }: { className?: string }) {
  return (
    <svg className={`orbit-ring ${className}`.trim()} viewBox="0 0 84 84" aria-hidden="true" focusable="false">
      <circle className="orbit-track" cx="42" cy="42" r="37" />
      <path className="orbit-honey" d="M15 17A37 37 0 0 1 76 56" />
      <path className="orbit-cobalt" d="M24 74A37 37 0 0 1 8 54" />
    </svg>
  );
}

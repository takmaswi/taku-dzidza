/**
 * A light that runs once around the edge of its parent (src/styles/motion.css,
 * .beam). The parent needs a border radius and position relative. It plays
 * when it mounts with on set, or on hover where the CSS asks for it; give it
 * a changing key to play it again.
 */
export function Beam({ on = false }: { on?: boolean }) {
  return (
    <span className={on ? "beam beam-on" : "beam"} aria-hidden="true">
      <span className="beam-spin" />
    </span>
  );
}

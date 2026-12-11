import { useThemeMode } from "./ThemeToggle";

export type KyotoArtName = "hero-learner" | "doodle-notebooks";

/**
 * The Kyoto illustrations in public/art/kyoto/: the light drawing on light
 * pages, the dark one on dark pages. Never inside a box or card: the image
 * meets the page with mix-blend-mode (multiply on light, screen on dark,
 * --art-blend in tokens.css), so its white or black ground disappears.
 */
export function KyotoArt({ name, className = "", size = 400, eager = false }: { name: KyotoArtName; className?: string; size?: number; eager?: boolean }) {
  const mode = useThemeMode();
  return (
    <img
      src={`/art/kyoto/${name}-${mode}.webp`}
      alt=""
      width={size}
      height={size}
      className={`kyoto-art ${className}`.trim()}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
    />
  );
}

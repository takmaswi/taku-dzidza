import { domMax } from "motion/react";

/**
 * Motion's animation and layout features, loaded after first paint by
 * LazyMotion (MotionRoot.tsx), so the first load carries only the small m
 * components. domMax because the sliding pills use shared layout (layoutId).
 */
export default domMax;

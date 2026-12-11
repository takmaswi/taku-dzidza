import { LazyMotion, MotionConfig } from "motion/react";
import { useSyncExternalStore, type ReactNode } from "react";

const loadFeatures = () => import("./features").then((m) => m.default);

function onMotionSetting(listener: () => void): () => void {
  const watch = new MutationObserver(listener);
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
  return () => watch.disconnect();
}
const learnerTurnedMotionOff = () => document.documentElement.dataset.motion === "off";

/**
 * Motion for React behind the same gate as the CSS (src/styles/motion.css):
 * the learner's own switch (data-motion="off") stills every Motion animation,
 * and otherwise Motion follows the device's reduced motion setting. With
 * either, components jump to their finished state.
 */
export function MotionRoot({ children }: { children: ReactNode }) {
  const off = useSyncExternalStore(onMotionSetting, learnerTurnedMotionOff, () => false);
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion={off ? "always" : "user"}>{children}</MotionConfig>
    </LazyMotion>
  );
}

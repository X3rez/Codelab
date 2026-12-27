import { domAnimation, LazyMotion, MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';
import { useSettings } from '@/state/settings';

/** How windows enter: quick enough to never wait for it. They leave at once. */
export const APPEAR = { initial: { opacity: 0, y: -6 }, animate: { opacity: 1, y: 0 } };

/** Animated elements need this around them. It follows the system and CodeLab settings about motion. */
export function Motion({ children }: { children: ReactNode }) {
  const animations = useSettings((s) => s.animations);
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user" transition={{ duration: animations ? 0.14 : 0 }}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/**
 * The hero's animated swaps. Loaded after the page has finished loading (the first slide is plain markup),
 * so the animation code never delays the first paint.
 *
 * Photo: 450 ms. Words: 300 ms. Only opacity and transform are animated.
 */
const EASE = [0.22, 1, 0.36, 1] as const;

export interface SwapProps {
  /** changes when the product changes: the old content leaves while the new content arrives */
  id: string;
  kind: 'photo' | 'words';
  /** +1 when moving to a later product, -1 when moving back */
  direction: 1 | -1;
  reduced: boolean;
  className?: string;
  children: React.ReactNode;
}

const photoVariants = {
  enter: (d: number) => ({ opacity: 0, scale: 1.015, x: d * 28 }),
  center: { opacity: 1, scale: 1, x: 0 },
  exit: (d: number) => ({ opacity: 0, scale: 0.985, x: d * -28 })
};

const wordsVariants = {
  enter: (d: number) => ({ opacity: 0, x: d * 14 }),
  center: { opacity: 1, x: 0 },
  exit: (d: number) => ({ opacity: 0, x: d * -10 })
};

const fadeOnly = {
  enter: { opacity: 0 },
  center: { opacity: 1 },
  exit: { opacity: 0 }
};

export const Swap: React.FC<SwapProps> = ({ id, kind, direction, reduced, className, children }) => {
  const photo = kind === 'photo';
  const variants = reduced ? fadeOnly : photo ? photoVariants : wordsVariants;
  return (
    <AnimatePresence initial={false} custom={direction}>
      <motion.div
        key={id}
        custom={direction}
        variants={variants}
        initial="enter"
        animate="center"
        exit="exit"
        className={className}
        transition={{ duration: reduced ? 0 : photo ? 0.45 : 0.3, ease: EASE }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

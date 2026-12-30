import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/**
 * The hero's animated swaps. Loaded after the page has finished loading (the first slide is plain markup),
 * so the animation code never delays the first paint.
 */
const EASE = [0.22, 1, 0.36, 1] as const;

export interface SwapProps {
  /** changes when the product changes: the old content leaves while the new content arrives */
  id: string;
  kind: 'photo' | 'words';
  reduced: boolean;
  className?: string;
  children: React.ReactNode;
}

export const Swap: React.FC<SwapProps> = ({ id, kind, reduced, className, children }) => {
  const photo = kind === 'photo';
  return (
    <AnimatePresence initial={false}>
      <motion.div
        key={id}
        className={className}
        initial={photo ? { opacity: 0, scale: reduced ? 1 : 1.05, y: reduced ? 0 : 14 } : { opacity: 0, y: reduced ? 0 : 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={photo ? { opacity: 0, scale: reduced ? 1 : 0.96 } : { opacity: 0, y: reduced ? 0 : -8 }}
        transition={{ duration: reduced ? 0 : photo ? 0.55 : 0.5, ease: EASE }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

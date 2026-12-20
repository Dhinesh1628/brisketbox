import React, { useEffect, useRef, useState } from 'react';
import { animate, motion, useReducedMotion } from 'framer-motion';

export const inr = (value: number) => `₹${value.toLocaleString('en-IN')}`;
export const day = (value: string) => new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** A rupee amount that counts to its new value. Screen readers hear only the final figure. */
export const Money: React.FC<{ value: number }> = ({ value }) => {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    if (reduced) { current.current = value; setShown(value); return; }
    const controls = animate(current.current, value, {
      duration: 0.45,
      ease: 'easeOut',
      onUpdate: (v) => { current.current = v; setShown(Math.round(v)); }
    });
    return () => controls.stop();
  }, [value, reduced]);
  return <><span aria-hidden="true">{inr(shown)}</span><span className="sr-only">{inr(value)}</span></>;
};

/** A section that eases in the first time it is scrolled to. */
export const Reveal: React.FC<React.ComponentProps<typeof motion.section>> = ({ children, ...props }) => {
  const reduced = useReducedMotion();
  return (
    <motion.section
      initial={reduced ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }}
      {...props}
    >
      {children}
    </motion.section>
  );
};

export const Tick: React.FC = () => (
  <svg viewBox="0 0 16 16" className="mb-tick" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
);

export type Tier = 'free' | 'popular' | 'premium';

/** The mark on each plan: a plain ring, a sealed box, or a crest. */
export const Emblem: React.FC<{ tier: Tier }> = ({ tier }) => (
  <svg viewBox="0 0 48 48" className={`mb-emblem mb-emblem-${tier}`} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
    {tier === 'free' && <><circle cx="24" cy="24" r="17" /><path d="M16 24h16" /></>}
    {tier === 'popular' && <><path d="M24 5l17 9v20l-17 9-17-9V14z" /><path d="M7 14l17 9 17-9M24 23v20" /><path d="M15.5 9.5l17 9v7" /></>}
    {tier === 'premium' && (
      <>
        <path d="M24 4l16 6v12c0 11-6.500 18-16 22C14.500 40 8 33 8 22V10z" />
        <path d="M24 9l11.500 4.300V22c0 8-4.500 13.500-11.500 16.800C17 35.500 12.500 30 12.500 22v-8.700z" opacity=".5" />
        <path d="M16.500 27l-1.500-10 6 4.500 3-7 3 7 6-4.500-1.500 10z" />
      </>
    )}
  </svg>
);

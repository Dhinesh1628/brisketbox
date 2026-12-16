import React, { useState } from 'react';

interface Slide {
  id: string;
  name: string;
  src: string;
}

interface CinematicStageProps {
  slides: Slide[];
  activeIndex: number;
  /** Pointer position over the hero, -1..1 on each axis. */
  pointer: { x: number; y: number };
}

const css = `
.bb-shot { opacity: 0; transform: scale(1.04); transition: opacity 900ms ease, transform 1400ms ease; }
.bb-shot[data-active="true"] { opacity: 1; animation: bb-push 9s ease-out both; }
@keyframes bb-push { from { transform: scale(1.04); } to { transform: scale(1.14); } }
.bb-mist { position: absolute; pointer-events: none; }
.bb-mist-a { left: -20%; bottom: -28%; width: 85%; height: 58%; background: radial-gradient(closest-side, rgba(214, 241, 255, 0.34), rgba(214, 241, 255, 0)); animation: bb-drift-a 13s ease-in-out infinite alternate; }
.bb-mist-b { right: -25%; bottom: -32%; width: 90%; height: 62%; background: radial-gradient(closest-side, rgba(214, 241, 255, 0.26), rgba(214, 241, 255, 0)); animation: bb-drift-b 17s ease-in-out infinite alternate; }
@keyframes bb-drift-a { from { transform: translate3d(0, 6%, 0) scale(1); opacity: .55; } to { transform: translate3d(28%, -8%, 0) scale(1.18); opacity: 1; } }
@keyframes bb-drift-b { from { transform: translate3d(0, 0, 0) scale(1.12); opacity: 1; } to { transform: translate3d(-26%, -10%, 0) scale(.95); opacity: .5; } }
@media (prefers-reduced-motion: reduce) {
  .bb-shot, .bb-shot[data-active="true"] { animation: none; transform: none; transition: opacity 200ms ease; }
  .bb-mist { animation: none; }
  .bb-parallax { transform: none !important; }
}
`;

/** Full-bleed product photography with a slow camera push, pointer parallax and drifting cold mist. */
export const CinematicStage: React.FC<CinematicStageProps> = ({ slides, activeIndex, pointer }) => {
  // The pointer is tracked over the whole hero, so it can be outside -1..1 relative to the stage.
  const x = Math.max(-1, Math.min(1, pointer.x));
  const y = Math.max(-1, Math.min(1, pointer.y));
  // Only photos that have been shown are loaded, so the page starts with one picture rather than five.
  const [seen, setSeen] = useState(() => new Set([activeIndex]));
  if (!seen.has(activeIndex)) setSeen(new Set(seen).add(activeIndex));

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#0B0C10]">
      <style>{css}</style>
      <div
        className="bb-parallax absolute -inset-3"
        style={{
          transform: `translate3d(${-x * 9}px, ${-y * 7}px, 0)`,
          transition: 'transform 450ms cubic-bezier(.22,1,.36,1)',
        }}
      >
        {slides.map((slide, i) => seen.has(i) && (
          <img
            key={slide.id}
            src={slide.src}
            alt={i === activeIndex ? slide.name : ''}
            aria-hidden={i !== activeIndex}
            data-active={i === activeIndex}
            fetchPriority={i === 0 ? 'high' : 'low'}
            className="bb-shot absolute inset-0 w-full h-full object-cover"
            onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/images/hero_banner_meat.webp'; }}
          />
        ))}
      </div>

      <div className="bb-mist bb-mist-a" aria-hidden="true" />
      <div className="bb-mist bb-mist-b" aria-hidden="true" />

      {/* vignette, plus a soft key light that follows the pointer */}
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden="true"
        style={{
          background: `radial-gradient(420px circle at ${50 + x * 30}% ${38 + y * 25}%, rgba(255,255,255,0.10), transparent 65%), radial-gradient(120% 100% at 50% 40%, transparent 52%, rgba(5,6,9,0.62) 100%)`,
        }}
      />
      <div className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/10" aria-hidden="true" />
    </div>
  );
};

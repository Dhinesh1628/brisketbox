import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { PROCESS_STEPS, type StepKind } from '../data/processSteps';

interface ProcessStoryProps {
  productId: string;
  productName: string;
  rawSrc: string;
  cookedSrc: string;
  dishName?: string;
  cookingTime?: string;
}

const STEP_MS = 3000;
const SPICES = ['#f5b301', '#d62828', '#4caf50', '#ffffff', '#f5b301', '#e07a1f'];

const CSS = `
@keyframes ps-zoom { from { transform: scale(1.02); } to { transform: scale(1.14); } }
@keyframes ps-fill { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes ps-slash { 0% { stroke-dashoffset: 120; opacity: 0; } 15% { opacity: 1; } 55% { stroke-dashoffset: 0; opacity: 1; } 100% { stroke-dashoffset: 0; opacity: 0; } }
@keyframes ps-blade { 0% { transform: translate(-30%, -30%) rotate(35deg); opacity: 0; } 15% { opacity: 1; } 55% { transform: translate(130%, 130%) rotate(35deg); opacity: 1; } 100% { transform: translate(130%, 130%) rotate(35deg); opacity: 0; } }
@keyframes ps-fall { 0% { transform: translateY(-20px) rotate(0); opacity: 0; } 15% { opacity: 1; } 100% { transform: translateY(var(--ps-drop, 240px)) rotate(240deg); opacity: 0; } }
@keyframes ps-steam { 0% { transform: translateY(0) scale(0.6); opacity: 0; } 25% { opacity: 0.55; } 100% { transform: translateY(-150px) scale(1.7); opacity: 0; } }
@keyframes ps-pop { 0%, 100% { transform: scale(0); opacity: 0; } 40% { transform: scale(1); opacity: 0.9; } 70% { transform: scale(1.5); opacity: 0; } }
@keyframes ps-heat { 0%, 100% { opacity: 0.25; } 50% { opacity: 0.6; } }
@keyframes ps-spark { 0% { transform: scale(0) rotate(0); opacity: 0; } 35% { transform: scale(1.2) rotate(90deg); opacity: 1; } 100% { transform: scale(0) rotate(180deg); opacity: 0; } }
@keyframes ps-rise { from { transform: translateY(14px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
.ps-anim { animation-fill-mode: both; }
.ps-paused .ps-anim, .ps-paused.ps-anim { animation-play-state: paused !important; }
@media (prefers-reduced-motion: reduce) { .ps-anim { animation: none !important; } }
`;

function Effects({ kind }: { kind: StepKind }) {
  if (kind === 'cut') {
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
          <path
            d="M 8 12 L 92 88"
            stroke="white"
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
            strokeDasharray="120"
            className="ps-anim"
            style={{ animation: 'ps-slash 1.4s ease-out 0.3s both', filter: 'drop-shadow(0 0 6px rgba(255,255,255,0.9))' }}
          />
        </svg>
        <div
          className="ps-anim absolute left-0 top-0 w-16 h-3 rounded-full bg-white/90 shadow-[0_0_14px_rgba(255,255,255,0.9)]"
          style={{ animation: 'ps-blade 1.4s ease-out 0.3s both' }}
        />
      </div>
    );
  }
  if (kind === 'season') {
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        {Array.from({ length: 22 }).map((_, i) => (
          <span
            key={i}
            className="ps-anim absolute top-0 rounded-full"
            style={{
              left: `${(i * 41) % 96 + 2}%`,
              width: 5 + (i % 3) * 2,
              height: 5 + (i % 3) * 2,
              background: SPICES[i % SPICES.length],
              ['--ps-drop' as string]: `${200 + (i % 5) * 40}px`,
              animation: `ps-fall ${1.6 + (i % 4) * 0.3}s ease-in ${(i % 8) * 0.18}s both`
            }}
          />
        ))}
      </div>
    );
  }
  if (kind === 'cook') {
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div
          className="ps-anim absolute inset-0"
          style={{ background: 'radial-gradient(ellipse at 50% 110%, rgba(255,110,20,0.55), transparent 65%)', animation: 'ps-heat 1.2s ease-in-out infinite' }}
        />
        {Array.from({ length: 7 }).map((_, i) => (
          <span
            key={i}
            className="ps-anim absolute bottom-20 rounded-full bg-white/70 blur-md"
            style={{
              left: `${12 + i * 12}%`,
              width: 36,
              height: 36,
              animation: `ps-steam ${2.2 + (i % 3) * 0.4}s ease-out ${i * 0.28}s infinite`
            }}
          />
        ))}
        {Array.from({ length: 10 }).map((_, i) => (
          <span
            key={`b${i}`}
            className="ps-anim absolute rounded-full border border-white/80"
            style={{
              left: `${20 + ((i * 29) % 60)}%`,
              bottom: `${22 + ((i * 13) % 20)}%`,
              width: 8 + (i % 3) * 4,
              height: 8 + (i % 3) * 4,
              animation: `ps-pop ${0.9 + (i % 3) * 0.25}s ease-in-out ${(i * 0.17) % 1.2}s infinite`
            }}
          />
        ))}
      </div>
    );
  }
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
      {[[14, 18], [80, 14], [26, 58], [72, 52], [50, 28], [88, 70], [8, 80]].map(([x, y], i) => (
        <span
          key={i}
          className="ps-anim absolute text-white text-2xl drop-shadow-[0_0_8px_rgba(255,255,255,0.9)]"
          style={{ left: `${x}%`, top: `${y}%`, animation: `ps-spark 1.6s ease-out ${i * 0.22}s both` }}
        >
          ✦
        </span>
      ))}
    </div>
  );
}

/**
 * "From cut to plate": a full-width story that plays on its own when first seen.
 * Slow-zooming photo, one effect per step (knife slash, falling spices, sizzle and steam,
 * sparkle), a big caption and story-style progress bars. Tap the left or right side to go
 * back or forward, hold to pause. Each product has its own steps.
 */
export default function ProcessStory({ productId, productName, rawSrc, cookedSrc, dishName, cookingTime }: ProcessStoryProps) {
  const steps = PROCESS_STEPS[productId] ?? [];
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [held, setHeld] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const downAt = useRef(0);
  const reduce = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const last = steps.length - 1;

  // Start once, when at least 40% of it is on screen. Never autoplay for reduced motion.
  useEffect(() => {
    const box = boxRef.current;
    if (!box || reduce || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { io.disconnect(); setPlaying(true); }
    }, { threshold: 0.4 });
    io.observe(box);
    return () => io.disconnect();
  }, [reduce]);

  // One pass through the steps, then it rests on the finished dish.
  useEffect(() => {
    if (!playing || held || steps.length === 0) return;
    const t = window.setTimeout(() => {
      if (step < last) setStep(step + 1); else setPlaying(false);
    }, STEP_MS);
    return () => clearTimeout(t);
  }, [playing, held, step, last, steps.length]);

  if (steps.length === 0) return null;

  const current = steps[step];
  const cooked = current.kind === 'cook' || current.kind === 'serve';
  const paused = !playing || held;
  const title = current.kind === 'serve' && dishName ? dishName : current.title;

  const go = (i: number) => setStep(Math.min(last, Math.max(0, i)));
  const onTap = (clientX: number) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r) return;
    const left = clientX - r.left < r.width * 0.35;
    if (left) go(step - 1);
    else if (step === last && !playing) { go(0); setPlaying(true); } else go(step + 1);
  };

  return (
    <div data-testid="process-story">
      <style>{CSS}</style>
      <div
        ref={boxRef}
        className={`relative aspect-square lg:aspect-4/3 rounded-2xl overflow-hidden bg-neutral-900 select-none touch-pan-y ${paused ? 'ps-paused' : ''}`}
        onPointerDown={() => { downAt.current = Date.now(); setHeld(true); }}
        onPointerUp={e => { setHeld(false); if (Date.now() - downAt.current < 250) onTap(e.clientX); }}
        onPointerCancel={() => setHeld(false)}
        onPointerLeave={() => setHeld(false)}
        tabIndex={0}
        role="group"
        aria-label={`How ${productName} gets from the cut to your plate. Use the left and right arrow keys to change step.`}
        onKeyDown={e => {
          if (e.key === 'ArrowRight') { e.preventDefault(); setPlaying(false); go(step + 1); }
          if (e.key === 'ArrowLeft') { e.preventDefault(); setPlaying(false); go(step - 1); }
        }}
      >
        {/* Raw photo under, cooked photo fades and un-blurs in over it */}
        <div className="absolute inset-0 overflow-hidden">
          <img
            key={`raw-${step}`}
            src={rawSrc}
            alt={productName}
            fetchPriority="high"
            className="ps-anim absolute inset-0 w-full h-full object-cover"
            style={{ animation: `ps-zoom ${STEP_MS + 600}ms ease-out both` }}
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.src.endsWith('/images/placeholder.webp')) img.src = '/images/placeholder.webp';
            }}
          />
          <img
            src={cookedSrc}
            alt={dishName ? `Cooked: ${dishName}` : `Cooked ${productName}`}
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover"
            style={{
              opacity: cooked ? 1 : 0,
              filter: cooked ? 'blur(0)' : 'blur(14px)',
              transform: cooked ? 'scale(1.06)' : 'scale(1.14)',
              transition: 'opacity 900ms ease, filter 900ms ease, transform 3600ms ease-out'
            }}
          />
        </div>
        <div className="absolute inset-0 bg-linear-to-t from-black/85 via-black/20 to-black/40" />

        <Effects key={step} kind={current.kind} />

        {/* Story progress bars */}
        <div className="absolute top-3 inset-x-3 flex gap-1.5" aria-hidden="true">
          {steps.map((s, i) => (
            <span key={s.title} className="h-1 flex-1 rounded-full bg-white/30 overflow-hidden">
              <span
                key={i === step ? `on-${step}` : `s-${i}`}
                className="ps-anim block h-full w-full origin-left bg-white"
                style={
                  i < step || (i === step && !playing && step === last)
                    ? undefined
                    : i === step
                      ? { animation: `ps-fill ${STEP_MS}ms linear both`, transform: 'scaleX(0)' }
                      : { transform: 'scaleX(0)' }
                }
              />
            </span>
          ))}
        </div>

        {cookingTime && current.kind === 'cook' && (
          <span className="absolute right-3 top-8 px-2.5 py-1 rounded-full bg-white/90 text-neutral-900 text-xs font-bold">{cookingTime}</span>
        )}

        {/* Caption */}
        <div key={`cap-${step}`} className="ps-anim absolute inset-x-0 bottom-0 p-4 pr-[4.5rem] sm:p-5 sm:pr-[4.5rem] text-white" style={{ animation: 'ps-rise 600ms ease-out both' }}>
          <p className="text-xs font-bold tracking-widest text-white/80">STEP {step + 1} OF {steps.length}</p>
          <p className="text-2xl sm:text-3xl font-black leading-tight">{title}</p>
          <p className="text-sm sm:text-base text-white/90 mt-1 max-w-md">{current.text}</p>
        </div>

        <button
          type="button"
          aria-label={playing ? 'Pause the story' : 'Play the story'}
          onPointerDown={e => e.stopPropagation()}
          onPointerUp={e => e.stopPropagation()}
          onClick={() => {
            if (playing) setPlaying(false);
            else { if (step === last) go(0); setPlaying(true); }
          }}
          className="absolute right-3 bottom-3 w-11 h-11 rounded-full bg-white/90 text-neutral-900 flex items-center justify-center shadow-lg cursor-pointer active:scale-95"
        >
          {playing ? <Pause className="w-5 h-5" aria-hidden="true" /> : <Play className="w-5 h-5" aria-hidden="true" />}
        </button>
      </div>

      <ol className="sr-only" aria-label="From cut to plate">
        {steps.map((s, i) => (
          <li key={s.title}>{i + 1}. {s.title}. {s.text}</li>
        ))}
      </ol>
    </div>
  );
}

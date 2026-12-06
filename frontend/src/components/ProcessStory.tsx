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

const STEP_MS = 3200;

const CSS = `
@keyframes ps-drift-raw { from { transform: scale(1.04) translate(0, 0); } to { transform: scale(1.16) translate(-2.5%, -1.5%); } }
@keyframes ps-drift-cooked { from { transform: scale(1.14) translate(2%, 0); } to { transform: scale(1.03) translate(0, 1.5%); } }
@keyframes ps-fill { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes ps-sheen { from { transform: translateX(-120%) skewX(-18deg); } to { transform: translateX(260%) skewX(-18deg); } }
@keyframes ps-glow { 0%, 100% { opacity: 0.35; transform: scale(1); } 50% { opacity: 0.7; transform: scale(1.08); } }
@keyframes ps-wisp { 0% { transform: translateY(20px) scale(0.9); opacity: 0; } 30% { opacity: 0.2; } 100% { transform: translateY(-170px) scale(1.5); opacity: 0; } }
@keyframes ps-rise { from { transform: translateY(18px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
@keyframes ps-line { from { transform: scaleX(0); } to { transform: scaleX(1); } }
.ps-anim { animation-fill-mode: both; }
.ps-paused .ps-anim, .ps-paused.ps-anim { animation-play-state: paused !important; }
@media (prefers-reduced-motion: reduce) { .ps-anim { animation: none !important; } }
`;

function Effects({ kind }: { kind: StepKind }) {
  if (kind === 'cut' || kind === 'serve') {
    // One soft band of light crosses the photo, like a light catching a fresh cut.
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div
          className="ps-anim absolute inset-y-0 -left-1/3 w-1/3"
          style={{
            background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.28), transparent)',
            animation: `ps-sheen ${kind === 'serve' ? 2200 : 1800}ms ease-in-out 450ms both`
          }}
        />
      </div>
    );
  }
  if (kind === 'cook') {
    // A warm glow that breathes, with a few very faint wisps of steam.
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div
          className="ps-anim absolute inset-0"
          style={{
            background: 'radial-gradient(ellipse 80% 55% at 50% 105%, rgba(255,140,60,0.55), transparent 70%)',
            animation: 'ps-glow 2400ms ease-in-out infinite'
          }}
        />
        {[18, 38, 58, 76].map((x, i) => (
          <span
            key={x}
            className="ps-anim absolute bottom-24 rounded-full bg-white blur-2xl"
            style={{
              left: `${x}%`,
              width: 90,
              height: 90,
              animation: `ps-wisp ${3400 + i * 500}ms ease-out ${i * 650}ms infinite`
            }}
          />
        ))}
      </div>
    );
  }
  // season: no overlay. The photo drifts, the caption does the work.
  return null;
}

/**
 * "From cut to plate": a full-width story that plays on its own when first seen.
 * Slow cinematic drift on the photo, a light touch of effect per step, large calm type
 * and story-style progress bars. Tap the left or right side to go back or forward,
 * hold to pause. Each product has its own steps.
 */
export default function ProcessStory({ productId, productName, rawSrc, cookedSrc, dishName, cookingTime }: ProcessStoryProps) {
  const steps = PROCESS_STEPS[productId] ?? [];
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [held, setHeld] = useState(false);
  const [run, setRun] = useState(0);
  const [everCooked, setEverCooked] = useState(false);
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

  // Moves to a step. The cooked photo is mounted the first time a cooking step is reached,
  // so its drift starts then and does not restart.
  function goTo(i: number) {
    const n = Math.min(steps.length - 1, Math.max(0, i));
    setStep(n);
    const k = steps[n]?.kind;
    if (k === 'serve') setEverCooked(true);
  }

  // One pass through the steps, then it rests on the finished dish.
  useEffect(() => {
    if (!playing || held || steps.length === 0) return;
    const t = window.setTimeout(() => {
      if (step < last) goTo(step + 1); else setPlaying(false);
    }, STEP_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, held, step, last, steps.length]);

  if (steps.length === 0) return null;

  const current = steps[step];
  // The finished dish appears only at the last step. Cooking steps stay on the raw cut,
  // because the dish is not finished yet and we only have two real photos per product.
  const cooked = current.kind === 'serve';
  const paused = !playing || held;
  const title = current.kind === 'serve' && dishName ? dishName : current.title;
  const total = steps.length * STEP_MS + 1200;

  const go = goTo;
  const replay = () => { setRun(r => r + 1); setEverCooked(false); setStep(0); setPlaying(true); };
  const onTap = (clientX: number) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r) return;
    const left = clientX - r.left < r.width * 0.35;
    if (left) go(step - 1);
    else if (step === last && !playing) replay(); else go(step + 1);
  };

  return (
    <div data-testid="process-story">
      <style>{CSS}</style>
      <div
        ref={boxRef}
        className={`relative aspect-4/5 lg:aspect-4/3 rounded-3xl overflow-hidden bg-neutral-900 select-none touch-pan-y ${paused ? 'ps-paused' : ''}`}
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
        {/* Raw photo underneath; the cooked photo melts in over it at the cooking step */}
        <div className="absolute inset-0 overflow-hidden">
          <img
            key={`raw-${run}`}
            src={rawSrc}
            alt={productName}
            fetchPriority="high"
            className="ps-anim absolute inset-0 w-full h-full object-cover"
            style={{ animation: `ps-drift-raw ${total}ms linear both` }}
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.src.endsWith('/images/placeholder.webp')) img.src = '/images/placeholder.webp';
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              opacity: cooked ? 1 : 0,
              filter: cooked ? 'blur(0)' : 'blur(16px)',
              transition: 'opacity 1100ms ease, filter 1100ms ease'
            }}
          >
            {(everCooked || cooked) && (
              <img
                key={`cooked-${run}`}
                src={cookedSrc}
                alt={dishName ? `Cooked: ${dishName}` : `Cooked ${productName}`}
                decoding="async"
                className="ps-anim absolute inset-0 w-full h-full object-cover"
                style={{ animation: `ps-drift-cooked ${total}ms linear both` }}
              />
            )}
          </div>
        </div>
        {/* Soft top and bottom shading so the type is always readable */}
        <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/10 to-black/35" />

        <Effects key={step} kind={current.kind} />

        {/* Story progress bars */}
        <div className="absolute top-4 inset-x-4 flex gap-1.5" aria-hidden="true">
          {steps.map((s, i) => (
            <span key={s.title} className="h-[3px] flex-1 rounded-full bg-white/25 overflow-hidden">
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
          <span className="absolute right-4 top-9 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/30 text-white text-xs font-semibold">{cookingTime}</span>
        )}

        {/* Caption */}
        <div key={`cap-${step}`} className="absolute inset-x-0 bottom-0 p-5 sm:p-6 pr-20 text-white">
          <div className="flex items-center gap-3 mb-2">
            <span className="ps-anim text-xs font-semibold tracking-[0.25em] text-white/85" style={{ animation: 'ps-rise 700ms ease-out both' }}>
              {String(step + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}
            </span>
            <span className="ps-anim h-px w-12 origin-left bg-white/60" style={{ animation: 'ps-line 900ms ease-out 150ms both' }} />
          </div>
          <p className="ps-anim text-3xl sm:text-4xl font-black leading-[1.05] tracking-tight" style={{ animation: 'ps-rise 800ms ease-out 100ms both' }}>{title}</p>
          <p className="ps-anim text-sm sm:text-base text-white/90 mt-2 max-w-sm leading-relaxed" style={{ animation: 'ps-rise 800ms ease-out 250ms both' }}>{current.text}</p>
          <span className="sr-only">STEP {step + 1} OF {steps.length}</span>
        </div>

        <button
          type="button"
          aria-label={playing ? 'Pause the story' : 'Play the story'}
          onPointerDown={e => e.stopPropagation()}
          onPointerUp={e => e.stopPropagation()}
          onClick={() => {
            if (playing) setPlaying(false);
            else if (step === last) replay(); else setPlaying(true);
          }}
          className="absolute right-4 bottom-4 w-11 h-11 rounded-full bg-white/15 backdrop-blur-md border border-white/30 text-white flex items-center justify-center cursor-pointer active:scale-95"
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

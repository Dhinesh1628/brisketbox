import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X } from 'lucide-react';
import type { CookStep } from '../data/cookSteps';

interface CookModeProps {
  productName: string;
  steps: CookStep[];
  /** The product's own photo and recipe words, shown faintly behind the steps. */
  backdrop?: { image?: string; words: string[] };
  onClose: () => void;
}

interface TimerState {
  /** When it will hit zero (ms since epoch) while running; null when paused or not started. */
  endAt: number | null;
  /** Milliseconds left while paused or not started. */
  left: number;
  finished: boolean;
}

const fmt = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

type AudioCtor = typeof AudioContext;

/**
 * Full-screen, one-step-at-a-time cooking guide. Big text and big timers so it works with wet
 * hands. Swipe or use the buttons or arrow keys. Timers use the clock, so they stay right even
 * if the phone sleeps the page for a moment, and the screen is kept awake while this is open.
 */
export default function CookMode({ productName, steps, backdrop, onClose }: CookModeProps) {
  const [step, setStep] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [timers, setTimers] = useState<Record<number, TimerState>>({});
  const dialogRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const swipeX = useRef<number | null>(null);
  const last = steps.length - 1;
  const current = steps[step];

  const timerFor = (i: number): TimerState | null => {
    const s = steps[i];
    if (!s?.seconds) return null;
    return timers[i] ?? { endAt: null, left: s.seconds * 1000, finished: false };
  };
  const remaining = (t: TimerState) => (t.endAt ? Math.max(0, t.endAt - now) : t.left);

  const go = useCallback((i: number) => setStep(Math.min(last, Math.max(0, i))), [last]);

  const beep = useCallback(() => {
    try {
      const ctx = audioRef.current;
      if (ctx) {
        [0, 0.35, 0.7].forEach(offset => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = 880;
          gain.gain.setValueAtTime(0.2, ctx.currentTime + offset);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.25);
          osc.connect(gain).connect(ctx.destination);
          osc.start(ctx.currentTime + offset);
          osc.stop(ctx.currentTime + offset + 0.3);
        });
      }
      navigator.vibrate?.([300, 150, 300, 150, 300]);
    } catch { /* sound and vibration are only a bonus */ }
  }, []);

  // Tick once a quarter second while any timer is running. Finish timers that reach zero.
  const anyRunning = Object.values(timers).some(t => t.endAt !== null);
  useEffect(() => {
    if (!anyRunning) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      setTimers(prev => {
        let changed = false;
        const next: Record<number, TimerState> = { ...prev };
        for (const [k, v] of Object.entries(prev)) {
          if (v.endAt !== null && v.endAt <= t) {
            next[Number(k)] = { endAt: null, left: 0, finished: true };
            changed = true;
            beep();
          }
        }
        return changed ? next : prev;
      });
    }, 250);
    return () => clearInterval(id);
  }, [anyRunning, beep]);

  // Keep the screen awake, lock page scroll behind it, and give focus back on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      try { lock = (await navigator.wakeLock?.request('screen')) ?? null; } catch { /* not supported or denied */ }
    };
    request();
    const onVisible = () => { if (document.visibilityState === 'visible') request(); };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      lock?.release().catch(() => {});
      document.body.style.overflow = prevOverflow;
      audioRef.current?.close().catch(() => {});
      opener?.focus?.();
    };
  }, []);

  // Listen on the whole page, not the dialog: focus can fall to the page when a button becomes disabled.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(step + 1);
      else if (e.key === 'ArrowLeft') go(step - 1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [step, go, onClose]);

  const startOrPause = () => {
    const t = timerFor(step);
    if (!t) return;
    if (!audioRef.current) {
      const Ctor: AudioCtor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
      if (Ctor) audioRef.current = new Ctor();
    }
    audioRef.current?.resume?.().catch(() => {});
    const t0 = Date.now();
    setNow(t0);
    setTimers(prev => {
      const cur = prev[step] ?? t;
      if (cur.endAt) return { ...prev, [step]: { endAt: null, left: Math.max(0, cur.endAt - t0), finished: false } };
      const left = cur.finished || cur.left <= 0 ? (current.seconds ?? 0) * 1000 : cur.left;
      return { ...prev, [step]: { endAt: t0 + left, left, finished: false } };
    });
  };

  const reset = () => {
    if (!current.seconds) return;
    setTimers(prev => ({ ...prev, [step]: { endAt: null, left: current.seconds! * 1000, finished: false } }));
  };

  const timer = timerFor(step);
  const left = timer ? remaining(timer) : 0;
  const running = !!timer?.endAt;
  const finished = !!timer?.finished;
  const otherRunning = Object.entries(timers)
    .filter(([k, v]) => Number(k) !== step && v.endAt !== null)
    .map(([k, v]) => ({ i: Number(k), left: remaining(v) }))[0];

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Cook mode: ${productName}`}
      tabIndex={-1}
      className="fixed inset-0 z-[100] flex flex-col bg-neutral-950 text-white outline-none"
      data-testid="cook-mode"
    >
      {/* Background: the product photo (blurred, dim, drifting) and huge faint recipe words */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true" data-testid="cook-backdrop">
        {backdrop?.image && (
          <img
            src={backdrop.image}
            alt=""
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover opacity-70"
            style={{ filter: 'blur(7px) saturate(1.2)', animation: 'cook-drift 40s ease-in-out infinite alternate' }}
          />
        )}
        <div className="absolute inset-0 bg-linear-to-b from-neutral-950/75 via-neutral-950/30 to-neutral-950/90" />
        {backdrop && backdrop.words.length > 0 && (
          <div className="absolute inset-0 flex flex-col justify-around py-10">
            {[0, 1, 2, 3].map(row => {
              const text = backdrop.words.map((_, k) => backdrop.words[(k + row) % backdrop.words.length]).join('   ·   ');
              return (
                <div key={row} className="whitespace-nowrap" style={{ animation: `${row % 2 ? 'cook-slide-r' : 'cook-slide-l'} ${70 + row * 15}s linear infinite` }}>
                  <span
                    className="text-[22vw] sm:text-[12vw] font-black leading-none text-transparent"
                    style={{ WebkitTextStroke: '1.5px rgba(255,255,255,0.09)' }}
                  >
                    {text}   ·   {text}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="relative flex items-center gap-3 px-4 pt-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close cook mode"
          className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center cursor-pointer active:scale-95"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-widest text-white/70 truncate">COOKING {productName.toUpperCase()}</p>
          <p className="text-sm font-bold" data-testid="cook-step-count">Step {step + 1} of {steps.length}</p>
        </div>
      </div>

      <div className="relative flex gap-1.5 px-4 pt-3" aria-hidden="true">
        {steps.map((s, i) => (
          <span key={s.title} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i <= step ? 'bg-white' : 'bg-white/25'}`} />
        ))}
      </div>

      {otherRunning && (
        <button
          type="button"
          onClick={() => go(otherRunning.i)}
          className="relative mx-4 mt-3 min-h-[44px] rounded-xl bg-white/10 px-3 text-sm font-semibold text-left cursor-pointer"
        >
          Timer running: {steps[otherRunning.i].title} · {fmt(otherRunning.left)}
        </button>
      )}

      <div
        className="relative flex-1 flex flex-col justify-center px-6 gap-4 overflow-y-auto touch-pan-y"
        onPointerDown={e => { swipeX.current = e.clientX; }}
        onPointerUp={e => {
          const x0 = swipeX.current;
          swipeX.current = null;
          if (x0 === null) return;
          const dx = e.clientX - x0;
          if (dx < -60) go(step + 1);
          else if (dx > 60) go(step - 1);
        }}
      >
        <div key={step} className="space-y-3" style={{ animation: 'cook-in 350ms ease-out both', textShadow: '0 2px 14px rgba(0,0,0,0.75)' }}>
          <p className="text-sm font-semibold tracking-[0.25em] text-white/60">{String(step + 1).padStart(2, '0')}</p>
          <h2 className="text-4xl sm:text-5xl font-black leading-tight tracking-tight" data-testid="cook-step-title">{current.title}</h2>
          <p className="text-xl sm:text-2xl text-white/90 leading-snug max-w-xl">{current.text}</p>
        </div>

        {timer && (
          <div className="space-y-3">
            <p
              className={`text-7xl sm:text-8xl font-black tabular-nums tracking-tight ${finished ? 'text-emerald-300 animate-pulse' : ''}`}
              data-testid="cook-timer"
              aria-hidden="true"
            >
              {fmt(left)}
            </p>
            <span className="sr-only" role="timer">{fmt(left)}</span>
            <p className="text-lg font-bold text-emerald-300 min-h-7" aria-live="assertive" data-testid="cook-timer-done">
              {finished ? 'Time is up. Check it now.' : ''}
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={startOrPause}
                className="flex-1 min-h-[56px] rounded-2xl bg-white text-neutral-950 text-lg font-black flex items-center justify-center gap-2 cursor-pointer active:scale-95"
              >
                {running ? <Pause className="w-5 h-5" aria-hidden="true" /> : <Play className="w-5 h-5" aria-hidden="true" />}
                {running ? 'Pause timer' : finished ? 'Restart timer' : left < (current.seconds ?? 0) * 1000 ? 'Resume timer' : 'Start timer'}
              </button>
              <button
                type="button"
                onClick={reset}
                aria-label="Reset timer"
                className="w-14 min-h-[56px] rounded-2xl bg-white/10 flex items-center justify-center cursor-pointer active:scale-95"
              >
                <RotateCcw className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="relative flex gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => go(step - 1)}
          disabled={step === 0}
          aria-label="Previous step"
          className="w-16 min-h-[60px] rounded-2xl bg-white/10 flex items-center justify-center cursor-pointer disabled:opacity-30 active:scale-95"
        >
          <ChevronLeft className="w-6 h-6" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => (step === last ? onClose() : go(step + 1))}
          className="btn-buy-primary flex-1 min-h-[60px] rounded-2xl text-lg font-black flex items-center justify-center gap-2 cursor-pointer active:scale-95"
        >
          {step === last ? 'Done. Enjoy!' : 'Next step'}
          {step !== last && <ChevronRight className="w-5 h-5" aria-hidden="true" />}
        </button>
      </div>

      <style>{`@keyframes cook-in { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } } @keyframes cook-drift { from { transform: scale(1.25) translate(-3%, -2%); } to { transform: scale(1.4) translate(3%, 2%); } } @keyframes cook-slide-l { from { transform: translateX(0); } to { transform: translateX(-50%); } } @keyframes cook-slide-r { from { transform: translateX(-50%); } to { transform: translateX(0); } } @media (prefers-reduced-motion: reduce) { [data-testid="cook-mode"] * { animation: none !important; } }`}</style>
    </div>
  );
}

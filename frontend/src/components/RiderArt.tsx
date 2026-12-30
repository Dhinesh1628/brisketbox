import { useEffect } from 'react';

/**
 * Rider app artwork: a BrisketBox rider on a scooter with a cold box, the opening splash
 * (scooter riding along a road) and the "Signing you in…" loader. Plain SVG + CSS, no images.
 */

const KEYFRAMES = `
@keyframes bbr-ride { 0% { transform: translateX(-130%); } 55% { transform: translateX(0); } 100% { transform: translateX(0); } }
@keyframes bbr-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
@keyframes bbr-road { from { transform: translateX(0); } to { transform: translateX(-48px); } }
@keyframes bbr-fade-up { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
@keyframes bbr-spin { to { transform: rotate(360deg); } }
@keyframes bbr-fade-out { to { opacity: 0; visibility: hidden; } }
.bbr-road { width: calc(100% + 48px); will-change: transform; }
.bbr-wheel { transform-box: fill-box; transform-origin: center; animation: bbr-spin .6s linear infinite; }
@media (prefers-reduced-motion: reduce) {
  .bbr-anim, .bbr-wheel, .bbr-road { animation: none !important; }
}
`;

const Styles = () => <style>{KEYFRAMES}</style>;

/** A rider on a scooter carrying a crimson BrisketBox cold box (side view, facing right). */
export function RiderScooter({ className = '', spinWheels = false }: { className?: string; spinWheels?: boolean }) {
  const wheel = (cx: number) => (
    <g>
      <circle cx={cx} cy="150" r="22" fill="#1e293b" />
      <g className={spinWheels ? 'bbr-wheel' : undefined}>
        <circle cx={cx} cy="150" r="10" fill="#cbd5e1" />
        <rect x={cx - 1.5} y="140" width="3" height="20" rx="1.5" fill="#64748b" />
        <rect x={cx - 10} y="148.5" width="20" height="3" rx="1.5" fill="#64748b" />
      </g>
    </g>
  );
  return (
    <svg viewBox="0 0 230 180" className={className} role="img" aria-label="BrisketBox rider on a scooter">
      {/* shadow */}
      <ellipse cx="115" cy="173" rx="92" ry="5" fill="#0f172a" opacity=".12" />
      {wheel(55)}
      {wheel(178)}
      {/* scooter body */}
      <path d="M40 150 Q40 122 70 120 L120 120 L142 98 L156 98 L150 120 Q192 122 200 150 Z" fill="#d11243" />
      <path d="M70 120 L120 120 L118 132 L72 132 Z" fill="#b80f3b" />
      {/* steering column and handlebar */}
      <path d="M150 120 L160 70" stroke="#334155" strokeWidth="6" strokeLinecap="round" />
      <path d="M152 68 L172 66" stroke="#334155" strokeWidth="6" strokeLinecap="round" />
      <circle cx="171" cy="80" r="5" fill="#ffe4e6" />
      {/* cold box */}
      <rect x="24" y="66" width="58" height="52" rx="8" fill="#b80f3b" />
      <rect x="24" y="66" width="58" height="12" rx="6" fill="#8f0a2c" />
      <text x="53" y="105" textAnchor="middle" fontSize="18" fontWeight="900" fill="#fff" fontFamily="system-ui, sans-serif">BB</text>
      {/* rider: leg, body, arm, head with helmet */}
      <path d="M96 118 L118 118 L128 136" stroke="#1e3a8a" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M90 118 Q92 80 112 66 L126 74 Q114 92 112 118 Z" fill="#d11243" />
      <path d="M118 74 L150 70" stroke="#d11243" strokeWidth="9" strokeLinecap="round" />
      <circle cx="151" cy="69" r="5" fill="#f2c9a0" />
      <circle cx="120" cy="50" r="15" fill="#f2c9a0" />
      <path d="M104 50 Q104 30 122 30 Q138 31 137 48 L104 50 Z" fill="#8f0a2c" />
      <path d="M130 44 L141 46" stroke="#8f0a2c" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

/** Opening animation: the scooter rides in along a road, then the name appears. Calls onDone after ~2.4s. */
export function RiderSplash({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(onDone, reduce ? 600 : 2600);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <div
      className="bbr-anim fixed inset-0 z-[100] bg-white flex flex-col items-center justify-center px-6"
      style={{ animation: 'bbr-fade-out .35s ease-in 2.25s forwards' }}
      onClick={onDone}
      aria-label="BrisketBox Rider is starting"
    >
      <Styles />
      <div className="w-full max-w-xs overflow-hidden">
        <div className="bbr-anim" style={{ animation: 'bbr-ride 1.4s cubic-bezier(.2,.8,.2,1) forwards' }}>
          <div className="bbr-anim" style={{ animation: 'bbr-bob .5s ease-in-out infinite' }}>
            <RiderScooter spinWheels className="w-full h-auto" />
          </div>
        </div>
        <div className="h-1.5 mt-1 overflow-hidden rounded-full">
          <div
            className="bbr-road h-1.5"
            style={{ backgroundImage: 'repeating-linear-gradient(90deg, #cbd5e1 0 24px, transparent 24px 48px)', animation: 'bbr-road .5s linear infinite' }}
          />
        </div>
      </div>
      <div className="bbr-anim text-center mt-8 opacity-0" style={{ animation: 'bbr-fade-up .5s ease-out 1.1s forwards' }}>
        <span className="block text-3xl font-black tracking-tight text-slate-900">
          Brisket<span className="text-[#d11243]">Box</span>
        </span>
        <span className="block text-sm font-bold text-[#b80f3b] mt-0.5">Rider</span>
        <span className="block text-xs text-slate-500 mt-3">Deliver fresh meat around your city</span>
      </div>
    </div>
  );
}

/** Full-screen "please wait" overlay with the scooter riding on a moving road. */
export function RiderLoading({ label = 'Signing you in…' }: { label?: string }) {
  return (
    <div className="fixed inset-0 z-[90] bg-white/90 flex flex-col items-center justify-center" role="status" aria-live="polite">
      <Styles />
      <div className="w-56">
        <div className="bbr-anim" style={{ animation: 'bbr-bob .45s ease-in-out infinite' }}>
          <RiderScooter spinWheels className="w-full h-auto" />
        </div>
        <div className="h-1.5 mt-1 overflow-hidden rounded-full">
          <div
            className="bbr-road h-1.5"
            style={{ backgroundImage: 'repeating-linear-gradient(90deg, #fecdd3 0 24px, transparent 24px 48px)', animation: 'bbr-road .4s linear infinite' }}
          />
        </div>
      </div>
      <span className="mt-5 text-sm font-bold text-slate-700">{label}</span>
    </div>
  );
}

import { useEffect } from 'react';

/**
 * Customer app artwork: a happy customer at their front door as a chilled
 * BrisketBox arrives, the opening splash and the "Signing you in…" loader.
 * Plain SVG + CSS, no images.
 *
 * CSS animations sit on wrapper <g>s without a `transform` attribute, because a
 * CSS transform would replace the attribute and throw the shape out of place.
 */

const KEYFRAMES = `
@keyframes bbc-enter { from { opacity: 0; transform: translateY(14px) scale(.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes bbc-box-arrive { 0% { transform: translateX(90px); opacity: 0; } 70% { transform: translateX(-5px); opacity: 1; } 100% { transform: translateX(0); opacity: 1; } }
@keyframes bbc-box-bounce { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
@keyframes bbc-steam { 0% { transform: translateY(4px); opacity: 0; } 30% { opacity: .9; } 100% { transform: translateY(-16px); opacity: 0; } }
@keyframes bbc-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
@keyframes bbc-wave { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(18deg); } }
@keyframes bbc-fade-up { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
@keyframes bbc-fade-out { to { opacity: 0; visibility: hidden; } }
@keyframes bbc-road { from { background-position: 0 0; } to { background-position: -48px 0; } }
@media (prefers-reduced-motion: reduce) { .bbc-anim { animation: none !important; opacity: 1 !important; } }
`;

const Styles = () => <style>{KEYFRAMES}</style>;

export function CustomerSceneSvg({ className = '', animate = false }: { className?: string; animate?: boolean }) {
  const anim = (animation: string) => (animate ? { className: 'bbc-anim', style: { animation } } : {});

  return (
    <svg viewBox="0 0 320 240" className={className} aria-hidden="true">
      <circle cx="160" cy="120" r="112" fill="#ecfdf5" />
      <ellipse cx="160" cy="212" rx="140" ry="9" fill="#d1fae5" />

      {/* House */}
      <rect x="45" y="82" width="170" height="128" rx="6" fill="#fef3c7" />
      <path d="M32 88 L130 30 L228 88 Z" fill="#d11243" stroke="#d11243" strokeWidth="8" strokeLinejoin="round" />
      <circle cx="130" cy="64" r="11" fill="#fff" />
      <text x="130" y="68" textAnchor="middle" fontSize="11" fontWeight="900" fill="#d11243" fontFamily="system-ui, sans-serif">BB</text>

      {/* Window */}
      <rect x="62" y="112" width="40" height="36" rx="5" fill="#bae6fd" stroke="#047857" strokeWidth="4" />
      <path d="M82 112 V148 M62 130 H102" stroke="#047857" strokeWidth="2.5" />

      {/* Open doorway, with the door swung to one side */}
      <rect x="120" y="104" width="62" height="106" rx="4" fill="#fde68a" />
      <path d="M120 104 L105 112 V216 L120 210 Z" fill="#047857" />
      <circle cx="109" cy="165" r="2.5" fill="#fde68a" />

      {/* Customer waving */}
      <path d="M139 208 V188 M159 208 V188" stroke="#334155" strokeWidth="9" strokeLinecap="round" />
      <rect x="132" y="150" width="34" height="44" rx="13" fill="#10b981" />
      <path d="M163 160 L174 180" stroke="#10b981" strokeWidth="8" strokeLinecap="round" />
      <g className="bbc-anim" style={{ animation: animate ? 'bbc-wave .8s ease-in-out infinite' : undefined, transformOrigin: '136px 160px' }}>
        <path d="M136 160 L122 140" stroke="#10b981" strokeWidth="8" strokeLinecap="round" />
        <circle cx="121" cy="137" r="5" fill="#e8b08a" />
      </g>
      <circle cx="149" cy="134" r="15" fill="#e8b08a" />
      <path d="M134 134 Q134 116 150 118 Q166 118 164 136 Q158 124 148 126 Q140 127 134 134 Z" fill="#334155" />
      <circle cx="144" cy="136" r="1.8" fill="#334155" />
      <circle cx="155" cy="136" r="1.8" fill="#334155" />
      <path d="M144 142 Q149.5 147 155 142" fill="none" stroke="#334155" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="112" y="208" width="78" height="7" rx="3" fill="#94a3b8" />

      {/* Chilled BrisketBox arriving */}
      <g {...anim('bbc-box-arrive 1s cubic-bezier(.2,.8,.2,1) .3s both')}>
        <rect x="197" y="166" width="86" height="48" rx="7" fill="#d11243" />
        <rect x="193" y="154" width="94" height="16" rx="6" fill="#9f0e33" />
        <rect x="228" y="149" width="24" height="8" rx="4" fill="#334155" />
        <text x="240" y="195" textAnchor="middle" fontSize="13" fontWeight="900" fill="#fff" fontFamily="system-ui, sans-serif">BrisketBox</text>
        <text x="240" y="207" textAnchor="middle" fontSize="7" fontWeight="700" fill="#fecdd3" fontFamily="system-ui, sans-serif">KEPT CHILLED</text>
      </g>

      {/* Frost rising from the box */}
      {[212, 240, 268].map((x, i) => (
        <g key={x} {...anim(`bbc-steam 1.6s ease-out ${1 + i * 0.35}s infinite both`)}>
          <path d={`M${x} 142 q-7 -7 0 -14 q7 -7 0 -14`} fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
        </g>
      ))}

      {/* Floating hearts */}
      <g {...anim('bbc-float 1.8s ease-in-out infinite')}>
        <path d="M243 72 c-8 -12 -24 0 0 17 c24 -17 8 -29 0 -17 Z" fill="#fb7185" />
      </g>
      <g {...anim('bbc-float 1.8s ease-in-out .6s infinite')}>
        <path d="M272 105 c-5 -7 -14 0 0 10 c14 -10 5 -17 0 -10 Z" fill="#10b981" />
      </g>
    </svg>
  );
}

/** Opening animation: plays once per app open (~2.8s, tap to skip). */
export function CustomerSplash({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(onDone, reduce ? 600 : 2800);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <div
      className="bbc-anim fixed inset-0 z-[100] bg-white flex flex-col items-center justify-center px-6"
      style={{ animation: 'bbc-fade-out .35s ease-in 2.45s forwards' }}
      onClick={onDone}
      aria-label="BrisketBox Customer is starting"
    >
      <Styles />
      <div className="w-full max-w-xs">
        <div className="bbc-anim" style={{ animation: 'bbc-enter .8s cubic-bezier(.2,.8,.2,1) both' }}>
          <CustomerSceneSvg animate className="w-full h-auto" />
        </div>
      </div>
      <div className="bbc-anim text-center mt-6" style={{ animation: 'bbc-fade-up .5s ease-out 1s both' }}>
        <span className="block text-3xl font-black tracking-tight text-slate-900">
          Brisket<span className="text-[#d11243]">Box</span>
        </span>
        <span className="block text-sm font-bold text-emerald-700 mt-0.5">Customer</span>
        <span className="block text-xs text-slate-500 mt-3">Fresh cuts delivered to your door</span>
      </div>
    </div>
  );
}

/** Full-screen "please wait" overlay while signing in. */
export function CustomerLoading({ label = 'Signing you in…' }: { label?: string }) {
  return (
    <div className="fixed inset-0 z-[90] bg-white/80 backdrop-blur-sm flex flex-col items-center justify-center" role="status" aria-live="polite">
      <Styles />
      <div className="w-64">
        <div className="bbc-anim" style={{ animation: 'bbc-box-bounce 1.5s ease-in-out infinite' }}>
          <CustomerSceneSvg animate className="w-full h-auto" />
        </div>
        <div
          className="bbc-anim h-1.5 rounded-full mt-2"
          style={{ backgroundImage: 'repeating-linear-gradient(90deg, #6ee7b7 0 24px, transparent 24px 48px)', animation: 'bbc-road .4s linear infinite' }}
        />
      </div>
      <span className="mt-5 text-sm font-bold text-slate-700">{label}</span>
    </div>
  );
}
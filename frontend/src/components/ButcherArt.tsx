import { useEffect } from 'react';

/**
 * Butcher partner app artwork: a BrisketBox partner butcher at a hygienic prep station
 * with a digital scale and cold box, the opening splash, and the "Signing you in…" loader.
 * Plain SVG + CSS, no images.
 */

const KEYFRAMES = `
@keyframes bbb-enter { 0% { opacity: 0; transform: translateY(14px) scale(.96); } 60% { opacity: 1; transform: translateY(0) scale(1); } 100% { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes bbb-prep { 0%, 100% { transform: rotate(0deg) translateY(0); } 50% { transform: rotate(-7deg) translateY(-3px); } }
@keyframes bbb-bar { from { background-position: 0 0; } to { background-position: -48px 0; } }
@keyframes bbb-fade-up { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
@keyframes bbb-pulse { 0%, 100% { opacity: .75; } 50% { opacity: 1; } }
@keyframes bbb-fade-out { to { opacity: 0; visibility: hidden; } }
.bbb-knife { transform-box: fill-box; transform-origin: 85% 65%; animation: bbb-prep .75s ease-in-out infinite; }
.bbb-led { animation: bbb-pulse 1.1s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .bbb-anim, .bbb-knife, .bbb-led { animation: none !important; }
}
`;

const Styles = () => <style>{KEYFRAMES}</style>;

/** A BrisketBox partner butcher at a clean prep bench with a digital scale and crimson cold box. */
export function ButcherStationSvg({ className = '', animate = false }: { className?: string; animate?: boolean }) {
  return (
    <svg viewBox="0 0 240 180" className={className} role="img" aria-label="BrisketBox partner butcher station">
      {/* floor shadow */}
      <ellipse cx="120" cy="171" rx="96" ry="5" fill="#0f172a" opacity=".12" />

      {/* butcher character behind bench */}
      <circle cx="112" cy="48" r="15" fill="#f2c9a0" />
      {/* chef cap */}
      <path d="M96 44 Q96 26 112 25 Q128 26 128 44 Z" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1.5" />
      <rect x="97" y="42" width="30" height="6" rx="2" fill="#d11243" />
      {/* torso & crimson apron */}
      <path d="M84 114 Q86 72 112 66 Q138 72 140 114 Z" fill="#1e293b" />
      <path d="M94 74 L130 74 L134 114 L90 114 Z" fill="#d11243" />
      <rect x="104" y="84" width="16" height="10" rx="2" fill="#ffffff" opacity=".9" />

      {/* left gloved hand + animated cleaver */}
      <g className={animate ? 'bbb-knife' : undefined}>
        <path d="M134 80 L150 94" stroke="#1e293b" strokeWidth="8" strokeLinecap="round" />
        <circle cx="151" cy="95" r="5" fill="#0f172a" />
        <rect x="150" y="76" width="20" height="14" rx="2" fill="#94a3b8" />
        <rect x="148" y="88" width="10" height="4" rx="1.5" fill="#475569" />
      </g>

      {/* right gloved hand */}
      <path d="M90 82 L78 98" stroke="#1e293b" strokeWidth="8" strokeLinecap="round" />
      <circle cx="77" cy="100" r="5" fill="#0f172a" />

      {/* stainless prep bench */}
      <rect x="24" y="112" width="192" height="12" rx="4" fill="#cbd5e1" />
      <rect x="34" y="124" width="172" height="42" rx="6" fill="#334155" />

      {/* wooden cutting board */}
      <rect x="82" y="104" width="68" height="8" rx="3" fill="#b45309" />
      {/* fresh cut */}
      <ellipse cx="116" cy="101" rx="14" ry="5" fill="#e11d48" />
      <ellipse cx="118" cy="100" rx="8" ry="2.5" fill="#fda4af" opacity=".65" />

      {/* digital scale on right */}
      <rect x="160" y="96" width="44" height="16" rx="4" fill="#0f172a" />
      <rect x="165" y="99" width="24" height="7" rx="1.5" fill="#10b981" className={animate ? 'bbb-led' : undefined} />
      <rect x="164" y="92" width="36" height="4" rx="1.5" fill="#94a3b8" />

      {/* crimson BrisketBox cold box on left */}
      <rect x="28" y="74" width="46" height="38" rx="7" fill="#d11243" />
      <rect x="28" y="74" width="46" height="10" rx="5" fill="#9f1239" />
      <text x="51" y="102" textAnchor="middle" fontSize="14" fontWeight="900" fill="#fff" fontFamily="system-ui, sans-serif">BB</text>
    </svg>
  );
}

/** Opening animation: plays once per app open (~2.5s, tap to skip). */
export function ButcherSplash({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(onDone, reduce ? 600 : 2500);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <div
      className="bbb-anim fixed inset-0 z-[100] bg-white flex flex-col items-center justify-center px-6"
      style={{ animation: 'bbb-fade-out .35s ease-in 2.15s forwards' }}
      onClick={onDone}
      aria-label="BrisketBox Partner Station is starting"
    >
      <Styles />
      <div className="w-full max-w-xs overflow-hidden">
        <div className="bbb-anim" style={{ animation: 'bbb-enter .9s cubic-bezier(.2,.8,.2,1) forwards' }}>
          <ButcherStationSvg animate className="w-full h-auto" />
        </div>
        <div
          className="bbb-anim h-1.5 rounded-full mt-1"
          style={{ backgroundImage: 'repeating-linear-gradient(90deg, #fecdd3 0 24px, transparent 24px 48px)', animation: 'bbb-bar .55s linear infinite' }}
        />
      </div>
      <div className="bbb-anim text-center mt-8 opacity-0" style={{ animation: 'bbb-fade-up .5s ease-out .85s forwards' }}>
        <span className="block text-3xl font-black tracking-tight text-slate-900">
          Brisket<span className="text-[#d11243]">Box</span>
        </span>
        <span className="block text-sm font-bold text-[#d11243] mt-0.5">Partner Butcher Station</span>
        <span className="block text-xs text-slate-500 mt-3">Fresh cuts, digital scale tare &amp; cold-chain dispatch</span>
      </div>
    </div>
  );
}

/** Full-screen "please wait" overlay while signing into the butcher station. */
export function ButcherLoading({ label = 'Signing you in…' }: { label?: string }) {
  return (
    <div className="fixed inset-0 z-[90] bg-white/80 backdrop-blur-sm flex flex-col items-center justify-center" role="status" aria-live="polite">
      <Styles />
      <div className="w-56">
        <ButcherStationSvg animate className="w-full h-auto" />
        <div
          className="bbb-anim h-1.5 rounded-full mt-1"
          style={{ backgroundImage: 'repeating-linear-gradient(90deg, #fda4af 0 24px, transparent 24px 48px)', animation: 'bbb-bar .4s linear infinite' }}
        />
      </div>
      <span className="mt-5 text-sm font-bold text-slate-700">{label}</span>
    </div>
  );
}

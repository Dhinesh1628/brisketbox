import { useEffect } from 'react';

/**
 * Butcher partner app artwork: a little BrisketBox meat shop (striped awning, a butcher
 * chopping at the board, a glass display counter, a scale counting up and a frosty cold box),
 * the opening splash and the "Signing you in…" loader. Plain SVG + CSS, no images.
 */

const KEYFRAMES = `
@keyframes bbb-enter { from { opacity: 0; transform: translateY(14px) scale(.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes bbb-awning { from { transform: translateY(-110%); } to { transform: translateY(0); } }
@keyframes bbb-chop { 0%, 100% { transform: rotate(-32deg); } 45% { transform: rotate(-32deg); } 62% { transform: rotate(0deg); } 75% { transform: rotate(0deg); } }
@keyframes bbb-hop { 0%, 58%, 100% { transform: translateY(0); } 68% { transform: translateY(-6px); } }
@keyframes bbb-cycle { 0%, 31% { opacity: 1; } 34%, 100% { opacity: 0; } }
@keyframes bbb-mist { 0% { transform: translateY(0); opacity: 0; } 30% { opacity: .9; } 100% { transform: translateY(-14px); opacity: 0; } }
@keyframes bbb-bar { from { background-position: 0 0; } to { background-position: -48px 0; } }
@keyframes bbb-fade-up { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
@keyframes bbb-fade-out { to { opacity: 0; visibility: hidden; } }
.bbb-cleaver { transform-box: view-box; transform-origin: 140px 80px; animation: bbb-chop .9s ease-in infinite; }
.bbb-bits { transform-box: fill-box; animation: bbb-hop .9s ease-out infinite; }
.bbb-d1, .bbb-d2, .bbb-d3 { animation: bbb-cycle 3s steps(1, end) infinite; }
.bbb-d2 { animation-delay: -2s; }
.bbb-d3 { animation-delay: -1s; }
.bbb-mist { transform-box: fill-box; animation: bbb-mist 1.8s ease-out infinite; }
.bbb-awning { animation: bbb-awning .7s cubic-bezier(.2,.9,.3,1.2) both; }
@media (prefers-reduced-motion: reduce) {
  .bbb-anim, .bbb-cleaver, .bbb-bits, .bbb-d1, .bbb-d2, .bbb-d3, .bbb-mist, .bbb-awning { animation: none !important; }
}
`;

const Styles = () => <style>{KEYFRAMES}</style>;

const RED = '#d11243';
const DARK_RED = '#9f1239';
const SKIN = '#f2c9a0';

/** The BrisketBox partner meat shop: a butcher chopping behind a glass display counter. */
export function ButcherStationSvg({ className = '', animate = false }: { className?: string; animate?: boolean }) {
  const on = (cls: string) => (animate ? cls : undefined);
  return (
    <svg viewBox="0 0 240 180" className={className} role="img" aria-label="A BrisketBox partner butcher chopping meat in the shop">
      <Styles />
      {/* striped awning with scalloped edge */}
      <g className={on('bbb-awning')}>
        {Array.from({ length: 10 }, (_, i) => (
          <circle key={`s${i}`} cx={12 + i * 24} cy="18" r="12" fill={i % 2 ? '#fff' : RED} stroke={i % 2 ? '#fecdd3' : 'none'} />
        ))}
        {Array.from({ length: 10 }, (_, i) => (
          <rect key={`r${i}`} x={i * 24} y="0" width="24" height="18" fill={i % 2 ? '#fff' : RED} />
        ))}
      </g>

      {/* floor shadow */}
      <ellipse cx="120" cy="173" rx="102" ry="5" fill="#0f172a" opacity=".12" />

      {/* the butcher, behind the counter */}
      <rect x="116" y="69" width="8" height="7" fill={SKIN} />
      <path d="M96 118 Q96 80 120 74 Q144 80 144 118 Z" fill="#fff" stroke="#e2e8f0" strokeWidth="1.5" />
      <path d="M106 86 L134 86 L139 118 L101 118 Z" fill={RED} />
      <path d="M108 86 Q120 73 132 86" fill="none" stroke={RED} strokeWidth="3" />
      <rect x="112" y="95" width="16" height="10" rx="2" fill="#fff" opacity=".92" />
      <text x="120" y="103" textAnchor="middle" fontSize="7" fontWeight="900" fill={RED} fontFamily="system-ui, sans-serif">BB</text>
      {/* head: face, rosy cheeks, moustache and a butcher's cap */}
      <circle cx="120" cy="58" r="14" fill={SKIN} />
      <circle cx="111" cy="62" r="2.6" fill="#fb7185" opacity=".35" />
      <circle cx="129" cy="62" r="2.6" fill="#fb7185" opacity=".35" />
      <circle cx="115" cy="57" r="1.6" fill="#1e293b" />
      <circle cx="125" cy="57" r="1.6" fill="#1e293b" />
      <path d="M112 64 Q116 60 120 63 Q124 60 128 64 Q124 66.5 120 64.6 Q116 66.5 112 64 Z" fill="#4a2c1a" />
      <path d="M105 53 Q104 33 120 32 Q136 33 135 53 Z" fill="#fff" stroke="#e2e8f0" strokeWidth="1.5" />
      <rect x="105" y="48" width="30" height="5" rx="1.5" fill={RED} />
      {/* left arm holding the meat on the board */}
      <path d="M101 82 L95 93" stroke="#fff" strokeWidth="10" strokeLinecap="round" />
      <path d="M95 93 L101 105" stroke={SKIN} strokeWidth="7" strokeLinecap="round" />

      {/* counter top, chopping board, steak and chopped bits */}
      <rect x="18" y="116" width="204" height="7" rx="3" fill="#cbd5e1" />
      <rect x="84" y="109" width="56" height="7" rx="3" fill="#b45309" />
      <rect x="84" y="109" width="56" height="2" rx="1" fill="#d97706" />
      <ellipse cx="102" cy="107.5" rx="11" ry="4" fill="#e11d48" />
      <path d="M94 107 Q102 104.5 110 107" fill="none" stroke="#fecdd3" strokeWidth="1.2" />
      <circle cx="101" cy="105" r="4.5" fill={SKIN} />
      <g className={on('bbb-bits')}>
        <rect x="118" y="105" width="6" height="3.5" rx="1.5" fill="#e11d48" />
        <rect x="126" y="106" width="5" height="3" rx="1.5" fill="#be123c" />
      </g>

      {/* right arm with the cleaver (chops down onto the board) */}
      <g className={on('bbb-cleaver')}>
        <path d="M139 81 L147 89" stroke="#fff" strokeWidth="10" strokeLinecap="round" />
        <path d="M147 89 L150 96" stroke={SKIN} strokeWidth="7" strokeLinecap="round" />
        <path d="M125 91 L150 91 L150 104 L123 107 Z" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M124 105.5 L150 102.5" stroke="#f8fafc" strokeWidth="1.2" />
        <circle cx="131" cy="95" r="2" fill="#94a3b8" />
        <rect x="149" y="93" width="15" height="5.5" rx="2.5" fill="#78350f" />
        <circle cx="151" cy="96" r="4.5" fill={SKIN} />
      </g>

      {/* cold box with frosty mist */}
      <g>
        <circle className={on('bbb-mist')} cx="36" cy="80" r="2.6" fill="#bfdbfe" opacity={animate ? undefined : 0} />
        <circle className={on('bbb-mist')} style={animate ? { animationDelay: '.6s' } : undefined} cx="47" cy="78" r="3" fill="#dbeafe" opacity={animate ? undefined : 0} />
        <circle className={on('bbb-mist')} style={animate ? { animationDelay: '1.2s' } : undefined} cx="58" cy="80" r="2.4" fill="#bfdbfe" opacity={animate ? undefined : 0} />
        <rect x="26" y="88" width="42" height="28" rx="6" fill={RED} />
        <rect x="24" y="83" width="46" height="8" rx="4" fill={DARK_RED} />
        <text x="47" y="108" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fff" fontFamily="system-ui, sans-serif">BB</text>
        <path d="M61 95 v8 M57 99 h8 M58.2 96.2 l5.6 5.6 M63.8 96.2 l-5.6 5.6" stroke="#fff" strokeWidth="1.1" strokeLinecap="round" opacity=".9" />
      </g>

      {/* digital scale counting up */}
      <rect x="170" y="97" width="42" height="4" rx="1.5" fill="#94a3b8" />
      <rect x="172" y="101" width="4" height="3" fill="#64748b" />
      <rect x="206" y="101" width="4" height="3" fill="#64748b" />
      <rect x="166" y="103" width="50" height="13" rx="3" fill="#0f172a" />
      <rect x="170" y="105.5" width="30" height="8" rx="1.5" fill="#052e16" />
      <g fontSize="6.5" fontWeight="700" fill="#4ade80" textAnchor="middle" fontFamily="ui-monospace, monospace">
        <text className={on('bbb-d1')} x="185" y="112" opacity="0">0.25</text>
        <text className={on('bbb-d2')} x="185" y="112">0.50</text>
        <text className={on('bbb-d3')} x="185" y="112" opacity="0">0.75</text>
      </g>
      <text x="208" y="112" textAnchor="middle" fontSize="5.5" fontWeight="700" fill="#94a3b8" fontFamily="system-ui, sans-serif">kg</text>

      {/* glass display counter with today's cuts */}
      <rect x="22" y="123" width="196" height="46" rx="5" fill="#fff" stroke="#e2e8f0" strokeWidth="1.5" />
      <rect x="28" y="129" width="184" height="34" rx="3" fill="#f1f5f9" />
      {/* steaks */}
      <ellipse cx="50" cy="148" rx="12" ry="7" fill="#e11d48" />
      <path d="M40 146 Q50 141 60 146" fill="none" stroke="#fecdd3" strokeWidth="1.6" />
      <ellipse cx="77" cy="150" rx="10.5" ry="6" fill="#be123c" />
      <path d="M69 149 Q77 145 85 149" fill="none" stroke="#fecdd3" strokeWidth="1.4" />
      {/* drumsticks */}
      <g transform="rotate(-20 108 149)">
        <ellipse cx="104" cy="149" rx="8" ry="5.5" fill="#d97706" />
        <rect x="110" y="147.6" width="9" height="2.8" rx="1.4" fill="#fff7ed" />
        <circle cx="120" cy="147.6" r="1.8" fill="#fff7ed" />
        <circle cx="120" cy="150.4" r="1.8" fill="#fff7ed" />
      </g>
      <g transform="rotate(15 128 151)">
        <ellipse cx="124" cy="151" rx="7" ry="5" fill="#ea580c" />
        <rect x="129" y="149.7" width="8" height="2.6" rx="1.3" fill="#fff7ed" />
        <circle cx="138" cy="149.6" r="1.7" fill="#fff7ed" />
        <circle cx="138" cy="152.3" r="1.7" fill="#fff7ed" />
      </g>
      {/* fish */}
      <path d="M148 150 Q160 140 172 150 Q160 158 148 150 Z" fill="#94a3b8" />
      <path d="M172 150 L180 144 L180 156 Z" fill="#64748b" />
      <circle cx="154" cy="149" r="1.3" fill="#0f172a" />
      <path d="M158 146 Q161 150 158 154" fill="none" stroke="#cbd5e1" strokeWidth="1" />
      {/* prawns */}
      <path d="M190 144 Q200 141 202 150 Q200 156 193 155" fill="none" stroke="#fb923c" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M196 151 Q205 149 206 156" fill="none" stroke="#f97316" strokeWidth="3.5" strokeLinecap="round" />
      {/* herb garnish */}
      <ellipse cx="63" cy="157" rx="3" ry="1.5" fill="#22c55e" transform="rotate(-25 63 157)" />
      <ellipse cx="141" cy="157" rx="3" ry="1.5" fill="#16a34a" transform="rotate(20 141 157)" />
      <ellipse cx="186" cy="157" rx="2.6" ry="1.3" fill="#22c55e" />
      {/* glass shine */}
      <path d="M36 166 L54 127" stroke="#fff" strokeWidth="3" opacity=".75" />
      <path d="M46 166 L60 136" stroke="#fff" strokeWidth="1.4" opacity=".75" />
    </svg>
  );
}

/** Opening animation: plays once per app open (~2.5s, tap to skip). */
export function ButcherSplash({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(onDone, reduce ? 600 : 2600);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <div
      className="bbb-anim fixed inset-0 z-[100] bg-white flex flex-col items-center justify-center px-6"
      style={{ animation: 'bbb-fade-out .35s ease-in 2.25s forwards' }}
      onClick={onDone}
      aria-label="BrisketBox Partner is starting"
    >
      <Styles />
      <div className="w-full max-w-xs">
        <div className="bbb-anim" style={{ animation: 'bbb-enter .7s cubic-bezier(.2,.8,.2,1) both' }}>
          <ButcherStationSvg animate className="w-full h-auto" />
        </div>
      </div>
      <div className="bbb-anim text-center mt-6 opacity-0" style={{ animation: 'bbb-fade-up .5s ease-out .9s forwards' }}>
        <span className="block text-3xl font-black tracking-tight text-slate-900">
          Brisket<span className="text-[#d11243]">Box</span>
        </span>
        <span className="block text-sm font-bold text-[#d11243] mt-0.5">Partner</span>
        <span className="block text-xs text-slate-500 mt-3">Your shop's orders, cut, weighed and packed</span>
      </div>
    </div>
  );
}

/** Full-screen "please wait" overlay while signing in. */
export function ButcherLoading({ label = 'Signing you in…' }: { label?: string }) {
  return (
    <div className="fixed inset-0 z-[90] bg-white/80 backdrop-blur-sm flex flex-col items-center justify-center" role="status" aria-live="polite">
      <Styles />
      <div className="w-60">
        <ButcherStationSvg animate className="w-full h-auto" />
        <div
          className="bbb-anim h-1.5 rounded-full mt-2"
          style={{ backgroundImage: 'repeating-linear-gradient(90deg, #fda4af 0 24px, transparent 24px 48px)', animation: 'bbb-bar .4s linear infinite' }}
        />
      </div>
      <span className="mt-5 text-sm font-bold text-slate-700">{label}</span>
    </div>
  );
}

import React from 'react';

/** The branded wait shown while the 3D opening downloads and builds. */
export const IntroLoader: React.FC<{ onSkip: () => void; label?: string }> = ({ onSkip, label = 'BrisketBox opening intro' }) => (
  <div
    role="status"
    aria-label={label}
    className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#0B0B0B] text-white"
  >
    <SkipButton onSkip={onSkip} />
    <img src="/images/logo-dark.webp" alt="BrisketBox" width="220" height="68" className="h-16 w-auto object-contain opacity-90 sm:h-20" />
    <div className="mt-6 h-px w-40 overflow-hidden bg-[#E32636]/15" aria-hidden="true">
      <div className="intro-line h-full w-1/2 bg-[#E32636]" />
    </div>
  </div>
);

export const SkipButton: React.FC<{ onSkip: () => void }> = ({ onSkip }) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onSkip();
    }}
    className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] z-10 min-h-[44px] min-w-[44px] cursor-pointer rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold tracking-wide text-[#F5F0E8]/80 backdrop-blur transition hover:bg-white/15 hover:text-white"
  >
    Skip Intro
  </button>
);

import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Loader2, X } from 'lucide-react';

export interface SwipeConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  badge?: string;
  title: string;
  description: string;
  swipeLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
}

export const SwipeConfirmModal: React.FC<SwipeConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  badge = 'Confirm Action',
  title,
  description,
  swipeLabel = 'Slide right to confirm',
  cancelLabel = 'No, Keep It',
  tone = 'danger',
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const startOffsetRef = useRef(0);

  const [dragging, setDragging] = useState(false);
  const [knobX, setKnobX] = useState(4);
  const [busy, setBusy] = useState(false);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setEntered(false);
      setDragging(false);
      setKnobX(4);
      setBusy(false);
      return;
    }

    const frame = requestAnimationFrame(() => setEntered(true));
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, busy, onClose]);

  if (!isOpen) return null;

  const getMaxX = () => {
    const trackW = trackRef.current?.clientWidth || 280;
    const knobW = knobRef.current?.clientWidth || 40;
    return Math.max(4, trackW - knobW - 4);
  };

  const triggerConfirm = async () => {
    if (busy) return;
    setBusy(true);
    setDragging(false);
    setKnobX(getMaxX());
    try {
      await onConfirm();
      onClose();
    } catch {
      setKnobX(4);
    } finally {
      setBusy(false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (busy) return;
    e.preventDefault();
    const knob = knobRef.current;
    if (!knob) return;
    setDragging(true);
    startOffsetRef.current = e.clientX - knobX;
    knob.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || busy) return;
    const maxX = getMaxX();
    const nextX = Math.max(4, Math.min(maxX, e.clientX - startOffsetRef.current));
    setKnobX(nextX);
    if (nextX >= maxX - 6) {
      void triggerConfirm();
    }
  };

  const handlePointerUp = () => {
    if (!dragging || busy) return;
    setDragging(false);
    setKnobX(4);
  };

  const isDanger = tone === 'danger';
  const trackBg = isDanger
    ? 'bg-rose-500/12 border-rose-500/30 dark:bg-rose-500/15 dark:border-rose-500/35'
    : 'bg-emerald-500/12 border-emerald-500/30 dark:bg-emerald-500/15 dark:border-emerald-500/35';
  const fillBg = isDanger ? 'bg-[#d11243]/22' : 'bg-emerald-600/22';
  const textTone = isDanger ? 'text-[#d11243] dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400';
  const knobBg = isDanger ? 'bg-[#d11243] hover:bg-[#b50e39]' : 'bg-emerald-600 hover:bg-emerald-700';
  const badgeTone = isDanger
    ? 'bg-rose-500/12 text-[#d11243] dark:text-rose-400'
    : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400';

  const knobW = knobRef.current?.clientWidth || 40;

  return (
    <div
      className={`fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-opacity duration-200 ${
        entered ? 'opacity-100' : 'opacity-0'
      }`}
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="swipe-confirm-title"
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-sm rounded-3xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl text-center space-y-4 transition-all duration-200 ease-out ${
          entered ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-95 translate-y-3'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            if (!busy) onClose();
          }}
          disabled={busy}
          aria-label="Close confirmation dialog"
          className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer disabled:opacity-40"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1.5 pt-1">
          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badgeTone}`}>
            {badge}
          </span>
          <h3 id="swipe-confirm-title" className="text-base font-black tracking-tight text-gray-900 dark:text-white pt-1">
            {title}
          </h3>
          <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
            {description}
          </p>
        </div>

        {/* Interactive Swipe Track */}
        <div
          ref={trackRef}
          className={`relative w-full h-12 rounded-full border p-1 flex items-center select-none overflow-hidden ${trackBg}`}
        >
          <div
            className={`absolute inset-y-0 left-0 rounded-full ${fillBg} ${
              dragging ? 'transition-none' : 'transition-all duration-200'
            }`}
            style={{ width: `${knobX + knobW / 2}px` }}
          />
          <span className={`w-full text-center text-xs font-extrabold pointer-events-none pl-7 pr-3 ${textTone}`}>
            {busy ? 'Processing…' : swipeLabel}
          </span>
          <div
            ref={knobRef}
            role="slider"
            tabIndex={0}
            aria-label={swipeLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={busy ? 100 : 0}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !busy) {
                e.preventDefault();
                void triggerConfirm();
              }
            }}
            style={{ left: `${knobX}px` }}
            className={`absolute top-1 w-10 h-10 rounded-full text-white flex items-center justify-center shadow-lg touch-none cursor-grab active:cursor-grabbing ${knobBg} ${
              dragging ? 'transition-none scale-105' : 'transition-all duration-200'
            }`}
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="w-full py-2.5 rounded-2xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs font-extrabold text-gray-800 dark:text-gray-200 hover:border-emerald-500/60 transition cursor-pointer disabled:opacity-50"
        >
          {cancelLabel}
        </button>
      </div>
    </div>
  );
};

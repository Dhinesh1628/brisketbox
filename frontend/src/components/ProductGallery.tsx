import { useRef, useState } from 'react';
import type { ServingPhoto } from '../data/productVisuals';

interface ProductGalleryProps {
  name: string;
  rawSrc: string;
  /** Finished-dish photos. Each is shown after the pack photo, swipeable. */
  serving?: ServingPhoto[];
}

const fallback = (e: React.SyntheticEvent<HTMLImageElement>) => {
  const img = e.currentTarget;
  if (!img.src.endsWith('/images/placeholder.webp')) img.src = '/images/placeholder.webp';
};

/**
 * Product photo gallery: the pack photo first, then the serving idea. Swipe (or use the dots or
 * arrow keys) to move. A plain scroll-snap strip, so it feels native on phones. With one photo it
 * is just the photo, with no dots.
 */
export default function ProductGallery({ name, rawSrc, serving = [] }: ProductGalleryProps) {
  const stripRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const shown = serving.filter(p => !failed.includes(p.src));
  const slides = 1 + shown.length;

  const onScroll = () => {
    const el = stripRef.current;
    if (!el || el.clientWidth === 0) return;
    setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };
  const goTo = (i: number) => {
    const el = stripRef.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };

  return (
    <div className="relative rounded-2xl overflow-hidden bg-neutral-100 dark:bg-neutral-800" data-testid="product-gallery">
      <div
        ref={stripRef}
        onScroll={onScroll}
        tabIndex={slides > 1 ? 0 : undefined}
        role={slides > 1 ? 'group' : undefined}
        aria-roledescription={slides > 1 ? 'carousel' : undefined}
        aria-label={slides > 1 ? `${name} photos. Use the left and right arrow keys to see the serving ideas.` : undefined}
        onKeyDown={e => {
          if (slides < 2) return;
          if (e.key === 'ArrowRight') { e.preventDefault(); goTo(Math.min(slides - 1, index + 1)); }
          if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(Math.max(0, index - 1)); }
        }}
        className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden outline-none"
      >
        <div className="aspect-4/3 w-full shrink-0 snap-center" data-testid="gallery-slide">
          <img src={rawSrc} alt={name} className="w-full h-full object-cover" fetchPriority="high" onError={fallback} />
        </div>
        {shown.map(p => (
          <div key={p.src} className="relative aspect-4/3 w-full shrink-0 snap-center" data-testid="gallery-slide">
            <img
              src={p.src}
              alt={`Serving idea: ${p.label}`}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
              onError={() => setFailed(f => [...f, p.src])}
            />
            <span className="absolute left-3 top-3 max-w-[85%] truncate px-2.5 py-1 rounded-full bg-black/60 text-white text-xs font-bold">Serving idea · {p.label}</span>
          </div>
        ))}
      </div>

      {slides > 1 && (
        <div className="absolute inset-x-0 bottom-0 flex justify-center" data-testid="gallery-dots">
          {Array.from({ length: slides }).map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              aria-label={i === 0 ? 'Show the pack photo' : `Show serving idea ${i}`}
              aria-current={index === i ? 'true' : undefined}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer"
            >
              <span className={`block h-2 rounded-full bg-white shadow transition-all duration-300 ${index === i ? 'w-6 opacity-100' : 'w-2 opacity-60'}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

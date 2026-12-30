import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Plus } from 'lucide-react';
import type { Product } from '../types';
import { useCart } from '../context/CartContext';
import { useSound } from '../context/SoundContext';
import { getProductWeightOptions } from '../utils/weightUtils';
import { thumbOf, tileSrcSet } from '../utils/images';
import { QuantityStepper } from './QuantityStepper';

interface HeroSectionProps {
  products: Product[];
  onExploreCategory: (category: string) => void;
  pincode?: string;
}

const HERO_PICK_IDS = ['prod_6', 'prod_1', 'prod_4', 'prod_3', 'prod_2'];
const SLIDE_MS = 5500;
const HERO_FONT = "Manrope, 'Segoe UI', system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif";
const FALLBACK_IMAGE = '/images/hero_banner_meat.webp';
const IMAGE_SIZES = '(min-width: 1024px) 640px, 100vw';

type HeroMotion = typeof import('./HeroMotion');

/** The first slide is plain markup. Once the page has finished loading, the animated swaps are fetched. */
function useHeroMotion(): HeroMotion | null {
  const [mod, setMod] = useState<HeroMotion | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = () => { import('./HeroMotion').then((m) => { if (!cancelled) setMod(m); }).catch(() => {}); };
    let idle = 0;
    const start = () => {
      idle = window.setTimeout(load, 1500);
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
    return () => { cancelled = true; window.clearTimeout(idle); window.removeEventListener('load', start); };
  }, []);
  return mod;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) return;
    const onChange = () => setReduced(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

type SwapKind = 'photo' | 'words';
interface SwapHostProps { motion: HeroMotion | null; id: string; kind: SwapKind; reduced: boolean; className?: string; children: React.ReactNode }

/** Animated while the motion code is loaded, a plain wrapper until then. */
const SwapHost: React.FC<SwapHostProps> = ({ motion, id, kind, reduced, className, children }) =>
  motion
    ? <motion.Swap id={id} kind={kind} reduced={reduced} className={className}>{children}</motion.Swap>
    : <div className={className}>{children}</div>;

const imageOf = (p: Product) => p.image || p.imageUrl || `/images/products/${p.id}.webp`;

const swapToFallback = (e: React.SyntheticEvent<HTMLImageElement>) => {
  const img = e.currentTarget;
  img.removeAttribute('srcset');
  img.src = FALLBACK_IMAGE;
};

export const HeroSection: React.FC<HeroSectionProps> = ({ products, onExploreCategory }) => {
  const { items, addItem, updateQuantity } = useCart();
  const { playPopSound } = useSound();
  const reduceMotion = usePrefersReducedMotion();
  const motion = useHeroMotion();

  const slides = useMemo(() => {
    const picked = HERO_PICK_IDS
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
    return picked.length > 0 ? picked : products.slice(0, 5);
  }, [products]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [engaged, setEngaged] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [selectedWeights, setSelectedWeights] = useState<Record<string, string>>({});
  const [justAdded, setJustAdded] = useState(false);
  const [underline, setUnderline] = useState({ x: 0, width: 0 });

  const stripRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const photoRef = useRef<HTMLDivElement>(null);
  const addTimer = useRef(0);

  const safeIndex = slides.length > 0 ? currentIndex % slides.length : 0;
  const activeProduct = slides[safeIndex];

  useEffect(() => {
    if (engaged || isHovered || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slides.length);
    }, SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [engaged, isHovered, slides.length]);

  // Only the picture on screen is downloaded; the next one is fetched quietly so the change is smooth.
  useEffect(() => {
    if (slides.length < 2) return;
    const next = slides[(safeIndex + 1) % slides.length];
    const img = new Image();
    img.sizes = IMAGE_SIZES;
    const set = tileSrcSet(imageOf(next));
    if (set) img.srcset = set;
    img.src = imageOf(next);
  }, [safeIndex, slides]);

  // The underline sits under the chosen cut; keep it, and the chosen thumbnail, in view.
  useLayoutEffect(() => {
    const place = () => {
      const el = thumbRefs.current[safeIndex];
      if (!el) return;
      setUnderline({ x: el.offsetLeft + 4, width: Math.max(0, el.offsetWidth - 8) });
    };
    place();
    const row = rowRef.current;
    if (!row || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(place);
    observer.observe(row);
    return () => observer.disconnect();
  }, [safeIndex, slides.length]);

  useEffect(() => {
    const strip = stripRef.current;
    const el = thumbRefs.current[safeIndex];
    if (!strip || !el || strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollTo({ left: el.offsetLeft - (strip.clientWidth - el.offsetWidth) / 2, behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [safeIndex, reduceMotion]);

  // Gentle depth on the photograph for people with a mouse; nothing runs for touch or reduced motion.
  useEffect(() => {
    const host = photoRef.current?.parentElement?.parentElement;
    if (!host || reduceMotion || !window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return;
    let frame = 0;
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      const y = ((e.clientY - r.top) / r.height - 0.5) * 2;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { if (photoRef.current) photoRef.current.style.transform = `translate3d(${(-x * 8).toFixed(1)}px, ${(-y * 6).toFixed(1)}px, 0) scale(1.05)`; });
    };
    const onLeave = () => { cancelAnimationFrame(frame); if (photoRef.current) photoRef.current.style.transform = 'translate3d(0,0,0) scale(1.05)'; };
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerleave', onLeave);
    return () => { cancelAnimationFrame(frame); host.removeEventListener('pointermove', onMove); host.removeEventListener('pointerleave', onLeave); };
  }, [reduceMotion, slides.length > 0]);

  useEffect(() => () => window.clearTimeout(addTimer.current), []);

  if (!activeProduct) return null;

  const options = getProductWeightOptions(activeProduct);
  const currentWeight = selectedWeights[activeProduct.id] || options[0]?.weight || activeProduct.unit || '500g';
  const activeOpt = options.find((o) => o.weight === currentWeight) || options[0];
  const price = activeOpt ? activeOpt.price : activeProduct.price;
  const mrp = activeOpt ? activeOpt.mrp : activeProduct.mrp || 0;
  const savings = mrp > price ? mrp - price : 0;
  const inCart = items.find(
    (i) => i.product.id === activeProduct.id && (i.selectedWeight || i.product.unit || '500g') === (activeOpt?.weight || currentWeight)
  );
  const qty = inCart?.quantity || 0;
  const soldOut = (typeof activeProduct.stock === 'number' && activeProduct.stock <= 0) || (activeProduct as Product & { inStock?: boolean }).inStock === false;

  // Only what the product record actually says; anything it leaves out is simply not shown.
  const netWeight = activeOpt?.netWeight || activeProduct.netWeight;
  const serves = activeOpt?.serves || activeProduct.serves;
  const specs: Array<{ label: string; value: string }> = [
    { label: 'Net weight', value: netWeight || '' },
    { label: 'Cut', value: activeProduct.cutStyle || '' },
    { label: 'Pieces', value: activeOpt?.pieces || activeProduct.pieces || '' },
    { label: 'Serves', value: (serves || '').replace(/^serves\s*/i, '') }
  ].filter((s) => s.value);

  const goTo = (nextIdx: number) => {
    setEngaged(true);
    setCurrentIndex((nextIdx + slides.length) % slides.length);
  };

  const handleAddToBox = () => {
    playPopSound();
    addItem(activeProduct, 1, activeProduct.cutStyle, activeOpt?.weight || currentWeight, price, mrp);
    setJustAdded(true);
    window.clearTimeout(addTimer.current);
    addTimer.current = window.setTimeout(() => setJustAdded(false), 1600);
  };

  const handleStripKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (safeIndex + (e.key === 'ArrowRight' ? 1 : -1) + slides.length) % slides.length;
    goTo(next);
    thumbRefs.current[next]?.focus();
  };

  const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171717]';
  const showAddButton = qty === 0 || justAdded;

  return (
    <section
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ fontFamily: HERO_FONT }}
      className="overflow-hidden rounded-2xl bg-[#F8F7F3] text-[#171717]"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[45fr_55fr] gap-x-16 gap-y-6 items-center p-5 sm:p-8 lg:px-12 lg:py-8">
        {/* Photograph and cut selector */}
        <div className="order-first lg:order-last min-w-0">
          <div className="relative w-full aspect-[4/3] lg:aspect-auto lg:h-[400px] overflow-hidden rounded-xl bg-[#ECE9E1]">
            <SwapHost motion={motion} id={activeProduct.id} kind="photo" reduced={reduceMotion} className="absolute inset-0">
              <div ref={photoRef} className="w-full h-full" style={{ transform: 'scale(1.05)', transition: 'transform 600ms cubic-bezier(.22,1,.36,1)' }}>
                <img
                  src={imageOf(activeProduct)}
                  srcSet={tileSrcSet(imageOf(activeProduct))}
                  sizes={IMAGE_SIZES}
                  alt={activeProduct.name}
                  width={800}
                  height={800}
                  decoding="async"
                  fetchPriority={safeIndex === 0 ? 'high' : 'auto'}
                  className="w-full h-full object-cover"
                  onError={swapToFallback}
                />
              </div>
            </SwapHost>
          </div>

          {/* One row of five cuts: equal photographs, and a thin line that slides under the chosen one */}
          <div
            ref={stripRef}
            role="group"
            aria-label="Choose a cut"
            onKeyDown={handleStripKey}
            className="mt-4 overflow-x-auto snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <div ref={rowRef} className="relative flex w-max min-w-full pb-2">
              {slides.map((slide, idx) => {
                const isActive = idx === safeIndex;
                return (
                  <button
                    key={slide.id}
                    ref={(el) => { thumbRefs.current[idx] = el; }}
                    type="button"
                    onClick={() => goTo(idx)}
                    aria-label={`Show ${slide.name}`}
                    aria-pressed={isActive}
                    className={`snap-start shrink-0 grow-0 basis-[96px] min-h-[44px] px-1 pb-3 rounded-md flex flex-col items-center gap-2 cursor-pointer transition-colors ${focusRing} ${
                      isActive ? 'text-[#171717]' : 'text-neutral-600 hover:text-[#171717]'
                    }`}
                  >
                    <img
                      src={thumbOf(imageOf(slide))}
                      alt=""
                      width={72}
                      height={72}
                      loading="lazy"
                      decoding="async"
                      className={`w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-lg object-cover transition-opacity duration-300 ${isActive ? 'opacity-100' : 'opacity-60'}`}
                      onError={swapToFallback}
                    />
                    <span className="text-xs font-medium leading-tight text-center whitespace-nowrap">{slide.name.split('(')[0].trim()}</span>
                  </button>
                );
              })}
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 h-[2px] rounded-full bg-[#E51042]"
                style={{
                  transform: `translateX(${underline.x}px)`,
                  width: underline.width,
                  transition: reduceMotion ? 'none' : 'transform 480ms cubic-bezier(.22,1,.36,1), width 480ms cubic-bezier(.22,1,.36,1)'
                }}
              />
            </div>
          </div>
        </div>

        {/* Words */}
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-[0.2em] text-[#b80f3b]">THE BUTCHER&apos;S SELECTION</p>
          <h1
            className="mt-4 font-bold text-[#171717]"
            style={{ fontSize: 'clamp(42px, 4.2vw, 72px)', letterSpacing: '-0.045em', lineHeight: 1.05 }}
          >
            <span className="block">Fresh Cuts.</span>
            <span className="block">Better Meals.</span>
          </h1>
          <p className="mt-4 text-lg font-medium text-neutral-600">Freshness Sealed with Flavour.</p>

          <div className="mt-5 pt-5 border-t border-neutral-300/60">
            {/* The product's own words change together; the controls below never move */}
            <div className="grid min-h-[188px] max-lg:min-h-[240px] min-[1024px]:max-[1199px]:min-h-[208px] items-start">
              <SwapHost motion={motion} id={activeProduct.id} kind="words" reduced={reduceMotion} className="col-start-1 row-start-1">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-600">{activeProduct.category}</p>
                <h2 className="mt-1 text-[1.75rem] font-semibold tracking-[-0.02em] leading-tight">{activeProduct.name}</h2>
                <p className="mt-2 text-base font-normal text-neutral-600 leading-relaxed line-clamp-2 max-w-lg">
                  {activeProduct.description || 'Fresh meat and seafood, prepared for your kitchen.'}
                </p>
                {specs.length > 0 && (
                  <dl className="mt-3 grid grid-cols-2 gap-y-3 gap-x-6 xl:flex xl:gap-x-0 xl:divide-x xl:divide-neutral-300/70">
                    {specs.map((s) => (
                      <div key={s.label} className="xl:px-5 xl:first:pl-0 xl:last:pr-0 min-w-0">
                        <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-600 whitespace-nowrap">{s.label}</dt>
                        <dd className="mt-0.5 text-sm font-medium text-[#171717]">{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </SwapHost>
            </div>

            <div className="mt-3 min-h-[44px] flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
              <div className="grid">
                <SwapHost motion={motion} id={activeProduct.id} kind="words" reduced={reduceMotion} className="col-start-1 row-start-1">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="text-[2rem] font-bold tracking-[-0.03em] leading-none">₹{price}</span>
                  {mrp > price && <span className="text-base text-neutral-600 line-through">₹{mrp}</span>}
                  {savings > 0 && <span className="text-sm font-semibold text-emerald-800">₹{savings} off</span>}
                </div>
                </SwapHost>
              </div>
              {options.length > 1 && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Pack size">
                {options.slice(0, 3).map((o) => {
                  const selected = o.weight === (activeOpt?.weight || currentWeight);
                  return (
                    <button
                      key={o.weight}
                      type="button"
                      onClick={() => {
                        setEngaged(true);
                        setSelectedWeights((prev) => ({ ...prev, [activeProduct.id]: o.weight }));
                      }}
                      aria-pressed={selected}
                      className={`min-h-[44px] min-w-[64px] px-4 rounded-lg text-sm font-semibold border cursor-pointer transition-colors ${focusRing} ${
                        selected ? 'border-[#171717] text-[#171717] bg-white' : 'border-neutral-300 text-neutral-600 hover:border-neutral-500'
                      }`}
                    >
                      {o.weight}
                    </button>
                  );
                })}
              </div>
            )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="h-[52px] w-full sm:w-auto sm:min-w-[216px] flex items-center">
                {soldOut ? (
                  <button type="button" disabled className="h-[52px] w-full rounded-lg bg-neutral-200 text-neutral-600 font-semibold text-[15px] cursor-not-allowed">
                    Sold out
                  </button>
                ) : showAddButton ? (
                  <button
                    type="button"
                    onClick={handleAddToBox}
                    disabled={justAdded}
                    aria-live="polite"
                    className={`h-[52px] w-full px-8 rounded-lg text-white font-semibold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer transition-[background-color,transform] duration-150 active:scale-[0.98] ${focusRing} ${
                      justAdded ? 'bg-[#9f0d33]' : 'bg-[#E51042] hover:bg-[#cf0e3a] active:bg-[#b80f3b]'
                    }`}
                  >
                    {justAdded ? <Check className="w-4 h-4" aria-hidden="true" /> : <Plus className="w-4 h-4" aria-hidden="true" />}
                    <span>{justAdded ? 'Added to Box' : 'Add to Box'}</span>
                  </button>
                ) : (
                  <QuantityStepper
                    quantity={qty}
                    onIncrement={() => updateQuantity(inCart!.id || activeProduct.id, qty + 1)}
                    onDecrement={() => updateQuantity(inCart!.id || activeProduct.id, qty - 1)}
                    itemName={activeProduct.name}
                  />
                )}
              </div>

              <button
                type="button"
                onClick={() => onExploreCategory(activeProduct.category)}
                className={`min-h-[44px] px-1 text-[15px] font-semibold text-[#171717] inline-flex items-center gap-2 cursor-pointer underline decoration-neutral-400 underline-offset-[6px] hover:decoration-[#171717] transition-colors ${focusRing}`}
              >
                <span>Explore Fresh Cuts</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

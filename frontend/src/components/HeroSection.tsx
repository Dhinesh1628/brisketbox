import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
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
  const [boxToast, setBoxToast] = useState(false);
  const [underline, setUnderline] = useState({ x: 0, width: 0 });

  const stripRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);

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
      setUnderline({ x: el.offsetLeft + 8, width: Math.max(0, el.offsetWidth - 16) });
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

  // Only what the product record actually says: pack weight, cut, pieces and servings.
  const serves = activeOpt?.serves || activeProduct.serves;
  const specs = [
    (activeOpt?.netWeight || activeProduct.netWeight) ? `${activeOpt?.netWeight || activeProduct.netWeight} net` : '',
    activeProduct.cutStyle,
    activeOpt?.pieces || activeProduct.pieces,
    serves ? (/^serves/i.test(serves) ? serves : `Serves ${serves}`) : ''
  ].filter((s, i, all): s is string => Boolean(s) && all.indexOf(s) === i);

  const goTo = (nextIdx: number) => {
    setEngaged(true);
    setCurrentIndex((nextIdx + slides.length) % slides.length);
  };

  const handleAddToBox = () => {
    playPopSound();
    addItem(activeProduct, 1, activeProduct.cutStyle, activeOpt?.weight || currentWeight, price, mrp);
    setBoxToast(true);
    window.setTimeout(() => setBoxToast(false), 1800);
  };

  const handleStripKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (safeIndex + (e.key === 'ArrowRight' ? 1 : -1) + slides.length) % slides.length;
    goTo(next);
    thumbRefs.current[next]?.focus();
  };

  const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171717]';

  return (
    <>
      <section
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className="overflow-hidden rounded-2xl bg-[#F8F7F3] border border-neutral-200 text-[#171717]"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[45fr_55fr] gap-x-12 gap-y-6 items-center p-5 sm:p-8 lg:p-12">
          {/* Photograph and cut selector */}
          <div className="order-first lg:order-last min-w-0">
            <div className="relative w-full aspect-square sm:aspect-[5/4] lg:aspect-auto lg:h-[480px] overflow-hidden rounded-xl bg-[#ECE9E1]">
              <SwapHost motion={motion} id={activeProduct.id} kind="photo" reduced={reduceMotion} className="absolute inset-0">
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
              </SwapHost>
            </div>

            {/* One strip of cuts: small photograph, name, and a line that slides under the chosen one */}
            <div
              ref={stripRef}
              role="group"
              aria-label="Choose a cut"
              onKeyDown={handleStripKey}
              className="mt-3 overflow-x-auto snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                      className={`snap-start shrink-0 grow basis-[108px] min-h-[44px] px-2 pt-1 pb-3 rounded-md flex flex-col items-center gap-2 cursor-pointer transition-colors ${focusRing} ${
                        isActive ? 'text-[#171717]' : 'text-neutral-600 hover:text-[#171717]'
                      }`}
                    >
                      <img
                        src={thumbOf(imageOf(slide))}
                        alt=""
                        width={56}
                        height={56}
                        loading="lazy"
                        decoding="async"
                        className={`w-14 h-14 rounded-md object-cover transition-opacity ${isActive ? 'opacity-100' : 'opacity-70'}`}
                        onError={swapToFallback}
                      />
                      <span className="text-xs font-semibold leading-tight text-center">{slide.name.split('(')[0].trim()}</span>
                    </button>
                  );
                })}
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 h-0.5 bg-[#E51042]"
                  style={{
                    transform: `translateX(${underline.x}px)`,
                    width: underline.width,
                    transition: reduceMotion ? 'none' : 'transform 450ms cubic-bezier(.22,1,.36,1), width 450ms cubic-bezier(.22,1,.36,1)'
                  }}
                />
              </div>
            </div>
          </div>

          {/* Words */}
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-[0.22em] text-[#b80f3b]">THE BUTCHER&apos;S SELECTION</p>
            <h1 className="mt-3 text-[2.125rem] sm:text-5xl lg:text-[4rem] font-extrabold tracking-tight leading-[1.04]">
              <span className="block">Fresh Cuts.</span>
              <span className="block">Better Meals.</span>
            </h1>
            <p className="mt-3 text-base sm:text-lg text-neutral-600">Freshness Sealed with Flavour.</p>

            <div className="mt-6 pt-6 border-t border-neutral-300/70">
              {/* The product's own words change together; the buttons below never move */}
              <div className="relative grid min-h-[212px] items-start">
                <SwapHost motion={motion} id={activeProduct.id} kind="words" reduced={reduceMotion} className="col-start-1 row-start-1">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-600">{activeProduct.category}</p>
                    <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight">{activeProduct.name}</h2>
                    <p className="mt-2 text-sm sm:text-base text-neutral-600 leading-relaxed line-clamp-2 max-w-lg">
                      {activeProduct.description || 'Fresh meat and seafood, prepared for your kitchen.'}
                    </p>
                    {specs.length > 0 && (
                      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium text-neutral-700">
                        {specs.map((s) => <li key={s}>{s}</li>)}
                      </ul>
                    )}
                    <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="text-3xl sm:text-4xl font-extrabold tracking-tight">₹{price}</span>
                      {mrp > price && <span className="text-base text-neutral-600 line-through">₹{mrp}</span>}
                      {savings > 0 && <span className="text-sm font-bold text-emerald-800">Save ₹{savings}</span>}
                    </div>
                </SwapHost>
              </div>

              {options.length > 1 && (
                <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Pack size">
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
                        className={`min-h-[44px] min-w-[64px] px-4 rounded-md text-sm font-semibold border cursor-pointer transition-colors ${focusRing} ${
                          selected ? 'bg-[#171717] text-white border-[#171717]' : 'bg-transparent text-[#171717] border-neutral-400 hover:border-[#171717]'
                        }`}
                      >
                        {o.weight}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <div className="min-h-[56px] w-full sm:w-auto sm:min-w-[200px] flex items-center">
                  {soldOut ? (
                    <button type="button" disabled className="h-14 w-full rounded-lg bg-neutral-200 text-neutral-600 font-bold text-[15px] cursor-not-allowed">
                      Sold out
                    </button>
                  ) : qty === 0 ? (
                    <button
                      type="button"
                      onClick={handleAddToBox}
                      className={`h-14 w-full px-7 rounded-lg bg-[#E51042] hover:bg-[#c70e39] active:bg-[#b00c33] text-white font-bold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${focusRing}`}
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Add to Box</span>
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
                  className={`h-14 px-6 rounded-lg border border-neutral-400 hover:border-[#171717] text-[#171717] font-semibold text-[15px] inline-flex items-center gap-2 cursor-pointer transition-colors ${focusRing}`}
                >
                  <span>Explore Fresh Cuts</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <p aria-live="polite" className="mt-2 h-5 text-xs font-semibold text-emerald-800">{boxToast ? 'Added to box' : ''}</p>
              <p className="text-xs text-neutral-600">Delivered chilled in a cold box, in the slot you choose.</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};

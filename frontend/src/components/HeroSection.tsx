import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Plus, Snowflake } from 'lucide-react';
import type { Product } from '../types';
import { useCart } from '../context/CartContext';
import { getProductWeightOptions } from '../utils/weightUtils';
import { thumbOf } from '../utils/images';
import { QuantityStepper } from './QuantityStepper';

interface HeroSectionProps {
  products: Product[];
  onExploreCategory: (category: string) => void;
  pincode?: string;
}

const HERO_PICK_IDS = ['prod_6', 'prod_1', 'prod_4', 'prod_3', 'prod_2'];
const PHONE_PICK_IDS = ['prod_3', 'prod_6', 'prod_1', 'prod_4', 'prod_2'];
const SLIDE_MS = 5500;
const HERO_FONT = "Manrope, 'Segoe UI', system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif";
/** Two real sizes of the photograph: never the 160px thumbnail or the 400px tile, never scaled up past its own width. */
const LOCAL_PHOTO = /^\/images\/products\/([\w-]+)\.webp$/;
const heroSrcSet = (src: string) => (LOCAL_PHOTO.test(src) ? `${src.replace(LOCAL_PHOTO, '/images/products/w600/$1.webp')} 600w, ${src} 800w` : undefined);
const HERO_SIZES = '(min-width: 1100px) min(56vw, 840px), (min-width: 1024px) 52vw, 100vw';
const FALLBACK_IMAGE = '/images/hero_banner_meat.webp';
const WAIT_FOR_IMAGE_MS = 700;

/** Where the subject sits in each photograph, so a wide crop never cuts it off. */
const FOCUS: Record<string, string> = { prod_1: 'center 22%', prod_6: 'center 42%' };

type HeroMotion = typeof import('./HeroMotion');

/** The first slide is plain markup. Once the page has finished loading, the animated swaps are fetched. */
function useHeroMotion(): HeroMotion | null {
  const [mod, setMod] = useState<HeroMotion | null>(null);
  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    const load = () => { import('./HeroMotion').then((m) => { if (!cancelled) setMod(m); }).catch(() => {}); };
    const start = () => { timer = window.setTimeout(load, 1200); };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
    return () => { cancelled = true; window.clearTimeout(timer); window.removeEventListener('load', start); };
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
interface SwapHostProps {
  motion: HeroMotion | null;
  id: string;
  kind: SwapKind;
  direction: 1 | -1;
  reduced: boolean;
  className?: string;
  children: React.ReactNode;
}

/** Animated once the motion code has loaded, a plain wrapper until then. */
const SwapHost: React.FC<SwapHostProps> = ({ motion, id, kind, direction, reduced, className, children }) =>
  motion
    ? <motion.Swap id={id} kind={kind} direction={direction} reduced={reduced} className={className}>{children}</motion.Swap>
    : <div className={className}>{children}</div>;

const imageOf = (p: Product) => p.image || p.imageUrl || `/images/products/${p.id}.webp`;

const swapToFallback = (e: React.SyntheticEvent<HTMLImageElement>) => {
  const img = e.currentTarget;
  img.removeAttribute('srcset');
  img.src = FALLBACK_IMAGE;
};

/** Each picture is fetched and decoded once, so a swap never shows an empty frame. */
const imageReady = new Map<string, Promise<void>>();
function whenImageReady(src: string): Promise<void> {
  let ready = imageReady.get(src);
  if (!ready) {
    ready = new Promise<void>((resolve) => {
      const img = new Image();
      img.sizes = HERO_SIZES;
      const set = heroSrcSet(src);
      if (set) img.srcset = set;
      img.onload = () => { (img.decode ? img.decode() : Promise.resolve()).then(() => resolve(), () => resolve()); };
      img.onerror = () => resolve();
      img.src = src;
    });
    imageReady.set(src, ready);
  }
  return ready;
}

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const tidyRange = (v: string) => v.replace(/(\d)\s*[-–]\s*(\d)/g, '$1–$2');
/** "14-18 Pieces" under a "Pieces" label becomes "14–18": the label already says what it counts. */
const withoutNoun = (v: string) => tidyRange(v.replace(/\s*(pieces?|pcs|steaks?)\.?\s*$/i, '').trim());

/** "Peeled & Deveined (Tail On)": the headline part is a specification, the bracket belongs with the description. */
function splitPreparation(cut?: string): { main: string; extra: string } {
  const text = (cut || '').trim();
  const match = text.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  return match ? { main: match[1].trim(), extra: match[2].trim() } : { main: text, extra: '' };
}

export const HeroSection: React.FC<HeroSectionProps> = ({ products, onExploreCategory }) => {
  const { items, addItem, updateQuantity } = useCart();
  const reduceMotion = usePrefersReducedMotion();
  const motion = useHeroMotion();

  const [isPhone, setIsPhone] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 767px)').matches);
  const slides = useMemo(() => {
    const picked = (isPhone ? PHONE_PICK_IDS : HERO_PICK_IDS)
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));
    return picked.length > 0 ? picked : products.slice(0, 5);
  }, [products, isPhone]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [engaged, setEngaged] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [selectedWeights, setSelectedWeights] = useState<Record<string, string>>({});
  const [addState, setAddState] = useState<'idle' | 'added' | 'error'>('idle');
  const [underline, setUnderline] = useState({ x: 0, width: 0 });
  const [stickyOn, setStickyOn] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const addWrapRef = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const stripRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const addTimer = useRef(0);
  const navToken = useRef(0);
  const indexRef = useRef(0);

  const safeIndex = slides.length > 0 ? currentIndex % slides.length : 0;
  indexRef.current = safeIndex;
  const activeProduct = slides[safeIndex];

  /** Moves to another cut once its photograph is ready (or after a short wait), so the swap is never blank. */
  const goTo = (nextIdx: number, dir?: 1 | -1) => {
    if (slides.length === 0) return;
    const target = (nextIdx + slides.length) % slides.length;
    if (target === indexRef.current) return;
    const token = ++navToken.current;
    const wait = new Promise<void>((resolve) => window.setTimeout(resolve, WAIT_FOR_IMAGE_MS));
    Promise.race([whenImageReady(imageOf(slides[target])), wait]).then(() => {
      if (token !== navToken.current) return;
      setDirection(dir ?? (target > indexRef.current ? 1 : -1));
      setCurrentIndex(target);
    });
  };

  const choose = (idx: number, dir?: 1 | -1) => {
    setEngaged(true);
    goTo(idx, dir);
  };

  useEffect(() => {
    const mq = window.matchMedia?.('(max-width: 767px)');
    if (!mq) return;
    const on = () => setIsPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // Phones: the customer decides when the photograph changes (thumbnail or swipe); nothing rotates while they read.
  useEffect(() => {
    if (engaged || isHovered || isPhone || slides.length <= 1) return;
    const timer = window.setInterval(() => goTo(indexRef.current + 1, 1), SLIDE_MS);
    return () => window.clearInterval(timer);
    // goTo only reads refs and the slide list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engaged, isHovered, isPhone, slides]);

  // The neighbouring photographs are fetched quietly, the others only when chosen.
  useEffect(() => {
    if (slides.length < 2) return;
    const around = [1, slides.length - 1].map((step) => slides[(safeIndex + step) % slides.length]);
    around.forEach((p) => { void whenImageReady(imageOf(p)); });
  }, [safeIndex, slides]);

  // The underline sits under the chosen cut, and the chosen thumbnail stays in view.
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
  const hasSlides = slides.length > 0;
  useEffect(() => {
    const section = sectionRef.current;
    const button = addWrapRef.current;
    if (!hasSlides || !section || !button || typeof IntersectionObserver === 'undefined') return;
    let sectionIn = false;
    let buttonIn = true;
    const update = () => setStickyOn(sectionIn && !buttonIn);
    const a = new IntersectionObserver(([e]) => { sectionIn = e.isIntersecting; update(); }, { threshold: 0.05 });
    const b = new IntersectionObserver(([e]) => { buttonIn = e.isIntersecting; update(); }, { threshold: 0.6 });
    a.observe(section);
    b.observe(button);
    return () => { a.disconnect(); b.disconnect(); };
  }, [hasSlides]);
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

  // Only what the product record says; anything it leaves out is simply not shown.
  const prep = splitPreparation(activeProduct.cutStyle);
  const baseDescription = activeProduct.description || 'Fresh meat and seafood, prepared for your kitchen.';
  const description = prep.extra && !normalise(baseDescription).includes(normalise(prep.extra))
    ? `${baseDescription.replace(/\.?\s*$/, '.')} ${prep.extra.charAt(0).toUpperCase()}${prep.extra.slice(1)}.`
    : baseDescription;
  const netWeight = activeOpt?.netWeight || activeProduct.netWeight;
  const pieces = activeOpt?.pieces || activeProduct.pieces;
  const serves = activeOpt?.serves || activeProduct.serves;
  const specs: Array<{ label: string; value: string }> = [
    { label: 'Net weight', value: netWeight ? tidyRange(netWeight) : '' },
    { label: 'Preparation', value: prep.main },
    { label: 'Pieces', value: pieces ? withoutNoun(pieces) : '' },
    { label: 'Serves', value: serves ? tidyRange(serves.replace(/^serves\s*/i, '')) : '' }
  ].filter((s) => s.value);

  const handleAddToBox = () => {
    if (soldOut || addState !== 'idle') return;
    window.clearTimeout(addTimer.current);
    let failed = false;
    try {
      addItem(activeProduct, 1, activeProduct.cutStyle, activeOpt?.weight || currentWeight, price, mrp);
    } catch {
      failed = true;
    }
    setAddState(failed ? 'error' : 'added');
    addTimer.current = window.setTimeout(() => setAddState('idle'), failed ? 3000 : 1600);
  };

  const handleStripKey = (e: React.KeyboardEvent) => {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const last = slides.length - 1;
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? last : (safeIndex + (e.key === 'ArrowRight' ? 1 : -1) + slides.length) % slides.length;
    choose(next, e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : undefined);
    thumbRefs.current[next]?.focus();
  };

  const added = addState === 'added';
  const focusInk = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#191919]';
  const focusLight = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2EFE8]';
  const gutter = 'px-4 sm:pl-8 sm:pr-[5.5rem] lg:pl-[max(2rem,calc((min(100cqw,1600px)-var(--bb-head-w))/2+2rem))] lg:pr-6 hd:pr-10 xl:pr-14';

  return (
    <section
      ref={sectionRef}
      aria-labelledby="hero-heading"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ fontFamily: HERO_FONT, containerType: 'inline-size' }}
      className="bb-hero relative w-full bg-[#F2EFE8] text-[#191919]"
    >
      {/* Split tone: ivory for the words, dark slate for the photograph; the split follows the 44 : 56 grid */}
      <div
        aria-hidden="true"
        className="hidden lg:block absolute inset-0 [--ratio:0.48] hd:[--ratio:0.44]"
        style={{ background: 'linear-gradient(to right, #F2EFE8 var(--split), #202321 var(--split))', ['--split' as string]: 'calc(max(0px, (100% - 1600px) / 2) + min(100%, 1600px) * var(--ratio))' }}
      />

      <div className="relative mx-auto max-w-[1600px] grid grid-cols-1 lg:grid-cols-[minmax(0,48fr)_minmax(0,52fr)] hd:grid-cols-[minmax(0,44fr)_minmax(0,56fr)] lg:grid-rows-[auto_1fr]">
        {/* 1. Editorial introduction */}
        <div className={`${gutter} pt-6 pb-5 sm:pt-9 lg:pt-[var(--hero-py)] lg:pb-0 lg:col-start-1 lg:row-start-1 lg:self-end`}>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] sm:tracking-[0.2em] text-[#CC0939]">The Butcher&apos;s Selection</p>
          <h1
            id="hero-heading"
            className="mt-2 sm:mt-3 font-bold text-[#191919]"
            style={{ fontSize: 'var(--hero-h1)', letterSpacing: '-0.045em', lineHeight: 1.05 }}
          >
            <span className="block">Fresh Cuts.</span>
            <span className="block">Better Meals.</span>
          </h1>
          <p className="mt-2 sm:mt-3 text-[15px] sm:text-lg font-medium text-[#62635F]">Freshness Sealed with Flavour.</p>
        </div>

        {/* 2. Photograph and cut selector, on dark slate */}
        <div className="bb-photo-col min-w-0 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:self-start lg:max-w-[840px]">
          <div className="relative w-full aspect-[3/2] sm:aspect-[16/10] lg:aspect-[4/3] hd:aspect-[16/10] overflow-hidden bg-[#202321] touch-pan-y"
            onTouchStart={(e) => { const t = e.touches[0]; swipe.current = { x: t.clientX, y: t.clientY }; }}
            onTouchEnd={(e) => {
              const start = swipe.current; swipe.current = null;
              if (!start) return;
              const t = e.changedTouches[0];
              const dx = t.clientX - start.x; const dy = t.clientY - start.y;
              if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) choose(safeIndex + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
            }}
          >
            <SwapHost motion={motion} id={activeProduct.id} kind="photo" direction={direction} reduced={reduceMotion} className="absolute inset-0">
              <div className="w-full h-full">
                <img
                  src={imageOf(activeProduct)}
                  alt={`${activeProduct.name}, ${activeProduct.category}`}
                  width={1600}
                  height={1000}
                  srcSet={heroSrcSet(imageOf(activeProduct))}
                  sizes={HERO_SIZES}
                  decoding="async"
                  fetchPriority={safeIndex === 0 ? 'high' : 'auto'}
                  className="w-full h-full object-cover"
                  style={{ objectPosition: FOCUS[activeProduct.id] || 'center' }}
                  onError={swapToFallback}
                />
              </div>
            </SwapHost>
          </div>

          {/* One row of five cuts: equal photographs in full colour, a thin line slides under the chosen one */}
          <div
            ref={stripRef}
            role="group"
            aria-label="Choose a cut"
            onKeyDown={handleStripKey}
            className="overflow-x-auto snap-x scroll-px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-4 sm:pl-5 sm:pr-5 sm:mr-[5.5rem] lg:mr-0 lg:pl-3 lg:pr-3 pt-2 sm:pt-4 pb-0 sm:pb-3"
          >
            <div ref={rowRef} className="bb-row relative flex w-max min-w-full">
              {slides.map((slide, idx) => {
                const isActive = idx === safeIndex;
                return (
                  <button
                    key={slide.id}
                    ref={(el) => { thumbRefs.current[idx] = el; }}
                    type="button"
                    onClick={() => choose(idx)}
                    aria-label={`Show ${slide.name}`}
                    aria-pressed={isActive}
                    className={`bb-thumb snap-start shrink-0 grow basis-0 min-w-0 sm:grow-0 sm:basis-[104px] lg:basis-[92px] hd:basis-[104px] min-h-[44px] px-1 pt-1 sm:pt-0 pb-1.5 sm:pb-3 rounded-md flex flex-col items-center gap-2 cursor-pointer transition-colors ${focusLight} ${
                      isActive ? 'text-white' : 'text-[#D9D5CB] hover:text-white'
                    }`}
                  >
                    <img
                      src={thumbOf(imageOf(slide))}
                      alt=""
                      width={72}
                      height={72}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      decoding="async"
                      className="w-14 h-14 sm:w-[72px] sm:h-[72px] rounded-lg sm:rounded-md object-cover"
                      onError={swapToFallback}
                    />
                    <span className={`text-xs leading-tight text-center sm:whitespace-nowrap min-h-[2em] sm:min-h-0 ${isActive ? 'font-bold' : 'font-medium'}`}>{slide.name.split('(')[0].trim()}</span>
                  </button>
                );
              })}
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 h-0.5 bg-[#D90B3D]"
                style={{
                  transform: `translateX(${underline.x}px)`,
                  width: underline.width,
                  transition: reduceMotion ? 'none' : 'transform 280ms cubic-bezier(.22,1,.36,1), width 280ms cubic-bezier(.22,1,.36,1)'
                }}
              />
            </div>
          </div>
        </div>

        {/* 3. The selected product */}
        <div className={`${gutter} pt-6 pb-8 sm:pb-10 lg:pt-[var(--hero-stack)] lg:pb-[var(--hero-py)] lg:col-start-1 lg:row-start-2 lg:self-start`}>
          <div className="border-t border-[#E2DED5] pt-5 lg:pt-[var(--hero-stack)]">
            {/* The product's own words change together; the controls below never move */}
            <div className="grid min-h-[225px] min-[390px]:min-h-[174px] min-[520px]:min-h-[155px] sm:min-h-[222px] lg:min-h-[200px] xl:min-h-[172px] items-start">
              <SwapHost motion={motion} id={activeProduct.id} kind="words" direction={direction} reduced={reduceMotion} className="col-start-1 row-start-1">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#62635F]">{activeProduct.category}</p>
                <h2 className="mt-1 text-[1.625rem] sm:text-[2rem] font-bold leading-tight tracking-[-0.025em]">{activeProduct.name}</h2>
                <p className="mt-2 text-sm sm:text-base font-normal text-[#62635F] leading-relaxed line-clamp-2 max-w-xl">{description}</p>
                {specs.length > 0 && (
                  <dl className="bb-specs mt-3 grid grid-cols-2 gap-y-3 gap-x-6 xl:flex xl:gap-x-0 xl:divide-x xl:divide-[#D5D0C5]">
                    {specs.map((s) => (
                      <div key={s.label} className="xl:px-4 xl:first:pl-0 xl:last:pr-0 min-w-0">
                        <dt className="text-xs font-semibold uppercase tracking-[0.1em] text-[#62635F] whitespace-nowrap">{s.label}</dt>
                        <dd className="mt-0.5 text-[13px] sm:text-sm font-semibold text-[#191919] xl:whitespace-nowrap">{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </SwapHost>
            </div>

            <div className="mt-3 min-h-[44px] content-start flex flex-wrap items-center justify-between gap-x-4 gap-y-3 max-[639px]:flex-col-reverse max-[639px]:items-start max-[639px]:min-h-0">
              <div className="grid">
                <SwapHost motion={motion} id={activeProduct.id} kind="words" direction={direction} reduced={reduceMotion} className="col-start-1 row-start-1">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="text-[2rem] sm:text-[2.25rem] font-bold tracking-[-0.03em] leading-none">₹{price}</span>
                    {mrp > price && <span className="text-sm sm:text-base text-[#62635F] line-through">₹{mrp}</span>}
                    {savings > 0 && <span className="bb-save text-[13px] sm:text-sm font-semibold text-[#087052]">₹{savings} off</span>}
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
                        className={`min-h-[44px] min-w-[52px] px-2.5 rounded-lg text-sm font-semibold border cursor-pointer transition-colors ${focusInk} ${
                          selected ? 'border-[#191919] text-[#191919] bg-white' : 'border-[#C9C4B8] text-[#62635F] hover:border-[#191919]'
                        }`}
                      >
                        {o.weight}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-3 flex flex-col min-[390px]:flex-row sm:flex-wrap min-[390px]:items-center gap-2.5 sm:gap-3">
              <div ref={addWrapRef} className="h-[52px] w-full min-[390px]:flex-1 min-[390px]:min-w-0 sm:flex-none sm:w-auto sm:min-w-[212px] flex items-center">
                {soldOut ? (
                  <button type="button" disabled className="h-[52px] w-full rounded-lg bg-[#E2DED5] text-[#62635F] font-semibold text-[15px] cursor-not-allowed">
                    Sold out
                  </button>
                ) : qty === 0 || addState !== 'idle' ? (
                  <button
                    type="button"
                    onClick={handleAddToBox}
                    aria-disabled={addState !== 'idle'}
                    className={`h-[52px] w-full px-4 sm:px-7 rounded-lg text-white font-semibold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer transition-[background-color,transform] duration-150 active:scale-[0.98] ${focusInk} ${
                      addState === 'idle' ? 'bg-[#D90B3D] hover:bg-[#BD0935]' : 'bg-[#BD0935]'
                    }`}
                  >
                    <span className="relative inline-flex w-4 h-4" aria-hidden="true">
                      <Plus className={`absolute inset-0 w-4 h-4 transition-all duration-150 ${added ? 'opacity-0 rotate-90 scale-50' : 'opacity-100'}`} />
                      <Check className={`absolute inset-0 w-4 h-4 transition-all duration-150 ${added ? 'opacity-100' : 'opacity-0 -rotate-90 scale-50'}`} />
                    </span>
                    <span>{added ? 'Added to Box' : 'Add to Box'}</span>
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
                className={`h-[52px] px-3 sm:px-6 text-[13px] sm:text-[15px] gap-1.5 sm:gap-2 min-[390px]:flex-1 sm:flex-none justify-center sm:justify-start rounded-lg border border-[#C9C4B8] hover:border-[#191919] bg-transparent text-[#191919] font-semibold inline-flex items-center cursor-pointer transition-colors ${focusInk}`}
              >
                <span>Explore Fresh Cuts</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className={`mt-3 flex items-start gap-2 rounded-lg px-3 py-2.5 rounded-xl sm:p-0 sm:rounded-none ${addState === 'error' ? 'bg-[#FDECEF]' : 'bg-[#EDF5F8]'} sm:bg-transparent`}>
              <Snowflake className="w-4 h-4 mt-px shrink-0 text-[#087BA8] sm:hidden" aria-hidden="true" />
              <p aria-live="polite" className={`min-h-[1.25rem] text-xs leading-snug ${addState === 'error' ? 'font-semibold text-[#BD0935]' : 'text-[#191919] sm:text-[#62635F]'}`}>
                {addState === 'error' ? 'Could not add this to your box. Please try again.' : 'Delivered chilled in a cold box, in the slot you choose.'}
              </p>
            </div>
            <span className="sr-only" aria-live="polite">{added ? `${activeProduct.name} added to your box` : ''}</span>
          </div>
        </div>
      </div>

      {/* Phones only: shown while the hero is on screen but its own Add to Box is not */}
      {isPhone && stickyOn && !soldOut && (
        <div
          role="region"
          aria-label="Quick add"
                    style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)', animation: reduceMotion ? 'none' : 'bb-rise 200ms cubic-bezier(.22,1,.36,1)' }}
          className="bb-sticky-add sm:hidden fixed inset-x-0 bottom-0 z-30 bg-white border-t border-[#E2DED5]"
        >
          <div className="h-16 px-4 flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[#62635F]">{activeProduct.name}</p>
              <p className="text-xl font-bold leading-tight tracking-[-0.02em] text-[#191919]">₹{price}</p>
            </div>
            <button
              type="button"
                            onClick={handleAddToBox}
              aria-disabled={addState !== 'idle'}
              className={`h-12 px-5 rounded-lg text-white font-semibold text-sm inline-flex items-center gap-2 cursor-pointer transition-[background-color,transform] duration-150 active:scale-[0.98] ${focusInk} ${addState === 'idle' ? 'bg-[#D90B3D]' : 'bg-[#BD0935]'}`}
            >
              {added ? <Check className="w-4 h-4" aria-hidden="true" /> : <Plus className="w-4 h-4" aria-hidden="true" />}
              <span>{added ? 'Added to Box' : 'Add to Box'}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

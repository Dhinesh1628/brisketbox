import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Snowflake, Sparkles, Plus } from 'lucide-react';
import type { Product } from '../types';
import { useCart } from '../context/CartContext';
import { useSound } from '../context/SoundContext';
import { QuantityStepper } from './QuantityStepper';
import { getProductWeightOptions } from '../utils/weightUtils';

interface Props {
  products: Product[];
  onOpenProduct: (productId: string) => void;
}

export const ChefSpotlightCarousel: React.FC<Props> = ({ products, onOpenProduct }) => {
  const { items, addItem, updateQuantity } = useCart();
  const { playPopSound } = useSound();
  const [index, setIndex] = useState(0);
  const [selectedWeights, setSelectedWeights] = useState<Record<string, string>>({});

  const featured = useMemo(() => {
    const ready = products.filter(
      (p) => (p.category === 'Ready to Cook' || p.category === 'Combos' || p.featured) && (p.stock ?? 1) > 0
    );
    const pool = ready.length >= 2 ? ready : products.filter((p) => (p.stock ?? 1) > 0);
    return pool.slice(0, 5);
  }, [products]);

  if (featured.length === 0) return null;

  const safeIndex = index % featured.length;
  const product = featured[safeIndex];
  const options = getProductWeightOptions(product);
  const currentWeight = selectedWeights[product.id] || options[0]?.weight || product.unit || '500g';
  const activeOpt = options.find((o) => o.weight === currentWeight) || options[0];
  const price = activeOpt?.price ?? product.price;
  const mrp = activeOpt?.mrp ?? product.mrp ?? price;
  const off = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;

  const inCart = items.find((i) => i.product.id === product.id && i.selectedWeight === (activeOpt?.weight || currentWeight));
  const qty = inCart?.quantity || 0;
  const imgSrc = product.image || product.imageUrl || `/images/products/${product.id}.webp`;

  const step = (dir: number) => setIndex((prev) => (prev + dir + featured.length) % featured.length);

  return (
    <section className="rounded-3xl border border-neutral-200 dark:border-neutral-800 bg-[#FAF8F5] dark:bg-neutral-900/80 p-4 sm:p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#d11243]">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Chef&apos;s Spotlight</span>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-300 text-xs font-bold">
          <Snowflake className="w-3.5 h-3.5" />
          <span>Chilled</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        {/* Circular Platter Carousel */}
        <div className="md:col-span-5 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Previous spotlight cut"
            className="w-11 h-11 shrink-0 rounded-full bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 flex items-center justify-center hover:border-[#d11243] cursor-pointer transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onOpenProduct(product.id)}
            className="relative group cursor-pointer focus:outline-none"
          >
            <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-full p-1.5 bg-white dark:bg-neutral-800 border-2 border-rose-100 dark:border-rose-900/40 shadow-md overflow-hidden">
              <img
                src={imgSrc}
                alt={product.name}
                className="w-full h-full object-cover rounded-full group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            {off > 0 && (
              <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#d11243] text-white text-xs font-extrabold shadow">
                {off}% OFF
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => step(1)}
            aria-label="Next spotlight cut"
            className="w-11 h-11 shrink-0 rounded-full bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 flex items-center justify-center hover:border-[#d11243] cursor-pointer transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Details + Pack Pills + Dark CTA Bar */}
        <div className="md:col-span-7 space-y-3">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#d11243]">{product.category}</div>
            <button
              type="button"
              onClick={() => onOpenProduct(product.id)}
              className="min-h-11 block text-left text-lg sm:text-xl font-black text-neutral-900 dark:text-white hover:text-[#d11243] transition cursor-pointer"
            >
              {product.name}
            </button>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              {activeOpt?.netWeight || currentWeight}
              {product.serves ? ` · ${/^serves/i.test(product.serves) ? product.serves : `Serves ${product.serves}`}` : ''}
              {product.cutStyle ? ` · ${product.cutStyle}` : ''}
            </p>
          </div>

          {options.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {options.slice(0, 3).map((o) => {
                const active = o.weight === (activeOpt?.weight || currentWeight);
                return (
                  <button
                    key={o.weight}
                    type="button"
                    onClick={() => setSelectedWeights((prev) => ({ ...prev, [product.id]: o.weight }))}
                    className={`min-h-11 min-w-11 px-3 py-1 rounded-full text-xs font-bold border cursor-pointer transition ${
                      active
                        ? 'bg-[#d11243] text-white border-[#d11243]'
                        : 'bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    {o.weight}
                  </button>
                );
              })}
            </div>
          )}

          <div className="rounded-2xl bg-[#f7f7f9] border border-neutral-200 text-neutral-900 px-4 py-3 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs text-neutral-500 font-semibold">Cold Box Included</div>
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-black">₹{price}</span>
                {mrp > price && <span className="text-xs text-neutral-400 line-through">₹{mrp}</span>}
              </div>
            </div>

            {qty === 0 ? (
              <button
                type="button"
                onClick={() => {
                  playPopSound();
                  addItem(product, 1, product.cutStyle, activeOpt?.weight || currentWeight, price, mrp);
                }}
                className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#d11243] hover:bg-[#b80f3b] text-white text-xs font-extrabold cursor-pointer transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add to Box</span>
              </button>
            ) : (
              <QuantityStepper
                quantity={qty}
                onIncrement={() => updateQuantity(inCart!.id || product.id, qty + 1)}
                onDecrement={() => updateQuantity(inCart!.id || product.id, qty - 1)}
                itemName={product.name}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center">
            {featured.map((item, i) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show ${item.name}`}
                className="min-w-11 min-h-11 flex items-center justify-center cursor-pointer"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all ${
                    i === safeIndex ? 'w-5 bg-[#d11243]' : 'w-1.5 bg-neutral-300 dark:bg-neutral-700'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

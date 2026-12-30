import React, { useState, useEffect } from 'react';
import { tileSrcSet } from '../utils/images';
import { Plus, Heart, Snowflake } from 'lucide-react';
import type { Product } from '../types';
import { useCart } from '../context/CartContext';
import { useSound } from '../context/SoundContext';
import { useToast } from '../context/ToastContext';
import { QuantityStepper } from './QuantityStepper';
import { netLabel } from '../utils/weightUtils';

interface ProductTileProps {
  product: Product;
  testId: string;
  onOpen: (productId: string) => void;
  className?: string;
  /** h2 when the card sits directly under the page title (flat search results). */
  heading?: 'h2' | 'h3';
  /** Leaves out the description, for rows that are scanned quickly. */
  compact?: boolean;
}

/** Compact product card used by the home aisles and the catalogue grid. */
export const ProductTile: React.FC<ProductTileProps> = ({ product, testId, onOpen, className = '', heading: Heading = 'h3', compact = false }) => {
  const { items, addItem, updateQuantity } = useCart();
  const { playPopSound } = useSound();
  const { showToast } = useToast();
  const [isWishlisted, setIsWishlisted] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('brisketbox_wishlist');
      const list: Product[] = saved ? JSON.parse(saved) : [];
      return list.some(p => p.id === product.id);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const syncWishlist = () => {
      try {
        const saved = localStorage.getItem('brisketbox_wishlist');
        const list: Product[] = saved ? JSON.parse(saved) : [];
        setIsWishlisted(list.some(p => p.id === product.id));
      } catch {}
    };
    window.addEventListener('brisketbox:wishlist-updated', syncWishlist);
    return () => window.removeEventListener('brisketbox:wishlist-updated', syncWishlist);
  }, [product.id]);

  const toggleWishlist = (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const saved = localStorage.getItem('brisketbox_wishlist');
      const list: Product[] = saved ? JSON.parse(saved) : [];
      const exists = list.some(p => p.id === product.id);
      const updated = exists ? list.filter(p => p.id !== product.id) : [product, ...list];
      localStorage.setItem('brisketbox_wishlist', JSON.stringify(updated));
      setIsWishlisted(!exists);
      window.dispatchEvent(new CustomEvent('brisketbox:wishlist-updated'));
      showToast(exists ? `Removed ${product.name} from Saved` : `Saved ${product.name} for later`, 'info');
    } catch {}
  };

  const inCartItem = items.find(i => i.product.id === product.id);
  const quantity = inCartItem?.quantity || 0;
  const soldOut = typeof product.stock === 'number' && product.stock <= 0;
  const discount = product.mrp && product.mrp > product.price
    ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
    : 0;

  return (
    <article
      data-testid={testId}
      tabIndex={0}
      role="button"
      aria-label={`View ${product.name}`}
      onClick={() => onOpen(product.id)}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onOpen(product.id);
        }
      }}
      className={`group card-smooth bg-white dark:bg-neutral-900 border rounded-2xl overflow-hidden shadow-2xs cursor-pointer flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d11243] ${
        quantity > 0 ? 'border-emerald-500' : 'border-neutral-200 dark:border-neutral-800'
      } ${className}`}
    >
      <div className="relative aspect-square overflow-hidden bg-neutral-100 dark:bg-neutral-800">
        <img
          src={product.image || product.imageUrl || `/images/products/${product.id}.webp`}
          srcSet={tileSrcSet(product.image || product.imageUrl || `/images/products/${product.id}.webp`)}
          sizes="(min-width: 1024px) 280px, (min-width: 640px) 208px, 46vw"
          alt={product.name}
          loading="lazy"
          className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-110 ${soldOut ? 'grayscale opacity-70' : ''}`}
          onError={(e) => {
            const img = e.currentTarget;
            img.removeAttribute('srcset');
            if (!img.src.endsWith('/images/hero_banner_meat.webp')) img.src = '/images/hero_banner_meat.webp';
          }}
        />
        {discount > 0 && !soldOut && (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-emerald-700 text-white text-xs font-bold">
            {discount}% OFF
          </span>
        )}
        <button
          type="button"
          onClick={toggleWishlist}
          aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          aria-pressed={isWishlisted}
          className="absolute top-2 right-2 w-9 h-9 rounded-full bg-white/90 dark:bg-neutral-900/90 backdrop-blur-xs border border-neutral-200/80 dark:border-neutral-700 flex items-center justify-center shadow-xs hover:scale-105 transition cursor-pointer"
        >
          <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-[#d11243] text-[#d11243]' : 'text-neutral-600 dark:text-neutral-300'}`} />
        </button>
        {quantity > 0 && (
          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-white/95 text-emerald-800 text-xs font-bold shadow-xs">
            ✓ In cart
          </span>
        )}
      </div>

      <div className="p-2.5 flex-1 flex flex-col gap-2">
        <div className="flex-1">
          <Heading className="text-sm font-bold text-neutral-900 dark:text-white leading-snug line-clamp-2 min-h-[2.5em]">
            {product.name}
          </Heading>
          {!compact && product.description && (
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 line-clamp-2">{product.description}</p>
          )}
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1 text-xs text-neutral-600 dark:text-neutral-400">
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">
              {netLabel(product.netWeight || product.unit || '500g')}
            </span>
            {product.cutStyle && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[110px]">{product.cutStyle}</span>
              </>
            )}
            {product.serves && (
              <>
                <span aria-hidden="true">·</span>
                <span>{product.serves}</span>
              </>
            )}
          </div>
          <div className="inline-flex items-center gap-1 mt-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            <Snowflake className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{product.chillingMethod || '0–4°C Chilled'}</span>
          </div>
        </div>

        <div className="flex items-baseline gap-1.5">
          <span className="text-base font-black text-neutral-900 dark:text-white">₹{product.price}</span>
          {discount > 0 && (
            <span className="text-xs text-neutral-600 dark:text-neutral-400 line-through">₹{product.mrp}</span>
          )}
        </div>

        {soldOut ? (
          <span className="min-h-[44px] rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 text-sm font-bold flex items-center justify-center">
            Sold out
          </span>
        ) : quantity > 0 ? (
          <QuantityStepper
            className="justify-between w-full"
            quantity={quantity}
            onIncrement={() => updateQuantity(inCartItem!.id || product.id, quantity + 1)}
            onDecrement={() => updateQuantity(inCartItem!.id || product.id, quantity - 1)}
            itemName={product.name}
          />
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              playPopSound();
              addItem(product, 1, product.cutStyle, product.unit, product.price, product.mrp);
            }}
            className="btn-buy-primary w-full min-h-[44px] rounded-xl text-sm font-bold flex items-center justify-center gap-1 shadow-xs cursor-pointer active:scale-95"
            aria-label={`Add ${product.name} to cart`}
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add</span>
          </button>
        )}
      </div>
    </article>
  );
};

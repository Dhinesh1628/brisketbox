import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { QuantityStepper } from './QuantityStepper';

const VISIBLE_MS = 5000;

/** Small "added to cart" card: what was added, its price and a quantity control, without leaving the page. */
export const CartConfirmation: React.FC<{ isHidden?: boolean }> = ({ isHidden = false }) => {
  const { items, lastAdded, dismissLastAdded, updateQuantity, setIsCartOpen, subtotal, totalItems } = useCart();
  const [paused, setPaused] = useState(false);
  const item = lastAdded ? items.find(i => i.id === lastAdded.itemId) : undefined;

  useEffect(() => {
    if (!lastAdded || paused) return;
    const timer = setTimeout(dismissLastAdded, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [lastAdded, paused, item?.quantity, dismissLastAdded]);

  useEffect(() => {
    if (isHidden && lastAdded) dismissLastAdded();
  }, [isHidden, lastAdded, dismissLastAdded]);

  if (isHidden || !item) return null;
  const price = item.unitPrice || item.product.price;

  return (
    <div
      data-testid="cart-confirmation"
      role="status"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      className="fixed z-50 top-2 inset-x-2 sm:left-auto sm:right-4 sm:top-20 sm:w-[360px] rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 shadow-xl p-3 space-y-2 animate-slide-down"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
          <Check className="w-4 h-4 stroke-[3]" /> Added to cart
        </span>
        <button
          type="button"
          onClick={dismissLastAdded}
          aria-label="Dismiss cart confirmation"
          className="-my-2 -mr-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-neutral-600 dark:text-neutral-300 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center gap-3">
        <img src={item.product.image || item.product.imageUrl || '/images/placeholder.webp'} alt="" className="w-14 h-14 rounded-lg object-cover bg-neutral-100 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-neutral-900 dark:text-white leading-snug line-clamp-2">{item.product.name}</p>
          <p className="text-xs text-neutral-600 dark:text-neutral-300">{item.selectedWeight} · ₹{price} each</p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <QuantityStepper
          quantity={item.quantity}
          onIncrement={() => updateQuantity(item.id!, item.quantity + 1)}
          onDecrement={() => updateQuantity(item.id!, item.quantity - 1)}
          itemName={item.product.name}
        />
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          className="min-h-[44px] px-4 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-sm font-bold cursor-pointer"
        >
          View cart ({totalItems}) · ₹{subtotal}
        </button>
      </div>
    </div>
  );
};

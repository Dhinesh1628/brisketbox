import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { Product, CartItem } from '../types';
import { useSound } from './SoundContext';
import { useToast } from './ToastContext';
import { api } from '../api';
import { useAuth } from './AuthContext';
import { membershipApi, type MembershipRecord } from '../membershipApi';
import { track } from '../utils/analytics';

export interface ActiveCoupon {
  code: string;
  description: string;
  type: string;
  discount: number;
  discountPercent: number;
  minOrderValue: number;
  maxDiscount: number;
}

interface CartContextType {
  items: CartItem[];
  addItem: (
    product: Product, 
    quantity?: number, 
    selectedCutStyle?: string,
    selectedWeight?: string,
    unitPrice?: number,
    unitMrp?: number
  ) => void;
  /** Adds several cart lines at once (recipe planner), with one sound and one message. */
  addBundle: (lines: Array<{ product: Product; quantity: number; selectedWeight: string; unitPrice: number }>, label: string) => void;
  removeItem: (itemIdOrProductId: string) => void;
  updateQuantity: (itemIdOrProductId: string, quantity: number) => void;
  clearCart: () => void;
  /** The line most recently added with addItem, for the small confirmation card. */
  lastAdded: { itemId: string; at: number } | null;
  dismissLastAdded: () => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  subtotal: number;
  shippingFee: number;
  couponCode: string | null;
  couponDiscount: number;
  memberDiscount: number;
  memberFreeDelivery: boolean;
  applyCoupon: (code: string) => { success: boolean; message: string };
  removeCoupon: () => void;
  activeCoupons: ActiveCoupon[];
  total: number;
  totalItems: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

/** Same rule as the server's validateAndApplyCoupon (services/couponService.js). */
function couponDiscountFor(coupon: ActiveCoupon, subtotal: number): number {
  if (coupon.type === 'percentage') {
    const calc = Math.round((subtotal * (coupon.discountPercent || 0)) / 100);
    return Math.min(calc, coupon.maxDiscount || calc, subtotal);
  }
  return Math.min(coupon.discount || 0, subtotal);
}

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { playPopSound } = useSound();
  const { showToast } = useToast();
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('brisketbox_cart') || localStorage.getItem('sagar_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [lastAdded, setLastAdded] = useState<CartContextType['lastAdded']>(null);
  const dismissLastAdded = useCallback(() => setLastAdded(null), []);
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [activeCoupons, setActiveCoupons] = useState<ActiveCoupon[]>([]);

  useEffect(() => {
    localStorage.setItem('brisketbox_cart', JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    api.getActiveCoupons()
      .then(coupons => {
        if (Array.isArray(coupons)) {
          setActiveCoupons(coupons);
        }
      })
      .catch(() => setActiveCoupons([]));
  }, []);

  const applyCoupon = (code: string): { success: boolean; message: string } => {
    const clean = code.trim().toUpperCase();
    if (!clean) return { success: false, message: 'Please enter a coupon code' };
    
    const matched = activeCoupons.find(c => c.code.toUpperCase() === clean);
    if (!matched) {
      return { success: false, message: 'Invalid or expired coupon code' };
    }

    if (matched.minOrderValue && subtotal < matched.minOrderValue) {
      return { 
        success: false, 
        message: `Add items worth ₹${matched.minOrderValue - subtotal} more for ${matched.code} (Min order ₹${matched.minOrderValue})` 
      };
    }

    const disc = couponDiscountFor(matched, subtotal);
    setCouponCode(matched.code);
    const msg = `Discount of ₹${disc} applied with ${matched.code}!`;
    showToast(msg, 'success');
    return { success: true, message: msg };
  };

  const removeCoupon = () => {
    setCouponCode(null);
    showToast('Coupon removed', 'info');
  };

  const addItem = (
    product: Product, 
    quantity = 1, 
    selectedCutStyle?: string,
    selectedWeight?: string,
    unitPrice?: number,
    unitMrp?: number
  ) => {
    // Play soft pop sound on add to cart
    playPopSound();
    track('add_to_cart', { currency: 'INR', value: (unitPrice || product.price) * quantity, items: [{ item_id: product.id, item_name: product.name, quantity }] });

    const weight = selectedWeight || product.netWeight || product.unit || '500g';
    const cut = selectedCutStyle || product.cutStyle || 'Default';
    const finalPrice = typeof unitPrice === 'number' && unitPrice > 0 ? unitPrice : product.price;
    // No listed MRP means no discount: never invent one.
    const finalMrp = typeof unitMrp === 'number' && unitMrp > 0 ? unitMrp : (product.mrp || finalPrice);
    const itemId = `${product.id}_${weight}_${cut}`.replace(/\s+/g, '_');

    setItems(prev => {
      const existing = prev.find(item => 
        (item.id && item.id === itemId) || 
        (!item.id && item.product.id === product.id && (item.selectedWeight || '500g') === weight)
      );
      if (existing) {
        return prev.map(item =>
          ((item.id && item.id === itemId) || (!item.id && item.product.id === product.id && (item.selectedWeight || '500g') === weight))
            ? { ...item, quantity: item.quantity + quantity, unitPrice: finalPrice, unitMrp: finalMrp, selectedWeight: weight, selectedCutStyle: cut }
            : item
        );
      }
      return [
        ...prev, 
        { 
          id: itemId,
          product, 
          quantity, 
          selectedCutStyle: cut,
          selectedWeight: weight,
          unitPrice: finalPrice,
          unitMrp: finalMrp
        }
      ];
    });
    setLastAdded({ itemId, at: Date.now() });
  };

  const addBundle: CartContextType['addBundle'] = (lines, label) => {
    const valid = lines.filter(l => l.product && Number.isInteger(l.quantity) && l.quantity > 0);
    if (valid.length === 0) return;
    playPopSound();
    setItems(prev => {
      let next = [...prev];
      for (const line of valid) {
        const cut = line.product.cutStyle || 'Default';
        const itemId = `${line.product.id}_${line.selectedWeight}_${cut}`.replace(/\s+/g, '_');
        const finalMrp = line.product.mrp || line.unitPrice;
        const existing = next.find(i => i.id === itemId);
        next = existing
          ? next.map(i => (i.id === itemId ? { ...i, quantity: i.quantity + line.quantity, unitPrice: line.unitPrice } : i))
          : [...next, { id: itemId, product: line.product, quantity: line.quantity, selectedCutStyle: cut, selectedWeight: line.selectedWeight, unitPrice: line.unitPrice, unitMrp: finalMrp }];
      }
      return next;
    });
    showToast(`Added ${label} to cart`, 'success');
    setIsCartOpen(true);
  };

  const removeItem = (itemIdOrProductId: string) => {
    setItems(prev => prev.filter(item => item.id !== itemIdOrProductId && item.product.id !== itemIdOrProductId));
    showToast('Item removed from cart', 'info');
  };

  const updateQuantity = (itemIdOrProductId: string, quantity: number) => {
    if (quantity <= 0) {
      removeItem(itemIdOrProductId);
      return;
    }
    setItems(prev =>
      prev.map(item =>
        (item.id === itemIdOrProductId || item.product.id === itemIdOrProductId) ? { ...item, quantity } : item
      )
    );
  };

  const clearCart = () => {
    setItems([]);
    setCouponCode(null);
  };

  const subtotal = items.reduce((sum, item) => {
    const price = typeof item.unitPrice === 'number' && item.unitPrice > 0 ? item.unitPrice : item.product.price;
    return sum + price * item.quantity;
  }, 0);

  // The discount follows the current cart (it used to be frozen at the moment the coupon was
  // applied, so it went stale as items changed). A cart that drops below the coupon's minimum
  // loses the coupon, since checkout would reject it.
  const appliedCoupon = couponCode ? activeCoupons.find(c => c.code === couponCode) || null : null;
  const qualifies = Boolean(appliedCoupon && subtotal >= (appliedCoupon.minOrderValue || 0));
  useEffect(() => {
    if (appliedCoupon && !qualifies && items.length > 0) {
      setCouponCode(null);
      showToast(`${appliedCoupon.code} removed: it needs a minimum order of ₹${appliedCoupon.minOrderValue}`, 'info');
    }
  }, [appliedCoupon, qualifies, items.length, showToast]);

  // A member's benefits, shown the same way the server prices the order.
  const { user } = useAuth();
  const [member, setMember] = useState<MembershipRecord | null>(null);
  const hasItems = items.length > 0;
  useEffect(() => {
    if (!user?.id || !hasItems) { setMember(null); return; }
    let live = true;
    membershipApi.mine().then(m => { if (live) setMember(m.active); }).catch(() => {});
    return () => { live = false; };
  }, [user?.id, hasItems]);

  const effectiveDiscount = appliedCoupon && qualifies ? couponDiscountFor(appliedCoupon, subtotal) : 0;
  const memberDiscount = member?.discountPercent
    ? Math.min(Math.round(subtotal * member.discountPercent / 100), member.maxDiscount || 0, subtotal - effectiveDiscount)
    : 0;
  const memberFreeDelivery = typeof member?.freeDeliveryMin === 'number' && subtotal >= member.freeDeliveryMin && member.freeDeliveriesLeft !== 0;
  // Free delivery threshold: ₹499 (Swiggy style)
  const shippingFee = items.length === 0 || subtotal >= 499 || memberFreeDelivery ? 0 : 40;
  const total = Math.max(0, subtotal - effectiveDiscount - memberDiscount + shippingFee);
  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        lastAdded,
        dismissLastAdded,
        addItem,
        addBundle,
        removeItem,
        updateQuantity,
        clearCart,
        isCartOpen,
        setIsCartOpen,
        subtotal,
        shippingFee,
        couponCode,
        couponDiscount: effectiveDiscount,
        memberDiscount,
        memberFreeDelivery,
        applyCoupon,
        removeCoupon,
        activeCoupons,
        total,
        totalItems
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};

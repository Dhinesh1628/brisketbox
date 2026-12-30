import React, { createContext, useContext, useState, useMemo, useEffect, useCallback } from 'react';
import type { Product, CartItem } from '@brisketbox/shared';
import { getProductWeightOptions } from '@brisketbox/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { config } from '../config';
import { api, type MembershipRecord } from '../services/api';
import { track } from '../services/analytics';
import { useAuth } from './AuthContext';

// A coupon as the server lists it (GET /coupons/active). The server re-checks it when the order is placed.
export interface ServerCoupon {
  code: string;
  description: string;
  type: 'flat' | 'percentage';
  discount: number;
  discountPercent: number;
  minOrderValue: number;
  maxDiscount: number;
}

interface CartContextType {
  items: CartItem[];
  addItem: (product: Product, weight?: string, cutStyle?: string, quantity?: number, price?: number, mrp?: number) => void;
  updateQuantity: (productId: string, weight: string, delta: number) => void;
  removeItem: (productId: string, weight: string) => void;
  clearCart: () => void;
  getItemQuantity: (productId: string, weight?: string) => number;
  
  // Financial calculations
  subtotal: number;
  deliveryFee: number;
  discount: number;
  member: MembershipRecord | null;
  memberDiscount: number;
  memberFreeDelivery: boolean;
  tip: number;
  grandTotal: number;
  
  // Coupons & tips
  coupons: ServerCoupon[];
  appliedCoupon: string | null;
  applyCoupon: (code: string) => boolean;
  removeCoupon: () => void;
  setTip: (amount: number) => void;
  
  // Threshold progress
  freeDeliveryThreshold: number;
  amountNeededForFreeDelivery: number;
  freeDeliveryProgress: number; // 0 to 1
  totalItemCount: number;

  /** The most of this cart line that can be bought: 20 per line, and never more than is in stock. */
  maxQuantity: (productId: string, weight: string) => number;
  /** Takes the server's prices and stock for the lines in the cart. */
  applyServerLines: (lines: { productId: string; selectedWeight: string; unitPrice: number | null; stock: number }[]) => void;
  /** The last thing added, for the add-to-cart animation. */
  lastAdded: { image?: string; at: number } | null;
}

const CART_KEY = 'brisketbox_cart_v1';
const LINE_LIMIT = 20; // the server refuses more than this on one line

// How many more of a product fit: stock is shared by all its pack sizes.
const room = (items: CartItem[], product: Product, weight: string) => {
  const stock = product.inStock === false ? 0 : Number.isFinite(product.stock) ? Number(product.stock) : Infinity;
  const ofProduct = items.filter((i) => i.product.id === product.id).reduce((n, i) => n + i.quantity, 0);
  const onLine = items.find((i) => i.product.id === product.id && i.selectedWeight === weight)?.quantity || 0;
  return Math.max(0, Math.min(LINE_LIMIT - onLine, stock - ofProduct));
};

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [tip, setTip] = useState<number>(0);
  const [coupons, setCoupons] = useState<ServerCoupon[]>([]);

  const freeDeliveryThreshold = config.freeDeliveryThreshold;

  // Keep the cart across app restarts, like the website's localStorage cart.
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(CART_KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw);
        if (Array.isArray(saved.items) && saved.items.length) {
          setItems((cur) => (cur.length ? cur : saved.items));
          // A saved cart can hold old prices: re-price it from the live catalogue, and drop
          // anything no longer sold, so the cart shows what checkout will charge.
          api.getProducts()
            .then((live: Product[]) => {
              if (!Array.isArray(live) || live.length === 0) return;
              const byId = new Map(live.map((p) => [p.id, p]));
              setItems((cur) =>
                cur.flatMap((it) => {
                  const p = byId.get(it.product.id);
                  if (!p) return [];
                  const opt = getProductWeightOptions(p).find((o) => o.weight === it.selectedWeight);
                  if (!opt) return [];
                  return [{ ...it, product: p, unitPrice: opt.price, unitMrp: opt.mrp }];
                })
              );
            })
            .catch(() => {});
        }
        if (typeof saved.appliedCoupon === 'string') setAppliedCoupon(saved.appliedCoupon);
        if (typeof saved.tip === 'number') setTip(saved.tip);
      })
      .catch(() => {})
      .finally(() => setRestored(true));
  }, []);
  useEffect(() => {
    if (!restored) return; // do not overwrite the saved cart with the empty startup state
    AsyncStorage.setItem(CART_KEY, JSON.stringify({ items, appliedCoupon, tip })).catch(() => {});
  }, [restored, items, appliedCoupon, tip]);

  // Offers come from the server so the app never carries its own list of codes.
  useEffect(() => {
    let cancelled = false;
    api.getActiveCoupons().then((list) => { if (!cancelled && Array.isArray(list)) setCoupons(list); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // Active membership perks, matching web CartContext parity.
  const { user } = useAuth();
  const [member, setMember] = useState<MembershipRecord | null>(null);
  const hasItems = items.length > 0;
  useEffect(() => {
    if (!user?.id || !hasItems) { setMember(null); return; }
    let live = true;
    api.getMyMembership().then((m) => { if (live) setMember(m.active); }).catch(() => {});
    return () => { live = false; };
  }, [user?.id, hasItems]);

  const [lastAdded, setLastAdded] = useState<{ image?: string; at: number } | null>(null);

  const addItem = (product: Product, weight?: string, cutStyle?: string, quantity = 1, priceOverride?: number, mrpOverride?: number) => {
    track('add_to_cart');
    const selectedWeight = weight || product.unit || '500g';
    const selectedCut = cutStyle || product.cutStyle || 'Standard Curry Cut';
    
    // Determine unit price based on weight option if available
    let price = product.price;
    let mrp = product.mrp || Math.round(product.price * 1.25);

    if (product.weightOptions && product.weightOptions.length > 0) {
      const opt = product.weightOptions.find((w) => w.weight === selectedWeight);
      if (opt) {
        price = opt.price;
        mrp = opt.mrp;
      }
    }
    // The product page passes the price of the pack size it showed
    if (priceOverride) price = priceOverride;
    if (mrpOverride) mrp = mrpOverride;

    if (room(items, product, selectedWeight) <= 0) return;
    setLastAdded({ image: product.imageUrl || product.image, at: Date.now() });

    setItems((prev) => {
      const add = Math.min(quantity, room(prev, product, selectedWeight));
      if (add <= 0) return prev;
      const existingIdx = prev.findIndex(
        (it) => it.product.id === product.id && it.selectedWeight === selectedWeight
      );

      if (existingIdx > -1) {
        const copy = [...prev];
        copy[existingIdx] = { ...copy[existingIdx], quantity: copy[existingIdx].quantity + add };
        return copy;
      }

      return [
        ...prev,
        {
          id: `${product.id}-${selectedWeight}`,
          product,
          quantity: add,
          selectedWeight,
          selectedCutStyle: selectedCut,
          unitPrice: price,
          unitMrp: mrp,
        },
      ];
    });
  };

  const updateQuantity = (productId: string, weight: string, delta: number) => {
    setItems((prev) => {
      return prev
        .map((it) => {
          if (it.product.id === productId && it.selectedWeight === weight) {
            const nextQty = it.quantity + (delta > 0 ? Math.min(delta, room(prev, it.product, weight)) : delta);
            return nextQty > 0 ? { ...it, quantity: nextQty } : null;
          }
          return it;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  const maxQuantity = (productId: string, weight: string) => {
    const line = items.find((i) => i.product.id === productId && i.selectedWeight === weight);
    return line ? line.quantity + room(items, line.product, weight) : LINE_LIMIT;
  };

  const applyServerLines = useCallback((lines: { productId: string; selectedWeight: string; unitPrice: number | null; stock: number }[]) => {
    setItems((prev) => {
      let changed = false;
      const next = prev.map((it) => {
        const line = lines.find((l) => l.productId === it.product.id && l.selectedWeight === it.selectedWeight);
        if (!line) return it;
        const price = line.unitPrice ?? it.unitPrice;
        if (price === it.unitPrice && line.stock === it.product.stock) return it;
        changed = true;
        return { ...it, unitPrice: price, product: { ...it.product, stock: line.stock, inStock: line.stock > 0 } };
      });
      return changed ? next : prev;
    });
  }, []);

  const removeItem = (productId: string, weight: string) => {
    setItems((prev) => prev.filter((it) => !(it.product.id === productId && it.selectedWeight === weight)));
  };

  const clearCart = () => {
    setItems([]);
    setAppliedCoupon(null);
    setTip(0);
  };

  const getItemQuantity = (productId: string, weight?: string): number => {
    if (weight) {
      const item = items.find((it) => it.product.id === productId && it.selectedWeight === weight);
      return item?.quantity || 0;
    }
    // Aggregate all weights for this product
    return items
      .filter((it) => it.product.id === productId)
      .reduce((sum, it) => sum + it.quantity, 0);
  };

  const subtotal = useMemo(() => {
    return items.reduce((sum, it) => sum + (it.unitPrice || it.product.price) * it.quantity, 0);
  }, [items]);

  const totalItemCount = useMemo(() => {
    return items.reduce((sum, it) => sum + it.quantity, 0);
  }, [items]);

  const discount = useMemo(() => {
    if (subtotal === 0) return 0;
    const coupon = coupons.find((c) => c.code === appliedCoupon);
    if (!coupon || subtotal < coupon.minOrderValue) return 0;
    const raw = coupon.type === 'percentage' ? Math.floor((subtotal * coupon.discountPercent) / 100) : coupon.discount;
    return Math.min(raw, coupon.maxDiscount || raw, subtotal);
  }, [appliedCoupon, coupons, subtotal]);

  const memberDiscount = useMemo(() => {
    if (!member?.discountPercent || subtotal <= 0) return 0;
    return Math.min(Math.round((subtotal * member.discountPercent) / 100), member.maxDiscount || 0, Math.max(0, subtotal - discount));
  }, [member, subtotal, discount]);

  const memberFreeDelivery = Boolean(
    member &&
    typeof member.freeDeliveryMin === 'number' &&
    subtotal >= member.freeDeliveryMin &&
    member.freeDeliveriesLeft !== 0
  );

  const deliveryFee = useMemo(() => {
    if (subtotal === 0) return 0;
    if (subtotal >= freeDeliveryThreshold || memberFreeDelivery) return 0;
    return config.standardDeliveryFee;
  }, [subtotal, freeDeliveryThreshold, memberFreeDelivery]);

  const grandTotal = useMemo(() => {
    if (items.length === 0) return 0;
    return Math.max(0, subtotal - discount - memberDiscount + deliveryFee + tip);
  }, [items.length, subtotal, discount, memberDiscount, deliveryFee, tip]);

  const amountNeededForFreeDelivery = useMemo(() => {
    return Math.max(0, freeDeliveryThreshold - subtotal);
  }, [freeDeliveryThreshold, subtotal]);

  const freeDeliveryProgress = useMemo(() => {
    if (subtotal >= freeDeliveryThreshold) return 1;
    return Math.min(1, Math.max(0, subtotal / freeDeliveryThreshold));
  }, [subtotal, freeDeliveryThreshold]);

  const applyCoupon = (code: string): boolean => {
    const clean = code.trim().toUpperCase();
    const coupon = coupons.find((c) => c.code === clean);
    if (!coupon || subtotal < coupon.minOrderValue) return false;
    setAppliedCoupon(clean);
    return true;
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
  };

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        getItemQuantity,
        subtotal,
        deliveryFee,
        discount,
        member,
        memberDiscount,
        memberFreeDelivery,
        tip,
        grandTotal,
        coupons,
        appliedCoupon,
        applyCoupon,
        removeCoupon,
        setTip,
        freeDeliveryThreshold,
        amountNeededForFreeDelivery,
        freeDeliveryProgress,
        totalItemCount,
        maxQuantity,
        applyServerLines,
        lastAdded,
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

import { useEffect, useState } from 'react';
import type { GroupView } from '../api';

/**
 * The apartment group the customer is currently ordering with (set when they open a group link
 * or start a group). Checkout sends its code; the server re-checks everything, so this is only a
 * convenience copy for the UI.
 */
export interface ActiveGroup {
  code: string;
  building: string;
  pincode: string;
  slotId: string;
  slotLabel: string;
  closesAt: string;
  deliveryFee: number;
  freeDeliveryAbove: number;
}

const KEY = 'brisketbox_group';
const EVENT = 'brisketbox-group-change';

export function getActiveGroup(): ActiveGroup | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const g = JSON.parse(raw) as ActiveGroup;
    if (!g?.code || !g.closesAt) return null;
    // Forget a group once it has closed for orders.
    if (new Date(g.closesAt).getTime() <= Date.now()) {
      localStorage.removeItem(KEY);
      return null;
    }
    return g;
  } catch {
    return null;
  }
}

export function setActiveGroup(group: GroupView): void {
  const g: ActiveGroup = {
    code: group.code,
    building: group.building,
    pincode: group.pincode,
    slotId: group.slotId,
    slotLabel: group.slotLabel,
    closesAt: group.closesAt,
    deliveryFee: group.deliveryFee,
    freeDeliveryAbove: group.freeDeliveryAbove
  };
  localStorage.setItem(KEY, JSON.stringify(g));
  window.dispatchEvent(new Event(EVENT));
}

export function clearActiveGroup(): void {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
}

export function useActiveGroup(): ActiveGroup | null {
  const [group, setGroup] = useState<ActiveGroup | null>(getActiveGroup);
  useEffect(() => {
    const sync = () => setGroup(getActiveGroup());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return group;
}

/** Delivery fee for an order in the group: free above the usual threshold, else the group fee. */
export function groupShippingFee(group: ActiveGroup, subtotal: number): number {
  return subtotal >= group.freeDeliveryAbove ? 0 : Math.min(40, group.deliveryFee);
}

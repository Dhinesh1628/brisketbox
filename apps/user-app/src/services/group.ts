import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The building group the customer is ordering with. The cart sends its code and the server re-checks
 * everything, so this is only a convenience copy for the screen (same idea as the website).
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
let current: ActiveGroup | null = null;
let loaded = false;
const listeners = new Set<(g: ActiveGroup | null) => void>();
const emit = () => listeners.forEach((l) => l(current));

const stillOpen = (g: ActiveGroup | null) => (g && new Date(g.closesAt).getTime() > Date.now() ? g : null);

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    current = raw ? stillOpen(JSON.parse(raw)) : null;
  } catch {
    current = null;
  }
  emit();
}

export async function setActiveGroup(g: ActiveGroup): Promise<void> {
  current = g;
  emit();
  try { await AsyncStorage.setItem(KEY, JSON.stringify(g)); } catch { /* the screen state still works */ }
}

export async function clearActiveGroup(): Promise<void> {
  current = null;
  emit();
  try { await AsyncStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function useActiveGroup(): ActiveGroup | null {
  const [group, setGroup] = useState<ActiveGroup | null>(stillOpen(current));
  useEffect(() => {
    const on = (g: ActiveGroup | null) => setGroup(stillOpen(g));
    listeners.add(on);
    load();
    return () => { listeners.delete(on); };
  }, []);
  return group;
}

/** Delivery fee for an order in the group: free above the usual threshold, else the group fee. */
export function groupShippingFee(group: ActiveGroup, subtotal: number): number {
  return subtotal >= group.freeDeliveryAbove ? 0 : Math.min(40, group.deliveryFee);
}

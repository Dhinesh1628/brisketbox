import { useEffect, useState } from 'react';
import { api } from '../api';

export interface DeliveryInfo {
  /** True only when the server says a shop and rider can take an express order for this pincode now. */
  expressAvailable: boolean;
  expressFee: number;
  /** e.g. "Today, 10:00 AM - 12:00 PM"; null until known. */
  nextSlot: string | null;
}

const EMPTY: DeliveryInfo = { expressAvailable: false, expressFee: 0, nextSlot: null };
const cache = new Map<string, { at: number; value: Promise<DeliveryInfo> }>();

function load(pincode: string): Promise<DeliveryInfo> {
  const hit = cache.get(pincode);
  if (hit && Date.now() - hit.at < 60_000) return hit.value;
  const value = Promise.all([
    // Without a pincode the express answer could be about another city, so don't ask.
    pincode ? api.getExpressAvailability(pincode).catch(() => null) : Promise.resolve(null),
    api.getDeliverySlots().catch(() => null)
  ]).then(([express, slots]) => ({
    expressAvailable: Boolean(express?.available),
    expressFee: express?.fee || 0,
    nextSlot: slots?.nextAvailableSlot?.label || null
  }));
  cache.set(pincode, { at: Date.now(), value });
  return value;
}

export function useDeliveryInfo(pincode?: string | null): DeliveryInfo {
  const [info, setInfo] = useState<DeliveryInfo>(EMPTY);
  useEffect(() => {
    let live = true;
    load(pincode || '').then(v => { if (live) setInfo(v); });
    return () => { live = false; };
  }, [pincode]);
  return info;
}

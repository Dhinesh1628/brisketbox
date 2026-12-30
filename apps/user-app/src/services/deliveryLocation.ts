import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';

// The delivery location chosen in the welcome flow. It is kept on the phone and used to fill the
// city and pincode at checkout.
const KEY = 'brisketbox_delivery_location';

export interface DeliveryLocation {
  pincode: string;
  city: string | null;
  serviceable: boolean;
  source: 'current' | 'manual';
}

type LocationListener = (loc: DeliveryLocation) => void;
const listeners = new Set<LocationListener>();

export function subscribeDeliveryLocation(listener: LocationListener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export async function getDeliveryLocation(): Promise<DeliveryLocation | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as DeliveryLocation) : null;
  } catch {
    return null;
  }
}

export async function saveDeliveryLocation(loc: DeliveryLocation): Promise<void> {
  listeners.forEach((fn) => fn(loc));
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(loc));
  } catch {
    // Not saving is fine: the person can enter the address again at checkout.
  }
}

export type DetectErrorCode = 'denied' | 'unavailable' | 'no_address';
export class DetectError extends Error {
  code: DetectErrorCode;
  constructor(code: DetectErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** Asks for permission, reads the phone's position and looks up its pincode and city. */
export async function detectCurrentLocation(): Promise<{ pincode: string; city: string | null }> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== 'granted') {
    throw new DetectError('denied', 'Location permission was not given.');
  }
  let coords: { latitude: number; longitude: number };
  try {
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    coords = pos.coords;
  } catch {
    throw new DetectError('unavailable', 'Could not read your location. Check that location is turned on.');
  }
  try {
    const places = await Location.reverseGeocodeAsync(coords);
    const p = places[0];
    const pincode = (p?.postalCode || '').replace(/\D/g, '');
    if (pincode.length !== 6) throw new Error('no pincode');
    return { pincode, city: p?.city || p?.subregion || p?.region || null };
  } catch {
    throw new DetectError('no_address', 'We found you, but could not work out your pincode.');
  }
}

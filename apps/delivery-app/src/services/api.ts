import AsyncStorage from '@react-native-async-storage/async-storage';
import { config } from '../config';

const RIDER_TOKEN_KEY = 'brisketbox_rider_token';

export interface RiderProfile {
  name?: string;
  online?: boolean;
  isOnline?: boolean;
  deliveriesToday?: number;
  totalDeliveries?: number;
  earningsToday?: number;
  cashInHand?: number;
  rating?: number | null;
  upiId?: string;
}

class DeliveryApiService {
  private token: string | null = null;
  /** Called when the server says the saved sign-in is no longer valid. */
  onSignedOut: (() => void) | null = null;

  async initToken(): Promise<string | null> {
    try {
      this.token = await AsyncStorage.getItem(RIDER_TOKEN_KEY);
      return this.token;
    } catch {
      return null;
    }
  }

  async setToken(token: string | null) {
    this.token = token;
    if (token) {
      await AsyncStorage.setItem(RIDER_TOKEN_KEY, token);
    } else {
      await AsyncStorage.removeItem(RIDER_TOKEN_KEY);
    }
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const sentToken = this.token;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(`${config.apiBaseUrl}${endpoint}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(sentToken ? { Authorization: `Bearer ${sentToken}` } : {}),
        },
        signal: controller.signal,
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        // Only a rejected token signs the rider out; network and server errors keep the session.
        if (response.status === 401 && sentToken && sentToken === this.token) {
          await this.setToken(null);
          this.onSignedOut?.();
        }
        throw new Error(data?.error || data?.message || `Server error ${response.status}`);
      }
      if (data === null) throw new Error('The server sent an unreadable reply. Please try again.');

      return data as T;
    } catch (err: any) {
      if (err.name === 'AbortError') {
        throw new Error('Connection timed out. Check your network and try again.');
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async login(emailOrPhone: string, password: string) {
    const data = await this.request<{ token: string }>('/rider/login', {
      method: 'POST',
      body: JSON.stringify({ email: emailOrPhone, password }),
    });
    await this.setToken(data.token);
  }

  async getProfile() {
    return this.request<RiderProfile>('/rider/me');
  }

  async setOnline(online: boolean) {
    return this.request<RiderProfile>('/rider/status', {
      method: 'PATCH',
      body: JSON.stringify({ online }),
    });
  }

  async getAssignedOrders() {
    return this.request<any[]>('/rider/orders');
  }

  async markArrived(orderId: string) {
    return this.request<any>(`/rider/orders/${encodeURIComponent(orderId)}/lifecycle`, {
      method: 'PATCH',
      body: JSON.stringify({ lifecycleStatus: 'ARRIVED' }),
    });
  }

  async confirmHandover(orderId: string, pin: string, coolerReturned: boolean, cashAmount?: number) {
    return this.request<any>(`/orders/${encodeURIComponent(orderId)}/handover`, {
      method: 'POST',
      body: JSON.stringify({ pin, coolerReturned, cashAmount }),
    });
  }
}

export const deliveryApi = new DeliveryApiService();

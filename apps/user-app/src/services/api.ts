import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { SavedAddress } from '@brisketbox/shared';
import { config } from '../config';

const TOKEN_KEY = 'brisketbox_token';

export interface RecipePlan {
  recipe: { id: string; title: string; gramsPerPerson: number };
  people: number;
  gramsNeeded: number;
  gramsPacked: number;
  items: { productId: string; name: string; selectedWeight: string; quantity: number; unitPrice: number; lineTotal: number }[];
  total: number;
}

export interface Passport {
  orderRef: string;
  stage: 'packed' | 'on_the_way' | 'delivered' | 'cancelled';
  sealTag: string | null;
  batchLotId: string | null;
  shop: { name: string; butcher: string | null; city: string | null; record: { orders: number; fullWeightPercent: number } | null };
  timeline: { orderedAt: string | null; cuttingStartedAt: string | null; packedAt: string | null; pickedUpAt: string | null; deliveredAt: string | null };
  items: { name: string; cutStyle: string | null; packSize: string | null; quantity: number; orderedGrams: number | null; packedGrams: number | null; weightStatus: 'full' | 'under' | 'unweighed' | null; refund: number }[];
  weight: { allFull: boolean; totalRefund: number } | null;
  coldChain: { readings: { at: string | null; time: string | null; temp: number; source: string }[]; count: number; min: number | null; max: number | null; safeMaxC: number; allSafe: boolean };
  packPhotoUrl: string | null;
}

/** The server's check of a cart (POST /cart/quote). */
export interface CartQuote {
  subtotal: number;
  discount: number;
  couponError: string | null;
  lines: { productId: string; selectedWeight: string; unitPrice: number | null; stock: number }[];
}

export interface DeliverySlot {
  id: string;
  label: string;
  dayLabel?: string;
  isToday?: boolean;
  isFull: boolean;
  isPastCutoff: boolean;
  isPreorder?: boolean;
  event?: string;
  availableCapacity: number;
}

export interface GroupView {
  code: string;
  building: string;
  pincode: string;
  slotId: string;
  slotLabel: string;
  closesAt: string;
  isOpen: boolean;
  status: 'open' | 'closed';
  memberCount: number;
  maxMembers: number;
  organiserFirstName: string;
  deliveryFee: number;
  freeDeliveryAbove: number;
  isOrganiser?: boolean;
}

export interface MembershipPlan {
  id: string; name: string; description: string; monthlyPrice: number; yearlyPrice: number; benefits: string[];
  freeDeliveryMin: number | null; freeDeliveries: number | null; discountPercent: number; maxDiscount: number;
  popular: boolean; enabled: boolean; order: number;
}
export interface MembershipRecord {
  id: string; planId: string; planName: string; billing: 'monthly' | 'yearly'; amount: number;
  startsAt: string; expiresAt: string; cancelledAt: string | null; freeDeliveriesLeft?: number | null;
  freeDeliveryMin?: number | null; freeDeliveries?: number | null; discountPercent?: number; maxDiscount?: number;
}
export interface MembershipPlanList { plans: MembershipPlan[]; salesOpen: boolean; paymentsAvailable: boolean }
export interface MyMembership { active: MembershipRecord | null; history: MembershipRecord[] }

export type SiteType = 'post' | 'job' | 'client' | 'testimonial';
export interface SiteItem {
  id: string; type: string; key: string; title: string; summary: string; body: string; image: string; link: string;
  location: string; tag: string; rating: number; createdAt: string;
}

class ApiService {
  private token: string | null = null;

  async initToken(): Promise<string | null> {
    try {
      if (Platform.OS === 'web') {
        this.token = await AsyncStorage.getItem(TOKEN_KEY);
      } else {
        let token = await SecureStore.getItemAsync(TOKEN_KEY);
        if (token === null) {
          const legacyToken = await AsyncStorage.getItem(TOKEN_KEY);
          if (legacyToken) {
            await SecureStore.setItemAsync(TOKEN_KEY, legacyToken);
            await AsyncStorage.removeItem(TOKEN_KEY);
            token = legacyToken;
          }
        }
        this.token = token;
      }
      return this.token;
    } catch {
      return null;
    }
  }

  async setToken(token: string | null) {
    this.token = token;
    if (Platform.OS === 'web') {
      if (token) {
        await AsyncStorage.setItem(TOKEN_KEY, token);
      } else {
        await AsyncStorage.removeItem(TOKEN_KEY);
      }
    } else {
      if (token) {
        await SecureStore.setItemAsync(TOKEN_KEY, token);
      } else {
        await SecureStore.deleteItemAsync(TOKEN_KEY);
        await AsyncStorage.removeItem(TOKEN_KEY);
      }
    }
  }

  /** Called when the server rejects a saved login (expired or revoked), so the app can sign out. */
  onUnauthorized: (() => void) | null = null;

  getToken(): string | null {
    return this.token;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${config.apiBaseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    try {
      // Placing an order does many database steps in a row, so it is allowed far longer than a plain read
      const isOrderWrite = options.method === 'POST' && /^\/?(orders|payments)(\/|$)/.test(endpoint);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), isOrderWrite ? 60000 : 15000);

      const response = await fetch(url, {
        ...options,
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const data = await response.json().catch(() => null);

      if (response.status === 401 && this.token && !endpoint.startsWith('/auth/login') && !endpoint.startsWith('/auth/google') && !endpoint.startsWith('/auth/otp')) {
        this.onUnauthorized?.();
      }

      if (!response.ok) {
        const errorMsg = data?.message || data?.error || `HTTP error ${response.status}`;
        throw new Error(errorMsg);
      }

      return data as T;
    } catch (err: any) {
      // iOS words a cancelled request differently from other platforms, so match on the message too
      if (err?.name === 'AbortError' || /cancel+ed|aborted/i.test(String(err?.message))) {
        const isOrderWrite = options.method === 'POST' && /^\/?(orders|payments)(\/|$)/.test(endpoint);
        throw new Error(isOrderWrite
          ? 'This is taking longer than usual. Your order may already be placed, so please check the Orders tab before trying again.'
          : 'Network request timed out. Please check your connection to the BrisketBox server.');
      }
      throw err;
    }
  }

  // Offers the server currently runs
  async quoteCart(items: { productId: string; selectedWeight: string; quantity: number }[], couponCode: string | null) {
    return this.request<CartQuote>('/cart/quote', { method: 'POST', body: JSON.stringify({ items, couponCode }) });
  }

  async getActiveCoupons() {
    return this.request<any[]>('/coupons/active');
  }

  // Creating an account: the server may ask for a 6-digit code it emails first
  async getEmailConfig() {
    return this.request<{ verificationRequired: boolean; emailSending: boolean }>('/auth/email/config');
  }

  async sendEmailCode(email: string) {
    return this.request<{ success: boolean; message: string }>('/auth/email/send-code', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async register(payload: { name: string; email: string; password: string; phone?: string; emailCode?: string }) {
    const res = await this.request<{ token: string; user: any }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res?.token) {
      await this.setToken(res.token);
    }
    return res;
  }

  // Forgot password: the server sends a 6-digit code, then accepts it with the new password
  async getPasswordResetConfig() {
    return this.request<{ available: boolean }>('/auth/password/config');
  }
  async requestPasswordReset(identifier: string) {
    return this.request<{ success: boolean; message: string }>('/auth/password/forgot', { method: 'POST', body: JSON.stringify({ identifier, role: 'customer' }) });
  }
  async resetPassword(identifier: string, code: string, newPassword: string) {
    return this.request<{ success: boolean; message: string }>('/auth/password/reset', { method: 'POST', body: JSON.stringify({ identifier, code, newPassword, role: 'customer' }) });
  }

  // Mobile-number login with a texted code. The server turns this on only when it has SMS keys.
  async getOtpConfig() {
    return this.request<{ enabled: boolean }>('/auth/otp/config');
  }

  async sendOtp(phone: string) {
    return this.request<{ success: boolean; message: string }>('/auth/otp/send', {
      method: 'POST',
      body: JSON.stringify({ phone, role: 'customer' }),
    });
  }

  async verifyOtp(phone: string, code: string) {
    const res = await this.request<{ token: string; user: any }>('/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ phone, code, role: 'customer' }),
    });
    if (res?.token) {
      await this.setToken(res.token);
    }
    return res;
  }

  // Auth Endpoints
  async login(loginIdentifier: string, password: string) {
    const res = await this.request<{ success: boolean; token: string; user: any }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: loginIdentifier, password }),
    });
    if (res?.token) {
      await this.setToken(res.token);
    }
    return res;
  }

  // Google sign-in: the server checks the ID token with Google and signs the person in
  async googleLogin(idToken: string) {
    const res = await this.request<{ token: string; user: any }>('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential: idToken }),
    });
    if (res?.token) {
      await this.setToken(res.token);
    }
    return res;
  }

  async getMe() {
    return this.request<any>('/auth/me'); // the account itself
  }

  // Catalog
  async getProducts(category?: string, search?: string) {
    const params: string[] = [];
    if (category && category !== 'All') {
      params.push(`category=${encodeURIComponent(category)}`);
    }
    if (search && search.trim()) {
      params.push(`search=${encodeURIComponent(search.trim())}`);
    }
    const query = params.length > 0 ? `?${params.join('&')}` : '';
    // A single dropped request should not leave the shop empty. Reading the catalogue is safe to repeat.
    for (const delay of [800, 2000]) {
      try {
        return await this.request<any[]>(`/products${query}`);
      } catch {
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
    return this.request<any[]>(`/products${query}`);
  }

  // Express delivery: whether the shops and riders near a pincode can promise it, and the extra fee
  async getExpress(pincode: string) {
    return this.request<{ available: boolean; fee: number; minutes: number; reason: string | null; promisedBy: string | null }>(
      `/delivery/express?pincode=${encodeURIComponent(pincode)}`,
    );
  }

  // Delivery time slots the server will let people book
  async getDeliverySlots() {
    return this.request<{ nextAvailableSlot: DeliverySlot | null; slots: DeliverySlot[] }>('/delivery/slots');
  }

  async getProduct(id: string) {
    return this.request<any>(`/products/${encodeURIComponent(id)}`);
  }

  // Recipe planner: recipes for a product and the cheapest mix of packs for N people
  async getRecipes(productId: string) {
    return this.request<{ id: string; title: string; productId: string; gramsPerPerson: number }[]>(`/recipes?productId=${encodeURIComponent(productId)}`);
  }
  async getRecipePlan(recipeId: string, people: number) {
    return this.request<RecipePlan>(`/recipes/${encodeURIComponent(recipeId)}/plan?people=${people}`);
  }

  // Public freshness passport of an order (from the QR code on the seal label)
  async getPassport(token: string) {
    return this.request<Passport>(`/passport/${encodeURIComponent(token)}`);
  }

  // Building group orders
  async createGroup(data: { building: string; pincode: string; slotId: string }) {
    return this.request<GroupView>('/groups', { method: 'POST', body: JSON.stringify(data) });
  }
  async getGroup(code: string) {
    return this.request<GroupView>(`/groups/${encodeURIComponent(code)}`);
  }
  async getMyGroups() {
    return this.request<GroupView[]>('/groups/mine');
  }
  async closeGroup(code: string) {
    return this.request<GroupView>(`/groups/${encodeURIComponent(code)}/close`, { method: 'POST' });
  }

  // Orders
  async getMyOrders() {
    return this.request<any[]>('/orders');
  }

  // Support ticket: the server stores it, emails support and answers with its number.
  async createTicket(data: { name: string; email?: string; phone: string; category: string; orderId?: string; message: string; subject?: string; preferredContact?: string; image?: string }) {
    return this.request<{ success: boolean; ticketId: string }>('/contact', { method: 'POST', body: JSON.stringify(data) });
  }

  async getMyTickets() {
    return this.request<any[]>('/support/tickets');
  }

  async transcribe(audio: string) {
    return this.request<{ text: string }>('/voice/transcribe', { method: 'POST', body: JSON.stringify({ audio }) });
  }

  async cancelOrder(id: string) {
    return this.request<any>(`/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
  }

  async updateProfile(data: { name?: string; phone?: string; city?: string; address?: string; savedAddresses?: SavedAddress[] }) {
    return this.request<any>('/auth/profile', { method: 'PATCH', body: JSON.stringify(data) });
  }

  async getOrderById(id: string) {
    return this.request<any>(`/orders/${encodeURIComponent(id)}`);
  }

  // One key per checkout attempt: a double tap, or a retry after a lost response, can never create a second order
  private attemptKey: string | null = null;
  private checkoutKey() {
    this.attemptKey ??= `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    return this.attemptKey;
  }

  async createOrder(payload: any) {
    const res = await this.request<any>('/orders', {
      method: 'POST',
      headers: { 'Idempotency-Key': this.checkoutKey() },
      body: JSON.stringify(payload),
    });
    this.attemptKey = null; // the answer arrived, so the next checkout is a new attempt
    return res; // a retried attempt returns the order that was already placed, so it is simply shown as placed
  }

  // The BrisketBox chat assistant. Order lookups use the signed-in account on the server.
  async chat(message: string, cartSummary: any) {
    return this.request<any>('/whatsapp/chatbot/chat', {
      method: 'POST',
      body: JSON.stringify({ message, cartSummary }),
    });
  }

  resetCheckoutAttempt() {
    this.attemptKey = null;
  }

  // Online payment (Razorpay). The server creates the order and checks the payment signature itself.
  async createPaymentOrder(payload: any) {
    const res = await this.request<any>('/payments/create-order', {
      method: 'POST',
      headers: { 'Idempotency-Key': this.checkoutKey() },
      body: JSON.stringify(payload),
    });
    if (res?.isWalletPaid) this.attemptKey = null;
    return res; // retain attemptKey until payment is verified so modal dismiss + retry reuses the session
  }

  async verifyPayment(payload: { orderId: string; razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) {
    const res = await this.request<any>('/payments/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    this.attemptKey = null;
    return res;
  }

  // Rating and rescheduling a delivered or upcoming order (the server checks who may do it).
  async rateOrder(orderId: string, rating: { riderRating?: number; shopRating?: number; comment?: string }) {
    return this.request<{ success: boolean; order: any }>(`/orders/${encodeURIComponent(orderId)}/rate`, { method: 'POST', body: JSON.stringify(rating) });
  }

  async rescheduleOrder(orderId: string, deliverySlotId: string) {
    return this.request<{ success: boolean; order: any }>(`/orders/${encodeURIComponent(orderId)}/reschedule`, { method: 'POST', body: JSON.stringify({ deliverySlotId }) });
  }

  // Membership. Plans are public; the rest need a signed-in customer.
  async getMembershipPlans() {
    return this.request<MembershipPlanList>('/membership/plans');
  }

  async getMyMembership() {
    return this.request<MyMembership>('/membership/me');
  }

  async startMembershipCheckout(planId: string, billing: 'monthly' | 'yearly') {
    return this.request<{ keyId: string; razorpayOrderId: string; amount: number; currency: string; planName: string }>('/membership/checkout', { method: 'POST', body: JSON.stringify({ planId, billing }) });
  }

  async verifyMembershipPayment(payload: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) {
    return this.request<any>('/membership/verify', { method: 'POST', body: JSON.stringify(payload) });
  }

  async cancelMembership() {
    return this.request<any>('/membership/cancel', { method: 'POST' });
  }

  // Blog, careers, partners and reviews, written in the admin site editor.
  async getSiteContent(...types: SiteType[]) {
    return this.request<SiteItem[]>(`/site?types=${types.join(',')}`);
  }

  async applyForJob(body: { jobId: string; name: string; email: string; phone: string; resumeLink?: string; message?: string }) {
    return this.request<{ success: boolean }>('/site/applications', { method: 'POST', body: JSON.stringify(body) });
  }

  // General feedback about BrisketBox (not about one delivery).
  async sendFeedback(rating: number, comment: string, page: string) {
    return this.request<{ success: boolean }>('/insights/feedback', { method: 'POST', body: JSON.stringify({ rating, comment, page }) });
  }

  // Wallet
  async getWallet() {
    return this.request<any>('/wallet');
  }

}

export const api = new ApiService();

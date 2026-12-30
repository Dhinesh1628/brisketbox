import { Product, Order, Cooler, AdminMetrics, User, WalletTransaction, CoolerHealthReport, FleetHealthOverview } from './types';

const API_BASE = '/api';

export type ResetRole = 'customer' | 'rider' | 'partner' | 'admin';

const NETWORK_MESSAGE = "Couldn't reach BrisketBox: the connection dropped. Check your internet and try again.";
const SIGNUP_NETWORK_MESSAGE =
  'The connection dropped while submitting, so your application may already have gone through. ' +
  'Try signing in with the same email before submitting again.';

/**
 * Every call in this module goes through this wrapper. Browsers report a dropped connection as a
 * bare TypeError ("Load failed" on iPhone, "Failed to fetch" in Chrome); turn it into a readable
 * message. Sign-up requests get a hint because the server may have saved the application anyway.
 */
const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  try {
    return await window.fetch(input, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    const url = String(input instanceof Request ? input.url : input);
    const isSignup = init?.method === 'POST' && /\/(auth|rider|partner)\/register$/.test(url);
    throw new Error(isSignup ? SIGNUP_NETWORK_MESSAGE : NETWORK_MESSAGE);
  }
};

const getHeaders = () => {
  const token = localStorage.getItem('brisketbox_token') || localStorage.getItem('frost_token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
};

// A guest (no account) gets a private token with their order: it is how they check on it later.
const GUEST_ORDER_KEY = 'brisketbox_guest_order';
export interface GuestOrderRef { orderId: string; orderNumber?: string; token: string }
export function getGuestOrder(): GuestOrderRef | null {
  try {
    const raw = localStorage.getItem(GUEST_ORDER_KEY);
    const v = raw ? JSON.parse(raw) : null;
    return v && v.orderId && v.token ? v : null;
  } catch { return null; }
}
export function clearGuestOrder() {
  try { localStorage.removeItem(GUEST_ORDER_KEY); } catch { /* storage unavailable */ }
}
function rememberGuestOrder(ref: GuestOrderRef) {
  try { localStorage.setItem(GUEST_ORDER_KEY, JSON.stringify(ref)); } catch { /* storage unavailable */ }
}
const guestHeader = (orderId?: string): Record<string, string> => {
  const g = getGuestOrder();
  return g && (!orderId || g.orderId === orderId) ? { 'x-guest-token': g.token } : {};
};

async function safeFetchJson<T = any>(url: string, init?: RequestInit, fallbackError = 'Request failed'): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error('Network connection issue. Please check your internet connection.');
  }

  const text = await res.text();
  let data: any = null;
  if (text && text.trim().length > 0) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    // The status travels with the error so callers can tell a rejected sign-in from a server hiccup.
    const fail = (message: string) => Object.assign(new Error(message), { status: res.status });
    if (data && typeof data.error === 'string') {
      throw fail(data.error);
    }
    if (res.status === 401) {
      throw fail('Invalid credentials or session expired. Please sign in again.');
    }
    if (res.status === 403) {
      throw fail('Access denied. You do not have permission.');
    }
    if (res.status === 429) {
      throw fail('Too many requests. Please wait a few moments and try again.');
    }
    if (res.status >= 500) {
      throw fail('BrisketBox cloud service is initializing. Please try again in a few moments.');
    }
    throw fail(fallbackError);
  }

  if (data === null && text && text.trim().length > 0) {
    throw new Error('Server returned an unexpected response. Please refresh the page.');
  }

  return (data ?? {}) as T;
}

export interface DeliverySlotItem {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  isToday: boolean;
  label: string;
  bookedCount: number;
  maxCapacity: number;
  availableCapacity: number;
  isFull: boolean;
  isPastCutoff: boolean;
  /** "Today", "Tomorrow" or "Sat, 6 Dec" */
  dayLabel?: string;
  /** Booked more than a day ahead (or a festival day): the shop cuts it on the delivery day. */
  isPreorder?: boolean;
  /** Festival day name, e.g. "Bakrid" */
  event?: string | null;
}

export interface Passport {
  orderRef: string;
  stage: 'packed' | 'on_the_way' | 'delivered' | 'cancelled';
  sealTag: string | null;
  batchLotId: string | null;
  shop: { name: string; butcher: string | null; city: string | null; record: { orders: number; fullWeightPercent: number } | null };
  timeline: { orderedAt: string | null; cuttingStartedAt: string | null; packedAt: string | null; pickedUpAt: string | null; deliveredAt: string | null };
  items: Array<{ name: string; cutStyle: string | null; packSize: string | null; quantity: number; orderedGrams: number | null; packedGrams: number | null; weightStatus: 'full' | 'under' | 'unweighed' | null; refund: number }>;
  weight: { allFull: boolean; totalRefund: number } | null;
  coldChain: { readings: Array<{ at: string | null; time: string | null; temp: number; source: string }>; count: number; min: number | null; max: number | null; safeMaxC: number; allSafe: boolean };
  packPhotoUrl: string | null;
}

export interface RecipeSummary { id: string; title: string; productId: string; gramsPerPerson: number }
export interface RecipePlanItem { productId: string; name: string; selectedWeight: string; quantity: number; unitPrice: number; lineTotal: number }
export interface RecipePlan {
  recipe: { id: string; title: string; gramsPerPerson: number };
  people: number;
  gramsNeeded: number;
  gramsPacked: number;
  items: RecipePlanItem[];
  total: number;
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
  myOrderIds?: string[];
}

export interface SpecialDay { id: string; date: string; name: string; maxOrdersPerSlot: number | null }

export interface DeliverySlotsResponse {
  currentTimeIST: string;
  hasTodaySlots: boolean;
  nextAvailableSlot: DeliverySlotItem | null;
  slots: DeliverySlotItem[];
}

export interface FreshStartCounts { orders: number; paidOrders: number; customers: number }

const productRequests = new Map<string, Promise<Product[]>>();

export interface SupportTicket {
  id: string; name: string; email: string; phone: string; category: string; orderId: string | null;
  message: string; status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'; createdAt: string; resolvedAt: string | null;
  subject: string; preferredContact: 'phone' | 'whatsapp' | 'email'; photoUrl: string | null;
}

let checkoutAttemptKey: string | null = null;

export const api = {
  /** Express availability, for the shops and riders of the pincode's city when one is given. */
  async getExpressAvailability(pincode?: string): Promise<{ available: boolean; fee: number; minutes: number; reason: string | null; promisedBy: string | null }> {
    const q = pincode ? `?pincode=${encodeURIComponent(pincode)}` : '';
    const res = await fetch(`${API_BASE}/delivery/express${q}`);
    if (!res.ok) return { available: false, fee: 0, minutes: 0, reason: 'Express delivery is not available right now.', promisedBy: null };
    return res.json();
  },

  async getDeliverySlots(): Promise<DeliverySlotsResponse> {
    const res = await fetch(`${API_BASE}/delivery/slots`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      throw new Error('Failed to fetch available delivery slots');
    }
    return res.json();
  },
  // Auth
  async googleLogin(credential: string): Promise<{ user: User; token: string }> {
    return safeFetchJson<{ user: User; token: string }>(
      `${API_BASE}/auth/google`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential })
      },
      'Google authentication failed. Please try again.'
    );
  },

  async login(email: string, password: string): Promise<{ user: User; token: string }> {
    return safeFetchJson<{ user: User; token: string }>(
      `${API_BASE}/auth/login`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      },
      'Unable to sign in. Please check your credentials or try again.'
    );
  },

  async register(data: { name: string; email: string; password: string; phone?: string; address?: string; emailCode?: string }): Promise<{ user: User; token: string }> {
    return safeFetchJson<{ user: User; token: string }>(
      `${API_BASE}/auth/register`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      },
      'Unable to register account. Please check your details.'
    );
  },

  async demoLogin(role: 'customer' | 'admin'): Promise<{ user: User; token: string }> {
    return safeFetchJson<{ user: User; token: string }>(
      `${API_BASE}/auth/demo-login`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role })
      },
      'Demo login temporarily unavailable'
    );
  },

  async getCurrentUser(): Promise<User> {
    return safeFetchJson<User>(
      `${API_BASE}/auth/me`,
      { headers: getHeaders() },
      'Failed to fetch user session'
    );
  },

  // Products
  async getProducts(params?: { category?: string; search?: string }): Promise<Product[]> {
    const url = new URL(`${window.location.origin}${API_BASE}/products`);
    if (params?.category && params.category !== 'All') {
      url.searchParams.set('category', params.category);
    }
    if (params?.search) {
      url.searchParams.set('search', params.search);
    }
    // Parts of a page often ask for the list at the same moment: they share one request.
    const headers = getHeaders();
    const key = `${url} ${'Authorization' in headers ? headers.Authorization : ''}`;
    let request = productRequests.get(key);
    if (!request) {
      request = fetch(url.toString(), { headers })
        .then(res => {
          if (!res.ok) throw new Error('Failed to fetch cuts');
          return res.json() as Promise<Product[]>;
        })
        .finally(() => productRequests.delete(key));
      productRequests.set(key, request);
    }
    return request;
  },

  async getProduct(id: string): Promise<Product> {
    const res = await fetch(`${API_BASE}/products/${id}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch product details');
    return res.json();
  },

  async addStarterCatalog(): Promise<{ added: number; skipped: number; photosUpdated?: number; total: number; products: Product[]; updatedProducts?: Product[] }> {
    const res = await fetch(`${API_BASE}/admin/products/starter-catalog`, { method: 'POST', headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      throw new Error(err?.error || 'Failed to add the starter catalogue');
    }
    return res.json();
  },

  async createProduct(productData: Partial<Product>): Promise<Product> {
    const res = await fetch(`${API_BASE}/products`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(productData)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to add product');
    }
    return res.json();
  },

  async updateProduct(id: string, productData: Partial<Product>): Promise<Product> {
    const res = await fetch(`${API_BASE}/products/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(productData)
    });
    if (!res.ok) throw new Error('Failed to update product');
    return res.json();
  },

  async deleteProduct(id: string): Promise<void> {
    const res = await fetch(`${API_BASE}/products/${id}`, {
      method: 'DELETE',
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to delete product');
  },

  // Active Promotions
  async getActiveCoupons(): Promise<Array<{
    code: string;
    description: string;
    type: string;
    discount: number;
    discountPercent: number;
    minOrderValue: number;
    maxDiscount: number;
  }>> {
    const res = await fetch(`${API_BASE}/coupons/active`);
    if (!res.ok) return [];
    return res.json().catch(() => []);
  },

  // Payments & Razorpay
  async createPaymentOrder(orderData: {
    items: { productId: string; quantity: number; selectedCutStyle?: string }[];
    deliveryAddress?: string;
    addressDetails?: any;
    deliverySlot?: string;
    deliverySlotId?: string;
    deliveryType?: 'express' | 'scheduled';
    deliveryNotes?: string;
    paymentMethod?: 'razorpay' | 'cod';
    city?: string;
    couponCode?: string | null;
    couponDiscount?: number;
    useWallet?: boolean;
    groupCode?: string;
  }) {
    // One key per checkout attempt: a double tap, or a retry after a lost response, can never create a second order
    checkoutAttemptKey ??= `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    const res = await fetch(`${API_BASE}/payments/create-order`, {
      method: 'POST',
      headers: { ...getHeaders(), 'Idempotency-Key': checkoutAttemptKey },
      body: JSON.stringify(orderData)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const msg = err.details ? `${err.error || 'Failed to initialize payment'} (${err.details})` : (err.error || 'Failed to initialize payment');
      // groupError: the problem is the building group (closed, full, wrong pincode), not the order.
      throw Object.assign(new Error(msg), { groupError: Boolean(err.groupError) });
    }
    checkoutAttemptKey = null; // the answer arrived, so the next checkout is a new attempt
    // a retried attempt returns the first attempt's answer, so checkout simply carries on from there
    const data = await res.json();
    if (data?.guestToken && data?.orderId) {
      rememberGuestOrder({ orderId: data.orderId, orderNumber: data.orderNumber || data.order?.orderNumber, token: data.guestToken });
    }
    return data;
  },

  // Freshness passport (public)
  async getPassport(token: string): Promise<Passport> {
    return safeFetchJson<Passport>(`${API_BASE}/passport/${encodeURIComponent(token)}`, {}, 'This freshness passport could not be found.');
  },

  async uploadPackPhoto(orderId: string, image: string): Promise<{ success: boolean; packPhotoId: string; packPhotoUrl: string }> {
    return safeFetchJson(
      `${API_BASE}/partner/orders/${encodeURIComponent(orderId)}/pack-photo`,
      { method: 'POST', headers: getHeaders(), body: JSON.stringify({ image }) },
      'Could not upload the pack photo.'
    );
  },

  // Recipe to cart
  async getRecipes(productId?: string): Promise<RecipeSummary[]> {
    const q = productId ? `?productId=${encodeURIComponent(productId)}` : '';
    return safeFetchJson<RecipeSummary[]>(`${API_BASE}/recipes${q}`, {}, 'Could not load recipes.');
  },

  async getRecipePlan(recipeId: string, people: number): Promise<RecipePlan> {
    return safeFetchJson<RecipePlan>(
      `${API_BASE}/recipes/${encodeURIComponent(recipeId)}/plan?people=${people}`,
      {},
      'Could not plan this recipe.'
    );
  },

  // Apartment group orders
  async createGroup(data: { building: string; pincode: string; slotId: string }): Promise<GroupView> {
    return safeFetchJson<GroupView>(`${API_BASE}/groups`, { method: 'POST', headers: getHeaders(), body: JSON.stringify(data) }, 'Could not start the group order.');
  },

  async getGroup(code: string): Promise<GroupView> {
    return safeFetchJson<GroupView>(`${API_BASE}/groups/${encodeURIComponent(code)}`, {}, 'Group not found.');
  },

  async getMyGroups(): Promise<GroupView[]> {
    return safeFetchJson<GroupView[]>(`${API_BASE}/groups/mine`, { headers: getHeaders() }, 'Could not load your group orders.');
  },

  async closeGroup(code: string): Promise<GroupView> {
    return safeFetchJson<GroupView>(`${API_BASE}/groups/${encodeURIComponent(code)}/close`, { method: 'POST', headers: getHeaders() }, 'Could not close the group.');
  },

  // Festival / pre-booking days
  /** Admin: set the city a shop or rider works in. */
  async setStaffCity(userId: string, city: string): Promise<{ id: string; city: string }> {
    return safeFetchJson(`${API_BASE}/admin/users/${encodeURIComponent(userId)}/city`, { method: 'PATCH', headers: getHeaders(), body: JSON.stringify({ city }) }, 'Could not change the city.');
  },

  async getBackupCollections(): Promise<{ name: string; count: number }[]> {
    return safeFetchJson(`${API_BASE}/admin/backup`, { headers: getHeaders() }, 'Could not start the backup.');
  },

  async getBackupPage(collection: string, skip: number): Promise<{ docs: unknown[]; next: number | null }> {
    return safeFetchJson(`${API_BASE}/admin/backup/${encodeURIComponent(collection)}?skip=${skip}`, { headers: getHeaders() }, 'The backup stopped partway. Please try again.');
  },

  async getFreshStartCounts(): Promise<FreshStartCounts> {
    return safeFetchJson<FreshStartCounts>(`${API_BASE}/admin/fresh-start`, { headers: getHeaders() }, 'Could not count the orders.');
  },

  async runFreshStart(confirm: string): Promise<{ archive: string; removed: { orders: number; customers: number } }> {
    return safeFetchJson(`${API_BASE}/admin/fresh-start`, { method: 'POST', headers: getHeaders(), body: JSON.stringify({ confirm }) }, 'Fresh start failed.');
  },

  async getSpecialDays(): Promise<SpecialDay[]> {
    return safeFetchJson<SpecialDay[]>(`${API_BASE}/special-days`, {}, 'Could not load festival days.');
  },

  async getSupportTickets(): Promise<SupportTicket[]> {
    return safeFetchJson<SupportTicket[]>(`${API_BASE}/admin/tickets`, { headers: getHeaders() }, 'Could not load tickets.');
  },

  async setSupportTicketStatus(id: string, status: SupportTicket['status']): Promise<void> {
    await safeFetchJson(`${API_BASE}/admin/tickets/${encodeURIComponent(id)}`, { method: 'PATCH', headers: getHeaders(), body: JSON.stringify({ status }) }, 'Could not update the ticket.');
  },

  async addSpecialDay(data: { date: string; name: string; maxOrdersPerSlot?: number | null }): Promise<SpecialDay> {
    return safeFetchJson<SpecialDay>(`${API_BASE}/admin/special-days`, { method: 'POST', headers: getHeaders(), body: JSON.stringify(data) }, 'Could not add the festival day.');
  },

  async deleteSpecialDay(id: string): Promise<void> {
    await safeFetchJson(`${API_BASE}/admin/special-days/${encodeURIComponent(id)}`, { method: 'DELETE', headers: getHeaders() }, 'Could not remove the festival day.');
  },

  async verifyPayment(verificationData: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature?: string;
    orderId: string;
    isTestSimulation?: boolean;
  }): Promise<{ success: boolean; message: string; order: Order }> {
    const res = await fetch(`${API_BASE}/payments/verify`, {
      method: 'POST',
      headers: { ...getHeaders(), ...guestHeader(verificationData.orderId) },
      body: JSON.stringify(verificationData)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Payment signature verification failed');
    }
    return res.json();
  },

  async getPaymentStatus(orderId: string) {
    const res = await fetch(`${API_BASE}/payments/status/${orderId}`, {
      headers: { ...getHeaders(), ...guestHeader(orderId) }
    });
    if (!res.ok) throw new Error('Failed to fetch payment status');
    return res.json();
  },

  async rescheduleOrder(orderId: string, deliverySlotId: string): Promise<{ success: boolean; order: Order }> {
    const res = await fetch(`${API_BASE}/orders/${encodeURIComponent(orderId)}/reschedule`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ deliverySlotId })
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error || 'Could not reschedule this order');
    }
    return res.json();
  },

  async rateOrder(orderId: string, rating: { riderRating?: number; shopRating?: number; comment?: string }): Promise<{ success: boolean; order: Order }> {
    const res = await fetch(`${API_BASE}/orders/${encodeURIComponent(orderId)}/rate`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(rating)
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error || 'Could not save your rating');
    }
    return res.json();
  },

  async cancelOrder(orderId: string): Promise<{ success: boolean; message: string; order: Order }> {
    const res = await fetch(`${API_BASE}/orders/${orderId}/cancel`, {
      method: 'POST',
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to cancel order');
    }
    return res.json();
  },

  async updateProfile(profileData: Partial<User>): Promise<User> {
    const res = await fetch(`${API_BASE}/auth/profile`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(profileData)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update profile');
    }
    return res.json();
  },

  // Orders
  async createOrder(orderData: {
    items: { productId: string; quantity: number; selectedCutStyle?: string }[];
    deliveryAddress: string;
    deliverySlot: string;
    deliveryNotes?: string;
    paymentMethod?: string;
    city?: string;
    couponCode?: string | null;
    couponDiscount?: number;
  }): Promise<Order> {
    const res = await fetch(`${API_BASE}/orders`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(orderData)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Checkout failed');
    }
    return res.json();
  },

  async getOrders(): Promise<Order[]> {
    const res = await fetch(`${API_BASE}/orders`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch orders');
    return res.json();
  },

  async getOrder(id: string): Promise<Order> {
    const res = await fetch(`${API_BASE}/orders/${id}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Order not found');
    return res.json();
  },

  async updateOrderStatus(id: string, status: string, note?: string, extraData?: Record<string, any>): Promise<Order> {
    const res = await fetch(`${API_BASE}/orders/${id}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ status, note, ...(extraData || {}) })
    });
    if (!res.ok) throw new Error('Failed to update order status');
    return res.json();
  },

  async handoverOrder(id: string, data: { pin?: string; deliveryPin?: string; coolerReturned?: boolean; podImage?: string; notes?: string; cashCollected?: boolean | number; cashAmount?: number }): Promise<Order> {
    const res = await fetch(`${API_BASE}/orders/${id}/handover`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'PIN verification failed');
    }
    return res.json();
  },

  async completeButcherPrep(id: string, prepData: {
    weighedWeight?: string;
    batchLotId?: string;
    sealTag?: string;
    coolerId?: string;
    butcherName?: string;
    liveTemp?: number;
  }): Promise<Order> {
    const res = await fetch(`${API_BASE}/orders/${id}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({
        status: 'Packed',
        orderStatus: 'PACKED',
        note: `Packed by Master Butcher ${prepData.butcherName || 'Butcher Station'}. Batch: ${prepData.batchLotId || 'LOT-MNG-0400'}. FreshSeal: #${prepData.sealTag || 'FS-101'}. Weighed: ${prepData.weighedWeight || '500g'}.`,
        coolerId: prepData.coolerId,
        weighedWeight: prepData.weighedWeight,
        batchLotId: prepData.batchLotId,
        sealTag: prepData.sealTag,
        liveTemp: prepData.liveTemp || 1.4
      })
    });
    if (!res.ok) throw new Error('Failed to complete butcher prep');
    return res.json();
  },

  async updateRiderLocation(id: string, location: { lat: number; lng: number; heading?: number }): Promise<Order> {
    const res = await fetch(`${API_BASE}/orders/${id}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({
        riderLocation: location,
        note: `Rider GPS Ping at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
      })
    });
    if (!res.ok) throw new Error('Failed to update rider location');
    return res.json();
  },

  async recordStaffTemperature(orderId: string, temp: number, event?: string, source: 'STAFF_CHECK' | 'SENSOR' = 'STAFF_CHECK'): Promise<{ success: boolean; liveTemp: number; tempLog: any[] }> {
    const res = await fetch(`${API_BASE}/orders/${orderId}/temperature`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ temp, event, source })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to record temperature reading');
    }
    return res.json();
  },

  // Coolers & Returns
  async getCoolers(): Promise<Cooler[]> {
    const res = await fetch(`${API_BASE}/coolers`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch coolers');
    return res.json();
  },

  // In-App Vault Wallet
  async getWallet(): Promise<{ balance: number; transactions: WalletTransaction[]; upiId: string }> {
    const res = await fetch(`${API_BASE}/wallet`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch wallet details');
    return res.json();
  },

  // Admin Metrics
  async getAdminMetrics(): Promise<AdminMetrics> {
    const res = await fetch(`${API_BASE}/admin/metrics`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to load operations metrics');
    return res.json();
  },

  // Admin Customer Management
  async getAdminUsers(): Promise<User[]> {
    const res = await fetch(`${API_BASE}/admin/users`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to load customer directory');
    return res.json();
  },

  // Admin Fleet Controls
  async createCooler(data: { id: string; qrCode?: string; model?: string; assignedHub?: string }): Promise<Cooler> {
    const res = await fetch(`${API_BASE}/coolers`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to register cooler');
    }
    return res.json();
  },

  async updateCoolerStatus(id: string, status: string, assignedHub?: string): Promise<Cooler> {
    const res = await fetch(`${API_BASE}/coolers/${id}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ status, assignedHub })
    });
    if (!res.ok) throw new Error('Failed to update cooler status');
    return res.json();
  },

  async assignOrderCourier(id: string, deliveryExecutive: string, coolerId?: string): Promise<Order> {
    const res = await fetch(`${API_BASE}/orders/${id}/courier`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ deliveryExecutive, coolerId })
    });
    if (!res.ok) throw new Error('Failed to assign courier');
    return res.json();
  },

  // Cold Box QR Scanner, Diagnostics & Telemetry Inspection (Ashik Spec)
  async inspectCooler(coolerId: string): Promise<any> {
    const res = await fetch(`${API_BASE}/coolers/inspect/${encodeURIComponent(coolerId)}`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to inspect cold box QR code');
    }
    return res.json();
  },

  async flagCoolerDamage(coolerId: string, reason: string): Promise<any> {
    const res = await fetch(`${API_BASE}/coolers/inspect/${encodeURIComponent(coolerId)}/flag-damage`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ reason })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to flag cooler damage');
    }
    return res.json();
  },

  async getCoolerAnalytics(): Promise<any> {
    const res = await fetch(`${API_BASE}/admin/cooler-analytics`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch cooler analytics');
    return res.json();
  },

  async submitContactForm(data: {
    name: string;
    email?: string;
    phone: string;
    category: string;
    orderId?: string;
    message: string;
  }): Promise<{ success: boolean; ticketId: string; message: string }> {
    const res = await fetch(`${API_BASE}/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to submit contact message');
    }
    return res.json();
  },

  // --- RIDER ECOSYSTEM ---
  async riderRegister(data: any): Promise<any> {
    const res = await fetch(`${API_BASE}/rider/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (res.status === 413) {
      throw new Error('The document photos are too large to upload. Please re-select them (they will be compressed) and submit again.');
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Rider registration failed');
    }
    return res.json();
  },

  async riderLogin(data: { email: string; password: string }): Promise<any> {
    const res = await fetch(`${API_BASE}/rider/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const errorObj: any = new Error(err.error || 'Rider authentication failed');
      errorObj.approvalStatus = err.approvalStatus;
      throw errorObj;
    }
    return res.json();
  },

  async getRiderProfile(): Promise<any> {
    const res = await fetch(`${API_BASE}/rider/me`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to fetch rider profile');
    return res.json();
  },

  async riderMe(): Promise<any> {
    return this.getRiderProfile();
  },

  /** Ask Operations to change phone / vehicle / licence / UPI (optionally with new licence or RC photos). */
  async requestRiderProfileChange(changes: Record<string, string>): Promise<any> {
    const res = await fetch(`${API_BASE}/rider/profile-change`, { method: 'POST', headers: getHeaders(), body: JSON.stringify(changes) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not send your change. Please try again.');
    return data;
  },

  async cancelRiderProfileChange(): Promise<void> {
    const res = await fetch(`${API_BASE}/rider/profile-change`, { method: 'DELETE', headers: getHeaders() });
    if (!res.ok && res.status !== 404) throw new Error('Could not cancel the request. Please try again.');
  },

  async setRiderOnline(online: boolean): Promise<any> {
    const res = await fetch(`${API_BASE}/rider/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ online })
    });
    if (!res.ok) throw new Error('Failed to update rider online status');
    return res.json();
  },

  async getRiderOrders(): Promise<any[]> {
    const res = await fetch(`${API_BASE}/rider/orders`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to fetch assigned rider runs');
    return res.json();
  },

  async updateRiderLifecycle(orderId: string, data: any): Promise<any> {
    const res = await fetch(`${API_BASE}/rider/orders/${orderId}/lifecycle`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update delivery run status');
    }
    return res.json();
  },

  async acceptRiderOrder(orderId: string): Promise<any> {
    const res = await fetch(`${API_BASE}/rider/orders/${orderId}/accept`, {
      method: 'POST',
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to accept order offer');
    }
    return res.json();
  },

  async rejectRiderOrder(orderId: string, reason?: string): Promise<any> {
    const res = await fetch(`${API_BASE}/rider/orders/${orderId}/reject`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ reason })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to reject order offer');
    }
    return res.json();
  },

  async logAndInitiateCall(orderId: string): Promise<{
    success: boolean;
    maskedPhone: string;
    last4: string;
    virtualBridge: string;
    callLoggedAt: string;
  }> {
    const res = await fetch(`${API_BASE}/orders/${orderId}/call`, {
      method: 'POST',
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to initiate customer call');
    }
    return res.json();
  },

  async checkCoolerHealth(coolerId: string, orderId?: string): Promise<{
    coolerId: string;
    orderId: string | null;
    stage: 'GOOD' | 'NORMAL' | 'CRITICAL' | 'DISCARD';
    isColdChainMaintained: boolean;
    finalTemp: number;
    outOfRangeCount: number;
    refundApproved: boolean;
    refundAmount: number;
    message: string;
  }> {
    const res = await fetch(`${API_BASE}/rider/cooler-check`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ coolerId, orderId })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Cooler compliance check failed');
    }
    return res.json();
  },

  async depositRiderCash(amount?: number): Promise<{ success: boolean; depositedAmount: number; remainingCashInHand: number; receiptNo: string }> {
    const res = await fetch(`${API_BASE}/rider/cash-deposit`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ amount })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to record cash deposit');
    }
    return res.json();
  },

  async getAdminCashDeposits(): Promise<any[]> {
    const res = await fetch(`${API_BASE}/admin/cash-deposits`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch cash deposits');
    }
    return res.json();
  },

  async confirmCashDeposit(depositId: string): Promise<any> {
    const res = await fetch(`${API_BASE}/admin/cash-deposits/${encodeURIComponent(depositId)}/confirm`, {
      method: 'POST',
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to confirm cash deposit');
    }
    return res.json();
  },

  // --- BUTCHER / PARTNER SHOP ECOSYSTEM ---
  async partnerRegister(data: any): Promise<any> {
    const res = await fetch(`${API_BASE}/partner/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Partner shop registration failed');
    }
    return res.json();
  },

  async partnerLogin(data: { email: string; password: string }): Promise<any> {
    const res = await fetch(`${API_BASE}/partner/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const errorObj: any = new Error(err.error || 'Partner shop login failed');
      errorObj.approvalStatus = err.approvalStatus;
      throw errorObj;
    }
    return res.json();
  },

  async setPartnerStoreStatus(acceptingOrders: boolean): Promise<{ success: boolean; acceptingOrders: boolean }> {
    const res = await fetch(`${API_BASE}/partner/store-status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ acceptingOrders })
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error || 'Failed to update store status');
    }
    return res.json();
  },

  async getPartnerProfile(): Promise<any> {
    const res = await fetch(`${API_BASE}/partner/me`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to fetch partner shop details');
    return res.json();
  },

  async partnerMe(): Promise<any> {
    return this.getPartnerProfile();
  },

  async getPartnerProducts(): Promise<any[]> {
    const res = await fetch(`${API_BASE}/partner/products`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to fetch shop inventory');
    return res.json();
  },

  async addPartnerProduct(data: any): Promise<any> {
    const res = await fetch(`${API_BASE}/partner/products`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to add cut to catalog');
    }
    return res.json();
  },

  async updatePartnerStock(productId: string, data: { stock?: number; inStock?: boolean }): Promise<any> {
    const res = await fetch(`${API_BASE}/partner/products/${productId}/stock`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error('Failed to update stock');
    return res.json();
  },

  async getPartnerOrders(): Promise<any[]> {
    const res = await fetch(`${API_BASE}/partner/orders`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to fetch partner shop prep orders');
    return res.json();
  },

  async updatePartnerOrderStatus(orderId: string, data: any): Promise<any> {
    const res = await fetch(`${API_BASE}/partner/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update butcher order status');
    }
    return res.json();
  },

  async handoverPartnerOrder(orderId: string, data: { pickupCode: string }): Promise<any> {
    const res = await fetch(`${API_BASE}/partner/orders/${orderId}/handover`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const errorObj: any = new Error(err.error || 'Failed to verify rider pickup code');
      if (err.remainingAttempts !== undefined) errorObj.remainingAttempts = err.remainingAttempts;
      if (err.remainingSec !== undefined) errorObj.remainingSec = err.remainingSec;
      throw errorObj;
    }
    return res.json();
  },

  async getPartnerStats(range: 'today' | 'week' | 'month' = 'week'): Promise<{
    range: string;
    gross: number;
    netPayout: number;
    orderCount: number;
    avgOrderValue: number;
    onTimeRate: number;
    percentChange: number;
    dailyBreakdown: Array<{ day: string; val: string; height: string; active: boolean; raw: number }>;
  }> {
    const res = await fetch(`${API_BASE}/partner/stats?range=${range}`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to fetch partner statistics');
    return res.json();
  },

  async createPartnerPayoutRequest(data: { amount: number; bankName?: string; bankAccountNumber?: string; bankIfsc?: string; upiId?: string }): Promise<any> {
    const res = await fetch(`${API_BASE}/partner/payout-requests`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to submit payout request');
    }
    return res.json();
  },

  async getPartnerPayoutRequests(): Promise<any[]> {
    const res = await fetch(`${API_BASE}/partner/payout-requests`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to fetch payout requests');
    return res.json();
  },

  async updateRiderOnlineLocation(data: { lat: number; lng: number; speed?: number; heading?: number }): Promise<any> {
    const res = await fetch(`${API_BASE}/rider/location`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error('Failed to stream rider location');
    return res.json();
  },

  // --- ADMIN PORTAL MANAGEMENT ---
  // --- PHONE OTP LOGIN ---
  async getOtpConfig(): Promise<{ enabled: boolean }> {
    const res = await fetch(`${API_BASE}/auth/otp/config`);
    if (!res.ok) return { enabled: false };
    return res.json();
  },

  async sendOtp(phone: string, role: 'customer' | 'rider' | 'partner'): Promise<{ success: boolean; message?: string }> {
    const res = await fetch(`${API_BASE}/auth/otp/send`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, role }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not send the code');
    return data;
  },

  async verifyOtp(phone: string, code: string, role: 'customer' | 'rider' | 'partner'): Promise<{ user: User; token: string }> {
    const res = await fetch(`${API_BASE}/auth/otp/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, code, role }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not verify the code');
    return data;
  },

  // --- REGISTRATION EMAIL VERIFICATION ---
  async getEmailVerificationConfig(): Promise<{ verificationRequired: boolean }> {
    const res = await fetch(`${API_BASE}/auth/email/config`);
    if (!res.ok) return { verificationRequired: true };
    return res.json();
  },

  async sendEmailVerificationCode(email: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/auth/email/send-code`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not send the code');
    return data;
  },

  // --- FORGOT PASSWORD ---
  async getPasswordResetConfig(): Promise<{ available: boolean; sms: boolean; email: boolean }> {
    const res = await fetch(`${API_BASE}/auth/password/config`);
    if (!res.ok) return { available: false, sms: false, email: false };
    return res.json();
  },

  async requestPasswordReset(identifier: string, role: ResetRole): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/auth/password/forgot`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, role }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not send a reset code');
    return data;
  },

  async resetPassword(identifier: string, code: string, newPassword: string, role: ResetRole): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/auth/password/reset`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, code, newPassword, role }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not change the password');
    return data;
  },

  async adminResetUserPassword(userId: string): Promise<{ temporaryPassword: string; name?: string; role?: string }> {
    const res = await fetch(`${API_BASE}/admin/users/${encodeURIComponent(userId)}/reset-password`, { method: 'POST', headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not reset the password');
    return data;
  },

  // --- WEB PUSH NOTIFICATIONS ---
  async getPushPublicKey(): Promise<{ enabled: boolean; publicKey: string | null }> {
    const res = await fetch(`${API_BASE}/push/public-key`);
    if (!res.ok) return { enabled: false, publicKey: null };
    return res.json();
  },

  async subscribePush(subscription: PushSubscriptionJSON): Promise<void> {
    const res = await fetch(`${API_BASE}/push/subscribe`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ subscription })
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error || 'Failed to enable notifications');
    }
  },

  async sendTestPush(): Promise<{ enabled: boolean; subscriptions: number; results: { ok: boolean; host: string; statusCode: number | null; message?: string }[]; config?: { keyPairMatches: boolean; subjectOk: boolean } }> {
    const res = await fetch(`${API_BASE}/push/test`, { method: 'POST', headers: getHeaders() });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async unsubscribePush(endpoint: string): Promise<void> {
    await fetch(`${API_BASE}/push/unsubscribe`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ endpoint })
    });
  },

  async getAdminPayoutRequests(status?: string): Promise<any[]> {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    const res = await fetch(`${API_BASE}/admin/payout-requests${q}`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to load payout requests');
    return res.json();
  },

  async settleAdminPayout(id: string, data: { status: 'PROCESSED' | 'REJECTED'; paymentReference?: string; adminNotes?: string }): Promise<any> {
    const res = await fetch(`${API_BASE}/admin/payout-requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error || 'Failed to update payout');
    }
    return res.json();
  },

  async getUserDocuments(userId: string): Promise<any[]> {
    const res = await fetch(`${API_BASE}/admin/users/${encodeURIComponent(userId)}/documents`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to load documents');
    return res.json();
  },

  async getUserDocument(userId: string, docId: string): Promise<{ data: string }> {
    const res = await fetch(`${API_BASE}/admin/users/${encodeURIComponent(userId)}/documents/${encodeURIComponent(docId)}`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to load document');
    return res.json();
  },

  async recheckUserDocument(userId: string, docId: string): Promise<any> {
    const res = await fetch(`${API_BASE}/admin/users/${encodeURIComponent(userId)}/documents/${encodeURIComponent(docId)}/recheck`, {
      method: 'POST',
      headers: getHeaders()
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error || 'Failed to run document re-check');
    }
    return res.json();
  },

  async getAdminRiders(): Promise<any[]> {
    const res = await fetch(`${API_BASE}/admin/riders`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to fetch riders list');
    return res.json();
  },

  async updateRiderApproval(riderId: string, approvalStatus: string): Promise<any> {
    const res = await fetch(`${API_BASE}/admin/riders/${riderId}/approval`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ approvalStatus })
    });
    if (!res.ok) throw new Error('Failed to update rider approval status');
    return res.json();
  },

  async decideRiderProfileChange(riderId: string, decision: 'approve' | 'reject', changeId: string, note = ''): Promise<any> {
    const res = await fetch(`${API_BASE}/admin/riders/${riderId}/profile-change`, {
      method: 'PATCH', headers: getHeaders(), body: JSON.stringify({ decision, changeId, note })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not save the decision');
    return data;
  },

  async getAdminPartners(): Promise<any[]> {
    const res = await fetch(`${API_BASE}/admin/partners`, { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to fetch partner shops');
    return res.json();
  },

  async updatePartnerApproval(partnerId: string, approvalStatus: string): Promise<any> {
    const res = await fetch(`${API_BASE}/admin/partners/${partnerId}/approval`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ approvalStatus })
    });
    if (!res.ok) throw new Error('Failed to update partner shop approval status');
    return res.json();
  },

  async assignOrderRiderPartner(orderId: string, data: { riderId?: string; partnerId?: string }): Promise<any> {
    const res = await fetch(`${API_BASE}/admin/orders/${orderId}/assign`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(body?.error || 'Failed to assign rider or shop to order');
    }
    return res.json();
  },

  // ==========================================
  // COOLER HEALTH CHECKER (Teammate Analytical Scripts Suite)
  // ==========================================
  async getCoolerFleetHealth(): Promise<FleetHealthOverview> {
    const res = await fetch(`${API_BASE}/admin/coolers/health`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch cooler fleet health analytics');
    }
    return res.json();
  },

  async getCoolerHealthDiagnostic(qrOrId: string): Promise<CoolerHealthReport> {
    const res = await fetch(`${API_BASE}/coolers/${encodeURIComponent(qrOrId)}/health`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `No cooler found for QR code '${qrOrId}'`);
    }
    return res.json();
  },

  async applyCoolerAction(id: string, action: 'sanitize' | 'flag_damage' | 'decommission' | 'recommission', notes?: string): Promise<any> {
    const res = await fetch(`${API_BASE}/admin/coolers/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ action, notes })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to apply '${action}' action to cooler ${id}`);
    }
    return res.json();
  },

  // ==========================================
  // RIDER & COLD-CHAIN ANALYTICS SUITE (Ashik Analytics Engine)
  // ==========================================
  async getFleetAnalyticsOverview(source: 'live' | 'benchmark' = 'live'): Promise<any> {
    const res = await fetch(`${API_BASE}/analytics/overview?source=${source}`, {
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch fleet analytics overview');
    }
    return res.json();
  },

  async getRiderReport(source: 'live' | 'benchmark' = 'live'): Promise<any> {
    const res = await fetch(`${API_BASE}/analytics/rider-report?source=${source}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch rider report');
    return res.json();
  },

  async getRiderOrCoolerDiagnosis(source: 'live' | 'benchmark' = 'live'): Promise<any> {
    const res = await fetch(`${API_BASE}/analytics/rider-or-cooler?source=${source}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch root cause diagnosis');
    return res.json();
  },

  async getDemandAnalytics(source: 'live' | 'benchmark' = 'live'): Promise<any> {
    const res = await fetch(`${API_BASE}/analytics/demand-check?source=${source}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch demand analytics');
    return res.json();
  },

  async getCashAudit(source: 'live' | 'benchmark' = 'live'): Promise<any> {
    const res = await fetch(`${API_BASE}/analytics/cash-check?source=${source}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch cash audit');
    return res.json();
  },

  async getRiderIdCheck(source: 'live' | 'benchmark' = 'live'): Promise<any> {
    const res = await fetch(`${API_BASE}/analytics/rider-id-check?source=${source}`, {
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch rider ID validation check');
    return res.json();
  }
};

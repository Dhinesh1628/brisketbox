export interface Plan {
  id: string; name: string; description: string; monthlyPrice: number; yearlyPrice: number; benefits: string[];
  freeDeliveryMin: number | null; freeDeliveries: number | null; discountPercent: number; maxDiscount: number;
  priorityDelivery: boolean; combos: boolean; earlyAccess: boolean; support: string;
  popular: boolean; enabled: boolean; order: number;
}
export interface MembershipRecord {
  id: string; planId: string; planName: string; billing: 'monthly' | 'yearly'; amount: number;
  startsAt: string; expiresAt: string; cancelledAt: string | null; createdAt: string; paymentId: string | null;
  freeDeliveryMin?: number | null; freeDeliveries?: number | null; freeDeliveriesLeft?: number | null; discountPercent?: number; maxDiscount?: number;
  name?: string; email?: string;
}
export interface PlanList { plans: Plan[]; salesOpen: boolean; paymentsAvailable: boolean }
export interface MyMembership { active: MembershipRecord | null; history: MembershipRecord[] }
export interface Checkout { keyId: string; razorpayOrderId: string; amount: number; currency: string; planName: string }

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = localStorage.getItem('brisketbox_token') || localStorage.getItem('frost_token');
  let res: Response;
  try {
    res = await fetch(`/api/membership${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new Error("Couldn't reach BrisketBox. Check your internet and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw new Error(data?.error || 'Something went wrong. Please try again.');
  return data as T;
}

export const membershipApi = {
  plans: () => call<PlanList>('/plans'),
  mine: () => call<MyMembership>('/me'),
  checkout: (planId: string, billing: string) => call<Checkout>('/checkout', 'POST', { planId, billing }),
  verify: (response: Record<string, string>) => call('/verify', 'POST', response),
  cancel: () => call('/cancel', 'POST'),
  adminPlans: () => call<PlanList>('/admin/plans'),
  savePlan: (plan: Partial<Plan>) => call<Plan>(plan.id ? `/admin/plans/${plan.id}` : '/admin/plans', plan.id ? 'PUT' : 'POST', plan),
  setSales: (salesOpen: boolean) => call('/admin/settings', 'PUT', { salesOpen }),
  members: (state: 'active' | 'expired') => call<MembershipRecord[]>(`/admin/members?state=${state}`)
};

export type SiteType = 'section' | 'post' | 'job' | 'team' | 'client' | 'testimonial' | 'faq';

export interface SiteItem {
  id: string; type: SiteType; key: string; title: string; summary: string; body: string; image: string; video: string;
  link: string; location: string; tag: string; rating: number; order: number; published: boolean; createdAt: string;
}

export interface JobApplication {
  id: string; jobTitle: string; name: string; email: string; phone: string; resumeLink: string;
  message: string; status: 'NEW' | 'REVIEWED'; createdAt: string;
}

async function call<T>(path: string, init: RequestInit = {}, signedIn = false): Promise<T> {
  const token = signedIn ? localStorage.getItem('brisketbox_token') || localStorage.getItem('frost_token') : null;
  let res: Response;
  try {
    res = await fetch(`/api/site${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    });
  } catch {
    throw new Error("Couldn't reach BrisketBox. Check your internet and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw new Error(data?.error || 'Something went wrong. Please try again.');
  return data as T;
}

export const siteApi = {
  published: (...types: SiteType[]) => call<SiteItem[]>(`?types=${types.join(',')}`),
  apply: (body: Record<string, string>) => call('/applications', { method: 'POST', body: JSON.stringify(body) }),
  all: () => call<SiteItem[]>('/admin/content', {}, true),
  save: (item: Partial<SiteItem>) =>
    call<SiteItem>(item.id ? `/admin/content/${item.id}` : '/admin/content', { method: item.id ? 'PUT' : 'POST', body: JSON.stringify(item) }, true),
  remove: (id: string) => call(`/admin/content/${id}`, { method: 'DELETE' }, true),
  upload: (image: string) => call<{ url: string }>('/admin/images', { method: 'POST', body: JSON.stringify({ image }) }, true),
  addStarter: () => call<{ added: number }>('/admin/starter', { method: 'POST' }, true),
  editors: () => call<Array<{ id: string; name: string; email: string }>>('/admin/editors', {}, true),
  setEditor: (email: string, allow: boolean) =>
    call('/admin/editors', { method: 'PUT', body: JSON.stringify({ email, allow }) }, true),
  applications: () => call<JobApplication[]>('/admin/applications', {}, true),
  setApplication: (id: string, status: JobApplication['status']) =>
    call(`/admin/applications/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }, true),
  deleteApplication: (id: string) => call(`/admin/applications/${id}`, { method: 'DELETE' }, true)
};

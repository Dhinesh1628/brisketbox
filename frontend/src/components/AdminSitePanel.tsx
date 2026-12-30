import React, { useEffect, useState } from 'react';
import { siteApi, type JobApplication, type SiteItem, type SiteType } from '../siteApi';
import { compressImageTo500KB } from '../utils/imageCompressor';

type Field = 'key' | 'title' | 'summary' | 'body' | 'image' | 'video' | 'link' | 'location' | 'tag' | 'rating' | 'order';

const KINDS: Array<{ type: SiteType; label: string; fields: Field[]; names?: Partial<Record<Field, string>> }> = [
  { type: 'section', label: 'Page text & banners', fields: ['key', 'title', 'summary', 'body', 'image', 'video', 'link'] },
  { type: 'post', label: 'Blog & announcements', fields: ['title', 'key', 'summary', 'body', 'image', 'video', 'tag'], names: { key: 'Web address (optional)', tag: 'Category' } },
  { type: 'job', label: 'Job openings', fields: ['title', 'tag', 'location', 'body', 'order'], names: { tag: 'Type (full time, internship…)' } },
  { type: 'team', label: 'Team', fields: ['title', 'tag', 'summary', 'image', 'order'], names: { title: 'Name', tag: 'Role' } },
  { type: 'client', label: 'Clients & partners', fields: ['title', 'summary', 'image', 'link', 'order'], names: { title: 'Company name', image: 'Logo', link: 'Website' } },
  { type: 'testimonial', label: 'Testimonials', fields: ['title', 'location', 'body', 'rating', 'image', 'video', 'order'], names: { title: 'Customer name', body: 'What they said' } },
  { type: 'faq', label: 'FAQs', fields: ['title', 'body', 'order'], names: { title: 'Question', body: 'Answer' } }
];

const SECTIONS: Array<[string, string]> = [
  ['home-banner', 'Home: banner'],
  ['home-intro', 'Home: introduction'],
  ['home-vision', 'Home: vision'],
  ['home-usp-1', 'Home: key point 1'],
  ['home-usp-2', 'Home: key point 2'],
  ['home-usp-3', 'Home: key point 3'],
  ['home-usp-4', 'Home: key point 4'],
  ['about-story', 'About: our journey'],
  ['about-mission', 'About: mission'],
  ['about-vision', 'About: vision'],
  ['about-achievements', 'About: achievements'],
  ['contact-details', 'Contact: address and hours'],
  ['privacy', 'Privacy policy (replaces the built-in text)'],
  ['tos', 'Terms and conditions (replaces the built-in text)']
];

const LABELS: Record<Field, string> = {
  key: 'Where it appears', title: 'Title', summary: 'Short summary', body: 'Text', image: 'Image', video: 'Video (YouTube or .mp4 link)',
  link: 'Link (https:// or /page)', location: 'Location', tag: 'Label', rating: 'Rating (1 to 5)', order: 'Position (lower shows first)'
};

const button = 'px-3 py-1.5 rounded border border-[var(--ac-border)] font-bold text-[var(--ac-text-strong)] disabled:opacity-50';
const input = 'w-full rounded border border-[var(--ac-border)] bg-[var(--ac-surface)] px-2 py-2 text-[var(--ac-text-strong)]';
const box = 'bg-[var(--ac-surface)] p-4 rounded-md border border-[var(--ac-border)] space-y-2';
const tab = (on: boolean) => `${button} ${on ? 'bg-[var(--ac-raised)]' : 'bg-[var(--ac-surface)]'}`;

/** Lets a full admin choose who else may edit the website. */
function Editors() {
  const [list, setList] = useState<Array<{ id: string; name: string; email: string }>>([]);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const load = () => siteApi.editors().then(setList).catch(err => setError(err.message));
  useEffect(() => { load(); }, []);

  const change = async (address: string, allow: boolean) => {
    setError('');
    try {
      await siteApi.setEditor(address, allow);
      setEmail('');
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className={box}>
      <p>Editors can change website content and see job applications. They cannot see orders, payments or customers. They sign in at /admin.</p>
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); change(email, true); }}>
        <input type="email" required aria-label="Email of the new editor" placeholder="Email of an existing account" value={email} onChange={e => setEmail(e.target.value)} className={input} />
        <button type="submit" className={tab(false)}>Add editor</button>
      </form>
      {error && <p role="alert" className="font-bold text-red-600">{error}</p>}
      {list.map(person => (
        <div key={person.id} className="flex items-center justify-between gap-2">
          <span>{person.name} · {person.email}</span>
          <button type="button" className={tab(false)} onClick={() => change(person.email, false)}>Remove</button>
        </div>
      ))}
    </div>
  );
}

/** Website content management: everything visitors read on the content pages. */
export default function AdminSitePanel({ canManageEditors = false }: { canManageEditors?: boolean }) {
  const [view, setView] = useState<SiteType | 'applications' | 'editors'>('section');
  const [items, setItems] = useState<SiteItem[] | null>(null);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [draft, setDraft] = useState<Partial<SiteItem> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [content, apps] = await Promise.all([siteApi.all(), siteApi.applications()]);
      setItems(content);
      setApplications(apps);
    } catch (err: any) {
      setError(err.message);
    }
  };
  useEffect(() => { load(); }, []);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      await load();
      return true;
    } catch (err: any) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const kind = KINDS.find(k => k.type === view);
  const shown = (items || []).filter(i => i.type === view);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draft && await run(() => siteApi.save(draft))) setDraft(null);
  };

  const uploadImage = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const { url } = await siteApi.upload(await compressImageTo500KB(file, 400));
      setDraft(current => current && { ...current, image: url });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const control = (name: Field) => {
    if (!draft || !kind) return null;
    const label = kind.names?.[name] || LABELS[name];
    const value = String(draft[name] ?? '');
    const set = (v: string | number) => setDraft({ ...draft, [name]: v });
    if (name === 'key' && draft.type === 'section') {
      return (
        <label key={name} className="block font-bold">{label}
          <select className={input} value={value} onChange={e => set(e.target.value)}>
            {SECTIONS.map(([k, text]) => <option key={k} value={k}>{text}</option>)}
          </select>
        </label>
      );
    }
    if (name === 'body' || name === 'summary') {
      return (
        <label key={name} className="block font-bold">{label}
          <textarea className={input} rows={name === 'body' ? 8 : 2} value={value} onChange={e => set(e.target.value)} />
        </label>
      );
    }
    const numeric = name === 'rating' || name === 'order';
    return (
      <div key={name} className="space-y-1">
        <label className="block font-bold">{label}
          <input className={input} type={numeric ? 'number' : 'text'} min={0} max={name === 'rating' ? 5 : 9999}
            value={value} onChange={e => set(numeric ? Number(e.target.value) : e.target.value)} />
        </label>
        {name === 'image' && (
          <>
            <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={`Upload ${label}`} onChange={e => uploadImage(e.target.files?.[0])} />
            {value && <img src={value} alt="Preview" className="max-h-32 rounded" />}
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3 text-xs text-[var(--ac-text-strong)]">
      <div className="flex flex-wrap gap-2">
        {KINDS.map(k => (
          <button key={k.type} type="button" aria-pressed={view === k.type} onClick={() => { setView(k.type); setDraft(null); setError(''); }} className={tab(view === k.type)}>
            {k.label}
          </button>
        ))}
        <button type="button" aria-pressed={view === 'applications'} onClick={() => { setView('applications'); setDraft(null); }} className={tab(view === 'applications')}>
          Job applications ({applications.filter(a => a.status === 'NEW').length} new)
        </button>
        {canManageEditors && (
          <button type="button" aria-pressed={view === 'editors'} onClick={() => { setView('editors'); setDraft(null); setError(''); }} className={tab(view === 'editors')}>
            Who can edit
          </button>
        )}
      </div>

      {error && <p role="alert" className="font-bold text-red-600">{error}</p>}
      {!items && !error && <p className="text-[var(--ac-muted)]">Loading website content…</p>}

      {kind && items && !draft && (
        <button type="button" className={tab(false)}
          onClick={() => setDraft({ type: kind.type, key: kind.type === 'section' ? SECTIONS[0][0] : '', published: false })}>
          Add new
        </button>
      )}

      {items && !draft && (
        <button type="button" className={tab(false)} disabled={busy}
          onClick={() => { if (window.confirm('Add the starter text? It shows on the website straight away. Nothing you wrote is changed.')) run(() => siteApi.addStarter()); }}>
          Add starter text
        </button>
      )}

      {draft && kind && (
        <form onSubmit={save} className={box} aria-label="Edit website content">
          {kind.fields.map(control)}
          <label className="flex items-center gap-2 font-bold">
            <input type="checkbox" checked={Boolean(draft.published)} onChange={e => setDraft({ ...draft, published: e.target.checked })} />
            Published (visible on the website)
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className={tab(false)}>{busy ? 'Working…' : 'Save'}</button>
            <button type="button" onClick={() => { setDraft(null); setError(''); }} className={tab(false)}>Cancel</button>
          </div>
        </form>
      )}

      {kind && items && shown.length === 0 && !draft && <p className="text-[var(--ac-muted)]">Nothing here yet.</p>}
      {kind && shown.map(item => (
        <div key={item.id} className={`${box} sm:flex sm:items-center sm:justify-between sm:gap-3 sm:space-y-0`} data-testid="site-item">
          <div>
            <p className="font-extrabold">{item.title}</p>
            <p className="text-[var(--ac-muted)]">
              {item.published ? 'Published' : 'Draft'}
              {item.type === 'section' ? ` · ${SECTIONS.find(([k]) => k === item.key)?.[1] || item.key}` : ''}
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" className={tab(false)} onClick={() => setDraft(item)}>Edit</button>
            <button type="button" className={tab(false)} disabled={busy}
              onClick={() => { if (window.confirm(`Delete "${item.title}"? This cannot be undone.`)) run(() => siteApi.remove(item.id)); }}>
              Delete
            </button>
          </div>
        </div>
      ))}

      {view === 'editors' && <Editors />}

      {view === 'applications' && applications.length === 0 && <p className="text-[var(--ac-muted)]">No applications yet.</p>}
      {view === 'applications' && applications.map(a => (
        <div key={a.id} className={box}>
          <p className="font-extrabold">{a.name} · {a.jobTitle} {a.status === 'NEW' && <span className="text-red-600">New</span>}</p>
          <p><a className="underline" href={`mailto:${a.email}`}>{a.email}</a> · <a className="underline" href={`tel:${a.phone}`}>{a.phone}</a></p>
          {a.resumeLink && <p><a className="underline" href={a.resumeLink} target="_blank" rel="noopener noreferrer">Open résumé</a></p>}
          {a.message && <p className="whitespace-pre-line">{a.message}</p>}
          <div className="flex gap-2">
            {a.status === 'NEW' && <button type="button" className={tab(false)} disabled={busy} onClick={() => run(() => siteApi.setApplication(a.id, 'REVIEWED'))}>Mark reviewed</button>}
            <button type="button" className={tab(false)} disabled={busy}
              onClick={() => { if (window.confirm(`Delete the application from ${a.name}? This cannot be undone.`)) run(() => siteApi.deleteApplication(a.id)); }}>
              Delete
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

import React, { useState } from 'react';
import { siteApi, type SiteItem } from '../siteApi';
import { useSiteContent, Paragraphs, Picture, Video, card, heading, prose } from '../components/SiteBlocks';

export type SitePageKind = 'blog' | 'post' | 'careers' | 'partners' | 'testimonials';

interface Props {
  kind: SitePageKind;
  slug?: string;
  onNavigate: (path: string) => void;
}

const date = (value: string) => new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const field = 'w-full min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-slate-950 px-3 text-sm text-neutral-900 dark:text-white';

const TITLES: Record<SitePageKind, string> = {
  blog: 'Blog and insights',
  post: 'Blog',
  careers: 'Careers',
  partners: 'Clients and partners',
  testimonials: 'Customer reviews'
};
const EMPTY: Record<SitePageKind, string> = {
  blog: 'No articles yet. Please check back soon.',
  post: 'This article is not available.',
  careers: 'There are no open roles right now.',
  partners: 'Our partners will be listed here.',
  testimonials: 'Reviews will appear here.'
};

const ALSO: Partial<Record<SitePageKind, [string, string, string]>> = {
  careers: ['We also take on delivery riders.', 'Ride with us', '/rider'],
  partners: ['Run a butcher shop? Orders on BrisketBox are prepared by partner shops.', 'Become a butcher partner', '/partner'],
  testimonials: ['Ordered from us? Tell us how it went, good or bad.', 'Contact us', '/contact']
};

const ApplyForm: React.FC<{ job: SiteItem }> = ({ job }) => {
  const [form, setForm] = useState({ name: '', email: '', phone: '', resumeLink: '', message: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    setError('');
    try {
      await siteApi.apply({ ...form, jobId: job.id });
      setState('sent');
    } catch (err: any) {
      setError(err.message);
      setState('idle');
    }
  };

  if (state === 'sent') return <p role="status" className="text-sm font-bold text-green-700 dark:text-green-400">Application sent. We will contact you if you are shortlisted.</p>;

  const input = (name: keyof typeof form, label: string, type = 'text', required = true) => (
    <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200">
      {label}
      <input type={type} required={required} value={form[name]} onChange={e => setForm({ ...form, [name]: e.target.value })} className={field} />
    </label>
  );

  return (
    <form onSubmit={submit} className="space-y-2" aria-label={`Apply for ${job.title}`}>
      {input('name', 'Full name')}
      {input('email', 'Email', 'email')}
      {input('phone', 'Phone number', 'tel')}
      {input('resumeLink', 'Link to your résumé (optional, https://)', 'url', false)}
      <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200">
        Message
        <textarea rows={3} maxLength={2000} value={form.message} onChange={e => setForm({ ...form, message: e.target.value })} className={`${field} py-2`} />
      </label>
      <p className="text-xs text-neutral-600 dark:text-neutral-400">We use these details only to consider your application.</p>
      {error && <p role="alert" className="text-sm font-bold text-red-600">{error}</p>}
      <button type="submit" disabled={state === 'sending'} className="btn-buy-primary min-h-[48px] px-6 rounded-xl text-sm font-bold cursor-pointer disabled:opacity-60">
        {state === 'sending' ? 'Sending…' : 'Send application'}
      </button>
    </form>
  );
};

export const SitePage: React.FC<Props> = ({ kind, slug, onNavigate }) => {
  const type = kind === 'careers' ? 'job' : kind === 'partners' ? 'client' : kind === 'testimonials' ? 'testimonial' : 'post';
  const { items, error } = useSiteContent(type);
  const [applying, setApplying] = useState('');
  const list = (items || []).filter(i => i.type === type && (kind !== 'post' || i.key === slug));
  const post = kind === 'post' ? list[0] : undefined;

  return (
    <article className="max-w-3xl mx-auto py-4 sm:py-8 space-y-4" data-testid={`site-page-${kind}`}>
      <h1 className="text-2xl font-black tracking-tight text-neutral-900 dark:text-white">{post ? post.title : TITLES[kind]}</h1>

      {items === null && <p className={prose}>Loading…</p>}
      {error && <p role="alert" className="text-sm font-bold text-red-600">{error}</p>}
      {items !== null && !error && list.length === 0 && <p className={prose}>{EMPTY[kind]}</p>}

      {post && (
        <div className="space-y-3">
          <p className="text-xs text-neutral-600 dark:text-neutral-400">{date(post.createdAt)}{post.tag ? ` · ${post.tag}` : ''}</p>
          <Picture src={post.image} alt="" />
          <Video src={post.video} title={post.title} />
          <Paragraphs text={post.body || post.summary} />
          <button type="button" onClick={() => onNavigate('/blog')} className="min-h-[44px] text-sm font-bold underline cursor-pointer">All articles</button>
        </div>
      )}

      {kind === 'blog' && list.map(p => (
        <a key={p.id} href={`/blog/${p.key}`} onClick={e => { e.preventDefault(); onNavigate(`/blog/${p.key}`); }} className={`${card} group flex gap-4`}>
          <span className="flex-1 space-y-1">
            <span role="heading" aria-level={2} className={`${heading} block group-hover:underline underline-offset-4`}>{p.title}</span>
            {p.summary && <span className={`${prose} block`}>{p.summary}</span>}
            <span className="block text-xs text-neutral-600 dark:text-neutral-400">{date(p.createdAt)}{p.tag ? ` · ${p.tag}` : ''}</span>
          </span>
          <Picture src={p.image} alt="" className="w-24 h-24 sm:w-40 sm:h-28 shrink-0 object-cover rounded-lg" />
        </a>
      ))}

      {kind === 'careers' && list.map(job => (
        <div key={job.id} className={card}>
          <h2 className={heading}>{job.title}</h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">{[job.tag, job.location].filter(Boolean).join(' · ')}</p>
          <Paragraphs text={job.body || job.summary} />
          {applying === job.id
            ? <ApplyForm job={job} />
            : <button type="button" onClick={() => setApplying(job.id)} className="btn-buy-primary min-h-[48px] px-6 rounded-xl text-sm font-bold cursor-pointer">Apply</button>}
        </div>
      ))}

      {kind === 'partners' && list.length > 0 && (
        <div className="grid sm:grid-cols-2 gap-3">
          {list.map(c => (
            <div key={c.id} className={card}>
              <Picture src={c.image} alt={`${c.title} logo`} className="h-16 w-auto max-w-full object-contain" />
              <h2 className={heading}>{c.title}</h2>
              {c.summary && <p className={prose}>{c.summary}</p>}
              {c.link && <a href={c.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center text-sm font-bold underline">Visit website</a>}
            </div>
          ))}
        </div>
      )}

      {kind === 'testimonials' && list.map(t => (
        <figure key={t.id} className={card}>
          {t.rating > 0 && <p className="text-amber-600" aria-label={`${t.rating} out of 5`}>{'★'.repeat(t.rating)}{'☆'.repeat(5 - t.rating)}</p>}
          <Video src={t.video} title={t.title} />
          <blockquote><Paragraphs text={t.body || t.summary} /></blockquote>
          <figcaption className="flex items-center gap-2 text-xs font-bold text-neutral-900 dark:text-white">
            <Picture src={t.image} alt="" className="w-10 h-10 rounded-full object-cover" />
            <span>{t.title}{t.location ? `, ${t.location}` : ''}</span>
          </figcaption>
        </figure>
      ))}
      {ALSO[kind] && (
        <p className={`${card} ${prose}`}>
          {ALSO[kind]![0]}{' '}
          <a href={ALSO[kind]![2]} onClick={e => { e.preventDefault(); onNavigate(ALSO[kind]![2]); }} className="font-bold underline underline-offset-4">{ALSO[kind]![1]}</a>
        </p>
      )}
    </article>
  );
};

export default SitePage;

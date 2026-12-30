import React, { useEffect, useState } from 'react';
import { siteApi, type SiteItem, type SiteType } from '../siteApi';

/** Published content of the given types. `items` is null while loading; a failure just leaves it empty. */
export function useSiteContent(...types: SiteType[]) {
  const [state, setState] = useState<{ items: SiteItem[] | null; error: string }>({ items: null, error: '' });
  const key = types.join(',');
  useEffect(() => {
    let live = true;
    siteApi.published(...(key.split(',') as SiteType[]))
      .then(items => { if (live) setState({ items: Array.isArray(items) ? items : [], error: '' }); })
      .catch(err => { if (live) setState({ items: [], error: err.message }); });
    return () => { live = false; };
  }, [key]);
  return state;
}

export const prose = 'text-[15px] leading-7 text-neutral-700 dark:text-neutral-300';
/** One entry in a list: separated by a rule, not boxed. */
export const card = 'border-t border-neutral-200 dark:border-neutral-800 pt-5 space-y-2';
export const heading = 'text-lg font-black tracking-tight text-neutral-900 dark:text-white';

/** Plain text from the admin: a blank line starts a new paragraph. Never treated as HTML. */
export const Paragraphs: React.FC<{ text: string }> = ({ text }) => (
  <>
    {text.split(/\n\s*\n/).filter(Boolean).map((part, i) => (
      <p key={i} className={`${prose} whitespace-pre-line`}>{part}</p>
    ))}
  </>
);

export const Picture: React.FC<{ src: string; alt: string; className?: string }> = ({ src, alt, className }) =>
  src ? <img src={src} alt={alt} loading="lazy" decoding="async" className={className || 'w-full max-h-80 object-cover rounded-xl'} /> : null;

/** A YouTube link or a video file the admin added. */
export const Video: React.FC<{ src?: string; title: string }> = ({ src, title }) => {
  if (!src) return null;
  const id = src.match(/(?:youtu\.be\/|[?&]v=|shorts\/)([\w-]{11})/)?.[1];
  return id && /youtu/.test(src)
    ? <iframe src={`https://www.youtube-nocookie.com/embed/${id}`} title={title} loading="lazy" allowFullScreen className="w-full aspect-video rounded-lg border-0" />
    : <video src={src} controls preload="metadata" aria-label={title} className="w-full rounded-lg" />;
};

/** Home page announcement banner and intro text, shown only when the admin has published them. */
export const HomeContent: React.FC = () => {
  const { items } = useSiteContent('section');
  const banner = items?.find(i => i.key === 'home-banner');
  const intro = items?.find(i => i.key === 'home-intro');
  const vision = items?.find(i => i.key === 'home-vision');
  // key points (what makes us different): home-usp-1, home-usp-2 ... shown in this order
  const points = (items || []).filter(i => i.key.startsWith('home-usp')).sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));
  if (!banner && !intro && !vision && !points.length) return null;
  return (
    <div className="space-y-4">
      {banner && (
        <section className="border-y border-neutral-200 dark:border-neutral-800 py-4 space-y-1" data-testid="home-banner">
          <Picture src={banner.image} alt="" />
          <Video src={banner.video} title={banner.title} />
          <h2 className={heading}>{banner.title}</h2>
          {banner.summary && <p className={prose}>{banner.summary}</p>}
          {banner.link && <a href={banner.link} className="inline-flex min-h-[44px] items-center text-sm font-bold underline">Find out more</a>}
        </section>
      )}
      {intro && (
        <section className="max-w-2xl space-y-2">
          <h2 className={heading}>{intro.title}</h2>
          <Video src={intro.video} title={intro.title} />
          <Paragraphs text={intro.body || intro.summary} />
        </section>
      )}
      {points.length > 0 && (
        <section aria-label="Why BrisketBox" data-testid="home-points" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {points.map(p => (
            <div key={p.id} className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 space-y-1">
              <Picture src={p.image} alt="" />
              <h3 className="text-sm font-bold text-neutral-900 dark:text-white">{p.title}</h3>
              {(p.summary || p.body) && <p className={prose}>{p.summary || p.body}</p>}
            </div>
          ))}
        </section>
      )}
      {vision && (
        <section className="max-w-2xl space-y-2" data-testid="home-vision">
          <h2 className={heading}>{vision.title}</h2>
          <Video src={vision.video} title={vision.title} />
          <Paragraphs text={vision.body || vision.summary} />
        </section>
      )}
    </div>
  );
};

const ABOUT_KEYS = ['about-story', 'about-mission', 'about-vision', 'about-achievements'];

/** Story, mission, vision, achievements and team under the About page. */
export const AboutContent: React.FC = () => {
  const { items } = useSiteContent('section', 'team');
  const sections = ABOUT_KEYS.map(k => items?.find(i => i.type === 'section' && i.key === k)).filter(Boolean) as SiteItem[];
  const team = items?.filter(i => i.type === 'team') || [];
  return (
    <>
      {sections.map(s => (
        <section key={s.id} className="space-y-2">
          <h2 className={heading}>{s.title}</h2>
          <Picture src={s.image} alt="" />
          <Video src={s.video} title={s.title} />
          <Paragraphs text={s.body || s.summary} />
        </section>
      ))}
      {team.length > 0 && (
        <section className="space-y-2">
          <h2 className={heading}>Our team</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {team.map(person => (
              <div key={person.id} className={card}>
                <Picture src={person.image} alt={person.title} className="w-20 h-20 rounded-full object-cover" />
                <p className="text-sm font-bold text-neutral-900 dark:text-white">{person.title}</p>
                {person.tag && <p className="text-xs text-neutral-600 dark:text-neutral-400">{person.tag}</p>}
                {person.summary && <p className={prose}>{person.summary}</p>}
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
};

/** Questions the admin added, below the built-in ones. */
export const ExtraFaq: React.FC = () => {
  const { items } = useSiteContent('faq');
  if (!items?.length) return null;
  return (
    <dl className="space-y-4">
      {items.map(f => (
        <div key={f.id}>
          <dt className="text-sm font-bold text-neutral-900 dark:text-white">{f.title}</dt>
          <dd className="mt-1"><Paragraphs text={f.body} /></dd>
        </div>
      ))}
    </dl>
  );
};

/** Extra contact details, such as the business address and hours. */
export const ContactDetails: React.FC = () => {
  const { items } = useSiteContent('section');
  const details = items?.find(i => i.key === 'contact-details');
  return details ? <Paragraphs text={details.body} /> : null;
};

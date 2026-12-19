/**
 * Link previews. The shop is a single-page app, so link-preview bots (WhatsApp, Google, Facebook,
 * Twitter, ...) that do not run JavaScript only ever saw the home page's title and picture on every
 * address. For those bots only (see vercel.json) the server returns the same index.html with the
 * right title, description and picture for that page. People never reach this path.
 */

export const SITE_URL = (process.env.SITE_URL || 'https://brisketbox.vercel.app').replace(/\/$/, '');

export const PAGE_META = {
  '/privacy': ['Privacy Policy', 'What BrisketBox collects, why, and how you can have it deleted.'],
  '/terms': ['Terms and Conditions', 'The terms for ordering meat, seafood and eggs from BrisketBox.'],
  '/refund-policy': ['Refunds and Cancellation', 'When you can cancel an order, how refunds work, and what we do about weight or quality problems.'],
  '/delivery': ['Delivery Information', 'Where BrisketBox delivers, delivery fees, and how your order arrives.'],
  '/about': ['About BrisketBox', 'What BrisketBox does and who is behind it.'],
  '/contact': ['Contact us', 'How to reach BrisketBox support.'],
  '/membership': ['BrisketBox membership', 'Membership plans for meat, seafood and egg deliveries.'],
  '/blog': ['Blog and insights', 'News and articles from BrisketBox.'],
  '/careers': ['Careers', 'Open roles and internships at BrisketBox.'],
  '/partners': ['Clients and partners', 'The businesses BrisketBox works with.'],
  '/testimonials': ['Customer reviews', 'What customers say about BrisketBox.'],
  '/faq': ['Frequently asked questions', 'Answers about delivery, cancellations, refunds, payment and cooking.']
};

const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Replaces (or adds) the title, description, canonical and social tags in an index.html string. */
export function renderPreviewHtml(html, { title, description, image, url }) {
  const t = escAttr(title);
  const d = escAttr(description);
  const img = escAttr(image);
  const u = escAttr(url);

  let out = String(html).replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${t}</title>`);

  const setMeta = (attr, key, content) => {
    const tag = `<meta ${attr}="${key}" content="${content}" />`;
    const re = new RegExp(`<meta\\s+${attr}="${key}"[^>]*>`, 'i');
    out = re.test(out) ? out.replace(re, () => tag) : out.replace(/<\/head>/i, () => `  ${tag}\n</head>`);
  };
  setMeta('name', 'description', d);
  setMeta('property', 'og:title', t);
  setMeta('property', 'og:description', d);
  setMeta('property', 'og:url', u);
  setMeta('property', 'og:image', img);
  setMeta('name', 'twitter:title', t);
  setMeta('name', 'twitter:description', d);
  setMeta('name', 'twitter:image', img);

  const canonical = `<link rel="canonical" href="${u}" />`;
  out = /<link\s+rel="canonical"[^>]*>/i.test(out)
    ? out.replace(/<link\s+rel="canonical"[^>]*>/i, () => canonical)
    : out.replace(/<\/head>/i, () => `  ${canonical}\n</head>`);
  return out;
}

export function productPreview(product) {
  const image = product.image || product.imageUrl || `/images/products/${product.id}.webp`;
  return {
    title: `${product.name} | BrisketBox`,
    description: product.description || `${product.name} from BrisketBox.`,
    image: image.startsWith('http') ? image : `${SITE_URL}${image.startsWith('/') ? image : `/${image}`}`,
    url: `${SITE_URL}/product/${encodeURIComponent(product.id)}`
  };
}

export function pagePreview(pathname) {
  const meta = PAGE_META[pathname];
  if (!meta) return null;
  return { title: `${meta[0]} | BrisketBox`, description: meta[1], image: `${SITE_URL}/og-image.png`, url: `${SITE_URL}${pathname}` };
}

let loader = null;
/** Tests replace how index.html is fetched; pass null to go back to the real one. */
export function __setIndexLoaderForTests(fn) {
  loader = fn;
}

/** The built index.html, read from this site's own static files. */
export async function loadIndexHtml(origin) {
  if (loader) return loader(origin);
  const res = await fetch(`${origin}/index.html`, { headers: { 'User-Agent': 'brisketbox-preview' } });
  if (!res.ok) throw new Error(`index.html ${res.status}`);
  return res.text();
}

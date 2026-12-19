/**
 * sitemap.xml built from the live catalog, so every product is listed (not just the first eight)
 * and new products appear without anyone editing a file.
 */

const STATIC_PAGES = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/catalog', changefreq: 'daily', priority: '0.9' },
  { path: '/category/seafood', changefreq: 'daily', priority: '0.8' },
  { path: '/category/mutton', changefreq: 'daily', priority: '0.8' },
  { path: '/category/chicken', changefreq: 'daily', priority: '0.8' },
  { path: '/category/combo-box', changefreq: 'daily', priority: '0.8' },
  { path: '/group', changefreq: 'monthly', priority: '0.4' },
  { path: '/delivery', changefreq: 'monthly', priority: '0.5' },
  { path: '/refund-policy', changefreq: 'monthly', priority: '0.4' },
  { path: '/terms', changefreq: 'monthly', priority: '0.3' },
  { path: '/privacy', changefreq: 'monthly', priority: '0.3' },
  { path: '/about', changefreq: 'monthly', priority: '0.5' },
  { path: '/contact', changefreq: 'monthly', priority: '0.5' },
  { path: '/membership', changefreq: 'weekly', priority: '0.6' },
  { path: '/blog', changefreq: 'weekly', priority: '0.5' },
  { path: '/careers', changefreq: 'weekly', priority: '0.5' },
  { path: '/partners', changefreq: 'weekly', priority: '0.5' },
  { path: '/testimonials', changefreq: 'weekly', priority: '0.5' },
  { path: '/faq', changefreq: 'monthly', priority: '0.5' }
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export function buildSitemapXml({ siteUrl, products = [] }) {
  const base = String(siteUrl || '').replace(/\/$/, '');
  const urls = STATIC_PAGES.map(p => `  <url>\n    <loc>${esc(base + p.path)}</loc>\n    <changefreq>${p.changefreq}</changefreq>\n    <priority>${p.priority}</priority>\n  </url>`);

  const seen = new Set();
  for (const p of products) {
    if (!p || !p.id || seen.has(p.id)) continue;
    seen.add(p.id);
    const img = p.image || p.imageUrl;
    const imgUrl = img ? (/^https?:\/\//.test(img) ? img : `${base}${img.startsWith('/') ? img : `/${img}`}`) : '';
    const imageXml = imgUrl
      ? `\n    <image:image>\n      <image:loc>${esc(imgUrl)}</image:loc>\n      <image:title>${esc(p.name || p.id)}</image:title>\n    </image:image>`
      : '';
    urls.push(`  <url>\n    <loc>${esc(`${base}/product/${encodeURIComponent(p.id)}`)}</loc>\n    <changefreq>daily</changefreq>\n    <priority>0.8</priority>${imageXml}\n  </url>`);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`;
}

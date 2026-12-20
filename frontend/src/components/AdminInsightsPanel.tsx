import { useEffect, useState } from 'react';

interface Day { day: string; visits: number; pageViews: number; signups: number; googleSignups: number; orders: number; firstOrders: number; revenue: number; memberships: number; feedback: number }
interface Report {
  today: string; customers: number; totals: Omit<Day, 'day'>; daily: Day[];
  pages: Record<string, number>; sources: Record<string, number>; events: Record<string, number>;
  feedback: Array<{ id: string; rating: number; comment: string; page: string; createdAt: string }>;
  feedbackAverage: number | null; deliveryAverage: number | null;
  deliveryComments: Array<{ orderId: string; comment: string; riderRating: number | null; shopRating: number | null }>;
  errors: Array<{ kind: string; message: string; page: string; count: number; lastAt: string }>;
  gaId: string;
}

const button = 'px-3 py-1.5 rounded border border-[var(--ac-border)] font-bold text-[var(--ac-text-strong)] bg-[var(--ac-surface)] disabled:opacity-50';
const box = 'bg-[var(--ac-surface)] p-4 rounded-md border border-[var(--ac-border)] space-y-2 min-w-0';
const title = 'font-black text-[var(--ac-text-strong)]';
const COLUMNS: Array<[keyof Day, string]> = [
  ['day', 'Date'], ['visits', 'Visits'], ['pageViews', 'Page views'], ['signups', 'New sign-ups'], ['googleSignups', 'of which Google'],
  ['firstOrders', 'First-time buyers'], ['orders', 'Orders'], ['memberships', 'Memberships'], ['revenue', 'Order value (₹)'], ['feedback', 'Feedback']
];
const when = (v: string) => new Date(v).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const percent = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : '–');

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = localStorage.getItem('brisketbox_token') || localStorage.getItem('frost_token');
  const res = await fetch(path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || 'Could not load the report.');
  return data as T;
}

function download(report: Report) {
  const rows = [COLUMNS.map(c => c[1]), ...report.daily.map(d => COLUMNS.map(c => d[c[0]]))];
  const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `brisketbox-daily-${report.today}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

const Breakdown = ({ heading, values, empty }: { heading: string; values: Record<string, number>; empty: string }) => {
  const rows = Object.entries(values).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const top = rows[0]?.[1] || 1;
  return (
    <div className={box}>
      <h3 className={title}>{heading}</h3>
      {!rows.length && <p>{empty}</p>}
      {rows.map(([name, n]) => (
        <div key={name}>
          <p className="flex justify-between gap-2"><span>{name}</span><strong>{n}</strong></p>
          <div className="h-1.5 rounded bg-[var(--ac-border)]"><div className="h-full rounded bg-[#d11243]" style={{ width: `${(n / top) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
};

/** Daily acquisition, conversion, feedback and site health in one place. */
export default function AdminInsightsPanel() {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<Report | null>(null);
  const [health, setHealth] = useState('Checking…');
  const [gaId, setGaId] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    call<Report>(`/api/insights/admin/report?days=${days}`).then(r => { setReport(r); setGaId(r.gaId); }).catch(err => setError(err.message));
    fetch('/api/health').then(r => setHealth(r.ok ? 'Website and database are working' : 'Database is not reachable')).catch(() => setHealth('Server is not reachable'));
  };
  useEffect(load, [days]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setNote('');
    setError('');
    try {
      const saved = await call<{ gaId: string }>('/api/insights/admin/settings', 'PUT', { gaId });
      setGaId(saved.gaId);
      setNote(saved.gaId ? 'Saved. Visitors will now be asked before Google Analytics runs.' : 'Saved. Google Analytics is off.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const t = report?.totals;
  const funnel: Array<[string, number]> = report && t ? [
    ['Visits', t.visits], ['Added to cart', report.events.add_to_cart || 0], ['Started checkout', report.events.begin_checkout || 0], ['Ordered', t.orders]
  ] : [];

  return (
    <div className="space-y-4 text-xs text-[var(--ac-text)]" data-testid="admin-insights">
      <div className="flex flex-wrap items-center gap-2">
        {[7, 30, 90].map(n => <button key={n} type="button" aria-pressed={days === n} className={`${button} ${days === n ? '!border-[#d11243]' : ''}`} onClick={() => setDays(n)}>Last {n} days</button>)}
        <button type="button" className={button} onClick={load}>Refresh</button>
        <button type="button" className={button} disabled={!report} onClick={() => report && download(report)}>Download CSV</button>
      </div>
      {error && <p role="alert" className="text-rose-500 font-bold">{error}</p>}
      {!report && !error && <p role="status">Loading report…</p>}

      {report && t && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {([
              ['Visits', t.visits, `${t.pageViews} page views`],
              ['New sign-ups', t.signups, `${percent(t.signups, t.visits)} of visits · ${report.customers} customers in all`],
              ['Orders', t.orders, `${percent(t.orders, t.visits)} of visits · ₹${t.revenue.toLocaleString('en-IN')} with memberships`],
              ['First-time buyers', t.firstOrders, `${t.memberships} memberships sold`]
            ] as const).map(([label, value, detail]) => (
              <div key={label} className={box}>
                <p>{label}</p>
                <p className="text-2xl font-black text-[var(--ac-text-strong)]">{value}</p>
                <p>{detail}</p>
              </div>
            ))}
          </div>

          <div className={box}>
            <h3 className={title}>Day by day</h3>
            <div className="overflow-auto max-h-96">
              <table className="w-full text-right whitespace-nowrap">
                <thead><tr>{COLUMNS.map(([key, label]) => <th key={key} scope="col" className="p-1.5 sticky top-0 bg-[var(--ac-surface)] first:text-left">{label}</th>)}</tr></thead>
                <tbody>{report.daily.map(d => <tr key={d.day} className="border-t border-[var(--ac-border)]">{COLUMNS.map(([key]) => <td key={key} className="p-1.5 first:text-left">{d[key]}</td>)}</tr>)}</tbody>
              </table>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-3">
            <div className={box}>
              <h3 className={title}>From visit to order</h3>
              {funnel.map(([label, n]) => <p key={label} className="flex justify-between gap-2"><span>{label}</span><span><strong>{n}</strong> ({percent(n, t.visits)})</span></p>)}
              <p>Cart and checkout are counted each time, so they can exceed one per visit.</p>
            </div>
            <Breakdown heading="Where visitors come from" values={report.sources} empty="No visits counted yet." />
            <Breakdown heading="Most viewed pages" values={report.pages} empty="No page views counted yet." />
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            <div className={box}>
              <h3 className={title}>Website feedback {report.feedbackAverage !== null && `· ${report.feedbackAverage} ★`}</h3>
              <div className="max-h-72 overflow-auto space-y-2">
                {!report.feedback.length && <p>No feedback yet. Visitors can send it from the bottom of any page.</p>}
                {report.feedback.map(f => <p key={f.id} className="border-t border-[var(--ac-border)] pt-2"><strong>{f.rating} ★</strong> {f.comment || <em>No comment</em>}<br />{f.page} · {when(f.createdAt)}</p>)}
              </div>
            </div>
            <div className={box}>
              <h3 className={title}>Delivery ratings {report.deliveryAverage !== null && `· ${report.deliveryAverage} ★`}</h3>
              <div className="max-h-72 overflow-auto space-y-2">
                {!report.deliveryComments.length && <p>No written delivery comments yet.</p>}
                {report.deliveryComments.map(c => <p key={c.orderId} className="border-t border-[var(--ac-border)] pt-2">{c.comment}<br />{c.orderId} · rider {c.riderRating ?? '–'} ★ · shop {c.shopRating ?? '–'} ★</p>)}
              </div>
            </div>
          </div>

          <div className={box}>
            <h3 className={title}>Site health</h3>
            <p role="status"><strong>{health}.</strong> Errors from the last 30 days:</p>
            <div className="max-h-72 overflow-auto space-y-2">
              {!report.errors.length && <p>No errors recorded.</p>}
              {report.errors.map(e => <p key={`${e.kind}${e.message}${e.page}`} className="border-t border-[var(--ac-border)] pt-2 break-words"><strong>{e.count}× {e.kind}</strong> {e.message}<br />{e.page} · last {when(e.lastAt)}</p>)}
            </div>
          </div>

          <form className={box} onSubmit={save}>
            <h3 className={title}>Google Analytics 4</h3>
            <label className="block font-bold">Measurement ID
              <input value={gaId} onChange={e => setGaId(e.target.value)} placeholder="G-XXXXXXXXXX" className="mt-1 block w-full max-w-xs rounded border border-[var(--ac-border)] bg-[var(--ac-surface)] px-2 py-2 text-[var(--ac-text-strong)]" />
            </label>
            <p>Found in Google Analytics under Admin, Data streams, your web stream. Leave empty to switch it off.</p>
            <button type="submit" className={button}>Save</button>
            {note && <p role="status" className="font-bold">{note}</p>}
          </form>
        </>
      )}
    </div>
  );
}

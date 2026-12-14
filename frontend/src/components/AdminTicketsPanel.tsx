import { useEffect, useState } from 'react';
import { Headphones, Mail, Phone, RefreshCw } from 'lucide-react';
import { api, type SupportTicket } from '../api';

/** The reply time promised to customers. */
const REPLY_MS = 4 * 60 * 60 * 1000;

const when = (value: string) =>
  new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Support tickets raised from the app and website: open ones first, oldest of them at the top. */
export default function AdminTicketsPanel() {
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [view, setView] = useState<'OPEN' | 'RESOLVED'>('OPEN');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setError(null);
    return api.getSupportTickets().then(setTickets).catch((err: any) => setError(err.message || 'Could not load tickets.'));
  };
  useEffect(() => {
    load();
    const timer = window.setInterval(load, 60000);
    return () => window.clearInterval(timer);
  }, []);

  const mark = async (ticket: SupportTicket, status: SupportTicket['status']) => {
    setBusy(ticket.id);
    setError(null);
    try {
      await api.setSupportTicketStatus(ticket.id, status);
      await load();
    } catch (err: any) {
      setError(err.message || 'Could not update the ticket.');
    } finally {
      setBusy(null);
    }
  };

  const open = (tickets || []).filter(t => t.status !== 'RESOLVED').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const resolved = (tickets || []).filter(t => t.status === 'RESOLVED');
  const shown = view === 'OPEN' ? open : resolved;
  const button = 'px-3 py-1.5 rounded border border-[var(--ac-border)] font-bold text-[var(--ac-text-strong)] disabled:opacity-50';

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-[var(--ac-text-strong)]">
          <Headphones className="w-4 h-4" />
          <span>Support tickets</span>
        </div>
        <div className="flex gap-2">
          {(['OPEN', 'RESOLVED'] as const).map(v => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`${button} ${view === v ? 'bg-[var(--ac-raised)]' : 'bg-[var(--ac-surface)]'}`}>
              {v === 'OPEN' ? `Open (${open.length})` : `Resolved (${resolved.length})`}
            </button>
          ))}
          <button type="button" onClick={load} className={`${button} bg-[var(--ac-surface)]`} aria-label="Refresh tickets">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {error && <p role="alert" className="font-bold text-red-600">{error}</p>}
      {!tickets && !error && <p className="text-[var(--ac-muted)]">Loading tickets…</p>}
      {tickets && shown.length === 0 && <p className="text-[var(--ac-muted)]">{view === 'OPEN' ? 'No open tickets.' : 'No resolved tickets yet.'}</p>}

      {shown.map(t => (
        <div key={t.id} data-testid="ticket" className="bg-[var(--ac-surface)] p-4 rounded-md border border-[var(--ac-border)] shadow-2xs space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-extrabold text-[var(--ac-text-strong)]">{t.id}</span>
            <span className="px-2 py-0.5 rounded bg-[var(--ac-raised)] text-[var(--ac-muted)]">{t.category}</span>
            {view === 'OPEN' && Date.now() - new Date(t.createdAt).getTime() > REPLY_MS && (
              <span className="px-2 py-0.5 rounded bg-red-600 text-white font-bold">Over 4 hours</span>
            )}
            <span className="ml-auto text-[var(--ac-muted)]">{when(t.createdAt)}</span>
          </div>
          {t.subject && <p className="font-bold break-words text-[var(--ac-text-strong)]">{t.subject}</p>}
          <p className="whitespace-pre-wrap break-words text-[var(--ac-text-strong)]">{t.message}</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[var(--ac-muted)]">
            <span>Reply by {t.preferredContact === 'whatsapp' ? 'WhatsApp' : t.preferredContact}</span>
            {t.photoUrl && <a href={t.photoUrl} target="_blank" rel="noreferrer" className="underline">View photo</a>}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[var(--ac-muted)]">
            <span>{t.name}</span>
            <a href={`tel:${t.phone}`} className="inline-flex items-center gap-1 underline"><Phone className="w-3 h-3" />{t.phone}</a>
            {t.email && (
              <a href={`mailto:${encodeURIComponent(t.email).replace('%40', '@')}?subject=${encodeURIComponent(`Your BrisketBox ticket ${t.id}`)}`} className="inline-flex items-center gap-1 underline break-all">
                <Mail className="w-3 h-3" />{t.email}
              </a>
            )}
            {t.orderId && <span>Order {t.orderId}</span>}
            {t.status === 'IN_PROGRESS' && <span className="px-2 py-0.5 rounded bg-[var(--ac-raised)] font-bold">In progress</span>}
            <span className="ml-auto" />
            {t.status === 'OPEN' && (
              <button type="button" disabled={busy === t.id} onClick={() => mark(t, 'IN_PROGRESS')} className={button}>Start</button>
            )}
            <button type="button" disabled={busy === t.id} onClick={() => mark(t, view === 'OPEN' ? 'RESOLVED' : 'OPEN')} className={button}>
              {view === 'OPEN' ? 'Mark resolved' : 'Reopen'}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

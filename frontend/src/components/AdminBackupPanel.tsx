import { useState } from 'react';
import { Download } from 'lucide-react';
import { api } from '../api';

const LAST_KEY = 'brisketbox_last_backup';

/** Saves a copy of the database to this device. */
export default function AdminBackupPanel() {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [last, setLast] = useState(() => localStorage.getItem(LAST_KEY));

  const download = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const collections = await api.getBackupCollections();
      const parts: string[] = [];
      let records = 0;
      for (const [index, { name }] of collections.entries()) {
        setProgress(`Reading ${index + 1} of ${collections.length}…`);
        const docs: unknown[] = [];
        for (let skip: number | null = 0; skip !== null;) {
          const page: { docs: unknown[]; next: number | null } = await api.getBackupPage(name, skip);
          docs.push(...page.docs);
          skip = page.next;
        }
        records += docs.length;
        parts.push(`${JSON.stringify(name)}:${JSON.stringify(docs)}`);
      }
      const now = new Date();
      const blob = new Blob(
        [`{"app":"brisketbox","exportedAt":${JSON.stringify(now.toISOString())},"collections":{${parts.join(',')}}}`],
        { type: 'application/json' }
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `brisketbox-backup-${now.toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      localStorage.setItem(LAST_KEY, now.toISOString());
      setLast(now.toISOString());
      setMessage(`Backup ready: ${records} records. Keep the file somewhere private.`);
    } catch (err: any) {
      setError(err.message || 'The backup failed. Nothing was saved.');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  return (
    <div className="bg-[var(--ac-surface)] p-4 rounded-md border border-[var(--ac-border)] space-y-3 text-xs" data-testid="backup-panel">
      <div className="flex items-center gap-2 font-bold text-[var(--ac-text-strong)]">
        <Download className="w-4 h-4" />
        <span>Database backup</span>
      </div>
      <p className="text-[var(--ac-muted)]">
        Saves orders, customers, products and settings to a file on this device. Passwords are left out.
        The file holds personal details, so don't share it.
      </p>
      <p className="text-[var(--ac-text-strong)] font-semibold">
        {last ? `Last download on this device: ${new Date(last).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : 'No backup downloaded on this device yet.'}
      </p>
      <button
        type="button"
        onClick={download}
        disabled={busy}
        className="min-h-[44px] px-4 rounded bg-[var(--ac-text-strong)] text-[var(--ac-surface)] font-bold cursor-pointer disabled:opacity-60"
      >
        {busy ? progress || 'Preparing…' : 'Download backup'}
      </button>
      {message && <p role="status" className="font-semibold text-emerald-600">{message}</p>}
      {error && <p role="alert" className="font-semibold text-rose-600">{error}</p>}
    </div>
  );
}

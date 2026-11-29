import { useEffect, useState } from 'react';
import { X, FileText, Loader2, ExternalLink } from 'lucide-react';
import { api } from '../api';

interface DocMeta {
  id: string;
  docType: string;
  mimeType?: string;
  fileSize?: number;
  createdAt?: string;
}

const DOC_LABELS: Record<string, string> = {
  licenseDoc: 'Driving License',
  rcDoc: 'Vehicle RC',
  selfie: 'Selfie / Photo ID',
  fssaiDoc: 'FSSAI Certificate'
};

interface Props {
  userId: string;
  userName: string;
  onClose: () => void;
}

/** Admin-only viewer for KYC / FSSAI documents uploaded at registration. */
export default function AdminDocumentsModal({ userId, userName, onClose }: Props) {
  const [docs, setDocs] = useState<DocMeta[] | null>(null);
  const [data, setData] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list: DocMeta[] = await api.getUserDocuments(userId);
        if (cancelled) return;
        setDocs(list);
        for (const d of list) {
          api.getUserDocument(userId, d.id)
            .then(full => { if (!cancelled) setData(prev => ({ ...prev, [d.id]: full.data })); })
            .catch(() => { if (!cancelled) setData(prev => ({ ...prev, [d.id]: '' })); });
        }
      } catch (err: any) {
        if (!cancelled) setError(err.message || 'Failed to load documents');
      }
    })();
    return () => { cancelled = true; };
  }, [userId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={`Documents for ${userName}`}>
      <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 bg-white dark:bg-slate-900 p-4 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <div className="font-extrabold text-sm text-gray-950 dark:text-white">Submitted documents</div>
            <div className="text-[11px] text-gray-500">{userName}</div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 cursor-pointer" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4">
          {error && <div className="text-xs text-rose-600 font-bold">{error}</div>}
          {!error && docs === null && (
            <div className="flex items-center gap-2 text-xs text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading documents…</div>
          )}
          {docs && docs.length === 0 && (
            <div className="text-xs text-gray-500">No documents were uploaded with this application. Ask the applicant to re-register with documents before approving.</div>
          )}
          {docs && docs.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {docs.map(d => {
                const src = data[d.id];
                const isPdf = (d.mimeType || '').includes('pdf') || (src || '').startsWith('data:application/pdf');
                return (
                  <div key={d.id} className="border border-gray-200 dark:border-slate-700 rounded-xl overflow-hidden">
                    <div className="px-3 py-2 bg-gray-50 dark:bg-slate-800 text-[11px] font-bold flex items-center justify-between">
                      <span>{DOC_LABELS[d.docType] || d.docType}</span>
                      {d.fileSize ? <span className="text-gray-400 font-normal">{Math.round(d.fileSize / 1024)} KB</span> : null}
                    </div>
                    <div className="h-56 flex items-center justify-center bg-gray-100 dark:bg-slate-950">
                      {src === undefined ? (
                        <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
                      ) : !src ? (
                        <span className="text-[11px] text-rose-600">Could not load this file</span>
                      ) : isPdf ? (
                        <a href={src} target="_blank" rel="noopener noreferrer" download={`${d.docType}.pdf`} className="flex items-center gap-1.5 text-xs font-bold text-[var(--ac-text)]">
                          <FileText className="w-5 h-5" /> Open PDF <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <a href={src} target="_blank" rel="noopener noreferrer" title="Open full size">
                          <img src={src} alt={DOC_LABELS[d.docType] || d.docType} className="max-h-56 max-w-full object-contain" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

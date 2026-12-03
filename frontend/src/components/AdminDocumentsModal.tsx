import { useEffect, useState } from 'react';
import { X, FileText, Loader2, ExternalLink, Sparkles, AlertTriangle, RefreshCw } from 'lucide-react';
import { api } from '../api';

interface AiVerification {
  ok: boolean;
  error?: string;
  readable?: boolean;
  looksLikeExpectedType?: boolean;
  extractedFields?: { name?: string | null; documentNumber?: string | null; expiryDate?: string | null };
  expired?: boolean | null;
  fieldMismatches?: string[];
  concerns?: string[];
  summary?: string;
}

interface DocMeta {
  id: string;
  docType: string;
  mimeType?: string;
  fileSize?: number;
  createdAt?: string;
  aiVerification?: AiVerification | null;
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

/**
 * Shows Gemini's pre-check for one document, when AI verification is configured. This is
 * advisory only: it never decides approve/reject, it just surfaces what the AI could read so
 * the admin isn't the one squinting at a phone photo to transcribe a license number.
 *
 * The re-check button covers documents uploaded before this feature existed (verification is
 * null forever otherwise, since nothing re-triggers it) and lets an admin retry after a
 * transient failure or after the applicant re-submits a clearer photo.
 */
function AiVerificationPanel({
  userId, docId, verification, onUpdated
}: {
  userId: string; docId: string; verification?: AiVerification | null; onUpdated: (v: AiVerification) => void;
}) {
  const [isChecking, setIsChecking] = useState(false);
  const [recheckError, setRecheckError] = useState<string | null>(null);

  const runRecheck = async () => {
    setIsChecking(true);
    setRecheckError(null);
    try {
      const updated = await api.recheckUserDocument(userId, docId);
      onUpdated(updated.aiVerification);
    } catch (err: any) {
      setRecheckError(err.message || 'AI re-check failed');
    } finally {
      setIsChecking(false);
    }
  };

  const recheckButton = (
    <button
      onClick={runRecheck}
      disabled={isChecking}
      className="mt-1 flex items-center gap-1 text-[var(--ac-accent)] hover:underline disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
    >
      {isChecking ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
      {verification ? 'Re-check with AI' : 'Check with AI'}
    </button>
  );

  if (!verification) {
    return (
      <div className="px-3 py-2 border-t border-[var(--ac-border)] text-[11px] text-[var(--ac-muted)] space-y-1">
        <div className="flex items-center gap-1.5"><Sparkles className="w-3 h-3" /> AI pre-check pending or not configured</div>
        {recheckError && <div className="text-[var(--ac-red-text)]">{recheckError}</div>}
        {recheckButton}
      </div>
    );
  }

  if (!verification.ok) {
    return (
      <div className="px-3 py-2 border-t border-[var(--ac-border)] text-[11px] text-[var(--ac-muted)] space-y-1">
        <div className="flex items-center gap-1.5"><AlertTriangle className="w-3 h-3" /> AI pre-check unavailable: {verification.error || 'unknown error'}</div>
        {recheckError && <div className="text-[var(--ac-red-text)]">{recheckError}</div>}
        {recheckButton}
      </div>
    );
  }

  const flags: string[] = [];
  if (verification.readable === false) flags.push('Unreadable image');
  if (verification.looksLikeExpectedType === false) flags.push('Does not look like the expected document type');
  if (verification.expired === true) flags.push('Appears expired');
  for (const mismatch of verification.fieldMismatches || []) flags.push(`Mismatch: ${mismatch}`);
  for (const concern of verification.concerns || []) flags.push(concern);

  return (
    <div className="px-3 py-2 border-t border-[var(--ac-border)] text-[11px] space-y-1">
      <div className="flex items-center gap-1.5 font-semibold text-[var(--ac-text-strong)]">
        <Sparkles className="w-3 h-3" /> AI pre-check
      </div>
      {verification.summary && <div className="text-[var(--ac-muted)]">{verification.summary}</div>}
      {flags.length > 0 ? (
        <ul className="space-y-0.5">
          {flags.map((f, i) => (
            <li key={i} className="flex items-start gap-1 text-[var(--ac-red-text)]">
              <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" /> {f}
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-[var(--ac-muted)]">No issues flagged — still your call to confirm.</div>
      )}
      {recheckError && <div className="text-[var(--ac-red-text)]">{recheckError}</div>}
      {recheckButton}
    </div>
  );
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
      <div className="bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl text-[var(--ac-text)]" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 bg-[var(--ac-surface)] p-4 border-b border-[var(--ac-border)] flex items-center justify-between z-10">
          <div>
            <div className="font-semibold text-sm text-[var(--ac-text-strong)]">Submitted documents</div>
            <div className="text-xs text-[var(--ac-muted)]">{userName}</div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-[var(--ac-raised)] text-[var(--ac-muted)] hover:text-[var(--ac-text-strong)] transition cursor-pointer" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4">
          {error && <div className="text-xs text-[var(--ac-red-text)] font-semibold">{error}</div>}
          {!error && docs === null && (
            <div className="flex items-center gap-2 text-xs text-[var(--ac-muted)]"><Loader2 className="w-4 h-4 animate-spin" /> Loading documents…</div>
          )}
          {docs && docs.length === 0 && (
            <div className="text-xs text-[var(--ac-muted)]">No documents were uploaded with this application. Ask the applicant to re-register with documents before approving.</div>
          )}
          {docs && docs.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {docs.map(d => {
                const src = data[d.id];
                const isPdf = (d.mimeType || '').includes('pdf') || (src || '').startsWith('data:application/pdf');
                return (
                  <div key={d.id} className="border border-[var(--ac-border)] rounded-md overflow-hidden bg-[var(--ac-surface)]">
                    <div className="px-3 py-2 bg-[var(--ac-raised)] text-xs font-semibold text-[var(--ac-text-strong)] border-b border-[var(--ac-border)] flex items-center justify-between">
                      <span>{DOC_LABELS[d.docType] || d.docType}</span>
                      {d.fileSize ? <span className="text-[var(--ac-muted)] font-normal text-[11px] font-mono">{Math.round(d.fileSize / 1024)} KB</span> : null}
                    </div>
                    <div className="h-56 flex items-center justify-center bg-[var(--ac-bg)]">
                      {src === undefined ? (
                        <Loader2 className="w-5 h-5 animate-spin text-[var(--ac-muted)]" />
                      ) : !src ? (
                        <span className="text-xs text-[var(--ac-red-text)]">Could not load this file</span>
                      ) : isPdf ? (
                        <a href={src} target="_blank" rel="noopener noreferrer" download={`${d.docType}.pdf`} className="flex items-center gap-1.5 text-xs font-medium text-[var(--ac-text-strong)] hover:underline">
                          <FileText className="w-5 h-5" /> Open PDF <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <a href={src} target="_blank" rel="noopener noreferrer" title="Open full size">
                          <img src={src} alt={DOC_LABELS[d.docType] || d.docType} className="max-h-56 max-w-full object-contain" />
                        </a>
                      )}
                    </div>
                    <AiVerificationPanel
                      userId={userId}
                      docId={d.id}
                      verification={d.aiVerification}
                      onUpdated={(verification) => {
                        setDocs(prev => prev && prev.map(doc => doc.id === d.id ? { ...doc, aiVerification: verification } : doc));
                      }}
                    />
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

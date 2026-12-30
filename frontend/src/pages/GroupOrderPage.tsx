import React, { useEffect, useMemo, useState } from 'react';
import { Users, Building2, Clock, Share2, Copy, Check, Truck, LogOut } from 'lucide-react';
import { api, type DeliverySlotItem, type GroupView } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { setActiveGroup, clearActiveGroup, useActiveGroup } from '../utils/activeGroup';
import { SwipeConfirmModal } from '../components/SwipeConfirmModal';

const fmtClose = (when: string) => new Date(when).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

interface Props {
  code?: string;
  onNavigate: (path: string) => void;
  onOpenAuth: () => void;
}

/**
 * Apartment group orders: neighbours in one building each place their own order (and pay for it
 * themselves) but share one delivery slot, shop and rider, and pay a lower delivery fee.
 */
export const GroupOrderPage: React.FC<Props> = ({ code, onNavigate, onOpenAuth }) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const active = useActiveGroup();

  const [group, setGroup] = useState<GroupView | null>(null);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [myGroups, setMyGroups] = useState<GroupView[]>([]);
  const [slots, setSlots] = useState<DeliverySlotItem[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [building, setBuilding] = useState('');
  const [pincode, setPincode] = useState('');
  const [slotId, setSlotId] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!code) { setGroup(null); setLoadError(null); return; }
    let cancelled = false;
    api.getGroup(code)
      .then(g => { if (!cancelled) { setGroup(g); setLoadError(null); } })
      .catch(err => { if (!cancelled) { setGroup(null); setLoadError(err.message); } });
    return () => { cancelled = true; };
  }, [code]);

  const loadSlots = () => {
    setSlotsLoading(true);
    setSlotsError(null);
    api.getDeliverySlots()
      .then(d => setSlots(d.slots.filter(s => !s.isFull)))
      .catch((err) => {
        setSlots([]);
        setSlotsError(err?.message || 'Could not load delivery slots.');
      })
      .finally(() => setSlotsLoading(false));
  };

  useEffect(() => {
    if (code) return;
    loadSlots();
  }, [code]);

  useEffect(() => {
    if (!user || user.role !== 'customer') { setMyGroups([]); return; }
    api.getMyGroups().then(setMyGroups).catch(() => setMyGroups([]));
  }, [user, group?.code]);

  const slotsByDay = useMemo(() => {
    const map = new Map<string, DeliverySlotItem[]>();
    for (const s of slots) {
      const key = s.dayLabel || s.date;
      map.set(key, [...(map.get(key) || []), s]);
    }
    return [...map.entries()];
  }, [slots]);

  const shareUrl = group ? `${window.location.origin}/group/${group.code}` : '';
  const shareText = group
    ? `Join our ${group.building} BrisketBox order for ${group.slotLabel}. Everyone orders and pays for their own cuts, and delivery is just ₹${group.deliveryFee} (free above ₹${group.freeDeliveryAbove}). Order before ${fmtClose(group.closesAt)}: ${shareUrl}`
    : '';

  const handleShare = async () => {
    if (!group) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${group.building} BrisketBox group order`, text: shareText });
        return;
      } catch {
        // Share sheet dismissed: fall through to WhatsApp.
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Could not copy. Long-press the link to copy it.', 'info');
    }
  };

  const orderWithGroup = (g: GroupView) => {
    setActiveGroup(g);
    showToast(`Ordering with ${g.building}. Add your cuts, then check out.`, 'success');
    onNavigate('/catalog');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) { onOpenAuth(); return; }
    setFormError(null);
    if (building.trim().length < 3) { setFormError('Enter your building or society name.'); return; }
    if (pincode.replace(/\D/g, '').length !== 6) { setFormError('Enter the 6-digit pincode.'); return; }
    if (!slotId) { setFormError('Pick a delivery slot.'); return; }
    setBusy(true);
    try {
      const created = await api.createGroup({ building: building.trim(), pincode: pincode.replace(/\D/g, ''), slotId });
      setActiveGroup(created);
      onNavigate(`/group/${created.code}`);
    } catch (err: any) {
      setFormError(err.message || 'Could not start the group.');
    } finally {
      setBusy(false);
    }
  };

  const confirmCloseGroup = async () => {
    if (!group) return;
    try {
      const closed = await api.closeGroup(group.code);
      setGroup(closed);
      if (active?.code === closed.code) clearActiveGroup();
      showToast('Group closed', 'info');
    } catch (err: any) {
      showToast(err.message || 'Could not close the group.', 'error');
      throw err;
    }
  };

  const card = 'bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 rounded-2xl p-5';
  const input = 'w-full px-3 py-2.5 rounded-lg border border-neutral-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-neutral-900 dark:text-white';

  // ---- A specific group (opened from a shared link) ----
  if (code) {
    if (loadError) {
      return (
        <div className={`${card} max-w-md mx-auto my-10 text-center space-y-3`}>
          <h1 className="font-bold text-neutral-900 dark:text-white">Group not found</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{loadError}</p>
          <button onClick={() => onNavigate('/group')} className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-sm font-semibold cursor-pointer">Start or join another group</button>
        </div>
      );
    }
    if (!group) {
      return <div className="py-24 text-center text-xs text-neutral-500">Loading group…</div>;
    }
    const isActive = active?.code === group.code;
    return (
      <div className="max-w-xl mx-auto py-4 sm:py-8 space-y-4">
        <div className={`${card} space-y-3`}>
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-xs font-bold uppercase tracking-wider"><Users className="w-4 h-4" /> Building group order</div>
          <h1 className="text-xl font-bold text-neutral-900 dark:text-white flex items-center gap-2"><Building2 className="w-5 h-5" /> {group.building}</h1>
          <p className="text-sm text-neutral-700 dark:text-neutral-300">Started by {group.organiserFirstName} · pincode {group.pincode}</p>
          <ul className="text-sm text-neutral-800 dark:text-neutral-200 space-y-1.5">
            <li className="flex items-center gap-2"><Truck className="w-4 h-4 shrink-0" /> Delivery {group.slotLabel}</li>
            <li className="flex items-center gap-2"><Clock className="w-4 h-4 shrink-0" /> {group.isOpen ? `Order before ${fmtClose(group.closesAt)}` : 'Closed for new orders'}</li>
            <li className="flex items-center gap-2"><Users className="w-4 h-4 shrink-0" /> {group.memberCount} of {group.maxMembers} {group.memberCount === 1 ? 'order' : 'orders'} so far</li>
          </ul>
          <p className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg px-3 py-2">
            Everyone orders and pays for their own cuts. One rider brings the whole building's orders together, so delivery is ₹{group.deliveryFee} instead of ₹40 (free above ₹{group.freeDeliveryAbove}).
          </p>
          {group.isOpen ? (
            isActive ? (
              <div className="flex flex-col sm:flex-row gap-2">
                <button onClick={() => onNavigate('/catalog')} className="flex-1 py-2.5 rounded-lg bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold text-sm cursor-pointer">Add cuts to my order</button>
                <button onClick={() => { clearActiveGroup(); showToast('You left the group. Your cart is unchanged.', 'info'); }} className="flex-1 py-2.5 rounded-lg border border-neutral-300 dark:border-slate-700 text-sm font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer flex items-center justify-center gap-1.5"><LogOut className="w-4 h-4" /> Leave group</button>
              </div>
            ) : (
              <button onClick={() => orderWithGroup(group)} className="w-full py-2.5 rounded-lg bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold text-sm cursor-pointer">Order with this group</button>
            )
          ) : (
            <button onClick={() => onNavigate('/group')} className="w-full py-2.5 rounded-lg border border-neutral-300 dark:border-slate-700 text-sm font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer">Start a new group</button>
          )}
        </div>

        {group.isOpen && (
          <div className={`${card} space-y-3`}>
            <h2 className="font-bold text-sm text-neutral-900 dark:text-white">Invite your neighbours</h2>
            <div className="flex gap-2">
              <input readOnly value={shareUrl} className={`${input} text-xs`} onFocus={e => e.currentTarget.select()} />
              <button onClick={handleCopy} className="px-3 rounded-lg border border-neutral-300 dark:border-slate-700 cursor-pointer" aria-label="Copy link">{copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}</button>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">Or share the code <span className="font-mono font-bold text-neutral-900 dark:text-white">{group.code}</span></p>
            <button onClick={handleShare} className="w-full py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm cursor-pointer flex items-center justify-center gap-2"><Share2 className="w-4 h-4" /> Share on WhatsApp</button>
            {myGroups.some(g => g.code === group.code && g.isOrganiser) && (
              <button onClick={() => setConfirmCloseOpen(true)} className="w-full py-2 text-xs font-semibold text-neutral-600 dark:text-neutral-400 underline cursor-pointer">Close the group to new orders</button>
            )}
          </div>
        )}

        <SwipeConfirmModal
          isOpen={confirmCloseOpen}
          onClose={() => setConfirmCloseOpen(false)}
          onConfirm={confirmCloseGroup}
          badge="Close Group"
          title={`Close ${group.building}?`}
          description="Orders already placed are not affected, but nobody else can join this group."
          swipeLabel="Slide right to close →"
          cancelLabel="Keep Group Open"
        />
      </div>
    );
  }

  // ---- Start or join ----
  return (
    <div className="max-w-xl mx-auto py-4 sm:py-8 space-y-4">
      <div className={`${card} space-y-2`}>
        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-xs font-bold uppercase tracking-wider"><Users className="w-4 h-4" /> Building group orders</div>
        <h1 className="text-xl font-bold text-neutral-900 dark:text-white">Order with your neighbours</h1>
        <p className="text-sm text-neutral-700 dark:text-neutral-300">Start a group for your apartment and share the link. Everyone orders and pays for their own cuts, one rider brings them all in the same slot, and everyone shares a discounted building delivery fee (free above ₹499).</p>
      </div>

      {active && (
        <div className={`${card} flex items-center justify-between gap-3`}>
          <p className="text-sm text-neutral-800 dark:text-neutral-200">You are ordering with <span className="font-semibold">{active.building}</span></p>
          <button onClick={() => onNavigate(`/group/${active.code}`)} className="text-sm font-semibold underline cursor-pointer text-neutral-900 dark:text-white">Open</button>
        </div>
      )}

      <form onSubmit={e => { e.preventDefault(); const c = joinCode.trim().toUpperCase(); if (c) onNavigate(`/group/${encodeURIComponent(c)}`); }} className={`${card} space-y-2`}>
        <label className="text-sm font-bold text-neutral-900 dark:text-white" htmlFor="join-code">Have a code?</label>
        <div className="flex gap-2">
          <input id="join-code" value={joinCode} onChange={e => setJoinCode(e.target.value)} placeholder="e.g. K7QM2P" maxLength={12} className={`${input} uppercase font-mono`} />
          <button type="submit" className="px-4 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-sm font-semibold cursor-pointer">Join</button>
        </div>
      </form>

      <form onSubmit={handleCreate} className={`${card} space-y-3`}>
        <h2 className="text-sm font-bold text-neutral-900 dark:text-white">Start a group</h2>
        {!user && <p className="text-xs text-neutral-600 dark:text-neutral-400">You will be asked to sign in first.</p>}
        <div className="space-y-1">
          <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300" htmlFor="grp-building">Building or society</label>
          <input id="grp-building" value={building} onChange={e => setBuilding(e.target.value)} maxLength={80} placeholder="e.g. Prestige Lakeside Habitat" className={input} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300" htmlFor="grp-pin">Pincode</label>
          <input id="grp-pin" value={pincode} onChange={e => setPincode(e.target.value)} inputMode="numeric" maxLength={7} placeholder="560066" className={input} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300" htmlFor="grp-slot">Delivery slot</label>
          {slotsLoading ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400 py-2">Loading delivery slots...</p>
          ) : slotsError ? (
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs">
              <span className="text-amber-900 dark:text-amber-200">{slotsError}</span>
              <button type="button" onClick={loadSlots} className="px-2.5 py-1 rounded bg-amber-900 text-white font-bold cursor-pointer shrink-0">Retry</button>
            </div>
          ) : (
            <select id="grp-slot" value={slotId} onChange={e => setSlotId(e.target.value)} className={input}>
              <option value="">Choose a slot</option>
              {slotsByDay.map(([day, list]) => (
                <optgroup key={day} label={`${day}${list[0]?.event ? ` (${list[0].event})` : ''}`}>
                  {list.map(s => <option key={s.id} value={s.id}>{s.startTime} - {s.endTime}</option>)}
                </optgroup>
              ))}
            </select>
          )}
        </div>
        {formError && <p className="text-xs font-semibold text-neutral-900 dark:text-white bg-neutral-100 dark:bg-slate-800 rounded-lg px-3 py-2">{formError}</p>}
        <button type="submit" disabled={busy} className="w-full py-2.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-sm font-bold cursor-pointer disabled:opacity-60">{busy ? 'Starting…' : user ? 'Start group and get link' : 'Sign in to start a group'}</button>
      </form>

      {myGroups.length > 0 && (
        <div className={`${card} space-y-2`}>
          <h2 className="text-sm font-bold text-neutral-900 dark:text-white">Your groups</h2>
          <ul className="divide-y divide-neutral-100 dark:divide-slate-800">
            {myGroups.map(g => (
              <li key={g.code} className="py-2 flex items-center justify-between gap-3 text-sm">
                <button onClick={() => onNavigate(`/group/${g.code}`)} className="text-left cursor-pointer">
                  <span className="block font-semibold text-neutral-900 dark:text-white">{g.building}</span>
                  <span className="block text-xs text-neutral-600 dark:text-neutral-400">{g.slotLabel} · {g.memberCount} {g.memberCount === 1 ? 'order' : 'orders'}{g.isOrganiser ? ' · you started it' : ''}</span>
                </button>
                <span className={`text-xs font-semibold ${g.isOpen ? 'text-emerald-700 dark:text-emerald-400' : 'text-neutral-500'}`}>{g.isOpen ? 'Open' : 'Closed'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

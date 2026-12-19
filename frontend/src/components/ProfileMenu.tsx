import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Crown,
  BadgeCheck, Bike, ChevronDown, ChevronRight, LogOut, MapPin, Package,
  Settings, Truck, UserRound, Utensils, Wallet, type LucideIcon,
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import type { Order, User } from '../types';

type AccountTab = 'wallet' | 'orders' | 'profile' | 'addresses';

interface ProfileMenuProps {
  user: User;
  onOpenAccountTab: (tab: AccountTab) => void;
  onTrack: () => void;
  onOpenAdmin: () => void;
  onOpenButcher: () => void;
  onOpenRider: () => void;
}

const FINISHED = new Set(['DELIVERED', 'COOLER_RETURNED', 'CANCELLED', 'CANCELED', 'PENDING_PAYMENT', 'REFUNDED', 'FAILED']);
const statusKey = (o: Order) => String(o.orderStatus || o.status || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
const statusLabel = (o: Order) => {
  const words = statusKey(o).replace(/_/g, ' ').toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'In progress';
};

/** The customer's most recent order that is still on its way, if there is one. */
function findActiveOrder(orders: Order[], userId: string): Order | null {
  // Staff accounts get other people's orders back from the same endpoint, so match on the owner.
  return orders.find((o) => o.userId === userId && !FINISHED.has(statusKey(o)) && o.paymentStatus !== 'FAILED') ?? null;
}

const initialsOf = (name: string) =>
  name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('') || '?';

const Avatar: React.FC<{ user: User; className: string }> = ({ user, className }) => {
  const [broken, setBroken] = useState(false);
  return user.avatar && !broken ? (
    <img src={user.avatar} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} className={`${className} rounded-full object-cover`} />
  ) : (
    <span aria-hidden="true" className={`${className} rounded-full bg-[#d11243] text-white flex items-center justify-center font-bold`}>
      {initialsOf(user.name)}
    </span>
  );
};

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-[#d11243] focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900';

const Item: React.FC<{ icon: LucideIcon; label: string; hint?: string; onClick: () => void }> = ({ icon: Icon, label, hint, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`group w-full min-h-[48px] px-3 py-2 rounded-xl flex items-center gap-3 text-left cursor-pointer transition-colors hover:bg-neutral-100 dark:hover:bg-slate-800 ${focusRing}`}
  >
    <span className="w-9 h-9 shrink-0 rounded-lg bg-neutral-100 dark:bg-slate-800 group-hover:bg-white dark:group-hover:bg-slate-700 text-neutral-600 dark:text-slate-300 group-hover:text-[#d11243] dark:group-hover:text-[#FF6B8A] flex items-center justify-center transition-colors">
      <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-[13px] font-semibold text-neutral-900 dark:text-white leading-tight">{label}</span>
      {hint && <span className="block text-xs text-neutral-500 dark:text-slate-400 leading-tight mt-0.5">{hint}</span>}
    </span>
    <ChevronRight className="w-4 h-4 shrink-0 text-neutral-300 dark:text-slate-600 group-hover:text-neutral-500 dark:group-hover:text-slate-400 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
  </button>
);

/** Account popover behind the avatar in the navbar: identity, wallet, an order in progress, and quick links. */
export const ProfileMenu: React.FC<ProfileMenuProps> = ({ user, onOpenAccountTab, onTrack, onOpenAdmin, onOpenButcher, onOpenRider }) => {
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [position, setPosition] = useState({ top: 0, right: 12, width: 340, maxHeight: 600 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const place = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const vw = document.documentElement.clientWidth;
    const width = Math.min(340, vw - 24);
    const right = Math.min(Math.max(12, vw - rect.right), vw - width - 12);
    const top = rect.bottom + 8;
    setPosition({ top, right, width, maxHeight: Math.max(200, window.innerHeight - top - 12) });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);

  // Fresh balance and orders each time the menu opens. Answers for a closed menu or another account are dropped.
  useEffect(() => {
    if (!open) return;
    let current = true;
    api.getWallet().then((w) => { if (current) setBalance(w.balance); }).catch(() => {});
    api.getOrders().then((list) => { if (current) setActiveOrder(findActiveOrder(list || [], user.id)); }).catch(() => {});
    return () => { current = false; };
  }, [open, user.id]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      const panel = panelRef.current;
      if (!panel || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Tab')) return;
      const items = Array.from(panel.querySelectorAll<HTMLButtonElement>('button'));
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'Tab') {
        // The panel is rendered at the end of the page, so keep Tab inside it while it is open.
        if ((e.shiftKey && index <= 0) || (!e.shiftKey && index === items.length - 1)) {
          e.preventDefault();
          items[e.shiftKey ? items.length - 1 : 0]?.focus();
        }
        return;
      }
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      items[index < 0 ? 0 : (index + step + items.length) % items.length]?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    panelRef.current?.focus();
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const go = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  const trackActive = () => {
    if (activeOrder) {
      try { sessionStorage.setItem('brisketbox_track_order', activeOrder.id); } catch { /* storage unavailable */ }
      window.dispatchEvent(new CustomEvent('brisketbox:track-order', { detail: activeOrder.id }));
    }
    onTrack();
  };

  const verified = user.emailVerified === true || user.authProvider === 'google';
  const amount = balance ?? user.walletBalance ?? 0;
  const staff = [
    { icon: Crown, label: 'Membership', action: () => window.location.assign('/membership') },
    (user.role === 'admin' || user.role === 'editor') && { icon: Settings, label: user.role === 'editor' ? 'Website content' : 'Admin portal', action: onOpenAdmin },
    (user.role === 'partner' || user.role === 'admin') && { icon: Utensils, label: 'Butcher Station', action: onOpenButcher },
    (user.role === 'rider' || user.role === 'admin') && { icon: Bike, label: 'Rider deliveries', action: onOpenRider },
  ].filter(Boolean) as Array<{ icon: LucideIcon; label: string; action: () => void }>;

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Account menu for ${user.name}`}
        className={`h-11 min-w-[44px] sm:h-10 px-1.5 sm:px-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-slate-800 text-xs font-semibold text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-slate-700 cursor-pointer flex items-center justify-center gap-1.5 ${focusRing}`}
      >
        <Avatar user={user} className="w-7 h-7 text-[11px]" />
        <span className="hidden sm:inline truncate max-w-[80px]">{user.name.split(' ')[0]}</span>
        <ChevronDown className={`hidden sm:block w-3.5 h-3.5 text-gray-400 shrink-0 motion-safe:transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && createPortal(
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Your account"
          tabIndex={-1}
          style={{ top: position.top, right: position.right, width: position.width, maxHeight: position.maxHeight }}
          className="bb-profile-menu fixed z-50 overflow-y-auto overscroll-contain rounded-2xl bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.25)] outline-none"
        >
          <style>{`
            @keyframes bb-profile-in { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
            .bb-profile-menu { animation: bb-profile-in 160ms ease-out both; }
            @media (prefers-reduced-motion: reduce) { .bb-profile-menu { animation: none; } }
          `}</style>

          <div className="flex items-center gap-3 p-4">
            <Avatar user={user} className="w-12 h-12 shrink-0 text-base" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-bold text-neutral-900 dark:text-white">{user.name}</p>
                {verified && (
                  <BadgeCheck className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" role="img" aria-label="Verified account" />
                )}
              </div>
              {user.email && <p className="truncate text-xs text-neutral-500 dark:text-slate-400 mt-0.5">{user.email}</p>}
            </div>
          </div>

          <div className="mx-3 rounded-xl bg-[#FBF3EC] dark:bg-[#2a211c] border border-[#EFDFD1] dark:border-[#3d3028] p-3 flex items-center gap-3">
            <span className="w-10 h-10 shrink-0 rounded-lg bg-white dark:bg-[#3d3028] text-[#d11243] dark:text-[#FF6B8A] flex items-center justify-center">
              <Wallet className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#7a6455] dark:text-[#c9b3a3]">Wallet Balance</p>
              <p className="text-lg font-extrabold text-neutral-900 dark:text-white leading-tight tabular-nums" data-testid="profile-wallet-balance">
                ₹{amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </p>
            </div>
            <button
              type="button"
              onClick={go(() => onOpenAccountTab('wallet'))}
              className={`min-h-[44px] px-3 rounded-lg text-xs font-bold text-[#b30f39] dark:text-[#FF6B8A] hover:bg-white dark:hover:bg-[#3d3028] cursor-pointer transition-colors ${focusRing}`}
            >
              View Wallet
            </button>
          </div>

          {activeOrder && (
            <div className="mx-3 mt-2 rounded-xl border border-neutral-200 dark:border-slate-700 p-3" data-testid="profile-active-order">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-xs text-neutral-500 dark:text-slate-400">
                  Order <span className="font-semibold text-neutral-800 dark:text-slate-200">#{activeOrder.orderNumber || activeOrder.id}</span>
                </p>
                <span className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  {statusLabel(activeOrder)}
                </span>
              </div>
              {activeOrder.deliverySlot && (
                <p className="mt-1.5 text-xs text-neutral-700 dark:text-slate-300">Expected: <span className="font-semibold">{activeOrder.deliverySlot}</span></p>
              )}
              <button
                type="button"
                onClick={go(trackActive)}
                className={`mt-2.5 w-full min-h-[44px] rounded-lg bg-[#d11243] hover:bg-[#b30f39] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${focusRing}`}
              >
                <Truck className="w-4 h-4" aria-hidden="true" />
                Track Order
              </button>
            </div>
          )}

          <nav aria-label="Account" className="p-2 mt-1">
            <Item icon={Package} label="My Orders" hint="Past purchases and order details" onClick={go(() => onOpenAccountTab('orders'))} />
            <Item icon={Truck} label="Track Order" hint="Follow your deliveries" onClick={go(onTrack)} />
            <Item icon={UserRound} label="My Profile" hint="Personal details and settings" onClick={go(() => onOpenAccountTab('profile'))} />
            <Item icon={MapPin} label="Saved Addresses" hint="Manage delivery locations" onClick={go(() => onOpenAccountTab('addresses'))} />
          </nav>

          {staff.length > 0 && (
            <nav aria-label="Staff tools" className="p-2 border-t border-neutral-100 dark:border-slate-800">
              {staff.map((s) => <Item key={s.label} icon={s.icon} label={s.label} onClick={go(s.action)} />)}
            </nav>
          )}

          <div className="p-2 border-t border-neutral-100 dark:border-slate-800">
            <button
              type="button"
              onClick={go(logout)}
              className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-[13px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer transition-colors ${focusRing}`}
            >
              <span className="w-9 flex justify-center"><LogOut className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" /></span>
              Sign Out
            </button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
};

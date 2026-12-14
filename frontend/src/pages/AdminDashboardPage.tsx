import React, { useState, useEffect } from 'react';
import { 
  Sun,
  Moon,
  Plus, 
  RefreshCw, 
  Trash2, 
  Search, 
  Filter, 
  IndianRupee, 
  ShoppingBag, 
  Clock, 
  CheckCircle2, 
  Users, 
  CreditCard, 
  AlertTriangle,
  RotateCcw,
  Package,
  Layers,
  ArrowUpRight,
  ExternalLink,
  Edit2,
  X,
  Truck,
  Printer,
  FileText,
  ShieldCheck,
  Thermometer,
  Download,
  Eye,
  Check,
  ChevronRight,
  Zap,
  Box,
  Wallet,
  QrCode,
  Camera,
  Activity,
  Bike,
  Store,
  Headphones
} from 'lucide-react';
import type { AdminMetrics, Order, Cooler, Product, OrderPipelineStatus, User } from '../types';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { getOrderDeliveryPin } from '../utils/pinHelper';
import { ColdBoxScannerModal } from '../components/ColdBoxScannerModal';
import { CoolerHealthChecker } from '../components/CoolerHealthChecker';
import { RiderAnalyticsDashboard } from '../components/RiderAnalyticsDashboard';
import AdminDocumentsModal from '../components/AdminDocumentsModal';
import AdminPayoutsPanel from '../components/AdminPayoutsPanel';
import AdminSpecialDaysPanel from '../components/AdminSpecialDaysPanel';
import AdminFreshStartPanel from '../components/AdminFreshStartPanel';
import AdminBackupPanel from '../components/AdminBackupPanel';
import AdminTicketsPanel from '../components/AdminTicketsPanel';
import { SwipeConfirmModal } from '../components/SwipeConfirmModal';
import { PortalRoleLogo } from '../components/PortalRoleLogo';
import { SERVICE_CITIES, serviceCityFromName, orderCityOf, staffCityOf } from '../utils/serviceArea';
import { escapeHtml } from '../utils/invoiceHtml';

const DEG = '°C';

type AdminTab = 'overview' | 'orders' | 'products' | 'inventory' | 'payments' | 'coolers' | 'customers' | 'riders' | 'partners' | 'analytics' | 'tickets';

const NAV_GROUPS: { label: string; items: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] }[] = [
  { label: 'Fulfillment', items: [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'orders', label: 'Orders', icon: Package },
    { id: 'coolers', label: 'Cold Boxes', icon: Thermometer },
    { id: 'riders', label: 'Riders', icon: Bike },
    { id: 'tickets', label: 'Support Tickets', icon: Headphones },
  ] },
  { label: 'Catalog & Stock', items: [
    { id: 'products', label: 'Products', icon: ShoppingBag },
    { id: 'partners', label: 'Partner Butchers', icon: Store },
    { id: 'inventory', label: 'Inventory', icon: Layers },
  ] },
  { label: 'Money & Data', items: [
    { id: 'payments', label: 'Payments & Refunds', icon: CreditCard },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'analytics', label: 'Fleet Reports', icon: FileText },
  ] },
];

/** Current pipeline stage of an order, upper-cased (orderStatus is the source of truth). */
const stageOf = (o: Order): string => String(o.orderStatus || o.lifecycleStatus || o.status || 'PENDING').toUpperCase().replace(/\s+/g, '_');

type StageGroup = 'received' | 'cutting' | 'packed' | 'transit' | 'delivered' | 'cancelled';
const stageGroup = (stage: string): StageGroup => {
  if (stage === 'CANCELLED' || stage === 'REJECTED' || stage === 'DECLINED') return 'cancelled';
  if (stage === 'DELIVERED' || stage === 'COOLER_RETURNED' || stage === 'COMPLETED') return 'delivered';
  if (['RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'ARRIVED'].includes(stage)) return 'transit';
  if (stage === 'PACKED' || stage === 'READY_FOR_PICKUP') return 'packed';
  if (stage === 'PREPARING' || stage === 'QUALITY_CHECK' || stage === 'CUTTING') return 'cutting';
  return 'received';
};

const STAGE_LABEL: Record<string, string> = {
  PENDING: 'New', CONFIRMED: 'Confirmed', PREPARING: 'Cutting', QUALITY_CHECK: 'Quality check', PACKED: 'Packed',
  READY_FOR_PICKUP: 'Ready for pickup', RIDER_ASSIGNED: 'Rider assigned', PICKED_UP: 'Picked up',
  OUT_FOR_DELIVERY: 'On the way', ARRIVED: 'At doorstep', DELIVERED: 'Delivered', COOLER_RETURNED: 'Box returned', CANCELLED: 'Cancelled',
};

const STAGE_TONE: Record<StageGroup, string> = {
  received: 'text-[var(--ac-text-strong)] font-semibold',
  cutting: 'text-[var(--ac-amber-text)] font-semibold',
  packed: 'text-[var(--ac-text-strong)] font-semibold',
  transit: 'text-[var(--ac-green-text)] font-semibold',
  delivered: 'text-[var(--ac-green-text)] font-semibold',
  cancelled: 'text-[var(--ac-red-text)] font-semibold',
};

const COOLER_STATUS_LABEL: Record<string, string> = {
  available: 'At store, ready', assigned: 'Assigned to order', in_transit: 'On the way', with_customer: 'With customer',
  return_requested: 'Return requested', returned: 'Returned', sanitizing: 'Being cleaned', damaged: 'Damaged',
  maintenance: 'In maintenance', decommissioned: 'Retired',
};

export const AdminDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  // Admin password reset for a locked-out user: confirm -> temporary password shown once.
  const [pwResetTarget, setPwResetTarget] = useState<{ id: string; name: string } | null>(null);
  const [pwResetResult, setPwResetResult] = useState<string | null>(null);
  const [pwResetBusy, setPwResetBusy] = useState(false);
  const [pwResetError, setPwResetError] = useState<string | null>(null);
  const closePwReset = () => { setPwResetTarget(null); setPwResetResult(null); setPwResetError(null); };
  const confirmPwReset = async () => {
    if (!pwResetTarget) return;
    setPwResetBusy(true); setPwResetError(null);
    try {
      const r = await api.adminResetUserPassword(pwResetTarget.id);
      setPwResetResult(r.temporaryPassword);
    } catch (err: any) {
      setPwResetError(err.message || 'Could not reset the password');
    } finally {
      setPwResetBusy(false);
    }
  };
  // Admin hub theme (independent of the storefront theme), remembered on this device.
  const [adminTheme, setAdminTheme] = useState<'dark' | 'light'>(() => {
    try { return localStorage.getItem('brisketbox_admin_theme') === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (adminTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    return () => {
      // Restore storefront theme on leave
      try {
        const sf = localStorage.getItem('brisketbox_theme');
        if (sf === 'dark') root.classList.add('dark');
        else if (sf === 'light') root.classList.remove('dark');
      } catch {}
    };
  }, [adminTheme]);

  const toggleAdminTheme = () => setAdminTheme(t => {
    const next = t === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('brisketbox_admin_theme', next); } catch { /* storage unavailable */ }
    return next;
  });
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [coolers, setCoolers] = useState<Cooler[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<User[]>([]);
  const [adminRiders, setAdminRiders] = useState<User[]>([]);
  const [docsFor, setDocsFor] = useState<{ id: string; name: string } | null>(null);
  const [adminPartners, setAdminPartners] = useState<User[]>([]);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Search & Filter for Orders
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');

  // Search for Customers
  const [customerSearch, setCustomerSearch] = useState('');

  // Search for Inventory
  const [inventorySearch, setInventorySearch] = useState('');

  // Modals & Drawers State
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderToAssignCourier, setOrderToAssignCourier] = useState<Order | null>(null);
  const [selectedRiderId, setSelectedRiderId] = useState<string>('');
  const [courierName, setCourierName] = useState('Rajesh Kumar (Ather 450X EV)');
  const [assignedCoolerId, setAssignedCoolerId] = useState('');

  // Product Editing Modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // New Product Modal
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [newProduct, setNewProduct] = useState({
    name: '',
    category: 'Fish & Seafood',
    description: '',
    price: '',
    mrp: '',
    unit: '500g',
    netWeight: '450g',
    grossWeight: '600g',
    pieces: '4-6 Steaks',
    serves: 'Serves 3-4',
    chillingMethod: 'Chilled Cold Chain',
    catchDate: 'Daily Catch',
    origin: '',
    cutStyle: 'Curry Cut Steaks',
    stock: '30',
    image: '/images/products/prod_1.webp'
  });

  // Register New Cooler Modal
  const [showAddCoolerModal, setShowAddCoolerModal] = useState(false);
  const [newCooler, setNewCooler] = useState({
    id: `BOX-BLR-${Math.floor(100 + Math.random() * 900)}`,
    model: 'ThermalVault Ultra-3L EPP',
    assignedHub: 'Central Indiranagar Hub'
  });

  // Customer Order History Modal
  const [selectedCustomerForOrders, setSelectedCustomerForOrders] = useState<User | null>(null);

  // Cold Box QR Scanner & Telemetry Modal
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannedCoolerId, setScannedCoolerId] = useState<string | undefined>(undefined);
  const [coolerAnalytics, setCoolerAnalytics] = useState<any>(null);
  const [coolerSubView, setCoolerSubView] = useState<'health' | 'inventory'>('health');
  const [cashDeposits, setCashDeposits] = useState<any[]>([]);

  const loadAllData = async () => {
    try {
      setLoading(true);
      const [m, o, c, p, u, ca, ridersList, partnersList, depositsList] = await Promise.all([
        api.getAdminMetrics().catch(() => null),
        api.getOrders().catch(() => []),
        api.getCoolers().catch(() => []),
        api.getProducts().catch(() => []),
        api.getAdminUsers().catch(() => []),
        api.getCoolerAnalytics().catch(() => null),
        api.getAdminRiders().catch(() => []),
        api.getAdminPartners().catch(() => []),
        api.getAdminCashDeposits().catch(() => [])
      ]);
      if (m) setMetrics(m);
      setOrders(o || []);
      setCoolers(c || []);
      setProducts(p || []);
      // The directory is for customers; staff have their own tabs.
      setCustomers((u || []).filter((x: User) => !['admin', 'rider', 'partner'].includes(x.role)));
      if (ca) setCoolerAnalytics(ca);
      if (Array.isArray(ridersList)) setAdminRiders(ridersList);
      if (Array.isArray(partnersList)) setAdminPartners(partnersList);
      if (Array.isArray(depositsList)) setCashDeposits(depositsList);
    } catch (err) {
      console.error('Failed to load operations data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmCashDeposit = async (depId: string) => {
    try {
      const res = await api.confirmCashDeposit(depId);
      showNotification(`✓ Cash Deposit Confirmed: ₹${res.deposit?.amount || res.amount || ''} (Rider Cash Updated)`);
      setCashDeposits(prev => prev.map(d => d.id === depId ? { ...d, status: 'CONFIRMED', confirmedAt: new Date().toISOString() } : d));
      loadAllData();
    } catch (err: any) {
      alert(err.message || 'Failed to confirm cash deposit');
    }
  };

  const handleRiderApproval = async (riderId: string, status: string) => {
    try {
      await api.updateRiderApproval(riderId, status);
      showNotification(`Rider status set to: ${status.toUpperCase()}`);
      setAdminRiders(prev => prev.map(r => r.id === riderId ? { ...r, approvalStatus: status as any } : r));
    } catch (err: any) {
      alert(err.message || 'Failed to update rider approval');
    }
  };

  // A rider asked to change phone / vehicle / licence / UPI: nothing changes until approved here.
  const [profileRejectNote, setProfileRejectNote] = useState<Record<string, string>>({});
  const [profileDecisionBusy, setProfileDecisionBusy] = useState<string | null>(null);
  const handleProfileChangeDecision = async (rider: User, decision: 'approve' | 'reject') => {
    const pending = rider.pendingProfileChange;
    if (!pending) return;
    const note = (profileRejectNote[rider.id] || '').trim();
    if (decision === 'reject' && !note) { showNotification('Write a reason first, so the rider knows what to fix.'); return; }
    setProfileDecisionBusy(rider.id);
    try {
      const updated = await api.decideRiderProfileChange(rider.id, decision, pending.id, note);
      setAdminRiders(prev => prev.map(r => r.id === rider.id ? { ...r, ...updated } : r));
      setProfileRejectNote(prev => ({ ...prev, [rider.id]: '' }));
      showNotification(decision === 'approve' ? `${rider.name}'s new details are now active.` : `Change rejected. ${rider.name} will see your reason.`);
    } catch (err: any) {
      showNotification(err.message || 'Could not save the decision');
    } finally {
      setProfileDecisionBusy(null);
    }
  };

  // A shop or rider only gets orders from its own city.
  const handleStaffCity = async (userId: string, city: string) => {
    try {
      const updated = await api.setStaffCity(userId, city);
      setAdminRiders(prev => prev.map(r => r.id === userId ? { ...r, city: updated.city } : r));
      setAdminPartners(prev => prev.map(p => p.id === userId ? { ...p, city: updated.city } : p));
      showNotification(`City set to ${updated.city}. New orders from ${updated.city} only.`);
    } catch (err: any) {
      alert(err.message || 'Failed to change the city');
    }
  };

  const handlePartnerApproval = async (partnerId: string, status: string) => {
    try {
      await api.updatePartnerApproval(partnerId, status);
      showNotification(`Shop partner status set to: ${status.toUpperCase()}`);
      setAdminPartners(prev => prev.map(p => p.id === partnerId ? { ...p, approvalStatus: status as any } : p));
    } catch (err: any) {
      alert(err.message || 'Failed to update partner approval');
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  // Live refresh: orders, riders, shops and cash deposits every 15 s while the tab is visible, and
  // immediately when the admin comes back to the tab. Failed requests keep the current data on
  // screen (they never blank a list).
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  useEffect(() => {
    let stopped = false;
    const refreshLive = async () => {
      if (document.hidden) return;
      const [o, rl, pl, dl, m] = await Promise.allSettled([
        api.getOrders(), api.getAdminRiders(), api.getAdminPartners(), api.getAdminCashDeposits(), api.getAdminMetrics()
      ]);
      if (stopped) return;
      if (o.status === 'fulfilled' && Array.isArray(o.value)) setOrders(o.value);
      if (rl.status === 'fulfilled' && Array.isArray(rl.value)) setAdminRiders(rl.value);
      if (pl.status === 'fulfilled' && Array.isArray(pl.value)) setAdminPartners(pl.value);
      if (dl.status === 'fulfilled' && Array.isArray(dl.value)) setCashDeposits(dl.value);
      if (m.status === 'fulfilled' && m.value) setMetrics(m.value);
      if (o.status === 'fulfilled') setLastSyncedAt(new Date());
    };
    const interval = setInterval(refreshLive, 15000);
    const onVisible = () => { if (!document.hidden) refreshLive(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { stopped = true; clearInterval(interval); document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  const showNotification = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4500);
  };

  // Helper for formatting delivery address
  const formatAddress = (addr: any) => {
    if (!addr) return 'Address not specified';
    if (typeof addr === 'object') {
      const parts = [
        addr.fullName ? `Name: ${addr.fullName}` : null,
        addr.flatNo || addr.line1,
        addr.building,
        addr.street,
        addr.city,
        addr.pincode
      ].filter(Boolean);
      return parts.join(', ');
    }
    return String(addr);
  };

  // Order status update
  const handleOrderStatusUpdate = async (orderId: string, newStatus: string) => {
    try {
      await api.updateOrderStatus(orderId, newStatus);
      showNotification(`Order #${orderId} moved to "${newStatus}"`);
      // Update local state immediately
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, orderStatus: newStatus as OrderPipelineStatus, status: newStatus } : o));
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder(prev => prev ? { ...prev, orderStatus: newStatus as OrderPipelineStatus, status: newStatus } : null);
      }
    } catch (err: any) {
      alert(err.message || 'Status update failed');
    }
  };

  // Assign Courier & Cold-Box
  const handleAssignCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderToAssignCourier) return;
    try {
      const rider = adminRiders.find(r => r.id === selectedRiderId);
      const riderDisplay = rider ? `${rider.name} (${rider.vehicleType || 'EV Fleet'})` : courierName;

      if (selectedRiderId) {
        await api.assignOrderRiderPartner(orderToAssignCourier.id, { riderId: selectedRiderId });
      }
      await api.assignOrderCourier(orderToAssignCourier.id, riderDisplay, assignedCoolerId || orderToAssignCourier.coolerId);

      showNotification(`Order #${orderToAssignCourier.id} assigned to Fleet Executive "${rider ? rider.name : riderDisplay}"`);
      setOrders(prev => prev.map(o => o.id === orderToAssignCourier.id ? { 
        ...o, 
        riderId: selectedRiderId || o.riderId,
        riderFullName: rider ? rider.name : o.riderFullName,
        riderName: rider ? rider.name.split(' ')[0] : o.riderName,
        riderPhone: rider ? rider.phone : o.riderPhone,
        riderVehicle: rider?.vehicleType ? `${rider.vehicleType} (${rider.vehicleNumber || ''})` : o.riderVehicle,
        deliveryExecutive: riderDisplay, 
        coolerId: assignedCoolerId || o.coolerId
      } : o));
      setOrderToAssignCourier(null);
    } catch (err: any) {
      alert(err.message || 'Failed to assign rider');
    }
  };

  // Cooler UV Sanitization status toggle
  const handleSanitizeCooler = async (coolerId: string) => {
    try {
      await api.updateCoolerStatus(coolerId, 'available');
      showNotification(`ThermalVault #${coolerId} UV-sanitized & marked AVAILABLE for dispatch.`);
      setCoolers(prev => prev.map(c => c.id === coolerId ? { ...c, status: 'available' } : c));
    } catch (err: any) {
      alert(err.message || 'Failed to update cooler status');
    }
  };

  // Register New Cooler
  const handleRegisterCooler = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createCooler({
        id: newCooler.id,
        qrCode: `TV-${newCooler.id}`,
        model: newCooler.model,
        assignedHub: newCooler.assignedHub
      });
      showNotification(`Registered new cooler ${created.id} into fleet.`);
      setCoolers(prev => [created, ...prev]);
      setShowAddCoolerModal(false);
      setNewCooler({
        id: `BOX-BLR-${Math.floor(100 + Math.random() * 900)}`,
        model: 'ThermalVault Ultra-3L EPP',
        assignedHub: 'Central Indiranagar Hub'
      });
    } catch (err: any) {
      alert(err.message || 'Failed to register cooler');
    }
  };

  // Add Product to Catalog
  // Starter catalogue: chicken, mutton, fish and eggs with draft prices (skips any already added).
  const [starterBusy, setStarterBusy] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    badge: string;
    title: string;
    description: string;
    swipeLabel: string;
    cancelLabel?: string;
    tone?: 'danger' | 'primary';
    onConfirm: () => Promise<void>;
  } | null>(null);

  const handleAddStarterCatalog = () => {
    setConfirmDialog({
      badge: 'Starter Catalogue',
      title: 'Add 35 starter products?',
      description: 'Adds chicken, mutton, fish and egg products with draft prices. Existing products are kept and placeholder photos are updated.',
      swipeLabel: 'Slide right to add →',
      cancelLabel: 'Cancel',
      tone: 'primary',
      onConfirm: async () => {
        setStarterBusy(true);
        try {
          const result = await api.addStarterCatalog();
          const updated = new Map((result.updatedProducts || []).filter(Boolean).map(p => [p.id, p]));
          setProducts(prev => [...(result.products || []), ...prev.map(p => updated.get(p.id) || p)]);
          const parts = [];
          if (result.added) parts.push(`Added ${result.added} products`);
          if (result.photosUpdated) parts.push(`updated ${result.photosUpdated} photos`);
          showNotification(parts.length ? `${parts.join(' and ')}. Check prices and stock below.` : 'All starter products and photos are already up to date.');
        } catch (err: any) {
          showNotification(err.message || 'Could not add the starter catalogue');
          throw err;
        } finally {
          setStarterBusy(false);
        }
      },
    });
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createProduct({
        name: newProduct.name,
        category: newProduct.category,
        description: newProduct.description,
        price: parseInt(newProduct.price, 10),
        mrp: parseInt(newProduct.mrp || newProduct.price, 10),
        unit: newProduct.unit,
        netWeight: newProduct.netWeight,
        grossWeight: newProduct.grossWeight,
        pieces: newProduct.pieces,
        serves: newProduct.serves,
        chillingMethod: newProduct.chillingMethod,
        catchDate: newProduct.catchDate,
        origin: newProduct.origin,
        cutStyle: newProduct.cutStyle,
        stock: parseInt(newProduct.stock, 10),
        image: newProduct.image,
        vacuumSealed: true
      });
      setShowAddProductModal(false);
      showNotification(`Added "${newProduct.name}" to BrisketBox catalog.`);
      setProducts(prev => [created, ...prev]);
    } catch (err: any) {
      alert(err.message || 'Failed to add cut');
    }
  };

  // Save Edited Product
  const handleSaveProductEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    try {
      const updated = await api.updateProduct(editingProduct.id, {
        name: editingProduct.name,
        category: editingProduct.category,
        description: editingProduct.description,
        price: Number(editingProduct.price),
        mrp: Number(editingProduct.mrp || editingProduct.price),
        stock: Number(editingProduct.stock),
        unit: editingProduct.unit,
        netWeight: editingProduct.netWeight,
        grossWeight: editingProduct.grossWeight,
        cutStyle: editingProduct.cutStyle,
        image: editingProduct.image || editingProduct.imageUrl
      });
      showNotification(`Updated SKU "${editingProduct.name}" successfully.`);
      setProducts(prev => prev.map(p => p.id === editingProduct.id ? { ...p, ...updated } : p));
      setEditingProduct(null);
    } catch (err: any) {
      alert(err.message || 'Failed to update product');
    }
  };

  // Quick Stock Adjustment
  const handleAdjustStock = async (product: Product, delta: number) => {
    try {
      const newStock = Math.max(0, (product.stock || 0) + delta);
      await api.updateProduct(product.id, { stock: newStock });
      showNotification(`Stock for "${product.name}" updated to ${newStock} units`);
      setProducts(prev => prev.map(p => p.id === product.id ? { ...p, stock: newStock } : p));
    } catch (err: any) {
      alert(err.message || 'Stock adjustment failed');
    }
  };

  // Restock All Low StockSKUs to 30 units
  const handleBulkRestockLow = () => {
    const lowItems = products.filter(p => (p.stock || 0) < 10);
    if (lowItems.length === 0) {
      showNotification('All products currently have 10+ units in stock!');
      return;
    }
    setConfirmDialog({
      badge: 'Bulk Restock',
      title: `Restock ${lowItems.length} low-stock SKUs?`,
      description: 'Each low-stock item (under 10 units) will be updated to 30 units.',
      swipeLabel: 'Slide right to restock →',
      cancelLabel: 'Cancel',
      tone: 'primary',
      onConfirm: async () => {
        try {
          for (const item of lowItems) {
            await api.updateProduct(item.id, { stock: 30 });
          }
          showNotification(`Bulk restocked ${lowItems.length} SKUs to 30 units.`);
          setProducts(prev => prev.map(p => (p.stock || 0) < 10 ? { ...p, stock: 30 } : p));
        } catch (err: any) {
          showNotification('Bulk restock failed: ' + err.message);
          throw err;
        }
      },
    });
  };

  // Delete Product
  const handleDeleteProduct = (id: string, name: string) => {
    setConfirmDialog({
      badge: 'Delete Product',
      title: `Remove "${name}"?`,
      description: 'This permanently deletes the product from BrisketBox inventory.',
      swipeLabel: 'Slide right to delete →',
      cancelLabel: 'Keep Product',
      tone: 'danger',
      onConfirm: async () => {
        try {
          await api.deleteProduct(id);
          showNotification(`Removed "${name}" from catalog.`);
          setProducts(prev => prev.filter(p => p.id !== id));
        } catch (err: any) {
          showNotification(err.message || 'Failed to delete cut');
          throw err;
        }
      },
    });
  };

  // Print Tax Invoice & Packing Slip
  const handlePrintPackingSlip = (order: Order) => {
    const win = window.open('', '_blank');
    if (!win) {
      alert('Please allow popups to print packing slip');
      return;
    }
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>BrisketBox Tax Invoice & Cold-Chain Slip #${order.orderNumber || order.id}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 30px; color: #1e293b; max-width: 800px; margin: 0 auto; }
          .header { display: flex; justify-content: space-between; border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; }
          .brand { font-size: 24px; font-weight: 900; color: #d11243; }
          .badge { display: inline-block; padding: 4px 8px; background: #e0f2fe; color: #0369a1; border-radius: 4px; font-weight: bold; font-size: 11px; }
          .section { margin-top: 25px; }
          .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
          table { width: 100%; border-collapse: collapse; margin-top: 15px; }
          th { text-align: left; padding: 8px; border-bottom: 2px solid #cbd5e1; font-size: 12px; color: #64748b; }
          td { padding: 8px; border-bottom: 1px solid #f1f5f9; font-size: 12px; }
          .total-box { margin-top: 20px; text-align: right; font-size: 14px; }
          .total-box .grand { font-size: 18px; font-weight: 900; color: #d11243; margin-top: 5px; }
          .cert { background: #f0fdf4; border: 1px solid #bbf7d0; padding: 12px; border-radius: 8px; font-size: 11px; color: #166534; margin-top: 20px; }
          @media print { .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="brand">BrisketBox™ Operations</div>
            <p style="margin: 4px 0 0; font-size: 12px; color: #64748b;">Fresh Meat & Seafood Cold-Chain Fulfillment</p>
          </div>
          <div style="text-align: right;">
            <div class="badge">PACKING SLIP & TAX INVOICE</div>
            <div style="font-size: 16px; font-weight: bold; margin-top: 6px;">#${escapeHtml(order.orderNumber || order.id)}</div>
            <div style="font-size: 11px; color: #64748b;">${escapeHtml(new Date(order.createdAt).toLocaleString('en-IN'))}</div>
          </div>
        </div>

        <div class="grid section">
          <div>
            <strong style="font-size: 12px; text-transform: uppercase; color: #64748b;">Customer Delivery Details:</strong>
            <div style="font-size: 13px; font-weight: bold; margin-top: 4px;">${escapeHtml(order.customerName)}</div>
            <div style="font-size: 12px; color: #475569;">Phone: ${escapeHtml(order.customerPhone)}</div>
            <div style="font-size: 12px; color: #475569; margin-top: 4px;">Address: ${escapeHtml(formatAddress(order.deliveryAddress))}</div>
            ${order.deliveryNotes ? `<div style="font-size: 11px; color: #b45309; margin-top: 4px;">Note: "${escapeHtml(order.deliveryNotes)}"</div>` : ''}
          </div>
          <div>
            <strong style="font-size: 12px; text-transform: uppercase; color: #64748b;">Cold Chain Dispatch Asset:</strong>
            <div style="font-size: 13px; font-weight: bold; margin-top: 4px;">ThermalVault™ Tag: ${escapeHtml(order.coolerId)}</div>
            <div style="font-size: 12px; color: #475569;">Assigned Partner: ${escapeHtml(order.deliveryExecutive || 'Depot Dispatch Fleet')}</div>
            <div style="font-size: 12px; color: #16a34a; font-weight: bold;">Chamber Readout: ${order.liveTemp != null ? escapeHtml(order.liveTemp) + '°C' : 'Chilled'}</div>
            <div style="font-size: 11px; color: #16a34a; margin-top: 4px;">Packaging: Free Insulated Box</div>
          </div>
        </div>

        <div class="section">
          <table>
            <thead>
              <tr>
                <th>Item Description</th>
                <th>Cut Style</th>
                <th>Qty</th>
                <th>Rate</th>
                <th style="text-align: right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${order.items.map(it => `
                <tr>
                  <td><strong>${escapeHtml(it.name)}</strong></td>
                  <td>${escapeHtml(it.cutStyle || 'Standard Clean Cut')}</td>
                  <td>${escapeHtml(it.quantity)}</td>
                  <td>₹${escapeHtml(it.price)}</td>
                  <td style="text-align: right;">₹${escapeHtml(it.price * it.quantity)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="total-box">
          <div>Subtotal: <strong>₹${escapeHtml(order.subtotal || order.total)}</strong></div>
          <div>Packaging & Cold Box: <strong>Free</strong></div>
          <div>Delivery Fee: <strong>${order.shippingFee === 0 ? '₹0 (Free)' : `₹${escapeHtml(order.shippingFee || 0)}`}</strong></div>
          <div class="grand">Grand Total: ₹${escapeHtml(order.total)}</div>
          <div style="font-size: 11px; color: #16a34a; margin-top: 4px;">Payment: ${escapeHtml(order.paymentMethod || 'Razorpay Online')} • Verified (${escapeHtml(order.paymentStatus || 'PAID')})</div>
        </div>

        <div class="cert">
          <strong>Packaging Verified:</strong>
          This order was packed inside an insulated cold box with chilled gel bricks for fresh delivery.
        </div>

        <div class="no-print" style="margin-top: 30px; text-align: center;">
          <button onclick="window.print()" style="padding: 10px 24px; background: #d11243; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer;">
            Print Packing Slip
          </button>
        </div>
      </body>
      </html>
    `;
    win.document.write(html);
    win.document.close();
  };

  // Export Operations Data JSON
  const handleExportData = () => {
    const data = {
      exportedAt: new Date().toISOString(),
      ordersCount: orders.length,
      productsCount: products.length,
      customersCount: customers.length,
      coolersCount: coolers.length,
      orders,
      products,
      coolers
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `brisketbox_Operations_Export_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotification('Operations JSON report downloaded.');
  };

  // Metrics computation:
  // All figures below come straight from the loaded orders/customers. No placeholder fallbacks:
  // an empty store shows 0, never invented numbers.
  const isCancelled = (o: Order) => (o.orderStatus || o.status || '').toUpperCase() === 'CANCELLED';
  const paidOrders = orders.filter(o => o.paymentStatus === 'PAID' && !isCancelled(o));
  const totalRevenue = paidOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const totalOrdersCount = orders.length;
  const pendingOrdersCount = orders.filter(o => !['DELIVERED', 'CANCELLED'].includes((o.orderStatus || o.status || '').toUpperCase())).length;
  const completedOrdersCount = orders.filter(o => (o.orderStatus || o.status || '').toUpperCase() === 'DELIVERED').length;
  const successfulPaymentsCount = paidOrders.length;
  const totalCustomersCount = customers.length;
  const activeColdOrders = orders.filter(o => ['OUT_FOR_DELIVERY', 'ARRIVED', 'RIDER_ASSIGNED', 'PICKED_UP']
    .includes((o.orderStatus || o.status || '').toUpperCase()));
  const tempReadings = activeColdOrders.filter(o => typeof o.liveTemp === 'number');
  const tempBreaches = tempReadings.filter(o => (o.liveTemp as number) < 0 || (o.liveTemp as number) > 4);
  const activeColdBoxes = coolers.filter(c => c.status === 'with_customer' || c.status === 'assigned' || c.status === 'in_transit').length;

  // Filtered Orders
  const filteredOrders = orders.filter(o => {
    const matchesSearch = 
      (o.id && o.id.toLowerCase().includes(orderSearch.toLowerCase())) ||
      (o.orderNumber && o.orderNumber.toLowerCase().includes(orderSearch.toLowerCase())) ||
      (o.customerName && o.customerName.toLowerCase().includes(orderSearch.toLowerCase())) ||
      (o.customerPhone && o.customerPhone.includes(orderSearch));
    
    if (orderStatusFilter === 'ALL') return matchesSearch;
    const currentStatus = (o.orderStatus || o.status || '').toUpperCase().replace(/\s+/g, '_');
    return matchesSearch && currentStatus === orderStatusFilter;
  });

  // Filtered Customers
  const filteredCustomers = customers.filter(c => {
    const q = customerSearch.toLowerCase();
    return (
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.email && c.email.toLowerCase().includes(q)) ||
      (c.phone && c.phone.includes(q)) ||
      (c.city && c.city.toLowerCase().includes(q))
    );
  });

  // Filtered Inventory
  const filteredProducts = products.filter(p => {
    const q = inventorySearch.toLowerCase();
    return (
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.category && p.category.toLowerCase().includes(q)) ||
      (p.cutStyle && p.cutStyle.toLowerCase().includes(q))
    );
  });

  const lowStockProducts = products.filter(p => (p.stock || 0) < 10);
  const totalStockPacks = products.reduce((acc, p) => acc + (p.stock || 0), 0);

  // Live operational figures (no placeholders: every number below is computed from loaded data)
  const stageCounts = { received: 0, cutting: 0, packed: 0, transit: 0, delivered: 0, cancelled: 0 };
  orders.forEach(o => { stageCounts[stageGroup(stageOf(o))] += 1; });
  const activeQueue = orders
    .filter(o => ['received', 'cutting', 'packed', 'transit'].includes(stageGroup(stageOf(o))))
    .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const todayPaid = paidOrders.filter(o => o.createdAt && new Date(o.createdAt) >= startOfToday);
  const todaySales = todayPaid.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const todayPaidCount = todayPaid.length;
  const avgLiveTemp = tempReadings.length > 0
    ? tempReadings.reduce((s, o) => s + (o.liveTemp as number), 0) / tempReadings.length
    : null;
  const approvedShops = adminPartners.filter(p => p.approvalStatus === 'approved').length;
  const acceptingShops = adminPartners.filter(p => p.approvalStatus === 'approved' && p.acceptingOrders !== false).length;
  const onlineRiders = adminRiders.filter(r => r.approvalStatus === 'approved' && (r.isOnline === true || (r as any).online === true)).length;
  const pendingRiders = adminRiders.filter(r => r.approvalStatus === 'pending_approval').length;
  const pendingPartners = adminPartners.filter(p => p.approvalStatus === 'pending_approval').length;

  const navBadge = (id: AdminTab): { text: string; alert?: boolean } | null => {
    switch (id) {
      case 'orders': return activeQueue.length > 0 ? { text: String(activeQueue.length), alert: true } : null;
      case 'coolers': return { text: String(coolers.length) };
      case 'riders': return pendingRiders > 0 ? { text: `${pendingRiders} new`, alert: true } : { text: String(adminRiders.length) };
      case 'partners': return pendingPartners > 0 ? { text: `${pendingPartners} new`, alert: true } : { text: String(adminPartners.length) };
      case 'products': return { text: String(products.length) };
      case 'inventory': return lowStockProducts.length > 0 ? { text: `${lowStockProducts.length} low`, alert: true } : null;
      case 'customers': return { text: String(customers.length) };
      default: return null;
    }
  };

  // Next step an operator can take straight from the overview queue.
  const nextActionFor = (o: Order): { label: string; status?: string } | null => {
    const stage = stageOf(o);
    const hasRider = Boolean(o.riderId || o.assignedRider?.fullName || o.riderFullName);
    if (stage === 'PENDING' || stage === 'CONFIRMED') return { label: 'Start cutting', status: 'PREPARING' };
    if (stage === 'PREPARING' || stage === 'QUALITY_CHECK') return { label: 'Mark packed', status: 'PACKED' };
    if (stage === 'PACKED' && !hasRider) return { label: 'Assign rider' };
    return null;
  };

  return (
    <div className={`${adminTheme === 'dark' ? 'dark' : 'admin-light'} admin-carbon flex flex-col lg:flex-row min-h-screen w-full bg-[var(--ac-bg)] text-[var(--ac-text)] font-sans`}>
      {/* Left Sidebar Navigation */}
      <aside className="w-full lg:w-60 bg-[var(--ac-chrome)] border-b lg:border-b-0 lg:border-r border-[var(--ac-border)] flex flex-col shrink-0 sticky top-0 z-30 lg:static lg:min-h-screen">
        <div className="px-4 py-3 lg:p-4 border-b border-[var(--ac-border)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-[#d11243] rounded-lg flex items-center justify-center text-white shadow-xs shrink-0">
              <PortalRoleLogo role="admin" portal="admin" className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="font-bold text-sm text-[var(--ac-text-strong)] tracking-tight">BrisketBox</div>
              <div className="text-[11px] text-[var(--ac-muted)] font-medium">Operations</div>
            </div>
          </div>
          <button
            onClick={() => window.location.href = '/'}
            className="text-[11px] text-[var(--ac-muted)] hover:text-[var(--ac-text-strong)] px-2 py-1 rounded bg-[var(--ac-raised)] border border-[var(--ac-border)] whitespace-nowrap"
            title="Back to Storefront"
          >
            Storefront &rarr;
          </button>
        </div>

        {/* Phones & tablets: one swipeable row of tabs. Desktop: grouped vertical list. */}
        <nav className="lg:hidden flex gap-1.5 overflow-x-auto px-3 py-2 no-scrollbar" aria-label="Admin sections">
          {NAV_GROUPS.flatMap(g => g.items).map(item => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badge = navBadge(item.id);
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  active ? 'bg-[var(--ac-text-strong)] text-[var(--ac-bg)] border-[var(--ac-text-strong)] font-semibold' : 'bg-[var(--ac-surface)] text-[var(--ac-muted)] border-[var(--ac-border)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {badge && <span className={`text-[11px] font-semibold ${badge.alert ? 'text-[var(--ac-red-text)]' : ''}`}>{badge.text}</span>}
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:block p-3 space-y-4 flex-1">
          {NAV_GROUPS.map(group => (
            <div key={group.label}>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ac-faint)] px-2 mb-1.5">
                {group.label}
              </div>
              <nav className="space-y-0.5">
                {group.items.map(item => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  const badge = navBadge(item.id);
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs font-medium transition border ${
                        active
                          ? 'bg-[var(--ac-surface)] text-[var(--ac-text-strong)] font-semibold border-[var(--ac-border)]'
                          : 'text-[var(--ac-muted)] hover:bg-[var(--ac-surface)] hover:text-[var(--ac-text-strong)] border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Icon className="w-3.5 h-3.5" />
                        <span>{item.label}</span>
                      </div>
                      {badge && (
                        <span className={`px-1.5 py-0.5 rounded text-[11px] font-semibold ${badge.alert ? 'bg-[var(--ac-red-bg)] text-[var(--ac-red-text)]' : 'bg-[var(--ac-border)] text-[var(--ac-muted)]'}`}>
                          {badge.text}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
          ))}
        </div>
      </aside>

      {/* Main Command Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-[var(--ac-bg)] overflow-y-auto">
        {/* Top Operations Bar */}
        <header className="px-6 py-3 border-b border-[var(--ac-border)] bg-[var(--ac-chrome)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            <div className="bg-[var(--ac-surface)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] font-semibold px-2.5 py-1 rounded flex items-center gap-2">
              <span className={`w-1.5 h-1.5 rounded-full ${acceptingShops > 0 ? 'bg-emerald-500' : 'bg-[var(--ac-faint)]'}`} />
              <span>{acceptingShops} of {approvedShops} shop{approvedShops === 1 ? '' : 's'} accepting orders</span>
            </div>
            <div className="flex items-center gap-1.5 text-[var(--ac-muted)]">
              <Bike className="w-3.5 h-3.5" />
              <span><span className="font-semibold text-[var(--ac-text-strong)]">{onlineRiders}</span> rider{onlineRiders === 1 ? '' : 's'} online</span>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 text-[var(--ac-muted)] border-l border-[var(--ac-border)] pl-3">
              <Thermometer className="w-3.5 h-3.5" />
              <span className={tempBreaches.length > 0 ? 'font-semibold text-[var(--ac-red-text)]' : 'text-[var(--ac-text-strong)]'}>
                {tempReadings.length === 0 ? 'No live temperature readings' : tempBreaches.length > 0 ? `${tempBreaches.length} cold-chain alert${tempBreaches.length === 1 ? '' : 's'}` : 'Cold chain in range'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowAddProductModal(true)}
              className="px-2.5 py-1.5 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded text-xs font-semibold cursor-pointer flex items-center gap-1 whitespace-nowrap transition"
            >
              <Plus className="w-3 h-3" />
              <span>New Cut</span>
            </button>

            <button
              onClick={() => setShowAddCoolerModal(true)}
              className="px-2.5 py-1.5 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] rounded text-xs font-semibold cursor-pointer flex items-center gap-1 whitespace-nowrap transition"
            >
              <Box className="w-3 h-3" />
              <span>Register Box</span>
            </button>

            <button
              onClick={handleExportData}
              className="px-2.5 py-1.5 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] text-[var(--ac-muted)] hover:text-[var(--ac-text-strong)] rounded text-xs font-semibold cursor-pointer flex items-center gap-1 whitespace-nowrap transition"
              title="Download operational JSON"
            >
              <Download className="w-3 h-3" />
              <span>Export</span>
            </button>

            <button
              onClick={loadAllData}
              className="px-2.5 py-1.5 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] text-[var(--ac-muted)] hover:text-[var(--ac-text-strong)] rounded text-xs font-semibold cursor-pointer flex items-center gap-1 whitespace-nowrap transition"
              title={lastSyncedAt ? `Updates automatically every 15 s (last: ${lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })})` : 'Updates automatically every 15 s'}
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              onClick={toggleAdminTheme}
              className="px-2.5 py-1.5 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] text-[var(--ac-muted)] hover:text-[var(--ac-text-strong)] rounded text-xs font-semibold cursor-pointer flex items-center gap-1 whitespace-nowrap transition"
              title={adminTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              aria-label={adminTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {adminTheme === 'dark' ? <Sun className="w-3 h-3" /> : <Moon className="w-3 h-3" />}
              <span>{adminTheme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </header>

        {/* Content Area */}
        <div className="p-4 sm:p-6 space-y-6 max-w-7xl w-full mx-auto">
          {/* Action Notice */}
          {actionNotice && (
            <div className="p-3 bg-[var(--ac-green-bg)] border border-[var(--ac-green-border)] rounded text-xs text-[var(--ac-green-text)] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-semibold">{actionNotice}</span>
            </div>
          )}

          {/* Module Heading */}
          <div className="flex items-center justify-between border-b border-[var(--ac-border)] pb-3">
            <div>
              <h1 className="text-base sm:text-lg font-bold text-[var(--ac-text-strong)] tracking-tight capitalize">
                {activeTab === 'overview' ? 'Operations Overview' : (NAV_GROUPS.flatMap(g => g.items).find(i => i.id === activeTab)?.label || activeTab)}
              </h1>
              <p className="text-xs text-[var(--ac-muted)] mt-0.5">
                Logged in as <span className="text-[var(--ac-red-text)] font-semibold">{user?.name || 'Operations Admin'}</span> • Orders, riders, partner shops & stock
              </p>
            </div>
          </div>

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* 4 Neutral Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
                <div className="p-4 bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md space-y-1">
                  <div className="flex items-center justify-between text-[var(--ac-muted)]">
                    <span className="font-medium text-xs">Today's Sales</span>
                    <IndianRupee className="w-4 h-4 text-[var(--ac-faint)]" />
                  </div>
                  <div className="text-2xl font-bold text-[var(--ac-text-strong)] font-mono tracking-tight">
                    ₹{todaySales.toLocaleString('en-IN')}
                  </div>
                  <span className="text-[11px] text-[var(--ac-muted)] block">
                    {todayPaidCount} paid order{todayPaidCount === 1 ? '' : 's'} today • ₹{totalRevenue.toLocaleString('en-IN')} all time
                  </span>
                </div>

                <div className="p-4 bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md space-y-1">
                  <div className="flex items-center justify-between text-[var(--ac-muted)]">
                    <span className="font-medium text-xs">Orders In Prep</span>
                    <Clock className="w-4 h-4 text-[var(--ac-faint)]" />
                  </div>
                  <div className="text-2xl font-bold text-[var(--ac-text-strong)] font-mono tracking-tight">
                    {stageCounts.received + stageCounts.cutting + stageCounts.packed}
                  </div>
                  <span className="text-[11px] text-[var(--ac-muted)] block">
                    {stageCounts.received} new • {stageCounts.cutting} cutting • {stageCounts.packed} packed
                  </span>
                </div>

                <div className="p-4 bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md space-y-1">
                  <div className="flex items-center justify-between text-[var(--ac-muted)]">
                    <span className="font-medium text-xs">Cold Chain</span>
                    <Thermometer className="w-4 h-4 text-[var(--ac-faint)]" />
                  </div>
                  <div className={`font-bold tracking-tight ${avgLiveTemp === null ? 'text-base text-[var(--ac-muted)] py-1' : 'text-2xl font-mono'} ${tempBreaches.length > 0 ? 'text-[var(--ac-red-text)]' : tempReadings.length > 0 ? 'text-[var(--ac-text-strong)]' : ''}`}>
                    {avgLiveTemp === null ? 'No readings' : `${avgLiveTemp.toFixed(1)}${DEG}`}
                  </div>
                  <span className={`text-[11px] block ${tempBreaches.length > 0 ? 'text-[var(--ac-red-text)] font-medium' : 'text-[var(--ac-muted)]'}`}>
                    {tempReadings.length === 0
                      ? 'No deliveries reporting temperature'
                      : tempBreaches.length > 0
                        ? `${tempBreaches.length} of ${tempReadings.length} out of safe range`
                        : `Average of ${tempReadings.length} live deliver${tempReadings.length === 1 ? 'y' : 'ies'}, all in range`}
                  </span>
                </div>

                <div className="p-4 bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md space-y-1">
                  <div className="flex items-center justify-between text-[var(--ac-muted)]">
                    <span className="font-medium text-xs">Stock on Hand</span>
                    <Package className="w-4 h-4 text-[var(--ac-faint)]" />
                  </div>
                  <div className="text-2xl font-bold text-[var(--ac-text-strong)] font-mono tracking-tight">
                    {totalStockPacks} packs
                  </div>
                  <span className="text-[11px] text-[var(--ac-muted)] block">
                    {products.length} products{lowStockProducts.length > 0 ? ` • ${lowStockProducts.length} low on stock` : ''}
                  </span>
                </div>
              </div>

              {/* Fulfillment Pipeline */}
              <div className="bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md overflow-hidden">
                <div className="px-5 py-3 border-b border-[var(--ac-border)] flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--ac-text-strong)]">Fulfillment Pipeline</span>
                  <span className="text-[11px] text-[var(--ac-muted)]">{stageCounts.cancelled} cancelled (all time)</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--ac-border)]">
                  {([
                    ['received', '1. Received'],
                    ['cutting', '2. Cutting'],
                    ['packed', '3. Packed'],
                    ['transit', '4. On the way'],
                    ['delivered', '5. Delivered'],
                  ] as const).map(([key, label]) => {
                    const n = stageCounts[key];
                    const busy = n > 0 && key !== 'delivered';
                    return (
                      <div key={key} className={`p-4 flex flex-col gap-1 ${busy ? 'border-t-2 border-[#d11243]' : 'border-t-2 border-transparent'}`}>
                        <span className={`text-[11px] font-medium ${busy ? 'text-[var(--ac-red-text)]' : 'text-[var(--ac-muted)]'}`}>{label}</span>
                        <span className={`text-lg font-bold font-mono ${busy ? 'text-[var(--ac-red-text)]' : 'text-[var(--ac-text-strong)]'}`}>{n}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Double Column: Orders Queue + Cold Box Sensors */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Active Orders Queue */}
                <div className="lg:col-span-2 bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md overflow-hidden">
                  <div className="px-5 py-3 border-b border-[var(--ac-border)] flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--ac-text-strong)]">Active Orders <span className="text-[var(--ac-muted)] font-normal">({activeQueue.length})</span></span>
                    <button
                      onClick={() => setActiveTab('orders')}
                      className="text-xs text-[var(--ac-muted)] hover:text-[var(--ac-text-strong)] font-medium flex items-center gap-1"
                    >
                      <span>View all orders</span>
                      <span>&rarr;</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[var(--ac-raised)] text-[var(--ac-faint)] font-semibold uppercase tracking-wider text-[11px] border-b border-[var(--ac-border)]">
                        <tr>
                          <th className="px-4 py-2.5">Order</th>
                          <th className="px-4 py-2.5">Customer</th>
                          <th className="px-4 py-2.5">Items</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5 text-right">Next step</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--ac-border)] text-[var(--ac-text)]">
                        {activeQueue.length > 0 ? (
                          activeQueue.slice(0, 8).map(o => {
                            const stage = stageOf(o);
                            const next = nextActionFor(o);
                            const riderName = o.assignedRider?.fullName || o.riderFullName || o.riderName;
                            const itemCount = (o.items || []).length;
                            return (
                              <tr key={o.id} className="hover:bg-[var(--ac-raised)]/60 transition">
                                <td className="px-4 py-3 font-mono font-semibold text-[var(--ac-text-strong)] whitespace-nowrap">
                                  #{o.orderNumber || o.id}
                                </td>
                                <td className="px-4 py-3">
                                  <div className="font-medium text-[var(--ac-text-strong)]">{o.customerName || 'Customer'}</div>
                                  <div className="text-[11px] text-[var(--ac-muted)] max-w-[180px] truncate">{formatAddress(o.deliveryAddress) || 'No address'}</div>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="font-medium">
                                    {o.items?.[0]?.name || 'Items'}{itemCount > 1 ? ` +${itemCount - 1} more` : ''}
                                  </div>
                                  <div className="text-[11px] text-[var(--ac-muted)]">
                                    {o.deliveryType === 'express' ? 'Express • ' : ''}₹{Number(o.total || o.totalAmount || 0).toLocaleString('en-IN')}
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <span className={`font-mono text-xs whitespace-nowrap ${STAGE_TONE[stageGroup(stage)]}`}>
                                    {STAGE_LABEL[stage] || stage}
                                  </span>
                                  <div className="text-[11px] text-[var(--ac-muted)] mt-1 whitespace-nowrap">{riderName ? `Rider: ${riderName}` : 'No rider yet'}</div>
                                </td>
                                <td className="px-4 py-3 text-right">
                                  {next ? (
                                    <button
                                      onClick={() => next.status ? handleOrderStatusUpdate(o.id, next.status) : setOrderToAssignCourier(o)}
                                      className="px-2.5 py-1.5 rounded bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border-strong)] text-[var(--ac-text-strong)] text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                                    >
                                      {next.label} &rarr;
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-[var(--ac-faint)]">&mdash;</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan={5} className="px-4 py-10 text-center text-xs text-[var(--ac-muted)]">
                              <div className="font-semibold text-[var(--ac-text)]">No active orders right now</div>
                              <div className="mt-1">New orders appear here as soon as customers place them.</div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Cold Box Sensors */}
                <div className="bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="px-5 py-3 border-b border-[var(--ac-border)] flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--ac-text-strong)]">Cold Boxes</span>
                      <span className="text-[11px] text-[var(--ac-muted)]">{activeColdBoxes} out with customers</span>
                    </div>

                    {coolers.length === 0 ? (
                      <div className="px-5 py-8 text-center text-xs text-[var(--ac-muted)] space-y-1">
                        <div className="font-semibold text-[var(--ac-text)]">No cold boxes registered yet</div>
                        <div>Use "Register Box" to add your first insulated box.</div>
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--ac-border)] text-xs">
                        {coolers.slice(0, 4).map(c => {
                          const linked = c.currentOrderId ? orders.find(o => o.id === c.currentOrderId) : undefined;
                          const temp = typeof linked?.liveTemp === 'number' ? linked.liveTemp : null;
                          const inRange = temp !== null && temp >= 0 && temp <= 4;
                          return (
                            <div key={c.id} className="px-5 py-3 flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <div className="font-mono font-semibold text-[var(--ac-text-strong)] truncate">{c.id}</div>
                                <div className="text-[11px] text-[var(--ac-muted)] truncate">
                                  {COOLER_STATUS_LABEL[c.status] || c.status}
                                  {linked ? ` • ${linked.orderNumber || linked.id}` : ''}
                                </div>
                              </div>
                              <div className={`font-mono font-bold text-sm shrink-0 ${temp === null ? 'text-[var(--ac-muted)]' : inRange ? 'text-[var(--ac-green-text)]' : 'text-[var(--ac-red-text)]'}`}>
                                {temp === null ? 'No reading' : `${temp.toFixed(1)}${DEG}`}
                              </div>
                            </div>
                          );
                        })}
                        {coolers.length > 4 && (
                          <button onClick={() => setActiveTab('coolers')} className="w-full px-5 py-2.5 text-left text-[11px] text-[var(--ac-muted)] hover:text-[var(--ac-text-strong)]">
                            +{coolers.length - 4} more boxes &rarr;
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="p-4 border-t border-[var(--ac-border)]">
                    <button
                      onClick={() => setScannerOpen(true)}
                      className="w-full py-2 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border-strong)] text-[var(--ac-text-strong)] text-xs font-semibold rounded transition cursor-pointer"
                    >
                      Scan Cold Box QR
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

      {/* ======================================================== */}
      {/* TAB 2: ORDER MANAGEMENT & PIPELINE */}
      {/* ======================================================== */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <AdminSpecialDaysPanel />
          {/* Controls: Search and Status Filter */}
          <div className="bg-[var(--ac-surface)] p-4 rounded-md border border-[var(--ac-border)] shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search by order ID, customer name, mobile..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[var(--ac-muted)] font-semibold shrink-0">Pipeline Filter:</span>
              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] font-bold focus:outline-none"
              >
                <option value="ALL">All Statuses ({orders.length})</option>
                <option value="CONFIRMED">CONFIRMED</option>
                <option value="PREPARING">PREPARING</option>
                <option value="QUALITY_CHECK">QUALITY_CHECK</option>
                <option value="PACKED">PACKED</option>
                <option value="OUT_FOR_DELIVERY">OUT_FOR_DELIVERY</option>
                <option value="DELIVERED">DELIVERED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
            </div>
          </div>

          {/* Orders List */}
          <div className="space-y-3">
            {filteredOrders.length === 0 ? (
              <div className="p-12 text-center bg-[var(--ac-surface)] rounded-md border border-[var(--ac-border)] text-xs text-gray-500">
                No orders match your filter criteria.
              </div>
            ) : (
              filteredOrders.map((order) => {
                const currentStatus = order.orderStatus || order.status || 'PENDING';
                const isPaid = order.paymentStatus === 'PAID';
                return (
                  <div 
                    key={order.id} 
                    className="p-5 bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md space-y-4 text-xs shadow-2xs hover:border-[var(--ac-border-strong)] transition"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[var(--ac-border)]">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-black text-sm text-[var(--ac-text-strong)]">
                            #{order.orderNumber || order.id}
                          </span>
                          <span className="font-semibold text-[var(--ac-text)]">
                            {order.customerName}{order.customerPhone ? ` (${order.customerPhone})` : ''}
                          </span>
                          <span className={`font-bold font-mono text-xs tracking-wide uppercase ${
                            currentStatus === 'DELIVERED'
                              ? 'text-[var(--ac-green-text)]'
                              : currentStatus === 'CANCELLED'
                              ? 'text-[var(--ac-red-text)]'
                              : 'text-[var(--ac-amber-text)]'
                          }`}>
                            {currentStatus}
                          </span>
                          <span className="text-[var(--ac-border-strong)]">•</span>
                          <span className={`font-bold font-mono text-xs tracking-wide uppercase ${
                            isPaid 
                              ? 'text-[var(--ac-green-text)]' 
                              : 'text-[var(--ac-amber-text)]'
                          }`}>
                            {isPaid ? 'PAID' : 'PAYMENT PENDING'}
                          </span>
                        </div>
                        <div className="text-[var(--ac-muted)] mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                          {order.coolerId && (
                            <>
                              <span>Box ID: <strong className="text-[var(--ac-text-strong)] font-mono">{order.coolerId}</strong></span>
                              <span>•</span>
                            </>
                          )}
                          <span>PIN: <strong className="text-[var(--ac-text-strong)] font-mono">{getOrderDeliveryPin(order)}</strong></span>
                          <span>•</span>
                          <span>Total: <strong className="text-[#d11243] font-bold">₹{order.total}</strong></span>
                          <span>•</span>
                          <span>Executive: <strong className="text-[var(--ac-text)]">{order.deliveryExecutive || 'Unassigned'}</strong></span>
                          <span>•</span>
                          <span>Time: {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>

                      {/* Action Buttons & Pipeline Dropdown */}
                      <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
                        <button
                          onClick={() => setSelectedOrder(order)}
                          className="px-2.5 py-1.5 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] text-[var(--ac-text)] rounded-xl font-bold text-xs flex items-center gap-1 cursor-pointer"
                          title="Inspect complete order details"
                        >
                          <Eye className="w-3.5 h-3.5 text-gray-500" />
                          <span>Inspect</span>
                        </button>

                        <button
                          onClick={() => setOrderToAssignCourier(order)}
                          className="px-2.5 py-1.5 bg-[var(--ac-raised)] dark:bg-[var(--ac-raised)] hover:bg-[var(--ac-raised)] text-[var(--ac-text)] dark:text-[var(--ac-text)] border border-[var(--ac-border-strong)] dark:border-[var(--ac-border-strong)] rounded-xl font-bold text-xs flex items-center gap-1 cursor-pointer"
                          title="Assign delivery partner & cold box"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>Dispatch</span>
                        </button>

                        <button
                          onClick={() => handlePrintPackingSlip(order)}
                          className="px-2.5 py-1.5 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] text-[var(--ac-text)] rounded-xl font-bold text-xs flex items-center gap-1 cursor-pointer"
                          title="Print packing slip & tax invoice"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Slip</span>
                        </button>

                        <select
                          value={currentStatus}
                          onChange={(e) => handleOrderStatusUpdate(order.id, e.target.value)}
                          className="bg-[var(--ac-raised)] border border-[var(--ac-border)] rounded-xl px-2.5 py-1.5 text-[var(--ac-text-strong)] font-bold text-xs focus:outline-none focus:border-[#d11243] cursor-pointer"
                        >
                          <option value="CONFIRMED">1. CONFIRMED</option>
                          <option value="PREPARING">2. PREPARING</option>
                          <option value="QUALITY_CHECK">3. QUALITY_CHECK</option>
                          <option value="PACKED">4. PACKED</option>
                          <option value="OUT_FOR_DELIVERY">5. OUT_FOR_DELIVERY</option>
                          <option value="DELIVERED">6. DELIVERED</option>
                          <option value="CANCELLED">7. CANCELLED</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="bg-[var(--ac-raised)] p-3 rounded-md border border-[var(--ac-border)]">
                        <span className="text-[var(--ac-muted)] font-semibold block mb-1 text-[11px] uppercase tracking-wide">Cuts to Pack:</span>
                        <div className="space-y-1">
                          {order.items.map((it, idx) => (
                            <div key={idx} className="flex justify-between text-[var(--ac-text-strong)] text-[11px]">
                              <span>{it.quantity}x {it.name} {it.cutStyle ? `(${it.cutStyle})` : ''}</span>
                              <span className="text-[var(--ac-green-text)] font-mono font-bold">₹{it.price * it.quantity}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="bg-[var(--ac-raised)] p-3 rounded-md border border-[var(--ac-border)]">
                        <span className="text-[var(--ac-muted)] font-semibold block mb-1 text-[11px] uppercase tracking-wide">Delivery Address:</span>
                        <p className="text-[var(--ac-text-strong)] text-[11px] leading-relaxed">
                          {formatAddress(order.deliveryAddress)}
                        </p>
                        {order.deliveryNotes && (
                          <p className="text-[var(--ac-amber-text)] text-[11px] mt-1 italic">
                            Customer Note: "{order.deliveryNotes}"
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: PRODUCT CATALOG MANAGEMENT */}
      {/* ======================================================== */}
      {activeTab === 'products' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <h3 className="font-bold text-xs uppercase tracking-wider text-gray-500">
              BrisketBox Catalog Management ({products.length} Products)
            </h3>
            <div className="flex flex-wrap gap-2">
            <button
              onClick={handleAddStarterCatalog}
              disabled={starterBusy}
              className="px-3 py-1.5 bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] rounded-lg font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              {starterBusy ? 'Working…' : 'Add starter catalogue / photos'}
            </button>
            <button
              onClick={() => setShowAddProductModal(true)}
              className="px-3 py-1.5 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-lg font-bold text-xs flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Fresh Cut</span>
            </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {products.map((p) => (
              <div 
                key={p.id} 
                className="p-4 bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md flex flex-col justify-between text-xs space-y-3 shadow-2xs hover:border-[var(--ac-border-strong)] transition"
              >
                <div className="space-y-2">
                  <div className="h-32 bg-[var(--ac-raised)] border border-[var(--ac-border)] rounded-xl overflow-hidden relative">
                    <img 
                      src={p.image || p.imageUrl} 
                      alt={p.name} 
                      className="w-full h-full object-cover" 
                      loading="lazy"
                    />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-white font-bold text-[11px]">
                      {p.category}
                    </span>
                    {(p.stock || 0) < 10 && (
                      <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/80 text-rose-400 font-semibold text-[11px]">
                        Low Stock: {p.stock}
                      </span>
                    )}
                  </div>
                  
                  <h4 className="font-extrabold text-[var(--ac-text-strong)] text-xs line-clamp-1">{p.name}</h4>
                  <p className="text-[var(--ac-muted)] text-[11px] line-clamp-2">{p.description}</p>
                  
                  <div className="text-[11px] text-gray-400 flex items-center gap-2">
                    <span>Cut: {p.cutStyle || 'Curry Cut'}</span>
                    <span>•</span>
                    <span>Net: {p.netWeight || p.unit}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--ac-border)] flex justify-between items-center">
                  <div>
                    <span className="font-black text-[var(--ac-text-strong)] text-sm">₹{p.price}</span>
                    <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-extrabold ml-1">Daily Harbor Rate</span>
                    {p.mrp && p.mrp > p.price && (
                      <span className="text-[11px] text-gray-400 line-through ml-1.5">₹{p.mrp}</span>
                    )}
                    <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-extrabold block">800g: ₹{Math.round(p.price * 1.52)} • 1kg: ₹{Math.round(p.price * 1.85)}</span>
                    <span className="text-[11px] text-gray-400 block">{p.unit} • Stock: <strong>{p.stock}</strong></span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setEditingProduct(p)}
                      className="p-1.5 text-[var(--ac-muted)] hover:text-[var(--ac-text)] dark:hover:text-[var(--ac-text)] rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Edit cut details"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleAdjustStock(p, 5)}
                      className="px-2 py-1 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] text-[var(--ac-text)] rounded font-bold text-[11px] cursor-pointer"
                      title="Add 5 units stock"
                    >
                      +5
                    </button>
                    <button
                      onClick={() => handleDeleteProduct(p.id, p.name)}
                      className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                      title="Delete cut"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 4: INVENTORY MANAGEMENT & ALERTS */}
      {/* ======================================================== */}
      {activeTab === 'inventory' && (
        <div className="space-y-5">
          {/* Low Stock Alert Box */}
          {lowStockProducts.length > 0 && (
            <div className="p-4 bg-[var(--ac-surface)] border border-[var(--ac-amber-border)] rounded-md space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[var(--ac-amber-text)] font-semibold text-xs">
                  <AlertTriangle className="w-4 h-4 text-[var(--ac-amber-text)]" />
                  <span>Low Stock Critical Alerts ({lowStockProducts.length} Items under 10 units)</span>
                </div>
                <button
                  onClick={handleBulkRestockLow}
                  className="px-3 py-1.5 bg-transparent hover:bg-amber-500/10 text-[var(--ac-amber-text)] border border-[var(--ac-amber-border)] rounded font-semibold text-xs cursor-pointer transition flex items-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Restock All Low SKUs to 30 Units</span>
                </button>
              </div>
              <p className="text-xs text-[var(--ac-muted)]">
                The following products require depot restocking to prevent customer checkout stockouts:
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {lowStockProducts.map(p => (
                  <span key={p.id} className="px-2.5 py-1 bg-[var(--ac-surface)] rounded-lg border border-amber-200 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-bold text-[11px] flex items-center gap-1.5">
                    <span>{p.name}</span>
                    <strong className="text-red-600">({p.stock} left)</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Master Inventory Ledger Table */}
          <div className="bg-[var(--ac-surface)] rounded-md border border-[var(--ac-border)] overflow-hidden shadow-2xs text-xs">
            <div className="p-4 border-b border-[var(--ac-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="font-extrabold text-[var(--ac-text-strong)]">Depot Inventory & Stock Levels</span>
                <span className="text-[11px] font-normal text-gray-500 block">Live unit counts & instant stock adjustment</span>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={inventorySearch}
                  onChange={(e) => setInventorySearch(e.target.value)}
                  placeholder="Filter inventory cuts..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[var(--ac-raised)] border border-[var(--ac-border)] text-xs text-[var(--ac-text-strong)] focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-[var(--ac-raised)] text-[var(--ac-muted)] border-b border-[var(--ac-border)] text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Product Name</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Unit Price</th>
                    <th className="py-3 px-4">Current Stock</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Quick Stock Adjustment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ac-border)] text-[var(--ac-text)]">
                  {filteredProducts.map((p) => {
                    const st = p.stock || 0;
                    return (
                      <tr key={p.id} className="hover:bg-[var(--ac-raised)]/60 transition">
                        <td className="py-3 px-4 font-bold text-[var(--ac-text-strong)]">
                          <div className="flex items-center gap-2">
                            <span>{p.name}</span>
                            <span className="text-[11px] text-[var(--ac-muted)] font-normal">({p.cutStyle || p.unit})</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[var(--ac-text)]">{p.category}</td>
                        <td className="py-3 px-4 font-mono font-bold text-[var(--ac-text-strong)]">₹{p.price}</td>
                        <td className="py-3 px-4 font-mono font-black text-sm">
                          <span className={st === 0 ? 'text-[var(--ac-red-text)]' : st < 10 ? 'text-[var(--ac-amber-text)]' : 'text-[var(--ac-text-strong)]'}>
                            {st}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`font-bold font-mono text-xs uppercase ${
                            st === 0 
                              ? 'text-[var(--ac-red-text)]' 
                              : st < 10 
                              ? 'text-[var(--ac-amber-text)]' 
                              : 'text-[var(--ac-green-text)]'
                          }`}>
                            {st === 0 ? 'Out of Stock' : st < 10 ? 'Low Stock' : 'In Stock'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => handleAdjustStock(p, -5)}
                              className="px-2 py-1 rounded bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] font-bold text-[11px] cursor-pointer"
                              title="Decrease 5"
                            >
                              -5
                            </button>
                            <button
                              onClick={() => handleAdjustStock(p, 10)}
                              className="px-2 py-1 rounded bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] font-bold text-[11px] cursor-pointer"
                              title="Add 10"
                            >
                              +10
                            </button>
                            <button
                              onClick={() => handleAdjustStock(p, 50)}
                              className="px-2.5 py-1 rounded bg-[#d11243] hover:bg-[#b80f3b] text-white font-bold text-[11px] cursor-pointer shadow-2xs"
                              title="Bulk Add 50 units"
                            >
                              +50 Bulk
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 5: PAYMENT & REFUND MANAGEMENT */}
      {/* ======================================================== */}
      {activeTab === 'payments' && (
        <div className="space-y-5">
          <div className="p-4 bg-[var(--ac-raised)] dark:bg-[var(--ac-raised)] border border-[var(--ac-border-strong)] dark:border-[var(--ac-border-strong)] rounded-md flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div>
              <h4 className="font-bold text-[var(--ac-text)] dark:text-[var(--ac-text)]">
                Razorpay Online Payment & Billing Ledger
              </h4>
              <p className="text-[11px] text-[var(--ac-text)] dark:text-[var(--ac-text)] mt-0.5">
                All customer orders processed via Razorpay gateway and Cash on Delivery.
              </p>
            </div>
            <button
              onClick={handleExportData}
              className="px-3 py-1.5 bg-[var(--ac-surface)] hover:bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] rounded-md font-semibold text-xs flex items-center gap-1.5 self-start md:self-center cursor-pointer transition shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Payments Report</span>
            </button>
          </div>

          <div className="bg-[var(--ac-surface)] rounded-md border border-[var(--ac-border)] overflow-hidden shadow-2xs text-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-[var(--ac-raised)] text-[var(--ac-muted)] border-b border-[var(--ac-border)] text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Order Ref</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Payment Method</th>
                    <th className="py-3 px-4">Razorpay Payment ID</th>
                    <th className="py-3 px-4">Payment Status</th>
                    <th className="py-3 px-4 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ac-border)] text-[var(--ac-text)]">
                  {orders.map((ord) => {
                    const isPaid = ord.paymentStatus === 'PAID';
                    return (
                      <tr key={ord.id} className="hover:bg-[var(--ac-raised)]/60 transition">
                        <td className="py-3 px-4 font-mono font-bold text-[var(--ac-text-strong)]">
                          #{ord.orderNumber || ord.id}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[var(--ac-text-strong)]">{ord.customerName}</div>
                          <div className="text-[var(--ac-muted)] text-[11px]">{ord.customerPhone}</div>
                        </td>
                        <td className="py-3 px-4 font-mono font-black text-[var(--ac-text-strong)]">
                          ₹{ord.total}
                        </td>
                        <td className="py-3 px-4 text-[var(--ac-text)]">{ord.paymentMethod || 'Not recorded'}</td>
                        <td className="py-3 px-4 font-mono text-[11px] text-[var(--ac-muted)]">
                          {ord.razorpayPaymentId || '—'}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`font-bold font-mono text-xs uppercase ${
                            isPaid 
                              ? 'text-[var(--ac-green-text)]' 
                              : 'text-[var(--ac-amber-text)]'
                          }`}>
                            {ord.paymentStatus || 'PENDING'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => handlePrintPackingSlip(ord)}
                            className="px-2.5 py-1 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] text-[var(--ac-text)] rounded-lg font-bold text-[11px] cursor-pointer"
                          >
                            Slip
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section: Rider Cash on Delivery & Hub Deposits */}
          <div className="bg-[var(--ac-surface)] rounded-md border border-[var(--ac-border)] overflow-hidden shadow-2xs text-xs space-y-3 p-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold text-[var(--ac-text-strong)] text-sm">
                  Rider COD Cash-in-Hand & Hub Deposits ({cashDeposits.filter(d => d.status === 'PENDING').length} Pending)
                </h4>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Confirm physical cash handovers from delivery riders at the depot. Rider cash-in-hand updates only upon confirmation.
                </p>
              </div>
            </div>

            {cashDeposits.length === 0 ? (
              <div className="p-6 text-center text-gray-400 bg-[var(--ac-raised)]/60 rounded-xl">
                No cash deposits requested yet. Riders submit cash handover requests from the rider portal.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-[var(--ac-raised)] text-gray-500 text-[11px] border-b border-[var(--ac-border)]">
                    <tr>
                      <th className="py-2.5 px-3">Deposit Ref</th>
                      <th className="py-2.5 px-3">Rider</th>
                      <th className="py-2.5 px-3">Amount</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Submitted At</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ac-border)] text-[var(--ac-text)]">
                    {cashDeposits.map((dep) => (
                      <tr key={dep.id} className="hover:bg-[var(--ac-raised)]/60 transition">
                        <td className="py-2.5 px-3 font-mono font-bold text-[var(--ac-text-strong)]">{dep.id}</td>
                        <td className="py-2.5 px-3">
                          <span className="font-semibold text-[var(--ac-text-strong)]">{dep.riderName || 'Rider'}</span>
                          <span className="text-[var(--ac-muted)] text-[11px] ml-1">({dep.riderPhone || dep.riderId})</span>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-black text-[var(--ac-text-strong)]">
                          ₹{dep.amount}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`font-bold font-mono text-xs uppercase ${
                            dep.status === 'CONFIRMED'
                              ? 'text-[var(--ac-green-text)]'
                              : 'text-[var(--ac-amber-text)]'
                          }`}>
                            {dep.status || 'PENDING'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[var(--ac-muted)] text-[11px]">
                          {dep.createdAt ? new Date(dep.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today'}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {dep.status === 'PENDING' ? (
                            <button
                              onClick={() => handleConfirmCashDeposit(dep.id)}
                              className="px-3 py-1 bg-transparent hover:bg-emerald-500/10 text-[var(--ac-green-text)] border border-[var(--ac-green-border)] rounded font-bold text-xs cursor-pointer transition"
                            >
                              Confirm Cash Received
                            </button>
                          ) : (
                            <span className="text-[var(--ac-green-text)] font-semibold text-xs">✓ Confirmed</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 6: COOLERS & RETURNS FLEET */}
      {/* ======================================================== */}
      {activeTab === 'coolers' && (() => {
        const cm = coolerAnalytics?.metrics || coolerAnalytics || {};
        return (
        <div className="space-y-4">
          {/* Sub-view switcher: cold box health check vs fleet inventory */}
          <div className="flex items-center justify-between flex-wrap gap-2 pb-1 border-b border-[var(--ac-border)]">
            <div className="flex items-center gap-1.5 bg-[var(--ac-raised)] border border-[var(--ac-border)]/80 p-1 rounded-xl">
              <button
                onClick={() => setCoolerSubView('health')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  coolerSubView === 'health'
                    ? 'bg-white dark:bg-slate-700 text-[var(--ac-text-strong)] shadow-2xs'
                    : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-[var(--ac-text-strong)]'
                }`}
              >
                <Thermometer className="w-3.5 h-3.5 text-[var(--ac-text)] dark:text-[var(--ac-text)]" />
                <span>Cold box health check</span>
                <span className="px-1.5 py-0.2 rounded text-[11px] bg-[var(--ac-raised)] dark:bg-[var(--ac-raised)] text-[var(--ac-text)] dark:text-[var(--ac-text)] font-extrabold">Live</span>
              </button>

              <button
                onClick={() => setCoolerSubView('inventory')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  coolerSubView === 'inventory'
                    ? 'bg-white dark:bg-slate-700 text-[var(--ac-text-strong)] shadow-2xs'
                    : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-[var(--ac-text-strong)]'
                }`}
              >
                <Package className="w-3.5 h-3.5 text-[var(--ac-text)] dark:text-[var(--ac-text)]" />
                <span>Fleet Inventory & Returns</span>
                <span className="px-1.5 py-0.2 rounded text-[11px] bg-gray-200 dark:bg-slate-700 font-mono text-[var(--ac-text)]">{coolers.length}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setScannedCoolerId(undefined);
                  setScannerOpen(true);
                }}
                className="px-3 py-1.5 bg-[var(--ac-surface)] hover:bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] rounded-md font-semibold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Camera QR Scanner</span>
              </button>
              <button
                onClick={() => setShowAddCoolerModal(true)}
                className="px-3 py-1.5 bg-[var(--ac-surface)] hover:bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] rounded-md font-semibold text-xs flex items-center gap-1 cursor-pointer shadow-xs transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Register Cooler</span>
              </button>
            </div>
          </div>

          {coolerSubView === 'health' && (
            <CoolerHealthChecker 
              initialQr={scannedCoolerId || ''}
              boxes={coolers}
              onOpenScanner={() => {
                setScannedCoolerId(undefined);
                setScannerOpen(true);
              }}
            />
          )}

          {coolerSubView === 'inventory' && (
            <>
              {/* Ashik's Data Analytics Suite: 5 Cold-Chain & Box Performance KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="p-3.5 bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-xl shadow-2xs">
              <div className="flex items-center justify-between text-[var(--ac-muted)]">
                <span className="text-[11px] font-bold uppercase tracking-wider">Cold-Chain Compliance</span>
                <Thermometer className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                {cm.coldChainComplianceRate || cm.thermalCompliance?.compliancePercentage || 'N/A'}
              </div>
              <span className="text-[11px] text-gray-400 dark:text-gray-500 block mt-0.5">
                Cold-chain active chilled trips
              </span>
            </div>

            <div className="p-3.5 bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-xl shadow-2xs">
              <div className="flex items-center justify-between text-[var(--ac-muted)]">
                <span className="text-[11px] font-bold uppercase tracking-wider">Avg Return TAT</span>
                <Clock className="w-4 h-4 text-[var(--ac-text)]" />
              </div>
              <div className="text-xl font-black text-[var(--ac-text)] dark:text-[var(--ac-text)] mt-1">
                {cm.avgTatDays || cm.returnTAT?.averageTATText || (cm.avgTatHours ? `${cm.avgTatHours} hrs` : 'N/A')}
              </div>
              <span className="text-[11px] text-gray-400 dark:text-gray-500 block mt-0.5">
                Delivery to hub turnaround time
              </span>
            </div>

            <div className="p-3.5 bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-xl shadow-2xs">
              <div className="flex items-center justify-between text-[var(--ac-muted)]">
                <span className="text-[11px] font-bold uppercase tracking-wider">Box Recovery Rate</span>
                <RotateCcw className="w-4 h-4 text-[var(--ac-text)]" />
              </div>
              <div className="text-xl font-black text-[var(--ac-text)] dark:text-[var(--ac-text)] mt-1">
                {cm.boxRecoveryRate || cm.recoveryRate?.recoveryPercentage || 'N/A'}
              </div>
              <span className="text-[11px] text-gray-400 dark:text-gray-500 block mt-0.5">
                Active reusable circular fleet
              </span>
            </div>

            <div className="p-3.5 bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-xl shadow-2xs">
              <div className="flex items-center justify-between text-[var(--ac-muted)]">
                <span className="text-[11px] font-bold uppercase tracking-wider">Fleet Availability</span>
                <Box className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                {coolers.filter(c => c.status === 'available').length} / {coolers.length}
              </div>
              <span className="text-[11px] text-gray-400 dark:text-gray-500 block mt-0.5">
                Boxes ready at depot vs total fleet
              </span>
            </div>

            <div className="p-3.5 bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-xl shadow-2xs">
              <div className="flex items-center justify-between text-[var(--ac-muted)]">
                <span className="text-[11px] font-bold uppercase tracking-wider">Breach Anomaly</span>
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              </div>
              <div className="text-xl font-black text-rose-600 dark:text-rose-400 mt-1">
                {cm.maintenanceCount ?? cm.insulationHealth?.breachesDetected ?? 0} Alerts
              </div>
              <span className="text-[11px] text-gray-400 dark:text-gray-500 block mt-0.5">
                Thermal & gasket leakage diagnostics
              </span>
            </div>
          </div>

          <div className="bg-[var(--ac-surface)] rounded-md border border-[var(--ac-border)] overflow-hidden shadow-2xs text-xs">
            <div className="p-4 border-b border-[var(--ac-border)] font-extrabold text-[var(--ac-text-strong)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <span className="text-sm">Insulated ThermalVault™ EPP Boxes in Fleet ({coolers.length} Boxes)</span>
                <span className="text-[11px] font-normal text-gray-500 block">Depot inventory and active custody</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setScannedCoolerId(undefined);
                    setScannerOpen(true);
                  }}
                  className="px-3.5 py-1.5 bg-[var(--ac-surface)] hover:bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] rounded-md font-semibold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Scan Box QR & Telemetry</span>
                </button>
                <button
                  onClick={() => setShowAddCoolerModal(true)}
                  className="px-3 py-1.5 bg-[var(--ac-surface)] hover:bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] rounded-md font-semibold text-xs flex items-center gap-1 cursor-pointer shadow-xs transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Register Cooler</span>
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-[var(--ac-raised)] text-[var(--ac-muted)] border-b border-[var(--ac-border)] text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Box Tag</th>
                    <th className="py-3 px-4">Model</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Current Holder</th>
                    <th className="py-3 px-4">Trips Completed</th>
                    <th className="py-3 px-4 text-right">Sanitization & Diagnostics</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ac-border)] text-[var(--ac-text)]">
                  {coolers.map((c) => (
                    <tr key={c.id} className="hover:bg-[var(--ac-raised)]/60 transition">
                      <td className="py-2.5 px-4 font-mono font-bold text-[var(--ac-text-strong)]">{c.id}</td>
                      <td className="py-2.5 px-4 text-[var(--ac-text-strong)] font-medium">{c.model}</td>
                      <td className="py-2.5 px-4">
                        <span className={`font-bold font-mono text-xs uppercase ${
                          c.status === 'available' 
                            ? 'text-[var(--ac-green-text)]' 
                            : c.status === 'damaged'
                            ? 'text-[var(--ac-red-text)]'
                            : 'text-[var(--ac-amber-text)]'
                        }`}>
                          {c.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-[var(--ac-text)]">{c.currentUserName || 'In Central Depot'}</td>
                      <td className="py-2.5 px-4 font-mono text-[var(--ac-text-strong)]">{c.cyclesUsed || 0} trips</td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => {
                              setScannedCoolerId(c.id);
                              setScannerOpen(true);
                            }}
                            className="px-2 py-1 bg-[var(--ac-raised)] hover:bg-[var(--ac-raised)] dark:bg-[var(--ac-raised)] dark:hover:bg-[var(--ac-raised)] text-[var(--ac-text)] dark:text-[var(--ac-text)] rounded font-semibold text-[11px] flex items-center gap-1 cursor-pointer border border-[var(--ac-border-strong)] dark:border-[var(--ac-border-strong)] transition"
                            title="Inspect live sensor & telemetry"
                          >
                            <Camera className="w-3 h-3 text-[var(--ac-text)]" />
                            <span>Diagnostics</span>
                          </button>
                          {c.status === 'available' ? (
                            <span className="text-emerald-700 dark:text-emerald-400 text-[11px] font-bold">
                              Ready
                            </span>
                          ) : (
                            <button
                              onClick={() => handleSanitizeCooler(c.id)}
                              className="px-2 py-1 bg-[var(--ac-surface)] hover:bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] rounded font-semibold text-[11px] cursor-pointer shadow-xs transition"
                            >
                              UV Sanitize
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          </>
        )}
        </div>
        );
      })()}

      {activeTab === 'tickets' && <AdminTicketsPanel />}

      {/* ======================================================== */}
      {/* TAB 7: CUSTOMER MANAGEMENT DIRECTORY */}
      {/* ======================================================== */}
      {activeTab === 'customers' && (
        <div className="space-y-4">
          <div className="bg-[var(--ac-surface)] rounded-md border border-[var(--ac-border)] overflow-hidden shadow-2xs text-xs">
            <div className="p-4 border-b border-[var(--ac-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="font-extrabold text-[var(--ac-text-strong)]">Customer Directory ({customers.length} Registered Accounts)</span>
                <span className="text-[11px] font-normal text-gray-500 block">Profiles, order volumes, and lifetime value</span>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search by customer name, email, phone..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[var(--ac-raised)] border border-[var(--ac-border)] text-xs text-[var(--ac-text-strong)] focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-[var(--ac-raised)] text-[var(--ac-muted)] border-b border-[var(--ac-border)] text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Phone / City</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Total Orders</th>
                    <th className="py-3 px-4">Lifetime Spent</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ac-border)] text-[var(--ac-text)]">
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[var(--ac-muted)]">
                        No registered customers found.
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map((cust) => {
                      const userOrders = orders.filter(o => o.customerEmail === cust.email || o.userId === cust.id);
                      const calculatedOrders = cust.totalOrders || userOrders.length;
                      const calculatedSpent = cust.totalSpent || userOrders.reduce((s, o) => s + (o.total || 0), 0);
                      return (
                        <tr key={cust.id} className="hover:bg-[var(--ac-raised)]/60 transition">
                          <td className="py-3 px-4">
                            <div className="font-bold text-[var(--ac-text-strong)]">{cust.name}</div>
                            <div className="text-[var(--ac-muted)] text-[11px] font-mono">{cust.email}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[var(--ac-text-strong)]">{cust.phone || '—'}</div>
                            <div className="text-[var(--ac-muted)] text-[11px]">{cust.city || 'Bangalore'}</div>
                          </td>
                          <td className="py-3 px-4">
                            <span className={`font-mono text-xs font-bold uppercase ${
                              cust.role === 'admin' 
                                ? 'text-[var(--ac-red-text)]' 
                                : 'text-[var(--ac-muted)]'
                            }`}>
                              {cust.role}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-[var(--ac-text-strong)]">
                            {calculatedOrders} orders
                          </td>
                          <td className="py-3 px-4 font-mono font-black text-emerald-700 dark:text-emerald-400">
                            ₹{calculatedSpent.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              onClick={() => setPwResetTarget({ id: cust.id, name: cust.name || cust.email || 'Customer' })}
                              className="mr-1.5 px-2.5 py-1 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] text-[var(--ac-text)] rounded font-bold text-[11px] cursor-pointer inline-flex items-center gap-1"
                            >
                              Reset password
                            </button>
                            <button
                              onClick={() => setSelectedCustomerForOrders(cust)}
                              className="px-2.5 py-1 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] text-[var(--ac-text)] rounded font-bold text-[11px] cursor-pointer inline-flex items-center gap-1"
                            >
                              <span>View History</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <AdminBackupPanel />
          <AdminFreshStartPanel onDone={loadAllData} />
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 8: RIDER FLEET & APPLICATIONS MANAGEMENT */}
      {/* ======================================================== */}
      {activeTab === 'riders' && (
        <div className="space-y-4">
          <div className="bg-[var(--ac-surface)] rounded-md border border-[var(--ac-border)] overflow-hidden shadow-2xs text-xs">
            <div className="p-4 border-b border-[var(--ac-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="font-extrabold text-[var(--ac-text-strong)] text-sm">
                  Rider Applications & Electric Vehicle Fleet ({adminRiders.length} Registered)
                </span>
                <span className="text-[11px] font-normal text-gray-500 block">
                  Review applicant licenses, approve onboarding applications, and monitor delivery fleet status.
                </span>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <span className="font-bold text-[var(--ac-amber-text)]">
                  {adminRiders.filter(r => r.approvalStatus === 'pending_approval').length} Pending Review
                </span>
                <span className="text-[var(--ac-border-strong)]">•</span>
                <span className="font-bold text-[var(--ac-green-text)]">
                  {adminRiders.filter(r => r.approvalStatus === 'approved').length} Approved Riders
                </span>
                {adminRiders.some(r => r.pendingProfileChange) && (
                  <>
                    <span className="text-[var(--ac-border-strong)]">•</span>
                    <span className="font-bold text-[var(--ac-amber-text)]">
                      {adminRiders.filter(r => r.pendingProfileChange).length} Profile change{adminRiders.filter(r => r.pendingProfileChange).length === 1 ? '' : 's'} to check
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-[var(--ac-raised)] text-[var(--ac-muted)] border-b border-[var(--ac-border)] text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Rider Executive</th>
                    <th className="py-3 px-4">Phone / City</th>
                    <th className="py-3 px-4">Vehicle & Registration</th>
                    <th className="py-3 px-4">Driving License</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Operations Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ac-border)] text-[var(--ac-text)]">
                  {adminRiders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[var(--ac-muted)]">
                        No registered riders found.
                      </td>
                    </tr>
                  ) : (
                    adminRiders.map((r) => {
                      const isPending = r.approvalStatus === 'pending_approval';
                      const isApproved = r.approvalStatus === 'approved';
                      const isSuspended = r.approvalStatus === 'suspended';

                      const change = r.pendingProfileChange;
                      const CHANGE_LABELS: Record<string, string> = { phone: 'Mobile', vehicleType: 'Vehicle type', vehicleNumber: 'Vehicle number', licenseNumber: 'Licence number', upiId: 'UPI ID', licenseDoc: 'Licence photo', rcDoc: 'RC photo' };

                      return (
                        <React.Fragment key={r.id}>
                        <tr className="hover:bg-[var(--ac-raised)]/60 transition">
                          <td className="py-3 px-4">
                            <div className="font-bold text-[var(--ac-text-strong)] flex items-center gap-1.5">
                              <span>{r.name}</span>
                              {(r.isOnline || r.online) && (
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" title="Online & Ready" />
                              )}
                            </div>
                            <div className="text-[var(--ac-muted)] text-[11px] font-mono">{r.email}</div>
                            {r.emailVerified !== true && <div className="text-amber-600 text-[11px] font-bold" title="This email was never confirmed with a code. Check it before approving.">Email not verified</div>}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[var(--ac-text-strong)]">{r.phone || '—'}</div>
                            <select
                              aria-label="City"
                              value={serviceCityFromName(r.city) || 'Bengaluru'}
                              onChange={(e) => handleStaffCity(r.id, e.target.value)}
                              className="mt-0.5 text-[11px] bg-transparent border border-[var(--ac-border)] rounded px-1 py-0.5 text-[var(--ac-text-strong)] cursor-pointer"
                            >
                              {SERVICE_CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[var(--ac-text-strong)]">{r.vehicleType || 'Not provided'}</div>
                            <div className="text-[var(--ac-muted)] font-mono text-[11px]">{r.vehicleNumber || '—'}</div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-[var(--ac-text-strong)]">
                            {r.licenseNumber || <span className="text-[var(--ac-red-text)] font-sans font-semibold">Not provided</span>}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`font-bold font-mono text-xs tracking-wider uppercase ${
                              isApproved
                                ? 'text-[var(--ac-green-text)]'
                                : isPending
                                ? 'text-[var(--ac-amber-text)]'
                                : 'text-[var(--ac-red-text)]'
                            }`}>
                              {r.approvalStatus === 'approved' ? 'Approved' : r.approvalStatus === 'pending_approval' ? 'Pending' : r.approvalStatus === 'suspended' ? 'Suspended' : (r.approvalStatus || 'Rejected')}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setDocsFor({ id: r.id, name: r.name })}
                                className="px-2.5 py-1 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] text-[var(--ac-text-strong)] border border-[var(--ac-border-strong)] rounded font-medium text-xs cursor-pointer transition"
                              >
                                Documents
                              </button>
                              <button
                                onClick={() => setPwResetTarget({ id: r.id, name: r.name || 'Rider' })}
                                className="px-2.5 py-1 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] text-[var(--ac-text-strong)] border border-[var(--ac-border-strong)] rounded font-medium text-xs cursor-pointer transition"
                              >
                                Reset password
                              </button>
                              {isPending && (
                                <>
                                  <button
                                    onClick={() => handleRiderApproval(r.id, 'approved')}
                                    className="px-2.5 py-1 bg-transparent hover:bg-emerald-500/10 text-[var(--ac-green-text)] border border-[var(--ac-green-border)] rounded font-bold text-xs cursor-pointer transition"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    onClick={() => handleRiderApproval(r.id, 'rejected')}
                                    className="px-2.5 py-1 bg-transparent hover:bg-rose-500/10 text-[var(--ac-red-text)] border border-[var(--ac-red-border)] rounded font-bold text-xs cursor-pointer transition"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}

                              {isApproved && (
                                <button
                                  onClick={() => handleRiderApproval(r.id, 'suspended')}
                                  className="px-2.5 py-1 bg-transparent hover:bg-amber-500/10 text-[var(--ac-amber-text)] border border-[var(--ac-amber-border)] rounded font-semibold text-xs cursor-pointer transition"
                                >
                                  Suspend
                                </button>
                              )}

                              {(isSuspended || r.approvalStatus === 'rejected') && (
                                <button
                                  onClick={() => handleRiderApproval(r.id, 'approved')}
                                  className="px-2.5 py-1 bg-transparent hover:bg-emerald-500/10 text-[var(--ac-green-text)] border border-[var(--ac-green-border)] rounded font-bold text-xs cursor-pointer transition"
                                >
                                  Re-Activate
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {change && (
                          <tr className="bg-amber-500/5">
                            <td colSpan={6} className="py-3 px-4">
                              <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                                <div className="flex-1 min-w-0 space-y-1">
                                  <div className="font-bold text-[var(--ac-amber-text)]">
                                    Profile change requested · {new Date(change.requestedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                  </div>
                                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[var(--ac-text)]">
                                    {Object.entries(change.changes || {}).map(([k, v]) => (
                                      <span key={k}>
                                        <span className="text-[var(--ac-muted)]">{CHANGE_LABELS[k] || k}:</span>{' '}
                                        <span className="line-through text-[var(--ac-muted)] font-mono">{change.previous?.[k] || 'none'}</span>{' → '}
                                        <strong className="font-mono text-[var(--ac-text-strong)]">{v}</strong>
                                      </span>
                                    ))}
                                    {Object.keys(change.documents || {}).map(k => (
                                      <button key={k} onClick={() => setDocsFor({ id: r.id, name: r.name })} className="underline font-bold text-[var(--ac-text-strong)] cursor-pointer">
                                        New {CHANGE_LABELS[k] || k} (open Documents)
                                      </button>
                                    ))}
                                  </div>
                                  {change.changes?.upiId && <div className="text-[11px] text-[var(--ac-amber-text)] font-semibold">The UPI ID decides where this rider's pay goes. Confirm with the rider by phone before approving.</div>}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <input
                                    value={profileRejectNote[r.id] || ''}
                                    onChange={e => setProfileRejectNote(prev => ({ ...prev, [r.id]: e.target.value }))}
                                    placeholder="Reason (needed to reject)"
                                    aria-label="Reason for rejecting the change"
                                    className="w-48 px-2 py-1 rounded border border-[var(--ac-border-strong)] bg-[var(--ac-surface)] text-[var(--ac-text-strong)] text-xs"
                                  />
                                  <button
                                    disabled={profileDecisionBusy === r.id}
                                    onClick={() => handleProfileChangeDecision(r, 'reject')}
                                    className="px-2.5 py-1 bg-transparent hover:bg-rose-500/10 text-[var(--ac-red-text)] border border-[var(--ac-red-border)] rounded font-bold text-xs cursor-pointer transition disabled:opacity-50"
                                  >
                                    Reject change
                                  </button>
                                  <button
                                    disabled={profileDecisionBusy === r.id}
                                    onClick={() => handleProfileChangeDecision(r, 'approve')}
                                    className="px-2.5 py-1 bg-transparent hover:bg-emerald-500/10 text-[var(--ac-green-text)] border border-[var(--ac-green-border)] rounded font-bold text-xs cursor-pointer transition disabled:opacity-50"
                                  >
                                    Approve change
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 9: BUTCHER / PARTNER SHOP MANAGEMENT */}
      {/* ======================================================== */}
      {activeTab === 'partners' && (
        <div className="space-y-4">
          <div className="bg-[var(--ac-surface)] rounded-md border border-[var(--ac-border)] overflow-hidden shadow-2xs text-xs">
            <div className="p-4 border-b border-[var(--ac-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="font-extrabold text-[var(--ac-text-strong)] text-sm">
                  Partner Butcher Shops & Seafood Stations ({adminPartners.length} Registered)
                </span>
                <span className="text-[11px] font-normal text-gray-500 block">
                  Verify FSSAI licenses, approve shop applications, and audit partner preparation stations.
                </span>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <span className="font-bold text-[var(--ac-amber-text)]">
                  {adminPartners.filter(p => p.approvalStatus === 'pending_approval').length} Pending Review
                </span>
                <span className="text-[var(--ac-border-strong)]">•</span>
                <span className="font-bold text-[var(--ac-green-text)]">
                  {adminPartners.filter(p => p.approvalStatus === 'approved').length} Approved Stations
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-[var(--ac-raised)] text-[var(--ac-muted)] border-b border-[var(--ac-border)] text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Partner Shop</th>
                    <th className="py-3 px-4">Owner / Contact</th>
                    <th className="py-3 px-4">Location & Address</th>
                    <th className="py-3 px-4">FSSAI License</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Operations Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ac-border)] text-[var(--ac-text)]">
                  {adminPartners.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[var(--ac-muted)]">
                        No partner shops registered yet.
                      </td>
                    </tr>
                  ) : (
                    adminPartners.map((p) => {
                      const isPending = p.approvalStatus === 'pending_approval';
                      const isApproved = p.approvalStatus === 'approved';
                      const isSuspended = p.approvalStatus === 'suspended';

                      return (
                        <tr key={p.id} className="hover:bg-[var(--ac-raised)]/60 transition">
                          <td className="py-3 px-4">
                            <div className="font-bold text-[var(--ac-text-strong)]">
                              {p.shopName || p.name}
                            </div>
                            <div className="text-[var(--ac-muted)] text-[11px] font-mono">ID: {p.shopId || p.id}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[var(--ac-text-strong)]">{p.name}</div>
                            <div className="text-[var(--ac-muted)] text-[11px]">{p.phone || p.email}</div>
                            {p.emailVerified !== true && <div className="text-amber-600 text-[11px] font-bold" title="This email was never confirmed with a code. Check it before approving.">Email not verified</div>}
                          </td>
                          <td className="py-3 px-4">
                            <div className="max-w-xs truncate font-medium text-[var(--ac-text-strong)]">{p.address || '—'}</div>
                            <select
                              aria-label="City"
                              value={serviceCityFromName(p.city) || 'Bengaluru'}
                              onChange={(e) => handleStaffCity(p.id, e.target.value)}
                              className="mt-0.5 text-[11px] bg-transparent border border-[var(--ac-border)] rounded px-1 py-0.5 text-[var(--ac-text-strong)] cursor-pointer"
                            >
                              {SERVICE_CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-[var(--ac-text-strong)]">
                            {p.fssaiNumber || <span className="text-[var(--ac-red-text)] font-sans font-semibold">Not provided</span>}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`font-bold font-mono text-xs tracking-wider uppercase ${
                              isApproved
                                ? 'text-[var(--ac-green-text)]'
                                : isPending
                                ? 'text-[var(--ac-amber-text)]'
                                : 'text-[var(--ac-red-text)]'
                            }`}>
                              {p.approvalStatus === 'approved' ? 'Approved' : p.approvalStatus === 'pending_approval' ? 'Pending' : p.approvalStatus === 'suspended' ? 'Suspended' : (p.approvalStatus || 'Rejected')}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setDocsFor({ id: p.id, name: p.shopName || p.name })}
                                className="px-2.5 py-1 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] text-[var(--ac-text-strong)] border border-[var(--ac-border-strong)] rounded font-medium text-xs cursor-pointer transition"
                              >
                                Documents
                              </button>
                              <button
                                onClick={() => setPwResetTarget({ id: p.id, name: p.shopName || p.name || 'Partner shop' })}
                                className="px-2.5 py-1 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] text-[var(--ac-text-strong)] border border-[var(--ac-border-strong)] rounded font-medium text-xs cursor-pointer transition"
                              >
                                Reset password
                              </button>
                              {isPending && (
                                <>
                                  <button
                                    onClick={() => handlePartnerApproval(p.id, 'approved')}
                                    className="px-2.5 py-1 bg-transparent hover:bg-emerald-500/10 text-[var(--ac-green-text)] border border-[var(--ac-green-border)] rounded font-bold text-xs cursor-pointer transition"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    onClick={() => handlePartnerApproval(p.id, 'rejected')}
                                    className="px-2.5 py-1 bg-transparent hover:bg-rose-500/10 text-[var(--ac-red-text)] border border-[var(--ac-red-border)] rounded font-bold text-xs cursor-pointer transition"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}

                              {isApproved && (
                                <button
                                  onClick={() => handlePartnerApproval(p.id, 'suspended')}
                                  className="px-2.5 py-1 bg-transparent hover:bg-amber-500/10 text-[var(--ac-amber-text)] border border-[var(--ac-amber-border)] rounded font-semibold text-xs cursor-pointer transition"
                                >
                                  Suspend
                                </button>
                              )}

                              {(isSuspended || p.approvalStatus === 'rejected') && (
                                <button
                                  onClick={() => handlePartnerApproval(p.id, 'approved')}
                                  className="px-2.5 py-1 bg-transparent hover:bg-emerald-500/10 text-[var(--ac-green-text)] border border-[var(--ac-green-border)] rounded font-bold text-xs cursor-pointer transition"
                                >
                                  Re-Activate
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <AdminPayoutsPanel />
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 10: RIDER & COLD-CHAIN FLEET ANALYTICS SUITE */}
      {/* ======================================================== */}
      {activeTab === 'analytics' && (
        <RiderAnalyticsDashboard />
      )}
        </div>
      </div>

      {/* ======================================================== */}
      {/* MODAL 1: ORDER INSPECTION DRAWER */}
      {/* ======================================================== */}
      {/* ======================================================== */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
          <div onClick={() => setSelectedOrder(null)} className="fixed inset-0 bg-black/60 backdrop-blur-xs" />

          <div className="relative w-full max-w-2xl bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md p-6 text-[var(--ac-text)] z-10 space-y-5 text-xs shadow-2xl">
            <div className="flex justify-between items-start pb-3 border-b border-[var(--ac-border)]">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-black text-base text-[var(--ac-text-strong)]">
                    Order #{selectedOrder.orderNumber || selectedOrder.id}
                  </span>
                  <span className="font-mono text-xs font-bold text-[var(--ac-green-text)] uppercase tracking-wide">
                    {selectedOrder.orderStatus || selectedOrder.status}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--ac-muted)] mt-0.5">
                  Placed on {new Date(selectedOrder.createdAt).toLocaleString('en-IN')}
                </p>
              </div>

              <button onClick={() => setSelectedOrder(null)} className="text-[var(--ac-muted)] hover:text-[var(--ac-text-strong)] p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Customer & Address Details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3 bg-[var(--ac-raised)] rounded-md border border-[var(--ac-border)] space-y-1">
                <span className="text-[11px] font-bold text-[var(--ac-muted)] uppercase">Customer Information</span>
                <div className="font-bold text-[var(--ac-text-strong)]">{selectedOrder.customerName}</div>
                <div className="text-[var(--ac-muted)]">Phone: {selectedOrder.customerPhone}</div>
                <div className="text-[var(--ac-muted)]">{selectedOrder.customerEmail}</div>
              </div>

              <div className="p-3 bg-[var(--ac-raised)] rounded-md border border-[var(--ac-border)] space-y-1">
                <span className="text-[11px] font-bold text-[var(--ac-muted)] uppercase">Delivery Address</span>
                <p className="text-[var(--ac-text)] leading-relaxed">
                  {formatAddress(selectedOrder.deliveryAddress)}
                </p>
                {selectedOrder.deliveryNotes && (
                  <p className="text-[var(--ac-amber-text)] text-[11px] italic">
                    Note: "{selectedOrder.deliveryNotes}"
                  </p>
                )}
              </div>
            </div>

            {/* Cold Chain & Logistics */}
            <div className="p-3 bg-[var(--ac-raised)] rounded-md border border-[var(--ac-border)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded bg-[var(--ac-surface)] border border-[var(--ac-border)] text-[var(--ac-green-text)]">
                  <Thermometer className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-extrabold text-[var(--ac-text-strong)]">
                    <span>ThermalVault™ Box: {selectedOrder.coolerId}</span>
                    <span className="text-[var(--ac-text-strong)] text-xs font-mono font-bold ml-2">
                      PIN: {getOrderDeliveryPin(selectedOrder)}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--ac-muted)]">
                    Live Temperature: <strong className="text-[var(--ac-green-text)]">{selectedOrder.liveTemp != null ? `${selectedOrder.liveTemp}°C` : 'Not recorded'}</strong> • Assigned: {selectedOrder.deliveryExecutive || 'In Depot Queue'}
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  setOrderToAssignCourier(selectedOrder);
                  setSelectedOrder(null);
                }}
                className="px-3 py-1.5 bg-transparent hover:bg-emerald-500/10 text-[var(--ac-green-text)] border border-[var(--ac-green-border)] rounded font-bold text-xs cursor-pointer transition"
              >
                Change Courier
              </button>
            </div>

            {/* Line Items Table */}
            <div className="border border-[var(--ac-border)] rounded-md overflow-hidden overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-[var(--ac-raised)] text-[var(--ac-muted)] text-[11px] uppercase font-bold">
                  <tr>
                    <th className="py-2.5 px-3">Cut Description</th>
                    <th className="py-2.5 px-3">Cut Style</th>
                    <th className="py-2.5 px-3">Qty</th>
                    <th className="py-2.5 px-3 text-right">Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ac-border)] text-[var(--ac-text)]">
                  {selectedOrder.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-3 font-semibold text-[var(--ac-text-strong)]">{it.name}</td>
                      <td className="py-2 px-3 text-[var(--ac-muted)]">{it.cutStyle || 'Standard Cut'}</td>
                      <td className="py-2 px-3 font-mono">{it.quantity}</td>
                      <td className="py-2 px-3 font-mono font-bold text-right text-[var(--ac-text-strong)]">
                        ₹{it.price * it.quantity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals Breakdown */}
            <div className="p-3 bg-[var(--ac-raised)]/60 rounded-xl space-y-1.5 text-[11px]">
              <div className="flex justify-between text-[var(--ac-muted)]">
                <span>Items Subtotal:</span>
                <span className="font-mono">₹{selectedOrder.subtotal || selectedOrder.total}</span>
              </div>
              <div className="flex justify-between text-[var(--ac-muted)]">
                <span>Packaging:</span>
                <span className="font-mono text-emerald-600 font-bold">Free Packaging</span>
              </div>
              <div className="flex justify-between text-[var(--ac-muted)]">
                <span>Delivery Fee:</span>
                <span className="font-mono text-emerald-600 font-bold">{selectedOrder.shippingFee === 0 ? 'FREE' : `₹${selectedOrder.shippingFee || 0}`}</span>
              </div>
              <div className="pt-2 border-t border-[var(--ac-border)] flex justify-between font-black text-sm text-[var(--ac-text-strong)]">
                <span>Grand Total:</span>
                <span className="text-[#d11243]">₹{selectedOrder.total}</span>
              </div>
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                onClick={() => handlePrintPackingSlip(selectedOrder)}
                className="px-3.5 py-2 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] text-[var(--ac-text)] rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Tax Invoice</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedOrder(null)}
                  className="px-3.5 py-2 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] text-[var(--ac-text)] rounded-md font-semibold text-xs cursor-pointer transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: ASSIGN COURIER & COLD BOX */}
      {/* ======================================================== */}
      {orderToAssignCourier && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
          <div onClick={() => setOrderToAssignCourier(null)} className="fixed inset-0 bg-black/60 backdrop-blur-xs" />

          <div className="relative w-full max-w-md bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md p-6 text-[var(--ac-text)] z-10 space-y-4 text-xs shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-[var(--ac-border)]">
              <h3 className="font-extrabold text-[var(--ac-text-strong)] text-sm">
                Assign Dispatch Courier & Cold Box
              </h3>
              <button onClick={() => setOrderToAssignCourier(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAssignCourier} className="space-y-3">
              <div>
                <label className="block text-[var(--ac-text)] font-bold mb-1">
                  Order Reference
                </label>
                <div className="p-2 bg-[var(--ac-raised)] rounded-xl font-mono font-bold text-[var(--ac-text-strong)]">
                  #{orderToAssignCourier.orderNumber || orderToAssignCourier.id} • {orderToAssignCourier.customerName}
                </div>
              </div>

              <div>
                <label className="block text-[var(--ac-text)] font-bold mb-1">
                  Assign Approved Fleet Rider{orderCityOf(orderToAssignCourier) ? ` (${orderCityOf(orderToAssignCourier)} riders only)` : ''}
                </label>
                <select
                  value={selectedRiderId}
                  onChange={(e) => {
                    setSelectedRiderId(e.target.value);
                    const r = adminRiders.find(rider => rider.id === e.target.value);
                    if (r) setCourierName(`${r.name} (${r.vehicleType || 'EV Fleet'})`);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] font-bold focus:outline-none focus:border-[#d11243]"
                  required
                >
                  <option value="">-- Choose Approved Delivery Rider --</option>
                  {adminRiders.filter(r => r.approvalStatus === 'approved' && (!orderCityOf(orderToAssignCourier) || staffCityOf(r) === orderCityOf(orderToAssignCourier))).map(r => (
                    <option key={r.id} value={r.id}>
                      {r.name} • {r.vehicleType || 'EV Scooter'} ({r.phone || 'Verified'}) {r.online ? '[Online]' : '[Offline]'}
                    </option>
                  ))}
                  {adminRiders.filter(r => r.approvalStatus === 'approved' && (!orderCityOf(orderToAssignCourier) || staffCityOf(r) === orderCityOf(orderToAssignCourier))).length === 0 && (
                    <option disabled value="">No approved riders found. Please approve a rider in the Fleet tab.</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[var(--ac-text)] font-bold mb-1">
                  Attach ThermalVault™ Cold Box
                </label>
                <select
                  value={assignedCoolerId || orderToAssignCourier.coolerId}
                  onChange={(e) => setAssignedCoolerId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] font-bold focus:outline-none focus:border-[#d11243]"
                >
                  <option value={orderToAssignCourier.coolerId}>{orderToAssignCourier.coolerId} (Currently Linked)</option>
                  {coolers.filter(c => c.status === 'available').map(c => (
                    <option key={c.id} value={c.id}>{c.id} - {c.model} (Available)</option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOrderToAssignCourier(null)}
                  className="px-3 py-2 bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text)] rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[var(--ac-surface)] hover:bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] rounded-md font-semibold text-xs cursor-pointer shadow-xs transition"
                >
                  Confirm & Dispatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: FULL PRODUCT EDIT MODAL */}
      {/* ======================================================== */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
          <div onClick={() => setEditingProduct(null)} className="fixed inset-0 bg-black/60 backdrop-blur-xs" />

          <div className="relative w-full max-w-lg bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md p-6 text-[var(--ac-text)] z-10 space-y-4 text-xs shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-[var(--ac-border)]">
              <h3 className="font-extrabold text-[var(--ac-text-strong)] text-sm">
                Edit SKU: {editingProduct.name}
              </h3>
              <button onClick={() => setEditingProduct(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProductEdit} className="space-y-3">
              <div>
                <label className="block text-[var(--ac-text)] font-bold mb-1">Product Title</label>
                <input
                  type="text"
                  required
                  value={editingProduct.name}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--ac-text)] font-bold mb-1">Category</label>
                  <select
                    value={editingProduct.category}
                    onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                  >
                    <option value="Fish & Seafood">Fish & Seafood</option>
                    <option value="Tender Mutton">Tender Mutton</option>
                    <option value="Fresh Chicken">Fresh Chicken</option>
                    <option value="Eggs">Eggs</option>
                    <option value="Ready to Cook">Ready to Cook</option>
                    <option value="Combo Box">Combo Box</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[var(--ac-text)] font-bold mb-1">Selling Price (₹)</label>
                  <input
                    type="number"
                    required
                    value={editingProduct.price}
                    onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--ac-text)] font-bold mb-1">MRP (₹)</label>
                  <input
                    type="number"
                    value={editingProduct.mrp || editingProduct.price}
                    onChange={(e) => setEditingProduct({ ...editingProduct, mrp: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                  />
                </div>

                <div>
                  <label className="block text-[var(--ac-text)] font-bold mb-1">Depot Stock</label>
                  <input
                    type="number"
                    required
                    value={editingProduct.stock}
                    onChange={(e) => setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--ac-text)] font-bold mb-1">Cut Style</label>
                  <input
                    type="text"
                    value={editingProduct.cutStyle || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, cutStyle: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                  />
                </div>

                <div>
                  <label className="block text-[var(--ac-text)] font-bold mb-1">Net Weight</label>
                  <input
                    type="text"
                    value={editingProduct.netWeight || editingProduct.unit}
                    onChange={(e) => setEditingProduct({ ...editingProduct, netWeight: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[var(--ac-text)] font-bold mb-1">Image URL</label>
                <input
                  type="text"
                  value={editingProduct.image || editingProduct.imageUrl || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, image: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                />
              </div>

              <div>
                <label className="block text-[var(--ac-text)] font-bold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editingProduct.description || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-3 py-2 bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text)] rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-xl font-bold cursor-pointer shadow-xs"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 4: ADD FRESH CUT */}
      {/* ======================================================== */}
      {showAddProductModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
          <div onClick={() => setShowAddProductModal(false)} className="fixed inset-0 bg-black/60 backdrop-blur-xs" />

          <div className="relative w-full max-w-lg bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md p-6 text-[var(--ac-text)] z-10 space-y-4 text-xs shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-[var(--ac-border)]">
              <h3 className="font-extrabold text-[var(--ac-text-strong)] text-sm">Add Fresh Cut to BrisketBox Catalog</h3>
              <button onClick={() => setShowAddProductModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddProduct} className="space-y-3">
              <div>
                <label className="block text-[var(--ac-text)] font-bold mb-1">Cut / Fish Name</label>
                <input
                  type="text"
                  required
                  value={newProduct.name}
                  onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                  placeholder="e.g. Mangalore Kane / Ladyfish"
                  className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--ac-text)] font-bold mb-1">Category</label>
                  <select
                    value={newProduct.category}
                    onChange={(e) => setNewProduct({ ...newProduct, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                  >
                    <option value="Fish & Seafood">Fish & Seafood</option>
                    <option value="Tender Mutton">Tender Mutton</option>
                    <option value="Fresh Chicken">Fresh Chicken</option>
                    <option value="Eggs">Eggs</option>
                    <option value="Ready to Cook">Ready to Cook</option>
                    <option value="Combo Box">Combo Box</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[var(--ac-text)] font-bold mb-1">Price (₹)</label>
                  <input
                    type="number"
                    required
                    value={newProduct.price}
                    onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })}
                    placeholder="499"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--ac-text)] font-bold mb-1">Cut Style</label>
                  <input
                    type="text"
                    value={newProduct.cutStyle}
                    onChange={(e) => setNewProduct({ ...newProduct, cutStyle: e.target.value })}
                    placeholder="Curry Cut Steaks"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                  />
                </div>

                <div>
                  <label className="block text-[var(--ac-text)] font-bold mb-1">Initial Stock</label>
                  <input
                    type="number"
                    value={newProduct.stock}
                    onChange={(e) => setNewProduct({ ...newProduct, stock: e.target.value })}
                    placeholder="30"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[var(--ac-text)] font-bold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={newProduct.description}
                  onChange={(e) => setNewProduct({ ...newProduct, description: e.target.value })}
                  placeholder="Fresh meat and seafood cuts..."
                  className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                />
              </div>

              <div>
                <label className="block text-[var(--ac-text)] font-bold mb-1">Image URL</label>
                <input
                  type="text"
                  value={newProduct.image}
                  onChange={(e) => setNewProduct({ ...newProduct, image: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-[#d11243] hover:bg-[#b80f3b] text-white rounded-xl font-bold text-xs cursor-pointer shadow-xs transition"
              >
                Save Cut to Catalog
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 5: REGISTER NEW COLD BOX */}
      {/* ======================================================== */}
      {showAddCoolerModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
          <div onClick={() => setShowAddCoolerModal(false)} className="fixed inset-0 bg-black/60 backdrop-blur-xs" />

          <div className="relative w-full max-w-md bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md p-6 text-[var(--ac-text)] z-10 space-y-4 text-xs shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-[var(--ac-border)]">
              <h3 className="font-extrabold text-[var(--ac-text-strong)] text-sm">
                Register New ThermalVault™ Box
              </h3>
              <button onClick={() => setShowAddCoolerModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRegisterCooler} className="space-y-3">
              <div>
                <label className="block text-[var(--ac-text)] font-bold mb-1">Cooler Serial Tag</label>
                <input
                  type="text"
                  required
                  value={newCooler.id}
                  onChange={(e) => setNewCooler({ ...newCooler, id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] font-mono focus:outline-none focus:border-[#d11243]"
                />
              </div>

              <div>
                <label className="block text-[var(--ac-text)] font-bold mb-1">Model & Spec</label>
                <input
                  type="text"
                  required
                  value={newCooler.model}
                  onChange={(e) => setNewCooler({ ...newCooler, model: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                />
              </div>

              <div>
                <label className="block text-[var(--ac-text)] font-bold mb-1">Assigned Hub</label>
                <input
                  type="text"
                  value={newCooler.assignedHub}
                  onChange={(e) => setNewCooler({ ...newCooler, assignedHub: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] focus:outline-none focus:border-[#d11243]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddCoolerModal(false)}
                  className="px-3 py-2 bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text)] rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[var(--ac-surface)] hover:bg-[var(--ac-raised)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] rounded-md font-semibold text-xs cursor-pointer shadow-xs transition"
                >
                  Register Box
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 6: CUSTOMER ORDER HISTORY MODAL */}
      {/* ======================================================== */}
      {selectedCustomerForOrders && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
          <div onClick={() => setSelectedCustomerForOrders(null)} className="fixed inset-0 bg-black/60 backdrop-blur-xs" />

          <div className="relative w-full max-w-xl bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md p-6 text-[var(--ac-text)] z-10 space-y-4 text-xs shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-[var(--ac-border)]">
              <div>
                <h3 className="font-extrabold text-[var(--ac-text-strong)] text-sm">
                  {selectedCustomerForOrders.name}'s Orders
                </h3>
                <span className="text-gray-400 text-[11px]">{selectedCustomerForOrders.email}</span>
              </div>
              <button onClick={() => setSelectedCustomerForOrders(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {orders.filter(o => o.customerEmail === selectedCustomerForOrders.email || o.userId === selectedCustomerForOrders.id).length === 0 ? (
                <div className="p-8 text-center text-gray-500">
                  No orders recorded for this customer account.
                </div>
              ) : (
                orders
                  .filter(o => o.customerEmail === selectedCustomerForOrders.email || o.userId === selectedCustomerForOrders.id)
                  .map((ord) => (
                    <div key={ord.id} className="p-3 bg-[var(--ac-raised)] rounded-xl border border-[var(--ac-border)] space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="font-mono font-bold text-[var(--ac-text-strong)]">#{ord.orderNumber || ord.id}</span>
                        <span className="font-bold text-[#d11243]">₹{ord.total}</span>
                      </div>
                      <div className="text-[11px] text-gray-500 flex justify-between">
                        <span>{new Date(ord.createdAt).toLocaleDateString('en-IN')}</span>
                        <span className="font-semibold text-emerald-600">{ord.orderStatus || ord.status}</span>
                      </div>
                      <div className="text-[11px] text-gray-400">
                        {ord.items.map(i => `${i.quantity}x ${i.name}`).join(', ')}
                      </div>
                    </div>
                  ))
              )}
            </div>

            <div className="pt-2 text-right">
              <button
                onClick={() => setSelectedCustomerForOrders(null)}
                className="px-4 py-2 bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] text-[var(--ac-text)] rounded-xl font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cold Box QR Scanner & Telemetry Modal */}
      <ColdBoxScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        initialCoolerId={scannedCoolerId}
      />

      {pwResetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Reset password">
          <div className="absolute inset-0 bg-black/60" onClick={closePwReset} />
          <div className="relative w-full max-w-sm bg-[var(--ac-surface)] border border-[var(--ac-border)] rounded-md p-5 space-y-4 text-xs text-[var(--ac-text)]">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm text-[var(--ac-text-strong)]">Reset password</h3>
              <button onClick={closePwReset} aria-label="Close" className="text-[var(--ac-muted)] hover:text-[var(--ac-text-strong)] cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            {pwResetResult ? (
              <>
                <p>Temporary password for <strong className="text-[var(--ac-text-strong)]">{pwResetTarget.name}</strong>. Share it with them privately; it is shown only once.</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-3 py-2 rounded bg-[var(--ac-raised)] border border-[var(--ac-border)] font-mono text-base tracking-wider text-[var(--ac-text-strong)] select-all">{pwResetResult}</code>
                  <button
                    onClick={() => { navigator.clipboard?.writeText(pwResetResult).then(() => showNotification('Temporary password copied.')).catch(() => {}); }}
                    className="px-3 py-2 rounded bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border-strong)] text-[var(--ac-text-strong)] font-semibold cursor-pointer"
                  >
                    Copy
                  </button>
                </div>
                <p className="text-[var(--ac-muted)]">They sign in with it, then can set their own password using "Forgot password?".</p>
                <button onClick={closePwReset} className="w-full py-2 rounded bg-[#d11243] hover:bg-[#b80f3b] text-white font-semibold cursor-pointer">Done</button>
              </>
            ) : (
              <>
                <p>Create a new temporary password for <strong className="text-[var(--ac-text-strong)]">{pwResetTarget.name}</strong>? Their current password will stop working.</p>
                {pwResetError && <p className="text-[var(--ac-red-text)] font-semibold">{pwResetError}</p>}
                <div className="flex gap-2">
                  <button onClick={closePwReset} className="flex-1 py-2 rounded bg-[var(--ac-raised)] hover:bg-[var(--ac-border)] border border-[var(--ac-border)] text-[var(--ac-text-strong)] font-semibold cursor-pointer">Cancel</button>
                  <button onClick={confirmPwReset} disabled={pwResetBusy} className="flex-1 py-2 rounded bg-[#d11243] hover:bg-[#b80f3b] text-white font-semibold cursor-pointer disabled:opacity-50">
                    {pwResetBusy ? 'Resetting…' : 'Reset password'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {docsFor && (
        <AdminDocumentsModal userId={docsFor.id} userName={docsFor.name} onClose={() => setDocsFor(null)} />
      )}

      {confirmDialog && (
        <SwipeConfirmModal
          isOpen
          onClose={() => setConfirmDialog(null)}
          onConfirm={confirmDialog.onConfirm}
          badge={confirmDialog.badge}
          title={confirmDialog.title}
          description={confirmDialog.description}
          swipeLabel={confirmDialog.swipeLabel}
          cancelLabel={confirmDialog.cancelLabel}
          tone={confirmDialog.tone}
        />
      )}

    </div>
  );
};

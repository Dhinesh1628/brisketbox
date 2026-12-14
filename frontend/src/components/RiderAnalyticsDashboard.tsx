import React, { useState, useEffect } from 'react';
import { 
  Bike, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  IndianRupee, 
  MapPin, 
  ShieldCheck, 
  TrendingUp, 
  RefreshCw, 
  Thermometer, 
  Box, 
  ChevronRight, 
  BarChart3, 
  FileText,
  AlertOctagon,
  Eye,
  Calendar,
  Layers
} from 'lucide-react';
import { api } from '../api';

export const RiderAnalyticsDashboard: React.FC = () => {
  const [source, setSource] = useState<'live' | 'benchmark'>('live');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'report' | 'demand' | 'cash' | 'identity'>('report');
  const [data, setData] = useState<any>(null);

  const fetchAnalytics = async (selectedSource: 'live' | 'benchmark') => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getFleetAnalyticsOverview(selectedSource);
      setData(res);
    } catch (err: any) {
      console.error('Failed to load fleet analytics:', err);
      setError(err.message || 'Failed to load analytics suite');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics(source);
  }, [source]);

  if (loading && !data) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-8 flex flex-col items-center justify-center space-y-3">
        <RefreshCw className="w-8 h-8 text-[#d11243] animate-spin" />
        <span className="text-sm font-semibold text-gray-600 dark:text-gray-300">
          Loading fleet delivery logs and temperature records...
        </span>
      </div>
    );
  }

  const overview = data?.overview || {};
  const riderReport = data?.riderReport || { summary: {}, riders: [] };
  const demand = data?.demand || { summary: {}, areas: [], hours: [], peakHours: [], busiestSlots: [] };
  const cash = data?.cash || { summary: {}, riders: [] };
  const idCheck = data?.idCheck || { summary: {}, results: [] };

  return (
    <div className="space-y-6">
      {/* Top Header & Dataset Switcher */}
      <div className="bg-[var(--ac-surface)] rounded-md border border-[var(--ac-border)] p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-md bg-[var(--ac-raised)] text-[var(--ac-text-strong)] border border-[var(--ac-border)]">
              <Bike className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-[var(--ac-text-strong)]">
                  Rider Delivery Fleet & Cold Box Reports
                </h2>
                <span className={`text-xs font-semibold ${source === 'live'
                  ? 'text-[var(--ac-green-text)]'
                  : 'text-[var(--ac-amber-text)]'}`}>
                  {source === 'live' ? 'Live data' : 'Sample data, not real'}
                </span>
              </div>
              <p className="text-xs text-[var(--ac-muted)] mt-0.5">
                Delivery performance, cold box temperatures, hub order demand, and cash in hand.
              </p>
            </div>
          </div>

          {/* Dataset Switcher & Refresh Button */}
          <div className="flex items-center gap-2 self-start md:self-auto">
            <div className="bg-[var(--ac-raised)] border border-[var(--ac-border)] p-0.5 rounded-md flex items-center text-xs">
              <button
                onClick={() => setSource('benchmark')}
                className={`px-3 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${
                  source === 'benchmark'
                    ? 'bg-[var(--ac-surface)] text-[var(--ac-text-strong)] border border-[var(--ac-border)] shadow-xs'
                    : 'text-[var(--ac-muted)] hover:text-[var(--ac-text-strong)]'
                }`}
              >
                Sample data (test set)
              </button>
              <button
                onClick={() => setSource('live')}
                className={`px-3 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${
                  source === 'live'
                    ? 'bg-[var(--ac-surface)] text-[var(--ac-text-strong)] border border-[var(--ac-border)] shadow-xs'
                    : 'text-[var(--ac-muted)] hover:text-[var(--ac-text-strong)]'
                }`}
              >
                Your live data
              </button>
            </div>

            <button
              onClick={() => fetchAnalytics(source)}
              disabled={loading}
              className="p-2 rounded-md border border-[var(--ac-border)] bg-[var(--ac-surface)] hover:bg-[var(--ac-raised)] text-[var(--ac-muted)] hover:text-[var(--ac-text-strong)] transition-colors cursor-pointer"
              title="Refresh Analytics"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* KPI Cards Ribbon */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-5 pt-5 border-t border-gray-100 dark:border-slate-800">
          <div className="p-3 bg-gray-50 dark:bg-slate-800/50 rounded-xl border border-gray-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-gray-400 mb-1">
              <span className="text-[11px] font-medium">Fleet On-Time %</span>
              <Clock className="w-3.5 h-3.5 text-emerald-500" />
            </div>
            <div className="text-lg font-black text-gray-900 dark:text-white">
              {overview.fleetOnTimePct || 0}%
            </div>
            <div className="text-[11px] text-gray-500 mt-0.5">
              {overview.goodRidersCount || 0} Good • {overview.poorRidersCount || 0} Watch/Poor
            </div>
          </div>

          <div className="p-3 bg-gray-50 dark:bg-slate-800/50 rounded-xl border border-gray-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-gray-400 mb-1">
              <span className="text-[11px] font-medium">COD In Fleet Hand</span>
              <IndianRupee className="w-3.5 h-3.5 text-[var(--ac-text)]" />
            </div>
            <div className="text-lg font-black text-gray-900 dark:text-white">
              ₹{(overview.totalCodCashInHand || 0).toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-gray-500 mt-0.5">
              Across {cash.riders?.length || 0} active couriers
            </div>
          </div>

          <div className="p-3 bg-gray-50 dark:bg-slate-800/50 rounded-xl border border-gray-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-gray-400 mb-1">
              <span className="text-[11px] font-medium">Peak Dispatch</span>
              <TrendingUp className="w-3.5 h-3.5 text-[var(--ac-text)]" />
            </div>
            <div className="text-sm font-black text-gray-900 dark:text-white truncate">
              {demand.peakHours?.[0]?.label ? `${demand.peakHours[0].label} peak` : 'No data yet'}
            </div>
            <div className="text-[11px] text-gray-500 mt-0.5">
              {demand.summary?.ridersNeededAtPeak != null ? `Need ${demand.summary.ridersNeededAtPeak} riders/hub` : 'Not enough data yet'}
            </div>
          </div>

          <div className="p-3 bg-gray-50 dark:bg-slate-800/50 rounded-xl border border-gray-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-gray-400 mb-1">
              <span className="text-[11px] font-medium">Top Hub Area</span>
              <MapPin className="w-3.5 h-3.5 text-red-500" />
            </div>
            <div className="text-sm font-black text-gray-900 dark:text-white truncate">
              {overview.topArea || 'No data yet'}
            </div>
            <div className="text-[11px] text-gray-500 mt-0.5">
              {demand.areas?.[0]?.pct || 0}% of total orders
            </div>
          </div>

          <div className="p-3 bg-gray-50 dark:bg-slate-800/50 rounded-xl border border-gray-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-gray-400 mb-1">
              <span className="text-[11px] font-medium">ID Compliance</span>
              <ShieldCheck className="w-3.5 h-3.5 text-teal-500" />
            </div>
            <div className="text-lg font-black text-gray-900 dark:text-white">
              {idCheck.summary?.passed || 0}/{idCheck.summary?.totalChecked || 0}
            </div>
            <div className="text-[11px] text-gray-500 mt-0.5">
              {idCheck.summary?.totalChecked ? 'Riders passing ID checks' : 'No rider IDs checked yet'}
            </div>
          </div>
        </div>
      </div>

      {/* Sub Tabs Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs" role="tablist">
        {[
          { key: 'report', label: `1. Rider Delivery Times (${riderReport.riders?.length || 0})`, icon: Clock },
          { key: 'demand', label: '2. Area Demand & Peak Hours', icon: BarChart3 },
          { key: 'cash', label: '3. Cash on Delivery (COD)', icon: IndianRupee },
          { key: 'identity', label: '4. Rider ID & License Check', icon: ShieldCheck }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.key;
          return (
            <button
              key={tab.key}
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveSubTab(tab.key as any)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all shrink-0 cursor-pointer border ${
                isActive
                  ? 'bg-[var(--ac-surface)] text-[var(--ac-text-strong)] border-[var(--ac-border-strong)] shadow-xs'
                  : 'bg-transparent text-[var(--ac-muted)] border-transparent hover:text-[var(--ac-text-strong)] hover:bg-[var(--ac-raised)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ========================================================================= */}
      {/* SUB-TAB 1: RIDER ON-TIME PERFORMANCE                                */}
      {/* ========================================================================= */}
      {activeSubTab === 'report' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="font-extrabold text-gray-900 dark:text-white text-sm">
                Rider Delivery Performance
              </h3>
              <p className="text-xs text-gray-500">
                Performance stages: <strong className="text-emerald-600">GOOD (&ge;90%)</strong>, <strong className="text-amber-500">WATCH (75–89%)</strong>, <strong className="text-rose-500">POOR (&lt;75%)</strong>.
              </p>
            </div>
            <div className="text-xs text-gray-500">
              Total Delivered: <strong className="text-gray-900 dark:text-white">{riderReport.summary?.deliveredOrders || 0}</strong>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 dark:bg-slate-800/60 text-gray-500 dark:text-gray-400 font-semibold border-b border-gray-100 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Rider</th>
                  <th className="py-3 px-3">Vehicle</th>
                  <th className="py-3 px-3 text-center">Deliveries</th>
                  <th className="py-3 px-3 text-center">On-Time %</th>
                  <th className="py-3 px-3 text-center">Stage</th>
                  <th className="py-3 px-3 text-right">Order &rarr; Door</th>
                  <th className="py-3 px-3 text-right">Pickup &rarr; Door</th>
                  <th className="py-3 px-3 text-right">Wait After Pack</th>
                  <th className="py-3 px-4 text-right">Cash in Hand</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                {riderReport.riders?.map((rider: any) => (
                  <tr key={rider.riderId} className="hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-gray-900 dark:text-white">{rider.name}</div>
                      <div className="text-[11px] text-gray-400 font-mono">{rider.riderId}</div>
                    </td>
                    <td className="py-3 px-3 text-gray-600 dark:text-gray-300">
                      {rider.vehicle}
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-gray-900 dark:text-white">
                      {rider.deliveries}
                      <span className="text-[11px] text-gray-400 font-normal block">{rider.activeDaysCount} days active</span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="inline-flex items-center gap-1 font-black text-sm">
                        <span className={rider.onTimePct >= 90 ? 'text-emerald-600 dark:text-emerald-400' : rider.onTimePct >= 75 ? 'text-amber-500' : 'text-rose-600'}>
                          {rider.onTimePct}%
                        </span>
                      </div>
                      <span className="text-[11px] text-gray-400 block">{rider.lateDeliveries} late</span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className={`text-xs font-semibold uppercase ${
                        rider.stage === 'GOOD'
                          ? 'text-[var(--ac-green-text)]'
                          : rider.stage === 'WATCH'
                          ? 'text-[var(--ac-amber-text)]'
                          : 'text-[var(--ac-red-text)]'
                      }`}>
                        {rider.stage}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-gray-700 dark:text-gray-300">
                      {rider.avgOrderToDoorMin} min
                      <span className="text-[11px] text-gray-400 block">med: {rider.medianOrderToDoorMin}m</span>
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-gray-700 dark:text-gray-300">
                      {rider.avgPickupToDoorMin} min
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-gray-700 dark:text-gray-300">
                      {rider.avgWaitAfterPackMin} min
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-gray-900 dark:text-white">
                      ₹{(rider.cashInHand || 0).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: FAULT DIAGNOSIS (RIDER VS COOLER)                              */}
      {/* ========================================================================= */}
      {/* SUB-TAB 3: DEMAND HEATMAP & FLEET SIZING                                  */}
      {/* ========================================================================= */}
      {activeSubTab === 'demand' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Orders by Area */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-4 shadow-2xs">
              <h4 className="font-extrabold text-gray-950 dark:text-white text-xs mb-3 flex items-center justify-between">
                <span>Orders by Hub & Geographic Area</span>
                <span className="text-[11px] text-gray-400">Total: {demand.summary?.totalOrders || 0}</span>
              </h4>
              <div className="space-y-3">
                {demand.areas?.map((item: any) => (
                  <div key={item.area} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-gray-800 dark:text-gray-200">{item.area}</span>
                      <span className="text-gray-500">{item.orders} orders ({item.pct}%)</span>
                    </div>
                    <div className="h-2 w-full bg-gray-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#d11243] rounded-full transition-all"
                        style={{ width: `${Math.min(item.pct * 4, 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Peak Hours & Sizing */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-4 shadow-2xs">
              <h4 className="font-extrabold text-gray-950 dark:text-white text-xs mb-3 flex items-center justify-between">
                <span>Hourly Demand Curve & Recommended Couriers</span>
                <span className="text-[11px] text-gray-400">{demand.summary?.ordersPerDay || 0} orders/day</span>
              </h4>
              <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
                {demand.hours?.map((h: any) => (
                  <div key={h.hour} className="p-2.5 rounded-xl bg-gray-50/50 dark:bg-slate-800/40 border border-gray-100 dark:border-slate-800 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-gray-900 dark:text-white w-14">{h.label}</span>
                      <span className="text-gray-500">~{h.perDay} orders/day ({h.totalOrders} total)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-lg text-[11px] font-black bg-[var(--ac-raised)] dark:bg-[var(--ac-raised)] text-[var(--ac-text)] dark:text-[var(--ac-text)]">
                        {h.ridersNeeded} Rider{h.ridersNeeded > 1 ? 's' : ''} needed
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Busiest Area + Time Combinations */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-4 shadow-2xs">
            <h4 className="font-extrabold text-gray-950 dark:text-white text-xs mb-2">
              Top 5 High-Density Dispatch Slots (Hot Zones)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-3">
              {demand.busiestSlots?.map((slot: any, idx: number) => (
                <div key={idx} className="p-3 bg-red-50/50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/40 rounded-xl">
                  <div className="text-xs font-bold text-gray-900 dark:text-white">{slot.slot}</div>
                  <div className="text-sm font-black text-[#d11243] mt-1">{slot.orders} orders</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 4: CASH ON DELIVERY AUDIT                                         */}
      {/* ========================================================================= */}
      {activeSubTab === 'cash' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800">
              <span className="text-xs text-gray-500">Total COD Orders</span>
              <div className="text-xl font-black text-gray-900 dark:text-white mt-1">
                {cash.summary?.totalCodOrders || 0}
              </div>
              <span className="text-[11px] text-gray-400">Delivered: {cash.summary?.deliveredCodOrders || 0}</span>
            </div>
            <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800">
              <span className="text-xs text-gray-500">Total Cash in Hand (Fleet)</span>
              <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                ₹{(cash.summary?.totalCashCollected || 0).toLocaleString('en-IN')}
              </div>
              <span className="text-[11px] text-gray-400">Collected from customers</span>
            </div>
            <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800">
              <span className="text-xs text-gray-500">Cash In Transit (Pending Delivery)</span>
              <div className="text-xl font-black text-amber-500 mt-1">
                ₹{(cash.summary?.totalCashPending || 0).toLocaleString('en-IN')}
              </div>
              <span className="text-[11px] text-gray-400">Awaiting doorstep handover</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 overflow-hidden shadow-2xs">
            <div className="p-4 border-b border-gray-100 dark:border-slate-800">
              <h4 className="font-extrabold text-gray-950 dark:text-white text-xs">
                Per-Rider Cash In Custody Reconciliations
              </h4>
            </div>
            <div className="divide-y divide-gray-100 dark:divide-slate-800">
              {cash.riders?.map((r: any) => (
                <div key={r.riderId} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-gray-900 dark:text-white text-sm">{r.name}</div>
                    <div className="text-[11px] text-gray-500 mt-0.5">
                      {r.delivered} delivered ({r.codOrdersAssigned} assigned) • {r.pending} currently in transit
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-right">
                      <span className="text-gray-400 text-[11px] block">Cash Collected</span>
                      <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                        ₹{(r.cashCollected || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    {r.cashPending > 0 && (
                      <div className="text-right">
                        <span className="text-gray-400 text-[11px] block">To Collect</span>
                        <span className="text-sm font-black text-amber-500">
                          ₹{(r.cashPending || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 5: RIDER ID CHECK (VERHOEFF & PAN)                                */}
      {/* ========================================================================= */}
      {activeSubTab === 'identity' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h4 className="font-extrabold text-gray-950 dark:text-white text-xs">
                Rider ID & Driving License Verification
              </h4>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Checks 12-digit Aadhaar number format, PAN individual card details, and checks for reused IDs across riders.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="font-semibold text-[var(--ac-green-text)]">
                {idCheck.summary?.passed || 0} Passed
              </span>
              <span className="font-semibold text-[var(--ac-amber-text)]">
                {idCheck.summary?.review || 0} Review
              </span>
              <span className="font-semibold text-[var(--ac-red-text)]">
                {idCheck.summary?.failed || 0} Failed
              </span>
            </div>
          </div>

          <div className="divide-y divide-gray-100 dark:divide-slate-800">
            {idCheck.results?.map((rider: any) => (
              <div key={rider.riderId} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-gray-900 dark:text-white text-sm">{rider.name}</span>
                    <span className={`text-xs font-semibold uppercase ${
                      rider.status === 'PASSED'
                        ? 'text-[var(--ac-green-text)]'
                        : rider.status === 'REVIEW'
                        ? 'text-[var(--ac-amber-text)]'
                        : 'text-[var(--ac-red-text)]'
                    }`}>
                      {rider.status}
                    </span>
                  </div>
                  <div className="text-gray-500 text-[11px]">
                    Document: <strong>{rider.idDocType}</strong> ({rider.idNumberMasked}) • Onboarding Approval: <strong>{rider.approvalStatus}</strong>
                  </div>
                  {rider.reasons?.length > 0 && (
                    <div className="text-rose-600 dark:text-rose-400 text-[11px] font-medium">
                      {rider.reasons.join(' ')}
                    </div>
                  )}
                </div>
                <div className="text-right">
                  <span className={`px-2 py-1 rounded-lg text-[11px] font-black ${
                    rider.governmentVerified
                      ? 'bg-[var(--ac-raised)] text-[var(--ac-text)] dark:bg-[var(--ac-raised)] dark:text-[var(--ac-text)]'
                      : 'bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-gray-400'
                  }`}>
                    {rider.governmentVerified ? 'DigiLocker Verified' : 'Manual Upload'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

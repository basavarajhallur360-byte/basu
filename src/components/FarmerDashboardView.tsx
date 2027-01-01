import React, { useCallback, useEffect, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { translateStatus } from '../i18n/translations';
import {
  ApplicationStatus,
  FarmerProfile,
  PaymentStatus,
  PortalNotification,
  ProcurementApplication,
  TractorPoolMatch,
  WarehouseBooking,
} from '../types';
import { AboutView } from './AboutView';
import { DigitalReceiptModal } from './DigitalReceiptModal';
import { GrainGraderPanel } from './GrainGraderPanel';
import { SpeakButton } from './SpeakButton';
import { TokenQrCode } from './TokenQrCode';
import { WarehouseBookingPanel } from './WarehouseBookingPanel';

function paymentBadgeClass(status: PaymentStatus): string {
  switch (status) {
    case 'Completed':
      return 'bg-emerald-50 text-emerald-900 border-emerald-300';
    case 'Processing':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    case 'Cancelled':
      return 'bg-red-50 text-red-900 border-red-300';
    default:
      return 'bg-slate-50 text-slate-700 border-slate-300';
  }
}

const ESCROW_STEPS: ApplicationStatus[] = [
  'Application Submitted',
  'Under Verification',
  'Approved',
  'Scheduled',
  'Weighment Locked',
  'Quality Approved',
  'Payment Sanctioned',
  'Credited via DBT/UPI',
];

export const FarmerDashboardView: React.FC = () => {
  const {
    farmerToken,
    currentFarmer,
    language,
    logoutFarmer,
    navigate,
    refreshSchedules,
    refreshNotifications,
    setSelectedTrackerQuery,
  } = usePortal();

  const [farmer, setFarmer] = useState<FarmerProfile | null>(currentFarmer);
  const [applications, setApplications] = useState<ProcurementApplication[]>([]);
  const [tractorPoolMatches, setTractorPoolMatches] = useState<
    TractorPoolMatch[]
  >([]);
  const [warehouseBookings, setWarehouseBookings] = useState<
    WarehouseBooking[]
  >([]);
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(
    null
  );
  const [cancelReason, setCancelReason] = useState<string>('');
  const [cancellingWhId, setCancellingWhId] = useState<string | null>(null);
  const [whCancelReason, setWhCancelReason] = useState<string>('');
  const [submittingCancel, setSubmittingCancel] = useState<boolean>(false);
  const [dashboardTab, setDashboardTab] = useState<
    'overview' | 'history' | 'about'
  >('overview');
  const [receiptApp, setReceiptApp] = useState<ProcurementApplication | null>(
    null
  );
  const [historyCropFilter, setHistoryCropFilter] = useState<string>('All');
  const [historyPaymentFilter, setHistoryPaymentFilter] = useState<string>('All');
  const [ivrDemoPreview, setIvrDemoPreview] = useState<{
    alert24h: string;
    alert2h: string;
  } | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!farmerToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/farmer/dashboard', {
        headers: { Authorization: `Bearer ${farmerToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          farmer: FarmerProfile;
          applications: ProcurementApplication[];
          tractorPoolMatches: TractorPoolMatch[];
          warehouseBookings?: WarehouseBooking[];
          notifications: PortalNotification[];
        };
        setFarmer(data.farmer);
        setApplications(data.applications);
        setTractorPoolMatches(data.tractorPoolMatches ?? []);
        setWarehouseBookings(data.warehouseBookings ?? []);
        setNotifications(data.notifications);
      }
    } catch {
      setActionError('Unable to reach the server to refresh your dashboard.');
    } finally {
      setLoading(false);
    }
  }, [farmerToken]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleJoinPool = async (applicationId: string) => {
    if (!farmerToken) return;
    try {
      const res = await fetch('/api/farmer/tractor-pool/join', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${farmerToken}`,
        },
        body: JSON.stringify({ applicationId }),
      });
      if (res.ok) {
        setBannerMsg(
          `Shared village tractor-pool confirmed for ${applicationId}. Transport cost reduced by ~28%.`
        );
        await loadDashboard();
      }
    } catch {
      setActionError('Unable to reach the server to join the tractor pool. Please try again.');
    }
  };

  const handlePriorityReschedule = async (app: ProcurementApplication) => {
    if (!farmerToken) return;
    const nextClearDate = app.schedule_last_date ?? '2027-01-14';
    try {
      const res = await fetch('/api/farmer/reschedule', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${farmerToken}`,
        },
        body: JSON.stringify({
          applicationId: app.application_id,
          newDate: nextClearDate,
        }),
      });
      if (res.ok) {
        setBannerMsg(
          `Priority weather reschedule applied for ${app.token_number}: moved to dry window ${nextClearDate}.`
        );
        await loadDashboard();
      }
    } catch {
      setActionError('Unable to reach the server to reschedule. Please try again.');
    }
  };

  const handleToggleIvr = async (app: ProcurementApplication) => {
    if (!farmerToken) return;
    const nextState = !(app.ivr_alerts_enabled === 1);
    try {
      const res = await fetch(
        `/api/farmer/applications/${app.application_id}/ivr`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${farmerToken}`,
          },
          body: JSON.stringify({ enabled: nextState }),
        }
      );
      if (res.ok) {
        if (nextState) {
          setIvrDemoPreview({
            alert24h: `[24h Advance SMS/WhatsApp to +91 ${farmer?.mobile}]: "Reminder: Token ${app.token_number} at ${app.centre_name} is tomorrow (${app.allocated_date ?? app.preferred_date}, ${app.arrival_window ?? '08:00 AM – 10:00 AM'}). Verify moisture < 14% and carry land record copy."`,
            alert2h: `[2h Gate Call & WhatsApp to +91 ${farmer?.mobile}]: "Gate Entry Alert: Your turn for ${app.token_number} begins in 2 hours (${app.arrival_window ?? '08:00 AM – 10:00 AM'}). Proceed with your offline QR pass."`,
          });
        } else {
          setIvrDemoPreview(null);
        }
        await loadDashboard();
      }
    } catch {
      setActionError('Unable to update IVR alert preference right now. Please try again.');
    }
  };

  const handleConfirmCancelOrder = async (app: ProcurementApplication) => {
    if (!farmerToken) return;
    setActionError(null);
    setSubmittingCancel(true);
    try {
      const res = await fetch(
        `/api/farmer/applications/${encodeURIComponent(app.application_id)}/cancel`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${farmerToken}`,
          },
          body: JSON.stringify({ reason: cancelReason }),
        }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setActionError(data.error ?? 'Could not cancel this order.');
        return;
      }
      setCancellingOrderId(null);
      setCancelReason('');
      setBannerMsg(
        `Order ${app.application_id} (${app.token_number}) cancelled. Slot released back to ${app.centre_name}.`
      );
      await Promise.all([
        loadDashboard(),
        refreshSchedules(),
        refreshNotifications(),
      ]);
    } catch {
      setActionError('Network error while cancelling order.');
    } finally {
      setSubmittingCancel(false);
    }
  };

  const handleConfirmCancelWarehouse = async (wb: WarehouseBooking) => {
    if (!farmerToken) return;
    setActionError(null);
    setSubmittingCancel(true);
    try {
      const res = await fetch(
        `/api/farmer/warehouses/${encodeURIComponent(wb.enwr_number)}/cancel`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${farmerToken}`,
          },
          body: JSON.stringify({ reason: whCancelReason }),
        }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setActionError(
          data.error ?? 'Could not cancel this warehouse storage order.'
        );
        return;
      }
      setCancellingWhId(null);
      setWhCancelReason('');
      setBannerMsg(
        `Warehouse storage order ${wb.enwr_number} cancelled and storage capacity restored.`
      );
      await Promise.all([loadDashboard(), refreshNotifications()]);
    } catch {
      setActionError('Network error while cancelling warehouse order.');
    } finally {
      setSubmittingCancel(false);
    }
  };

  const handleDownloadOfflineCard = (app: ProcurementApplication) => {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>AgriProcure Gate Pass ${app.token_number}</title></head><body style="font-family:sans-serif;padding:24px;max-width:520px;margin:auto;border:2px solid #1B5E20;border-radius:12px;">
      <h2 style="color:#1B5E20;margin:0 0 8px;">AgriProcure Offline Gate Pass</h2>
      <p><strong>Application ID:</strong> ${app.application_id}<br><strong>Token Number:</strong> ${app.token_number}<br><strong>Farmer:</strong> ${farmer?.full_name} (${farmer?.farmer_code})<br><strong>Centre:</strong> ${app.centre_name}<br><strong>Crop & Qty:</strong> ${app.crop_name} (${app.quantity_quintals} Qtls)<br><strong>Date & Window:</strong> ${app.allocated_date ?? app.preferred_date} (${app.arrival_window ?? '08:00 AM – 10:00 AM'})<br><strong>Vehicle:</strong> ${app.vehicle_number}</p>
      <p style="background:#F2F5EC;padding:10px;border-radius:6px;word-break:break-all;font-family:monospace;font-size:12px;"><strong>Signed Offline QR Verification String:</strong><br>${app.offline_qr_payload}</p>
    </body></html>`;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AgriProcure-GatePass-${app.token_number}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!farmerToken || !farmer) {
    return (
      <div className="max-w-xl mx-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-8 shadow-sm text-center flex flex-col items-center gap-4">
        <span className="material-symbols-outlined text-[40px] text-light-primary" aria-hidden="true">
          account_circle
        </span>
        <h1 className="font-headline text-[24px] font-bold text-light-on-surface">
          Farmer Dashboard Protected
        </h1>
        <p className="font-body text-[15px] text-light-on-surface-variant">
          Sign in with your registered mobile number to inspect your procurement tokens, tractor-pool matches, J-Form slips, and e-NWR warehouse receipts.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate('login')}
            className="min-h-[46px] px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary font-label text-[15px] font-semibold"
          >
            Farmer Login
          </button>
          <button
            type="button"
            onClick={() => navigate('register')}
            className="min-h-[46px] px-5 py-2.5 rounded-md border border-light-outline text-light-on-surface font-label text-[15px] font-semibold"
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => navigate('about')}
            className="min-h-[46px] px-5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-light-primary font-label text-[15px] font-semibold"
          >
            About Platform
          </button>
        </div>
      </div>
    );
  }

  const latestApp = applications[0] ?? null;

  return (
    <div className="flex flex-col gap-6">
      {/* Farmer Profile Summary */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
          <div>
            <span className="font-label text-[12px] font-semibold text-light-primary block">
              Verified Farmer Dashboard
            </span>
            <h1 className="font-headline text-[24px] md:text-[30px] font-bold text-light-on-surface mt-0.5">
              {farmer.full_name}
            </h1>
            <p className="font-body text-[14px] text-light-on-surface-variant mt-0.5">
              ID:{' '}
              <span className="font-mono font-semibold text-light-primary">
                {farmer.farmer_code}
              </span>{' '}
              · +91 <span className="font-mono tabular-nums">{farmer.mobile}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('apply')}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:bg-forest-emerald whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add_circle
              </span>
              <span>Book New Order</span>
            </button>
            <button
              type="button"
              onClick={logoutFarmer}
              className="min-h-[44px] px-4 py-2 rounded-md border border-light-error/40 text-light-error font-label text-[14px] font-semibold hover:bg-light-error-container"
            >
              Sign Out
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-light-surface-container-low border border-light-outline-variant rounded-lg p-4">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Village / District / State
            </span>
            <span className="font-body text-[15px] font-semibold text-light-on-surface mt-1 block">
              {farmer.village}, {farmer.district}, {farmer.state}
            </span>
          </div>
          <div className="bg-light-surface-container-low border border-light-outline-variant rounded-lg p-4">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Registered Crop &amp; Acreage
            </span>
            <span className="font-body text-[15px] font-semibold text-light-on-surface mt-1 block tabular-nums">
              {farmer.main_crop} · {farmer.land_area_acres} Acres
            </span>
          </div>
          <div className="bg-light-surface-container-low border border-light-outline-variant rounded-lg p-4">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Assigned Procurement Centre
            </span>
            <span className="font-body text-[15px] font-semibold text-light-on-surface mt-1 block">
              {latestApp?.centre_name ?? 'No centre assigned yet'}
            </span>
          </div>
          <div className="bg-light-surface-container-low border border-light-outline-variant rounded-lg p-4">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Latest Token &amp; 2-Hr Window
            </span>
            <span className="font-mono text-[15px] font-semibold text-light-primary mt-1 block tabular-nums">
              {latestApp
                ? `${latestApp.token_number} · ${latestApp.allocated_date ?? latestApp.preferred_date}`
                : 'No active token'}
            </span>
            {latestApp?.arrival_window && (
              <span className="font-body text-[12px] text-light-on-surface-variant">
                {latestApp.arrival_window}
              </span>
            )}
          </div>
        </div>

        {/* Dashboard Section Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-light-surface-container rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setDashboardTab('overview')}
            className={`px-4 py-2 rounded-md font-label text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              dashboardTab === 'overview'
                ? 'bg-white text-light-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Dashboard Overview
          </button>
          <button
            type="button"
            onClick={() => setDashboardTab('history')}
            className={`px-4 py-2 rounded-md font-label text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              dashboardTab === 'history'
                ? 'bg-white text-light-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Procurement History ({applications.length})
          </button>
          <button
            type="button"
            onClick={() => setDashboardTab('about')}
            className={`px-4 py-2 rounded-md font-label text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              dashboardTab === 'about'
                ? 'bg-white text-light-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            About System
          </button>
        </div>
      </section>

      {dashboardTab === 'about' ? (
        <AboutView compact />
      ) : dashboardTab === 'history' ? (
        (() => {
          const cropsInHistory = Array.from(
            new Set(applications.map((a) => a.crop_name))
          );
          const filteredHistory = applications.filter((a) => {
            if (historyCropFilter !== 'All' && a.crop_name !== historyCropFilter) {
              return false;
            }
            const pay = a.payment_status ?? 'Pending';
            if (historyPaymentFilter !== 'All' && pay !== historyPaymentFilter) {
              return false;
            }
            return true;
          });
          const activeApps = applications.filter(
            (a) => a.status !== 'Cancelled' && a.status !== 'Rejected'
          );
          const totalQtls = activeApps.reduce(
            (sum, a) => sum + (a.net_weight_quintals ?? a.quantity_quintals),
            0
          );
          const settledAmount = activeApps
            .filter((a) => (a.payment_status ?? 'Pending') === 'Completed')
            .reduce((sum, a) => sum + (a.net_payable ?? a.estimated_payout), 0);
          const inProgressAmount = activeApps
            .filter((a) => (a.payment_status ?? 'Pending') !== 'Completed')
            .reduce((sum, a) => sum + (a.net_payable ?? a.estimated_payout), 0);

          return (
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
                <div>
                  <h2 className="font-headline text-[22px] font-bold text-light-on-surface">
                    Farmer Procurement History &amp; Receipts
                  </h2>
                  <p className="font-body text-[14px] text-light-on-surface-variant mt-0.5">
                    Complete record of all booked tokens, sold crop quantities, DBT payment statuses, and printable digital receipts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('apply')}
                  className="min-h-[40px] px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:bg-forest-emerald whitespace-nowrap"
                >
                  + Book New Token
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-4">
                  <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
                    Total Orders
                  </span>
                  <span className="font-mono text-[22px] font-bold text-light-on-surface tabular-nums">
                    {applications.length}
                  </span>
                </div>
                <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-4">
                  <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
                    Active Crop Volume
                  </span>
                  <span className="font-mono text-[22px] font-bold text-light-primary tabular-nums">
                    {totalQtls.toFixed(1)} Qtls
                  </span>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4">
                  <span className="font-label text-[12px] font-semibold text-emerald-900 block">
                    DBT Completed
                  </span>
                  <span className="font-mono text-[22px] font-bold text-emerald-900 tabular-nums">
                    ₹{Math.round(settledAmount).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4">
                  <span className="font-label text-[12px] font-semibold text-amber-900 block">
                    Pending / Processing
                  </span>
                  <span className="font-mono text-[22px] font-bold text-amber-900 tabular-nums">
                    ₹{Math.round(inProgressAmount).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={historyCropFilter}
                  onChange={(e) => setHistoryCropFilter(e.target.value)}
                  className="min-h-[40px] rounded-md border border-light-outline bg-white px-3 text-[13px]"
                  aria-label="Filter history by crop"
                >
                  <option value="All">All Crops</option>
                  {cropsInHistory.map((crop) => (
                    <option key={crop} value={crop}>
                      {crop}
                    </option>
                  ))}
                </select>
                <select
                  value={historyPaymentFilter}
                  onChange={(e) => setHistoryPaymentFilter(e.target.value)}
                  className="min-h-[40px] rounded-md border border-light-outline bg-white px-3 text-[13px]"
                  aria-label="Filter history by payment status"
                >
                  <option value="All">All Payment Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Processing">Processing</option>
                  <option value="Completed">Completed</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>

              {filteredHistory.length === 0 ? (
                <div className="py-10 text-center text-light-on-surface-variant text-[14px]">
                  No procurement records match the selected filters.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead>
                      <tr className="border-b border-light-outline-variant font-label text-[12px] font-semibold text-light-on-surface-variant">
                        <th className="py-2.5 pr-3">Token / App ID</th>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Crop &amp; Qty</th>
                        <th className="py-2.5 px-3">Centre</th>
                        <th className="py-2.5 px-3 text-right">Net DBT</th>
                        <th className="py-2.5 px-3">Payment Status</th>
                        <th className="py-2.5 px-3">Order Status</th>
                        <th className="py-2.5 pl-3 text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant tabular-nums">
                      {filteredHistory.map((app) => {
                        const payStatus = app.payment_status ?? 'Pending';
                        return (
                          <tr key={app.application_id}>
                            <td className="py-3 pr-3 whitespace-nowrap">
                              <span className="font-mono font-semibold text-light-primary block">
                                {app.token_number}
                              </span>
                              <span className="font-mono text-[11px] text-light-on-surface-variant">
                                {app.application_id}
                              </span>
                            </td>
                            <td className="py-3 px-3 font-mono whitespace-nowrap">
                              {app.allocated_date ?? app.preferred_date}
                            </td>
                            <td className="py-3 px-3">
                              <span className="font-semibold text-light-on-surface block">
                                {app.crop_name}
                              </span>
                              <span className="font-mono text-[11px] text-light-on-surface-variant">
                                {app.net_weight_quintals ?? app.quantity_quintals} Qtls
                              </span>
                            </td>
                            <td className="py-3 px-3 text-light-on-surface-variant">
                              {app.centre_name}
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-semibold text-light-primary whitespace-nowrap">
                              ₹{(app.net_payable ?? app.estimated_payout).toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded border font-label text-[11px] font-semibold ${paymentBadgeClass(
                                  payStatus
                                )}`}
                              >
                                {payStatus}
                              </span>
                              {app.payment_ref && (
                                <span className="block font-mono text-[10px] text-light-on-surface-variant mt-0.5">
                                  {app.payment_ref}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap text-[12px]">
                              {translateStatus(app.status, language)}
                            </td>
                            <td className="py-3 pl-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setReceiptApp(app)}
                                className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 rounded-md border border-light-primary text-light-primary font-label text-[12px] font-semibold hover:bg-emerald-50"
                              >
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                  receipt_long
                                </span>
                                <span>Receipt</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })()
      ) : (
        <>
          {bannerMsg && (
            <div className="rounded-md bg-light-secondary-container text-light-on-secondary-container px-4 py-3 text-[14px] font-medium">
              {bannerMsg}
            </div>
          )}
          {actionError && (
            <div
              role="alert"
              className="rounded-md border border-light-error bg-light-error-container text-light-on-error-container px-4 py-3 text-[14px] font-medium"
            >
              {actionError}
            </div>
          )}

      {/* Same-Village + Same-Centre + Same-Date Tractor-Pool Banner */}
      {tractorPoolMatches.length > 0 && (
        <section className="bg-harvest-cream border border-harvest-yellow rounded-xl p-5 md:p-6 flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-md bg-harvest-yellow text-on-harvest flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  local_shipping
                </span>
              </div>
              <div>
                <h2 className="font-headline text-[18px] font-bold text-on-harvest">
                  Same-Village &ldquo;Tractor-Pool&rdquo; Ride Share Match Found
                </h2>
                <p className="font-body text-[14px] text-on-harvest/90 mt-0.5">
                  Verified farmers from <strong>{farmer.village}</strong> have tokens for the same procurement centre and date—share a single trolley to split transport costs.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tractorPoolMatches.map((match, i) => {
              const relatedApp = applications.find(
                (a) => a.application_id === match.myApplicationId
              );
              const alreadyJoined = relatedApp?.tractor_pool_joined === 1;
              return (
                <div
                  key={`${match.myApplicationId}-${i}`}
                  className="bg-white border border-harvest-yellow rounded-lg p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="text-[13px]">
                    <p className="font-headline font-bold text-light-on-surface">
                      {match.partnerName} ({match.partnerVillage}) · {match.partnerCrop}
                    </p>
                    <p className="font-body text-light-on-surface-variant">
                      {match.centreName} · <span className="font-mono">{match.scheduledDate}</span> · Vehicle: <span className="font-mono">{match.vehicleNumber}</span> · Est. Savings:{' '}
                      <span className="font-mono font-semibold text-light-primary">
                        ₹{match.estimatedSavingsInr}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={alreadyJoined}
                    onClick={() => void handleJoinPool(match.myApplicationId)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-md font-label text-[13px] font-semibold whitespace-nowrap ${
                      alreadyJoined
                        ? 'bg-light-secondary-container text-light-on-secondary-container'
                        : 'bg-light-primary text-light-on-primary hover:bg-forest-emerald'
                    }`}
                  >
                    {alreadyJoined ? 'Pool Joined' : 'Join Tractor-Pool'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Tokens, 8-Stage DBT Escrow Tracker & Digital J-Forms */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-7 shadow-sm flex flex-col gap-5">
          <div className="border-b border-light-outline-variant pb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-[20px] font-bold text-light-on-surface">
                Your Orders, Tokens &amp; DBT Payment Escrow Tracker
              </h2>
              <p className="font-body text-[14px] text-light-on-surface-variant">
                Book new mandi lots, cancel active orders anytime before J-Form lock, download offline QR passes, or track DBT payout slips.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('apply')}
              className="min-h-[38px] px-3.5 py-1.5 rounded-md border border-light-primary text-light-primary font-label text-[13px] font-semibold hover:bg-light-secondary-container/40 whitespace-nowrap shrink-0"
            >
              + Book Order
            </button>
          </div>

          {ivrDemoPreview && (
            <div className="bg-light-secondary-container text-light-on-secondary-container rounded-lg p-4 text-[13px] flex flex-col gap-2">
              <div className="flex items-center gap-2 font-bold">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  sms
                </span>
                <span>Automated 24-Hour &amp; 2-Hour SMS/WhatsApp/IVR Alerts Active</span>
              </div>
              <p>{ivrDemoPreview.alert24h}</p>
              <p>{ivrDemoPreview.alert2h}</p>
            </div>
          )}

          {loading ? (
            <p className="font-body text-[15px] text-light-on-surface-variant py-6">
              Loading your applications...
            </p>
          ) : applications.length === 0 ? (
            <div className="py-8 text-center flex flex-col items-center gap-3">
              <p className="font-body text-[15px] text-light-on-surface-variant">
                You have not submitted any procurement applications yet.
              </p>
              <button
                type="button"
                onClick={() => navigate('apply')}
                className="min-h-[44px] px-5 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[14px] font-semibold"
              >
                Book Your First Order
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {applications.map((app) => {
                const stepIndex = ESCROW_STEPS.indexOf(app.status);
                const isRejected = app.status === 'Rejected';
                const isCancelled = app.status === 'Cancelled';
                const isCancellable =
                  !isCancelled &&
                  !isRejected &&
                  app.j_form_locked !== 1 &&
                  ![
                    'Weighment Locked',
                    'Quality Approved',
                    'Payment Sanctioned',
                    'Credited via DBT/UPI',
                  ].includes(app.status);
                const hasRainRisk =
                  app.weather_risk === 'Rain Alert' &&
                  !isCancelled &&
                  !isRejected &&
                  app.status !== 'Credited via DBT/UPI' &&
                  app.status !== 'Weighment Locked' &&
                  app.status !== 'Quality Approved';

                const voiceSummary = `Token ${app.token_number} for ${app.crop_name}, ${app.quantity_quintals} quintals at ${app.centre_name}. Date ${app.allocated_date ?? app.preferred_date}, window ${app.arrival_window ?? '08:00 AM to 10:00 AM'}. Status is ${translateStatus(app.status, language)}.`;

                return (
                  <div
                    key={app.application_id}
                    className="border border-light-outline-variant rounded-lg p-5 flex flex-col gap-4 bg-light-surface-container-low"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-[14px]">
                          <span className="font-mono font-semibold text-light-primary tabular-nums">
                            {app.application_id}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-light-on-surface tabular-nums">
                            {app.token_number}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-light-on-surface">
                            {app.crop_name} ({app.quantity_quintals} Qtls)
                          </span>
                        </div>
                        <p className="font-body text-[13px] text-light-on-surface-variant mt-1">
                          {app.centre_name} · Date:{' '}
                          <span className="font-mono tabular-nums">
                            {app.allocated_date ?? app.preferred_date}
                          </span>{' '}
                          ({app.arrival_window ?? '08:00 AM – 10:00 AM'}) · Net DBT:{' '}
                          <span className="font-mono font-semibold text-light-primary tabular-nums">
                            ₹{(app.net_payable ?? app.estimated_payout).toLocaleString('en-IN')}
                          </span>
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded border font-label text-[11px] font-semibold ${paymentBadgeClass(
                              app.payment_status ?? 'Pending'
                            )}`}
                          >
                            Payment: {app.payment_status ?? 'Pending'}
                          </span>
                          {app.payment_ref && (
                            <span className="font-mono text-[11px] text-light-on-surface-variant">
                              UTR / Ref: {app.payment_ref}
                            </span>
                          )}
                        </div>
                      </div>

                      {!isCancelled && !isRejected && (
                        <TokenQrCode
                          value={
                            app.offline_qr_payload ??
                            `${app.application_id}|${app.token_number}`
                          }
                          size={76}
                        />
                      )}
                    </div>

                    {hasRainRisk && (
                      <div className="bg-light-error-container text-light-on-error-container border border-light-error/30 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-[13px]">
                          <strong>Weather Rain Alert ({app.rain_probability ?? 78}%): </strong>
                          Heavy rain predicted around {app.centre_name}. Protect your grain with priority dry-day rescheduling.
                        </div>
                        <button
                          type="button"
                          onClick={() => void handlePriorityReschedule(app)}
                          className="px-3.5 py-1.5 rounded-md bg-light-error text-white font-label text-[12px] font-semibold whitespace-nowrap"
                        >
                          One-Click Priority Reschedule
                        </button>
                      </div>
                    )}

                    {/* Digital Weighbridge, Moisture & Quality Grade Slip */}
                    {app.j_form_locked === 1 && (
                      <div className="bg-white border border-light-secondary/40 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                        <div>
                          <span className="font-semibold text-light-primary block">
                            Digital Weighbridge, Moisture &amp; Grade Receipt (Tamper-Proof J-Form)
                          </span>
                          <span className="font-mono text-light-on-surface tabular-nums">
                            Net Weight: {app.net_weight_quintals} Qtls · Moisture: {app.moisture_reading}% · Grade: {app.quality_grade ?? 'FAQ Grade A'} · Final DBT: ₹{(app.net_payable ?? app.estimated_payout).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <span className="font-mono text-[12px] bg-light-secondary-container text-light-on-secondary-container px-2.5 py-1 rounded">
                          {app.j_form_hash}
                        </span>
                      </div>
                    )}

                    {/* End-to-End DBT/UPI Escrow Tracker */}
                    {isCancelled ? (
                      <div className="rounded-md bg-light-surface-container border border-light-outline-variant text-light-on-surface-variant px-4 py-3 text-[13px] flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-light-error block">
                            Status: {translateStatus('Cancelled', language)}
                          </span>
                          <span>
                            {app.remarks ??
                              'Order cancelled and procurement slot returned to centre schedule.'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate('apply')}
                          className="min-h-[36px] px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-[12px] font-semibold hover:bg-forest-emerald whitespace-nowrap shrink-0"
                        >
                          Book Replacement Order
                        </button>
                      </div>
                    ) : isRejected ? (
                      <div className="rounded-md bg-light-error-container text-light-on-error-container px-4 py-2.5 text-[13px] font-medium">
                        Status: {translateStatus('Rejected', language)} — {app.remarks ?? 'Contact mandi office for details.'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {ESCROW_STEPS.map((step, idx) => {
                          const done = idx <= stepIndex;
                          return (
                            <div
                              key={step}
                              className={`rounded-md px-2 py-2 border text-[11px] font-label font-semibold leading-tight ${
                                done
                                  ? 'bg-light-secondary-container text-light-on-secondary-container border-light-secondary/40'
                                  : 'bg-white text-light-outline border-light-outline-variant'
                              }`}
                            >
                              {translateStatus(step, language)}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Inline Order Cancellation Confirmation */}
                    {cancellingOrderId === app.application_id && (
                      <div className="bg-white border border-light-error/40 rounded-lg p-4 flex flex-col gap-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-headline text-[14px] font-bold text-light-error">
                            Cancel Procurement Order {app.application_id}?
                          </span>
                          <span className="font-body text-[12px] text-light-on-surface-variant">
                            Your mandi slot will be released back to {app.centre_name}.
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            'Vehicle / harvest delayed',
                            'Switching to another mandi',
                            'Storing crop in warehouse instead',
                          ].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setCancelReason(preset)}
                              className={`px-2.5 py-1 rounded-md border text-[12px] font-label font-semibold ${
                                cancelReason === preset
                                  ? 'bg-light-error-container border-light-error text-light-on-error-container'
                                  : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={cancelReason}
                          maxLength={180}
                          onChange={(e) => setCancelReason(e.target.value)}
                          placeholder="Optional cancellation reason (e.g., delayed harvest)"
                          className="min-h-[40px] rounded-md border border-light-outline px-3 py-1.5 font-body text-[13px]"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={submittingCancel}
                            onClick={() => void handleConfirmCancelOrder(app)}
                            className="min-h-[38px] px-4 py-1.5 rounded-md bg-light-error text-white font-label text-[12px] font-semibold hover:opacity-90 disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            {submittingCancel
                              ? 'Cancelling Order...'
                              : 'Confirm Cancel Order'}
                          </button>
                          <button
                            type="button"
                            disabled={submittingCancel}
                            onClick={() => {
                              setCancellingOrderId(null);
                              setCancelReason('');
                            }}
                            className="min-h-[38px] px-4 py-1.5 rounded-md border border-light-outline bg-white text-light-on-surface font-label text-[12px] font-semibold hover:bg-light-surface-container whitespace-nowrap shrink-0"
                          >
                            Keep Order
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Action Row */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <SpeakButton text={voiceSummary} label="Listen" />
                      {!isCancelled && !isRejected && (
                        <>
                          <button
                            type="button"
                            onClick={() => setReceiptApp(app)}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-[12px] font-semibold hover:bg-forest-emerald whitespace-nowrap shrink-0"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              receipt_long
                            </span>
                            <span>Digital Receipt</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadOfflineCard(app)}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-md border border-light-outline bg-white text-light-on-surface font-label text-[12px] font-semibold hover:bg-light-surface-container whitespace-nowrap shrink-0"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              download
                            </span>
                            <span>Offline QR Pass</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleIvr(app)}
                            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-md border font-label text-[12px] font-semibold whitespace-nowrap shrink-0 ${
                              app.ivr_alerts_enabled === 1
                                ? 'bg-harvest-cream text-on-harvest border-harvest-yellow'
                                : 'bg-white text-light-on-surface border-light-outline'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              notifications_active
                            </span>
                            <span>
                              {app.ivr_alerts_enabled === 1
                                ? 'SMS / IVR (24h & 2h): ON'
                                : 'Enable 24h & 2h Alerts'}
                            </span>
                          </button>
                        </>
                      )}
                      {isCancellable &&
                        cancellingOrderId !== app.application_id && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancellingOrderId(app.application_id);
                              setCancelReason('');
                              setActionError(null);
                            }}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-md border border-light-error/45 bg-white text-light-error font-label text-[12px] font-semibold hover:bg-light-error-container whitespace-nowrap shrink-0"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              cancel
                            </span>
                            <span>Cancel Order</span>
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTrackerQuery(app.application_id);
                          navigate('tracker');
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-md border border-light-primary text-light-primary font-label text-[12px] font-semibold hover:bg-light-secondary-container ml-auto whitespace-nowrap shrink-0"
                      >
                        Public Tracker
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Latest Notifications Panel */}
        <div className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
            <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
              Latest Notifications
            </h2>
            <button
              type="button"
              onClick={() => navigate('notifications')}
              className="font-label text-[13px] font-semibold text-light-primary hover:underline"
            >
              See All
            </button>
          </div>
          <div className="divide-y divide-light-outline-variant">
            {notifications.slice(0, 5).map((n) => (
              <div key={n.id} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-[11px] font-semibold text-light-primary">
                    {n.category} · {n.created_at.slice(0, 10)}
                  </span>
                  <SpeakButton text={`${n.title}. ${n.message}`} label="Listen" />
                </div>
                <h3 className="font-headline text-[14px] font-bold text-light-on-surface">
                  {n.title}
                </h3>
                <p className="font-body text-[13px] text-light-on-surface-variant">
                  {n.message}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Active Digital e-NWR Warehouse Receipts */}
      {warehouseBookings.length > 0 && (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-7 shadow-sm flex flex-col gap-4">
          <h2 className="font-headline text-[20px] font-bold text-light-on-surface border-b border-light-outline-variant pb-3">
            Your Digital Warehouse Storage Receipts (e-NWR)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {warehouseBookings.map((wb) => {
              const isWhCancelled = wb.status === 'Cancelled';
              return (
                <div
                  key={wb.enwr_number}
                  className="border border-light-outline-variant rounded-lg p-4 bg-light-surface-container-low flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="text-[13px] flex flex-col gap-1">
                      <span
                        className={`font-mono font-bold text-[15px] ${
                          isWhCancelled ? 'text-light-error' : 'text-light-primary'
                        }`}
                      >
                        {wb.enwr_number} · {wb.status}
                      </span>
                      <span className="font-semibold text-light-on-surface">
                        {wb.warehouse_name} ({wb.warehouse_code})
                      </span>
                      <span className="font-body text-light-on-surface-variant">
                        {wb.crop_name} · {wb.quantity_quintals} Qtls · {wb.duration_months} Mo (Deposit: {wb.deposit_date})
                      </span>
                      <span className="font-mono text-light-primary font-semibold">
                        Eligible Pledge Loan: ₹{wb.estimated_pledge_loan.toLocaleString('en-IN')}
                      </span>
                    </div>
                    {!isWhCancelled && <TokenQrCode value={wb.qr_payload} size={68} />}
                  </div>

                  {!isWhCancelled &&
                    (cancellingWhId === wb.enwr_number ? (
                      <div className="bg-white border border-light-error/40 rounded-md p-3 flex flex-col gap-2">
                        <span className="font-label text-[12px] font-bold text-light-error">
                          Cancel Warehouse Storage {wb.enwr_number}?
                        </span>
                        <input
                          type="text"
                          value={whCancelReason}
                          maxLength={180}
                          onChange={(e) => setWhCancelReason(e.target.value)}
                          placeholder="Optional reason (e.g., selling at mandi instead)"
                          className="min-h-[36px] rounded-md border border-light-outline px-2.5 py-1 text-[12px]"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={submittingCancel}
                            onClick={() => void handleConfirmCancelWarehouse(wb)}
                            className="min-h-[34px] px-3 py-1 rounded-md bg-light-error text-white font-label text-[12px] font-semibold hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
                          >
                            {submittingCancel
                              ? 'Cancelling...'
                              : 'Confirm Cancel'}
                          </button>
                          <button
                            type="button"
                            disabled={submittingCancel}
                            onClick={() => {
                              setCancellingWhId(null);
                              setWhCancelReason('');
                            }}
                            className="min-h-[34px] px-3 py-1 rounded-md border border-light-outline bg-white text-light-on-surface font-label text-[12px] font-semibold whitespace-nowrap"
                          >
                            Keep Booking
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setCancellingWhId(wb.enwr_number);
                            setWhCancelReason('');
                            setActionError(null);
                          }}
                          className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 rounded-md border border-light-error/45 bg-white text-light-error font-label text-[12px] font-semibold hover:bg-light-error-container whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            cancel
                          </span>
                          <span>Cancel Warehouse Order</span>
                        </button>
                      </div>
                    ))}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Warehouse / e-NWR Booking Option */}
      <WarehouseBookingPanel
        defaultCrop={farmer.main_crop}
        onBookingCreated={() => void loadDashboard()}
      />

      {/* AI Grain Quality Pre-Grader */}
      <GrainGraderPanel defaultCrop={farmer.main_crop} />
        </>
      )}

      {receiptApp && (
        <DigitalReceiptModal
          application={receiptApp}
          farmer={farmer}
          onClose={() => setReceiptApp(null)}
        />
      )}
    </div>
  );
};

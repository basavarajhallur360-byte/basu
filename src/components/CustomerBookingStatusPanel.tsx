import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { translateStatus } from '../i18n/translations';
import { ProcurementApplication } from '../types';

type StatusTab = 'All' | 'Active' | 'Completed' | 'Cancelled';

function getBookingStatusStyle(status: string): string {
  switch (status) {
    case 'Credited via DBT/UPI':
    case 'Payment Sanctioned':
    case 'Quality Approved':
    case 'Approved':
      return 'bg-light-secondary-container text-light-on-secondary-container';
    case 'Scheduled':
    case 'Weighment Locked':
      return 'bg-emerald-50 text-emerald-900';
    case 'Application Submitted':
    case 'Under Verification':
      return 'bg-harvest-cream text-on-harvest';
    case 'Cancelled':
    case 'Rejected':
      return 'bg-light-error-container text-light-on-error-container';
    default:
      return 'bg-light-surface-container text-light-on-surface';
  }
}

function getBucket(status: string): StatusTab {
  if (status === 'Cancelled' || status === 'Rejected') return 'Cancelled';
  if (status === 'Credited via DBT/UPI' || status === 'Payment Sanctioned') {
    return 'Completed';
  }
  return 'Active';
}

export const CustomerBookingStatusPanel: React.FC = () => {
  const { navigate, setSelectedTrackerQuery, language } = usePortal();
  const [applications, setApplications] = useState<ProcurementApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<StatusTab>('All');
  const [query, setQuery] = useState('');
  const [lastRefreshed, setLastRefreshed] = useState<string>('');

  const loadBookings = useCallback(async () => {
    setError(null);
    try {
      let res: Response | null = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          res = await fetch('/api/tracker');
          break;
        } catch (err) {
          if (attempt === 0) {
            await new Promise((resolve) => window.setTimeout(resolve, 600));
          } else {
            throw err;
          }
        }
      }
      if (!res || !res.ok) throw new Error('Failed to load bookings');
      const data = (await res.json()) as {
        applications?: ProcurementApplication[];
      };
      setApplications(data.applications ?? []);
      setLastRefreshed(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    } catch {
      setError('Unable to load customer booking statuses right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
    const id = window.setInterval(() => void loadBookings(), 30000);
    return () => window.clearInterval(id);
  }, [loadBookings]);

  const counts = useMemo(() => {
    let active = 0;
    let completed = 0;
    let cancelled = 0;
    for (const app of applications) {
      const b = getBucket(app.status);
      if (b === 'Active') active += 1;
      else if (b === 'Completed') completed += 1;
      else if (b === 'Cancelled') cancelled += 1;
    }
    return { total: applications.length, active, completed, cancelled };
  }, [applications]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return applications.filter((app) => {
      if (tab !== 'All' && getBucket(app.status) !== tab) return false;
      if (
        q &&
        !app.application_id.toLowerCase().includes(q) &&
        !app.token_number.toLowerCase().includes(q) &&
        !app.crop_name.toLowerCase().includes(q) &&
        !(app.farmer_name ?? '').toLowerCase().includes(q) &&
        !(app.centre_name ?? '').toLowerCase().includes(q) &&
        !(app.farmer_district ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [applications, tab, query]);

  return (
    <section
      id="customer-booking-status"
      className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-5 md:p-6 flex flex-col gap-5 scroll-mt-24"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-light-outline-variant pb-4">
        <div>
          <h2 className="font-headline text-[20px] font-bold text-light-on-surface">
            Live Customer Booking Status
          </h2>
          <p className="font-body text-[13px] text-light-on-surface-variant mt-0.5 tabular-nums">
            Real-time order tracking across booked procurement tokens
            {lastRefreshed ? ` · Updated ${lastRefreshed}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadBookings()}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-light-outline bg-white font-label text-[12px] font-semibold text-light-on-surface hover:bg-light-surface-container whitespace-nowrap"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={() => navigate('tracker')}
            className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-label text-[12px] font-semibold hover:bg-forest-emerald whitespace-nowrap"
          >
            Full Tracker →
          </button>
        </div>
      </div>

      {/* Status Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-light-surface-container-low p-3.5">
          <span className="font-label text-[11px] font-semibold text-light-on-surface-variant block">
            Total Bookings
          </span>
          <span className="font-mono text-[22px] font-extrabold text-light-on-surface tabular-nums">
            {counts.total}
          </span>
        </div>
        <div className="rounded-xl bg-light-secondary-container/55 p-3.5">
          <span className="font-label text-[11px] font-semibold text-light-on-secondary-container block">
            Active / Scheduled
          </span>
          <span className="font-mono text-[22px] font-extrabold text-light-primary tabular-nums">
            {counts.active}
          </span>
        </div>
        <div className="rounded-xl bg-emerald-50 p-3.5">
          <span className="font-label text-[11px] font-semibold text-emerald-900 block">
            Paid / Completed
          </span>
          <span className="font-mono text-[22px] font-extrabold text-emerald-900 tabular-nums">
            {counts.completed}
          </span>
        </div>
        <div className="rounded-xl bg-light-error-container/55 p-3.5">
          <span className="font-label text-[11px] font-semibold text-light-on-error-container block">
            Cancelled
          </span>
          <span className="font-mono text-[22px] font-extrabold text-light-error tabular-nums">
            {counts.cancelled}
          </span>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-light-surface-container rounded-lg w-fit">
          {(['All', 'Active', 'Completed', 'Cancelled'] as StatusTab[]).map((tKey) => (
            <button
              key={tKey}
              type="button"
              onClick={() => setTab(tKey)}
              className={`min-h-[34px] px-3 py-1 rounded-md font-label text-[12px] font-semibold whitespace-nowrap transition-colors ${
                tab === tKey
                  ? 'bg-white text-light-primary shadow-xs'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {tKey}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search token, App ID, farmer, crop..."
          aria-label="Search customer bookings"
          className="min-h-[38px] w-full sm:w-[270px] px-3 rounded-lg border border-light-outline bg-white font-body text-[13px] text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
        />
      </div>

      {/* Content */}
      {loading ? (
        <div className="py-8 text-center font-body text-[14px] text-light-on-surface-variant">
          Loading customer booking statuses...
        </div>
      ) : error ? (
        <div className="rounded-xl border border-light-error/30 bg-light-error-container/30 p-5 flex flex-wrap items-center justify-between gap-3">
          <span className="font-body text-[13px] text-light-on-surface">{error}</span>
          <button
            type="button"
            onClick={() => void loadBookings()}
            className="min-h-[36px] px-4 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-label text-[12px] font-semibold"
          >
            Retry
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-8 text-center font-body text-[14px] text-light-on-surface-variant">
          No customer bookings match the selected filter.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-light-outline-variant font-label text-[12px] font-semibold text-light-on-surface-variant">
                <th className="py-2.5 pr-3 whitespace-nowrap">Token / ID</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Customer / District</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Crop &amp; Qty</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Mandi &amp; Date</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Est. Payout</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                <th className="py-2.5 pl-3 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.map((app) => (
                <tr
                  key={app.application_id}
                  className="hover:bg-light-surface-container-low transition-colors"
                >
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <span className="font-mono font-bold text-light-primary block tabular-nums">
                      {app.token_number}
                    </span>
                    <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                      {app.application_id}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-body font-semibold text-light-on-surface block">
                      {app.farmer_name ?? 'Verified Farmer'}
                    </span>
                    <span className="font-body text-[11px] text-light-on-surface-variant">
                      {app.farmer_district ?? ''}
                      {app.farmer_state ? `, ${app.farmer_state}` : ''}
                    </span>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className="font-body font-semibold text-light-on-surface block">
                      {app.crop_name}
                    </span>
                    <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                      {app.quantity_quintals} Qtl
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-body text-light-on-surface block max-w-[200px] truncate">
                      {app.centre_name}
                    </span>
                    <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                      {app.allocated_date ?? app.preferred_date}
                      {app.arrival_window ? ` · ${app.arrival_window}` : ''}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-bold text-light-on-surface tabular-nums whitespace-nowrap">
                    ₹{(app.net_payable ?? app.estimated_payout ?? 0).toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`inline-block px-2.5 py-1 rounded-md font-label text-[11px] font-bold ${getBookingStatusStyle(
                        app.status
                      )}`}
                    >
                      {translateStatus(app.status, language)}
                    </span>
                    {app.cancellation_reason && (
                      <span className="block text-[11px] text-light-error mt-0.5 max-w-[160px] truncate" title={app.cancellation_reason}>
                        Reason: {app.cancellation_reason}
                      </span>
                    )}
                  </td>
                  <td className="py-3 pl-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTrackerQuery(app.application_id);
                        navigate('tracker');
                      }}
                      className="font-label text-[12px] font-semibold text-light-primary hover:underline whitespace-nowrap"
                    >
                      Track →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

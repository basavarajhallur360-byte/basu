import React, { useMemo, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { translateStatus } from '../i18n/translations';
import { QueueStatus } from '../types';

function queueStatusClasses(status: QueueStatus): string {
  switch (status) {
    case 'Active':
      return 'bg-light-secondary-container text-light-on-secondary-container border-light-secondary/35';
    case 'Busy':
      return 'bg-amber-50 text-amber-900 border-amber-400';
    case 'Paused':
      return 'bg-slate-100 text-slate-800 border-slate-300';
    default:
      return 'bg-light-error-container text-light-on-error-container border-light-error/35';
  }
}

export const LiveQueueView: React.FC = () => {
  const { queues, liveStatus, language, t, refreshQueues, navigate } =
    usePortal();

  const [stateFilter, setStateFilter] = useState<string>('All');
  const [districtFilter, setDistrictFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const states = useMemo(
    () => Array.from(new Set(queues.map((q) => q.state))).sort(),
    [queues]
  );

  const districts = useMemo(
    () =>
      Array.from(
        new Set(
          queues
            .filter((q) => stateFilter === 'All' || q.state === stateFilter)
            .map((q) => q.district)
        )
      ).sort(),
    [queues, stateFilter]
  );

  const filtered = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return queues.filter((item) => {
      if (stateFilter !== 'All' && item.state !== stateFilter) return false;
      if (districtFilter !== 'All' && item.district !== districtFilter)
        return false;
      if (statusFilter !== 'All' && item.queue_status !== statusFilter)
        return false;
      if (qLower) {
        const hay =
          `${item.centre_name} ${item.centre_code} ${item.district} ${item.village} ${item.current_token}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });
  }, [queues, stateFilter, districtFilter, statusFilter, searchQuery]);

  const totals = useMemo(() => {
    let waiting = 0;
    let served = 0;
    let counters = 0;
    let activeMandis = 0;
    for (const q of queues) {
      waiting += q.waiting_count;
      served += q.served_today;
      counters += q.active_counters;
      if (q.queue_status === 'Active' || q.queue_status === 'Busy')
        activeMandis++;
    }
    return { waiting, served, counters, activeMandis };
  }, [queues]);

  return (
    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border font-label text-[12px] font-semibold ${
                liveStatus === 'live'
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                  : 'bg-amber-50 text-amber-900 border-amber-300'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  liveStatus === 'live' ? 'bg-light-primary' : 'bg-amber-500'
                }`}
              />
              {liveStatus === 'live' ? 'Live Queue Sync' : 'Reconnecting'}
            </span>
          </div>
          <h1 className="font-headline text-[24px] md:text-[32px] font-bold text-light-on-surface">
            {t.queueLabel}
          </h1>
          <p className="font-body text-[15px] text-light-on-surface-variant">
            Track the currently serving token number, farmers waiting, active weighbridge counters, and estimated wait time at every procurement centre.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void refreshQueues()}
            className="min-h-[42px] px-4 py-2 rounded-md border border-light-outline bg-white text-light-primary font-label text-[13px] font-semibold hover:bg-emerald-50"
          >
            Refresh Queues
          </button>
          <button
            type="button"
            onClick={() => navigate('locator')}
            className="min-h-[42px] px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:bg-forest-emerald"
          >
            Open Centre Map
          </button>
        </div>
      </header>

      {/* Queue KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4">
          <span className="font-label text-[12px] font-semibold text-emerald-900 block">
            Active Mandis
          </span>
          <span className="font-mono text-[24px] font-bold text-light-primary tabular-nums">
            {totals.activeMandis} / {queues.length}
          </span>
        </div>
        <div className="rounded-lg border border-light-outline-variant bg-white p-4">
          <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
            Farmers Waiting Now
          </span>
          <span className="font-mono text-[24px] font-bold text-amber-800 tabular-nums">
            {totals.waiting}
          </span>
        </div>
        <div className="rounded-lg border border-light-outline-variant bg-white p-4">
          <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
            Tokens Served Today
          </span>
          <span className="font-mono text-[24px] font-bold text-light-primary tabular-nums">
            {totals.served}
          </span>
        </div>
        <div className="rounded-lg border border-light-outline-variant bg-white p-4">
          <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
            Active Weighbridge Counters
          </span>
          <span className="font-mono text-[24px] font-bold text-light-on-surface tabular-nums">
            {totals.counters}
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search mandi, district, or token..."
          className="min-h-[44px] rounded-md border border-light-outline bg-white px-3.5 text-[14px]"
        />
        <select
          aria-label="Filter State"
          value={stateFilter}
          onChange={(e) => {
            setStateFilter(e.target.value);
            setDistrictFilter('All');
          }}
          className="min-h-[44px] rounded-md border border-light-outline bg-white px-3.5 text-[14px]"
        >
          <option value="All">All States</option>
          {states.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter District"
          value={districtFilter}
          onChange={(e) => setDistrictFilter(e.target.value)}
          className="min-h-[44px] rounded-md border border-light-outline bg-white px-3.5 text-[14px]"
        >
          <option value="All">All Districts</option>
          {districts.map((dist) => (
            <option key={dist} value={dist}>
              {dist}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter Queue Status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-[44px] rounded-md border border-light-outline bg-white px-3.5 text-[14px]"
        >
          <option value="All">All Queue Statuses</option>
          <option value="Active">{translateStatus('Active', language)}</option>
          <option value="Busy">{translateStatus('Busy', language)}</option>
          <option value="Paused">{translateStatus('Paused', language)}</option>
          <option value="Closed">{translateStatus('Closed', language)}</option>
        </select>
      </div>

      {/* Responsive Table */}
      <div className="overflow-x-auto border border-light-outline-variant rounded-lg">
        <table className="w-full min-w-[820px] text-left border-collapse text-[13px]">
          <thead>
            <tr className="bg-emerald-50 border-b border-light-outline-variant text-[12px] font-label font-semibold text-emerald-950 uppercase tracking-wide">
              <th className="py-3 px-4">Procurement Centre</th>
              <th className="py-3 px-3">Now Serving</th>
              <th className="py-3 px-3 text-right">Waiting</th>
              <th className="py-3 px-3 text-right">Served Today</th>
              <th className="py-3 px-3 text-right">Counters</th>
              <th className="py-3 px-3 text-right">Est. Wait</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-4 text-right">Updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant bg-white">
            {filtered.map((q) => (
              <tr key={q.centre_id} className="hover:bg-emerald-50/35">
                <td className="py-3 px-4">
                  <div className="font-headline font-bold text-light-on-surface">
                    {q.centre_name}
                  </div>
                  <div className="text-[12px] text-light-on-surface-variant">
                    {q.centre_code} · {q.village}, {q.district}, {q.state}
                  </div>
                </td>
                <td className="py-3 px-3 font-mono font-bold text-[15px] text-light-primary tabular-nums whitespace-nowrap">
                  {q.current_token}
                </td>
                <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums">
                  {q.waiting_count}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {q.served_today}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {q.active_counters}
                </td>
                <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                  {q.queue_status === 'Closed'
                    ? '—'
                    : `~${q.estimated_wait_minutes} min`}
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <span
                    className={`inline-flex px-2.5 py-0.5 rounded-md border font-label text-[12px] font-semibold ${queueStatusClasses(
                      q.queue_status
                    )}`}
                  >
                    {translateStatus(q.queue_status, language)}
                  </span>
                </td>
                <td className="py-3 px-4 text-right font-mono text-[11px] text-light-on-surface-variant tabular-nums whitespace-nowrap">
                  {new Date(q.updated_at).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="font-body text-[12px] text-light-on-surface-variant">
        Note: Queue counters start with realistic demonstration baseline figures and update live whenever an authorized mandi admin advances tokens or changes counter capacity.
      </p>
    </div>
  );
};

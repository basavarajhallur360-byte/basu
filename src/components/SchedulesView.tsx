import React, { useMemo, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { classifyCropCategory, getCropImage } from '../data/cropCatalog';
import { CROPS } from '../data/procurementData';
import { translateStatus } from '../i18n/translations';
import {
  CrowdLevel,
  ProcurementScheduleItem,
  ScheduleStatus,
} from '../types';
import { SpeakButton } from './SpeakButton';

interface SchedulesViewProps {
  initialCropFilter?: string;
}

const NON_BOOKABLE_STATUSES = new Set<ScheduleStatus>([
  'Scheduled',
  'Slots Full',
  'Delayed',
  'Completed',
  'Closed',
]);

const ALL_STATUS_FILTERS: ScheduleStatus[] = [
  'Open',
  'Filling Fast',
  'Scheduled',
  'Slots Full',
  'Delayed',
  'Completed',
  'Closed',
];

function getStatusBadgeStyle(status: ScheduleStatus): {
  classes: string;
  icon: string;
} {
  switch (status) {
    case 'Open':
      return {
        classes:
          'bg-light-secondary-container text-light-on-secondary-container border-light-secondary/35',
        icon: 'check_circle',
      };
    case 'Filling Fast':
      return {
        classes: 'bg-harvest-cream text-on-harvest border-harvest-yellow',
        icon: 'trending_up',
      };
    case 'Scheduled':
      return {
        classes: 'bg-emerald-50 text-emerald-900 border-emerald-300',
        icon: 'event',
      };
    case 'Delayed':
      return {
        classes: 'bg-amber-50 text-amber-900 border-amber-400',
        icon: 'schedule',
      };
    case 'Completed':
      return {
        classes: 'bg-slate-100 text-slate-800 border-slate-300',
        icon: 'task_alt',
      };
    case 'Slots Full':
      return {
        classes:
          'bg-light-error-container text-light-on-error-container border-light-error/35',
        icon: 'event_busy',
      };
    default:
      return {
        classes:
          'bg-light-error-container text-light-on-error-container border-light-error/30',
        icon: 'block',
      };
  }
}

function getCrowdBadgeStyle(level: CrowdLevel): {
  classes: string;
  icon: string;
  shortLabel: string;
} {
  if (level === 'Green') {
    return {
      classes:
        'bg-light-secondary-container text-light-on-secondary-container border-light-secondary/30',
      icon: 'verified',
      shortLabel: 'Low',
    };
  }
  if (level === 'Amber') {
    return {
      classes: 'bg-harvest-cream text-on-harvest border-harvest-yellow',
      icon: 'groups',
      shortLabel: 'Moderate',
    };
  }
  return {
    classes:
      'bg-light-error-container text-light-on-error-container border-light-error/30',
    icon: 'warning',
    shortLabel: 'High',
  };
}

function getHistoryActionMeta(action: string): {
  label: string;
  classes: string;
} {
  switch (action) {
    case 'created':
      return {
        label: 'Published',
        classes:
          'bg-light-secondary-container text-light-on-secondary-container border-light-secondary/30',
      };
    case 'status_changed':
      return {
        label: 'Status Change',
        classes: 'bg-amber-50 text-amber-900 border-amber-300',
      };
    case 'centre_updated':
      return {
        label: 'Centre Updated',
        classes: 'bg-emerald-50 text-emerald-900 border-emerald-300',
      };
    case 'weather_updated':
      return {
        label: 'Weather Alert',
        classes:
          'bg-light-error-container text-light-on-error-container border-light-error/30',
      };
    case 'slot_booked':
      return {
        label: 'Slot Booked',
        classes: 'bg-slate-100 text-slate-800 border-slate-300',
      };
    case 'slot_cancelled':
      return {
        label: 'Slot Reopened',
        classes: 'bg-emerald-50 text-emerald-900 border-emerald-200',
      };
    case 'deleted':
      return {
        label: 'Removed',
        classes:
          'bg-light-error-container text-light-on-error-container border-light-error/30',
      };
    default:
      return {
        label: 'Updated',
        classes: 'bg-emerald-50 text-emerald-900 border-emerald-200',
      };
  }
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 16);
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const SchedulesView: React.FC<SchedulesViewProps> = ({
  initialCropFilter = 'All',
}) => {
  const {
    schedules,
    scheduleHistory,
    loadingSchedules,
    liveStatus,
    lastSyncedAt,
    currentFarmer,
    language,
    navigate,
    refreshSchedules,
    refreshScheduleHistory,
    setSelectedScheduleIdForApply,
    addToBag,
    openBag,
  } = usePortal();

  const [cropFilter, setCropFilter] = useState<string>(initialCropFilter);
  const [stateFilter, setStateFilter] = useState<string>('All');
  const [districtFilter, setDistrictFilter] = useState<string>('All');
  const [villageFilter, setVillageFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [sourceFilter, setSourceFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [liveWeatherMap, setLiveWeatherMap] = useState<
    Record<
      number,
      {
        source: string;
        weatherRisk: string;
        rainProbability: number;
        maxTempC: number;
      }
    >
  >({});

  const states = useMemo(
    () => Array.from(new Set(schedules.map((s) => s.state))).sort(),
    [schedules]
  );

  const districts = useMemo(
    () =>
      Array.from(
        new Set(
          schedules
            .filter((s) => stateFilter === 'All' || s.state === stateFilter)
            .map((s) => s.district)
        )
      ).sort(),
    [schedules, stateFilter]
  );

  const villages = useMemo(
    () =>
      Array.from(
        new Set(
          schedules
            .filter(
              (s) =>
                (stateFilter === 'All' || s.state === stateFilter) &&
                (districtFilter === 'All' || s.district === districtFilter)
            )
            .map((s) => s.village)
        )
      ).sort(),
    [schedules, stateFilter, districtFilter]
  );

  const statusCounts = useMemo(() => {
    const counts = {
      total: schedules.length,
      open: 0,
      scheduled: 0,
      slotsFull: 0,
      delayed: 0,
      completed: 0,
      verified: 0,
      demo: 0,
    };
    for (const s of schedules) {
      if (s.status === 'Open' || s.status === 'Filling Fast') counts.open++;
      if (s.status === 'Scheduled') counts.scheduled++;
      if (s.status === 'Slots Full' || s.status === 'Closed') counts.slotsFull++;
      if (s.status === 'Delayed') counts.delayed++;
      if (s.status === 'Completed') counts.completed++;
      if (s.data_source === 'verified_admin') counts.verified++;
      else counts.demo++;
    }
    return counts;
  }, [schedules]);

  const latestScheduleUpdateIso = useMemo(() => {
    let latest = '';
    for (const s of schedules) {
      const ts = s.updated_at ?? '';
      if (ts > latest) latest = ts;
    }
    return latest || lastSyncedAt;
  }, [schedules, lastSyncedAt]);

  const filteredSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schedules.filter((item) => {
      if (cropFilter !== 'All' && item.crop_name !== cropFilter) return false;
      if (stateFilter !== 'All' && item.state !== stateFilter) return false;
      if (districtFilter !== 'All' && item.district !== districtFilter)
        return false;
      if (villageFilter !== 'All' && item.village !== villageFilter)
        return false;
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (
        dateFilter &&
        !(item.start_date <= dateFilter && item.last_date >= dateFilter)
      )
        return false;
      if (
        sourceFilter !== 'All' &&
        (item.data_source ?? 'demonstration') !== sourceFilter
      )
        return false;
      if (q) {
        const hay =
          `${item.crop_name} ${item.centre_name} ${item.centre_code} ${item.state} ${item.district} ${item.village}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    schedules,
    cropFilter,
    stateFilter,
    districtFilter,
    villageFilter,
    statusFilter,
    dateFilter,
    sourceFilter,
    searchQuery,
  ]);

  const hasActiveFilters =
    stateFilter !== 'All' ||
    districtFilter !== 'All' ||
    cropFilter !== 'All' ||
    villageFilter !== 'All' ||
    statusFilter !== 'All' ||
    dateFilter !== '' ||
    sourceFilter !== 'All' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setStateFilter('All');
    setDistrictFilter('All');
    setCropFilter('All');
    setVillageFilter('All');
    setStatusFilter('All');
    setDateFilter('');
    setSourceFilter('All');
    setSearchQuery('');
  };

  const handleBookById = (scheduleId: number) => {
    setSelectedScheduleIdForApply(scheduleId);
    if (currentFarmer) {
      navigate('apply');
    } else {
      navigate('login');
    }
  };

  const handleAddSlotToCart = (item: ProcurementScheduleItem) => {
    const cat = classifyCropCategory(item.crop_name);
    addToBag({
      id: `slot-${item.id}`,
      commodity: item.crop_name,
      category: cat,
      variety: item.start_date,
      state: item.state,
      district: item.district,
      market: item.centre_name,
      modalPrice: item.msp_rate,
      mspRate: item.msp_rate,
      quantityQtl: 10,
      imageUrl: getCropImage(item.crop_name, cat),
      season: item.timings ?? 'Mandi Slot',
      maxMoisturePercent: null,
    });
    openBag();
  };

  const handleCheckWeather = async (item: ProcurementScheduleItem) => {
    try {
      const res = await fetch(`/api/weather/check/${item.id}`);
      if (res.ok) {
        const data = (await res.json()) as {
          source: string;
          weatherRisk: string;
          rainProbability: number;
          maxTempC: number;
        };
        setLiveWeatherMap((prev) => ({ ...prev, [item.id]: data }));
      }
    } catch {
      // Ignore transient network errors during weather lookup
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-6">
        {/* Live Header */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-light-outline-variant pb-5">
          <div className="flex flex-col gap-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-md border font-label text-[12px] font-semibold ${
                  liveStatus === 'live'
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                    : liveStatus === 'reconnecting'
                    ? 'bg-amber-50 text-amber-900 border-amber-300'
                    : 'bg-slate-100 text-slate-700 border-slate-300'
                }`}
              >
                <span
                  className={`inline-block w-2 h-2 rounded-full ${
                    liveStatus === 'live'
                      ? 'bg-light-primary'
                      : liveStatus === 'reconnecting'
                      ? 'bg-amber-500'
                      : 'bg-slate-400'
                  }`}
                />
                {liveStatus === 'live'
                  ? 'Live Auto-Refresh Active'
                  : liveStatus === 'reconnecting'
                  ? 'Reconnecting to Live Feed'
                  : 'Offline'}
              </span>
              <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                Latest update: {formatDateTime(latestScheduleUpdateIso)}
              </span>
            </div>
            <h1 className="font-headline text-[24px] md:text-[32px] font-bold text-light-on-surface leading-tight">
              Live Procurement Schedule Dashboard
            </h1>
            <p className="font-body text-[15px] text-light-on-surface-variant">
              Real-time database-connected schedules by crop, district, village, and procurement centre. Updates appear automatically without reloading the page.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                void refreshSchedules();
                void refreshScheduleHistory();
              }}
              className="min-h-[44px] px-4 py-2 rounded-md border border-light-outline bg-white text-light-primary font-label text-[13px] font-semibold hover:bg-emerald-50 inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                sync
              </span>
              Refresh
            </button>
            <button
              type="button"
              onClick={() => navigate(currentFarmer ? 'apply' : 'register')}
              className="min-h-[44px] px-5 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:bg-forest-emerald transition-colors whitespace-nowrap"
            >
              {currentFarmer ? 'Book Procurement Slot' : 'Register to Book Slot'}
            </button>
          </div>
        </header>

        {/* Data Source Transparency Notice */}
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[13px] text-emerald-950">
          <div className="flex items-start gap-2.5">
            <span
              className="material-symbols-outlined text-[20px] text-light-primary shrink-0 mt-0.5"
              aria-hidden="true"
            >
              verified_user
            </span>
            <p className="font-body leading-snug">
              <strong>Data Transparency:</strong>{' '}
              <span className="font-mono font-semibold tabular-nums">
                {statusCounts.verified}
              </span>{' '}
              schedule(s) are <strong>Admin Verified</strong> updates stored in the database.{' '}
              {statusCounts.demo > 0 && (
                <>
                  <span className="font-mono font-semibold tabular-nums">
                    {statusCounts.demo}
                  </span>{' '}
                  initial row(s) are labeled <strong>Demonstration Data</strong> until verified or updated by an authorized administrator.
                </>
              )}
            </p>
          </div>
        </div>

        {/* Live Status KPI Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            {
              key: 'All',
              label: 'Total Schedules',
              value: statusCounts.total,
              tone: 'text-light-on-surface border-light-outline-variant bg-white',
            },
            {
              key: 'Open',
              label: 'Open / Filling',
              value: statusCounts.open,
              tone: 'text-emerald-900 border-emerald-200 bg-emerald-50/60',
            },
            {
              key: 'Scheduled',
              label: 'Scheduled',
              value: statusCounts.scheduled,
              tone: 'text-emerald-800 border-emerald-200 bg-white',
            },
            {
              key: 'Slots Full',
              label: 'Slots Full',
              value: statusCounts.slotsFull,
              tone: 'text-light-on-error-container border-light-error/25 bg-light-error-container/40',
            },
            {
              key: 'Delayed',
              label: 'Delayed',
              value: statusCounts.delayed,
              tone: 'text-amber-900 border-amber-300 bg-amber-50/60',
            },
            {
              key: 'Completed',
              label: 'Completed',
              value: statusCounts.completed,
              tone: 'text-slate-800 border-slate-200 bg-slate-50',
            },
          ].map((stat) => {
            const active = statusFilter === stat.key;
            return (
              <button
                key={stat.key}
                type="button"
                onClick={() =>
                  setStatusFilter(
                    stat.key === 'All'
                      ? 'All'
                      : statusFilter === stat.key
                      ? 'All'
                      : stat.key
                  )
                }
                className={`text-left rounded-lg border px-4 py-3 transition-colors ${
                  stat.tone
                } ${active ? 'ring-2 ring-light-primary border-light-primary' : 'hover:border-light-primary/60'}`}
              >
                <span className="font-label text-[12px] font-semibold block opacity-85">
                  {stat.label}
                </span>
                <span className="font-mono text-[22px] font-bold tabular-nums mt-0.5 block">
                  {stat.value}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Filter Controls */}
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative flex items-center lg:col-span-2">
              <span
                className="material-symbols-outlined absolute left-3.5 text-light-on-surface-variant text-[20px] pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by crop, district, village, or centre name..."
                className="min-h-[46px] w-full rounded-md border border-light-outline bg-white pl-11 pr-4 py-2 font-body text-[14px] text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by Crop"
              value={cropFilter}
              onChange={(e) => setCropFilter(e.target.value)}
              className="min-h-[46px] rounded-md border border-light-outline bg-white px-3.5 py-2 font-body text-[14px] text-light-on-surface focus:border-light-primary focus:outline-none"
            >
              <option value="All">All Crops</option>
              {CROPS.map((crop) => (
                <option key={crop} value={crop}>
                  {crop}
                </option>
              ))}
            </select>

            <input
              type="date"
              min="2027-01-01"
              aria-label="Filter by Procurement Date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="min-h-[46px] rounded-md border border-light-outline bg-white px-3.5 py-2 font-mono text-[14px] text-light-on-surface focus:border-light-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <select
              aria-label="Filter by State"
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setDistrictFilter('All');
                setVillageFilter('All');
              }}
              className="min-h-[44px] rounded-md border border-light-outline bg-white px-3.5 py-2 font-body text-[14px] text-light-on-surface focus:border-light-primary focus:outline-none"
            >
              <option value="All">All States</option>
              {states.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by District"
              value={districtFilter}
              onChange={(e) => {
                setDistrictFilter(e.target.value);
                setVillageFilter('All');
              }}
              className="min-h-[44px] rounded-md border border-light-outline bg-white px-3.5 py-2 font-body text-[14px] text-light-on-surface focus:border-light-primary focus:outline-none"
            >
              <option value="All">All Districts ({districts.length})</option>
              {districts.map((dist) => (
                <option key={dist} value={dist}>
                  {dist}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Village"
              value={villageFilter}
              onChange={(e) => setVillageFilter(e.target.value)}
              className="min-h-[44px] rounded-md border border-light-outline bg-white px-3.5 py-2 font-body text-[14px] text-light-on-surface focus:border-light-primary focus:outline-none"
            >
              <option value="All">All Villages</option>
              {villages.map((vil) => (
                <option key={vil} value={vil}>
                  {vil}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Live Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[44px] rounded-md border border-light-outline bg-white px-3.5 py-2 font-body text-[14px] text-light-on-surface focus:border-light-primary focus:outline-none"
            >
              <option value="All">All Statuses</option>
              {ALL_STATUS_FILTERS.map((st) => (
                <option key={st} value={st}>
                  {translateStatus(st, language)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Data Source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="min-h-[44px] rounded-md border border-light-outline bg-white px-3.5 py-2 font-body text-[14px] text-light-on-surface focus:border-light-primary focus:outline-none"
            >
              <option value="All">All Sources</option>
              <option value="verified_admin">Admin Verified Only</option>
              <option value="demonstration">Demonstration Data</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="font-mono text-[13px] text-light-on-surface-variant tabular-nums">
              Showing {filteredSchedules.length} of {schedules.length} live procurement schedules
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {states.includes('Karnataka') && stateFilter !== 'Karnataka' && (
                <button
                  type="button"
                  onClick={() => {
                    setStateFilter('Karnataka');
                    setDistrictFilter('All');
                    setVillageFilter('All');
                  }}
                  className="px-3 py-1.5 rounded-md border border-light-primary/40 bg-emerald-50 text-light-primary font-label text-[12px] font-semibold hover:bg-emerald-100 whitespace-nowrap"
                >
                  Karnataka (31 Districts)
                </button>
              )}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3 py-1.5 rounded-md border border-light-outline text-light-on-surface font-label text-[12px] font-semibold hover:bg-light-surface-container whitespace-nowrap"
                >
                  Clear Filters
                </button>
              )}
              <div className="inline-flex rounded-md border border-light-outline overflow-hidden">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`px-3 py-1.5 font-label text-[12px] font-semibold inline-flex items-center gap-1 ${
                    viewMode === 'table'
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-white text-light-on-surface hover:bg-emerald-50'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    table_rows
                  </span>
                  Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`px-3 py-1.5 font-label text-[12px] font-semibold inline-flex items-center gap-1 ${
                    viewMode === 'cards'
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-white text-light-on-surface hover:bg-emerald-50'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    view_agenda
                  </span>
                  Cards
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Schedule Content */}
        {loadingSchedules ? (
          <div className="py-12 text-center font-body text-[15px] text-light-on-surface-variant border-t border-light-outline-variant">
            Loading live procurement schedules...
          </div>
        ) : filteredSchedules.length === 0 ? (
          <div className="py-12 text-center flex flex-col items-center gap-3 border-t border-light-outline-variant">
            <span
              className="material-symbols-outlined text-[36px] text-light-outline"
              aria-hidden="true"
            >
              event_busy
            </span>
            <p className="font-body text-[15px] text-light-on-surface-variant">
              No procurement schedules matched your selected filters.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[42px] px-4 py-2 rounded-md border border-light-outline text-light-primary font-label text-[14px] font-semibold"
            >
              Reset Filters
            </button>
          </div>
        ) : viewMode === 'table' ? (
          <div className="overflow-x-auto border border-light-outline-variant rounded-lg">
            <table className="w-full min-w-[980px] text-left border-collapse">
              <thead>
                <tr className="bg-emerald-50 border-b border-light-outline-variant text-[12px] font-label font-semibold text-emerald-950 uppercase tracking-wide">
                  <th className="py-3 px-4">Crop &amp; Centre</th>
                  <th className="py-3 px-3">Dates &amp; Timings</th>
                  <th className="py-3 px-3 text-right">MSP Rate</th>
                  <th className="py-3 px-3 text-right">Quantity (Qtls)</th>
                  <th className="py-3 px-3">Available Slots</th>
                  <th className="py-3 px-3">Live Status</th>
                  <th className="py-3 px-3">Last Updated</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant bg-white text-[13px]">
                {filteredSchedules.map((item) => {
                  const statusBadge = getStatusBadgeStyle(item.status);
                  const isUnavailable =
                    NON_BOOKABLE_STATUSES.has(item.status) ||
                    item.available_slots <= 0;
                  const slotPct =
                    item.total_slots > 0
                      ? Math.max(
                          0,
                          Math.min(
                            100,
                            Math.round((item.available_slots / item.total_slots) * 100)
                          )
                        )
                      : 0;
                  const isVerified = item.data_source === 'verified_admin';
                  const liveWeather = liveWeatherMap[item.id];
                  const weatherRisk = liveWeather?.weatherRisk ?? item.weather_risk;
                  const rainProb =
                    liveWeather?.rainProbability ?? item.rain_probability;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-emerald-50/35 align-top transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-headline text-[15px] font-bold text-light-on-surface">
                              {item.crop_name}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-label font-semibold ${
                                isVerified
                                  ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                                  : 'bg-slate-50 text-slate-600 border-slate-300'
                              }`}
                            >
                              {isVerified ? 'Admin Verified' : 'Demo Data'}
                            </span>
                          </div>
                          <span className="font-body text-[13px] font-medium text-light-on-surface">
                            {item.centre_name}
                          </span>
                          <span className="font-body text-[12px] text-light-on-surface-variant">
                            {item.centre_code} · {item.village}, {item.district},{' '}
                            {item.state}
                          </span>
                          {item.change_note && (
                            <span className="text-[12px] text-amber-900 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 w-fit mt-0.5">
                              Note: {item.change_note}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleCheckWeather(item)}
                            className={`inline-flex items-center gap-1 w-fit mt-1 px-2 py-0.5 rounded border font-label text-[11px] font-semibold ${
                              weatherRisk === 'Rain Alert'
                                ? 'bg-light-error-container text-light-on-error-container border-light-error/30'
                                : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant hover:text-light-primary'
                            }`}
                          >
                            <span
                              className="material-symbols-outlined text-[13px]"
                              aria-hidden="true"
                            >
                              {weatherRisk === 'Rain Alert' ? 'rainy' : 'wb_sunny'}
                            </span>
                            {weatherRisk === 'Rain Alert'
                              ? `Rain Alert (${rainProb}%)`
                              : `Clear (${rainProb}%)`}
                          </button>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-mono text-[12px] font-semibold text-light-on-surface tabular-nums">
                          {item.start_date}
                        </div>
                        <div className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                          to {item.last_date}
                        </div>
                        <div className="font-body text-[12px] text-light-primary font-medium mt-1">
                          {item.timings || '08:00 AM – 05:00 PM'}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right whitespace-nowrap font-mono font-semibold text-light-primary tabular-nums">
                        ₹{item.msp_rate.toLocaleString('en-IN')}
                      </td>

                      <td className="py-3.5 px-3 text-right whitespace-nowrap font-mono tabular-nums">
                        <div className="font-semibold text-light-on-surface">
                          {(item.procured_quantity_qtls ?? 0).toLocaleString('en-IN')}
                        </div>
                        <div className="text-[11px] text-light-on-surface-variant">
                          / {(item.target_quantity_qtls ?? item.total_slots * 25).toLocaleString('en-IN')} Qtls
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-light-on-surface tabular-nums">
                          {item.available_slots} / {item.total_slots}
                        </div>
                        <div className="w-24 h-1.5 rounded-full bg-slate-200 overflow-hidden mt-1.5">
                          <div
                            className={`h-full rounded-full ${
                              item.available_slots <= 0
                                ? 'bg-light-error'
                                : slotPct <= 25
                                ? 'bg-amber-500'
                                : 'bg-light-primary'
                            }`}
                            style={{ width: `${slotPct}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-light-on-surface-variant mt-1 block">
                          Wait ~{item.wait_minutes}m · {item.crowd_level}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-label text-[12px] font-semibold ${statusBadge.classes}`}
                        >
                          <span
                            className="material-symbols-outlined text-[14px]"
                            aria-hidden="true"
                          >
                            {statusBadge.icon}
                          </span>
                          {translateStatus(item.status, language)}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-mono text-[11px] text-light-on-surface tabular-nums">
                          {formatDateTime(item.updated_at)}
                        </div>
                        <div className="text-[11px] text-light-on-surface-variant mt-0.5">
                          {item.updated_by ?? 'Demo Seed'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex flex-col items-end gap-1.5">
                          <button
                            type="button"
                            disabled={isUnavailable}
                            onClick={() => handleBookById(item.id)}
                            className={`min-h-[38px] px-4 py-1.5 rounded-md font-label text-[13px] font-semibold whitespace-nowrap transition-colors ${
                              isUnavailable
                                ? 'bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed'
                                : 'bg-light-primary text-light-on-primary hover:bg-forest-emerald'
                            }`}
                          >
                            {isUnavailable
                              ? item.available_slots <= 0
                                ? 'Slots Full'
                                : item.status === 'Scheduled'
                                ? 'Opens Soon'
                                : translateStatus(item.status, language)
                              : 'Book Order'}
                          </button>
                          {!isUnavailable && (
                            <button
                              type="button"
                              onClick={() => handleAddSlotToCart(item)}
                              className="min-h-[32px] px-3 py-1 rounded-md border border-light-primary text-light-primary bg-white font-label text-[12px] font-semibold whitespace-nowrap hover:bg-light-secondary-container/40 transition-colors"
                            >
                              + Booking Cart
                            </button>
                          )}
                          {isUnavailable &&
                            item.nearby_alternates &&
                            item.nearby_alternates.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleBookById(
                                    item.nearby_alternates![0].schedule_id
                                  )
                                }
                                className="text-[11px] font-label font-semibold text-light-primary hover:underline"
                              >
                                Switch: {item.nearby_alternates[0].centre_name} (
                                {item.nearby_alternates[0].distance_km} km)
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="divide-y divide-light-outline-variant border-t border-light-outline-variant">
            {filteredSchedules.map((item) => {
              const statusBadge = getStatusBadgeStyle(item.status);
              const crowdBadge = getCrowdBadgeStyle(item.crowd_level);
              const isUnavailable =
                NON_BOOKABLE_STATUSES.has(item.status) ||
                item.available_slots <= 0;
              const isVerified = item.data_source === 'verified_admin';
              const liveWeather = liveWeatherMap[item.id];
              const weatherRisk = liveWeather?.weatherRisk ?? item.weather_risk;
              const rainProb =
                liveWeather?.rainProbability ?? item.rain_probability;

              const spokenSummary = `${item.crop_name} at ${item.centre_name}, ${item.district}. Status ${item.status}. MSP is ${item.msp_rate} rupees per quintal. Dates ${item.start_date} to ${item.last_date}, timings ${item.timings || '8 AM to 5 PM'}. ${item.available_slots} slots open.`;

              return (
                <div key={item.id} className="py-5 flex flex-col gap-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-[13px] text-light-on-surface-variant">
                        <span className="font-mono font-semibold text-light-primary tabular-nums">
                          {item.centre_code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {item.village}, {item.district}, {item.state}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-light-on-surface tabular-nums">
                          {item.start_date} → {item.last_date} ({item.timings || '08:00 AM – 05:00 PM'})
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
                          {item.crop_name} — {item.centre_name}
                        </h2>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-label font-semibold ${
                            isVerified
                              ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                              : 'bg-slate-50 text-slate-600 border-slate-300'
                          }`}
                        >
                          {isVerified ? 'Admin Verified' : 'Demo Data'}
                        </span>
                        <SpeakButton text={spokenSummary} label="Speak" />
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-label text-[12px] font-semibold ${crowdBadge.classes}`}
                        >
                          <span
                            className="material-symbols-outlined text-[15px]"
                            aria-hidden="true"
                          >
                            {crowdBadge.icon}
                          </span>
                          <span>
                            {crowdBadge.shortLabel} Congestion (~{item.wait_minutes}m)
                          </span>
                        </span>

                        <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
                          Updated: {formatDateTime(item.updated_at)}
                        </span>

                        <button
                          type="button"
                          onClick={() => void handleCheckWeather(item)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-label text-[12px] font-semibold ${
                            weatherRisk === 'Rain Alert'
                              ? 'bg-light-error-container text-light-on-error-container border-light-error/40'
                              : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:bg-light-surface-container'
                          }`}
                        >
                          <span
                            className="material-symbols-outlined text-[15px]"
                            aria-hidden="true"
                          >
                            {weatherRisk === 'Rain Alert' ? 'rainy' : 'wb_sunny'}
                          </span>
                          <span>
                            {weatherRisk === 'Rain Alert'
                              ? `Rain Alert (${rainProb}%)`
                              : `Clear (${rainProb}% rain)`}
                          </span>
                        </button>
                      </div>
                      {item.change_note && (
                        <p className="text-[12px] text-amber-900 bg-amber-50 border border-amber-200 rounded px-2.5 py-1 w-fit">
                          Latest note: {item.change_note}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between lg:justify-end gap-5">
                      <div className="text-left lg:text-right">
                        <span className="font-label text-[11px] font-semibold text-light-on-surface-variant block">
                          MSP Rate
                        </span>
                        <span className="font-mono text-[15px] font-semibold text-light-primary tabular-nums">
                          ₹{item.msp_rate.toLocaleString('en-IN')}/Qtl
                        </span>
                      </div>

                      <div className="text-left lg:text-right">
                        <span className="font-label text-[11px] font-semibold text-light-on-surface-variant block">
                          Quantity (Qtls)
                        </span>
                        <span className="font-mono text-[15px] font-semibold text-light-on-surface tabular-nums">
                          {item.procured_quantity_qtls ?? 0} /{' '}
                          {item.target_quantity_qtls ?? item.total_slots * 25}
                        </span>
                      </div>

                      <div className="text-left lg:text-right">
                        <span className="font-label text-[11px] font-semibold text-light-on-surface-variant block">
                          Slots Remaining
                        </span>
                        <span className="font-mono text-[15px] font-semibold text-light-on-surface tabular-nums">
                          {item.available_slots} / {item.total_slots}
                        </span>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border font-label text-[13px] font-semibold whitespace-nowrap ${statusBadge.classes}`}
                      >
                        <span
                          className="material-symbols-outlined text-[16px]"
                          aria-hidden="true"
                        >
                          {statusBadge.icon}
                        </span>
                        <span>{translateStatus(item.status, language)}</span>
                      </span>

                      <button
                        type="button"
                        disabled={isUnavailable}
                        onClick={() => handleBookById(item.id)}
                        className={`min-h-[42px] px-5 py-2 rounded-md font-label text-[14px] font-semibold whitespace-nowrap transition-colors ${
                          isUnavailable
                            ? 'bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed'
                            : 'bg-light-primary text-light-on-primary hover:bg-forest-emerald'
                        }`}
                      >
                        {isUnavailable
                          ? item.available_slots <= 0
                            ? 'Slots Full'
                            : translateStatus(item.status, language)
                          : 'Book Order'}
                      </button>
                      {!isUnavailable && (
                        <button
                          type="button"
                          onClick={() => handleAddSlotToCart(item)}
                          className="min-h-[42px] px-4 py-2 rounded-md border border-light-primary text-light-primary bg-white font-label text-[13px] font-semibold whitespace-nowrap hover:bg-light-secondary-container/40 transition-colors"
                        >
                          + Booking Cart
                        </button>
                      )}
                    </div>
                  </div>

                  {item.nearby_alternates &&
                    item.nearby_alternates.length > 0 && (
                      <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-[13px] text-light-on-surface">
                          <span className="font-semibold text-light-primary">
                            Alternate Open Centres (&lt; 25 km):{' '}
                          </span>
                          {item.nearby_alternates.map((alt, idx) => (
                            <span key={alt.schedule_id}>
                              {idx > 0 ? ' · ' : ''}
                              <span className="font-semibold">
                                {alt.centre_name}
                              </span>{' '}
                              (
                              <span className="font-mono tabular-nums">
                                {alt.distance_km} km
                              </span>
                              ,{' '}
                              <span className="font-mono tabular-nums">
                                {alt.available_slots} slots
                              </span>
                              , ₹{alt.msp_rate.toLocaleString('en-IN')}/Qtl)
                            </span>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleBookById(item.nearby_alternates![0].schedule_id)
                          }
                          className="px-3.5 py-1.5 rounded-md border border-light-primary text-light-primary font-label text-[12px] font-semibold hover:bg-light-secondary-container whitespace-nowrap shrink-0"
                        >
                          Switch ({item.nearby_alternates[0].distance_km} km)
                        </button>
                      </div>
                    )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Schedule Update History Audit Log */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant pb-3">
          <div>
            <h2 className="font-headline text-[20px] font-bold text-light-on-surface">
              Schedule Update History
            </h2>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Permanent database audit log of date changes, slot adjustments, timing updates, status transitions, and centre edits.
            </p>
          </div>
          <span className="font-mono text-[12px] font-semibold text-light-primary tabular-nums">
            {scheduleHistory.length} recent entries
          </span>
        </div>

        {scheduleHistory.length === 0 ? (
          <p className="font-body text-[14px] text-light-on-surface-variant py-4">
            No schedule update history recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-light-outline-variant text-[12px] font-label font-semibold text-light-on-surface-variant">
                  <th className="py-2.5 pr-4">Date &amp; Time</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Crop / Centre</th>
                  <th className="py-2.5 px-3">Update Details</th>
                  <th className="py-2.5 pl-3">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {scheduleHistory.slice(0, 15).map((entry) => {
                  const meta = getHistoryActionMeta(entry.action);
                  return (
                    <tr key={entry.id} className="hover:bg-emerald-50/30">
                      <td className="py-3 pr-4 font-mono text-[12px] text-light-on-surface-variant whitespace-nowrap tabular-nums">
                        {formatDateTime(entry.created_at)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-label font-semibold ${meta.classes}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-semibold text-light-on-surface">
                          {entry.crop_name}
                        </div>
                        <div className="text-[12px] text-light-on-surface-variant">
                          {entry.centre_name}
                          {entry.district ? `, ${entry.district}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-body text-light-on-surface">
                        {entry.summary}
                      </td>
                      <td className="py-3 pl-3 whitespace-nowrap">
                        <span
                          className={`text-[12px] font-label font-semibold ${
                            entry.is_verified === 1
                              ? 'text-light-primary'
                              : 'text-slate-600'
                          }`}
                        >
                          {entry.updated_by}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

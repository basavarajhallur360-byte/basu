import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePortal } from '../context/PortalContext';
import { getDistrictsForState } from '../data/indiaLocations';
import { STATES } from '../data/procurementData';
import { LiveMarketResponse, MarketRateRecord } from '../types';
import { SpeakButton } from './SpeakButton';

function recommendationClass(rec: MarketRateRecord['recommendation']): string {
  switch (rec) {
    case 'Sell in Open Market':
      return 'bg-emerald-50 text-emerald-900 border-emerald-300';
    case 'Sell at Govt MSP':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    default:
      return 'bg-slate-50 text-slate-700 border-slate-300';
  }
}

export const LiveMarketView: React.FC = () => {
  const { navigate, schedules, setSelectedScheduleIdForApply } = usePortal();

  const [data, setData] = useState<LiveMarketResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);

  const [stateFilter, setStateFilter] = useState<string>('All');
  const [districtFilter, setDistrictFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCropId, setSelectedCropId] = useState<string | null>(null);

  const districtOptions = useMemo(
    () => (stateFilter === 'All' ? [] : getDistrictsForState(stateFilter)),
    [stateFilter]
  );

  const fetchRates = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (stateFilter !== 'All') params.set('state', stateFilter);
        if (districtFilter !== 'All') params.set('district', districtFilter);
        if (searchQuery.trim()) params.set('search', searchQuery.trim());

        const res = await fetch(`/api/market/live-rates?${params.toString()}`);
        if (!res.ok) {
          setError('Unable to load live market rates right now.');
          return;
        }
        const json = (await res.json()) as LiveMarketResponse;
        setData(json);
        if (json.records.length > 0 && !selectedCropId) {
          setSelectedCropId(json.records[0].id);
        }
      } catch {
        setError('Network error while connecting to live market service.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [stateFilter, districtFilter, searchQuery, selectedCropId]
  );

  useEffect(() => {
    void fetchRates(false);
  }, [stateFilter, districtFilter, searchQuery]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      void fetchRates(true);
    }, 60000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, fetchRates]);

  const records = data?.records ?? [];
  const selectedRecord =
    records.find((r) => r.id === selectedCropId) ?? records[0] ?? null;

  const mspComparisonData = useMemo(
    () =>
      records
        .filter((r) => r.mspRate !== null && r.modalPrice < 20000)
        .slice(0, 12)
        .map((r) => ({
          crop: r.commodity.split(' (')[0],
          'Govt MSP': r.mspRate ?? 0,
          'Market Modal': r.modalPrice,
        })),
    [records]
  );

  const handleBookForCrop = (cropName: string) => {
    const base = cropName.toLowerCase().split(' (')[0];
    const matched = schedules.find(
      (s) =>
        (s.status === 'Open' || s.status === 'Filling Fast') &&
        s.available_slots > 0 &&
        s.crop_name.toLowerCase().includes(base)
    );
    if (matched) {
      setSelectedScheduleIdForApply(matched.id);
    } else {
      setSelectedScheduleIdForApply(null);
    }
    navigate('apply');
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header & Live Source Banner */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex px-2.5 py-0.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-900 font-label text-[11px] font-semibold">
                {data?.apiConfigured
                  ? 'Live Govt Agmarknet API (data.gov.in)'
                  : 'MSP Baseline + Market Reference (Demo)'}
              </span>
              {data?.lastUpdated && (
                <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                  Updated:{' '}
                  {new Date(data.lastUpdated).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              )}
            </div>
            <h1 className="font-headline text-[24px] md:text-[32px] font-bold text-light-on-surface">
              All-India Live Market Rates &amp; Price Analysis
            </h1>
            <p className="font-body text-[15px] text-light-on-surface-variant">
              Compare Government MSP with mandi Min, Max, and Modal rates across all major crops. Click any crop row to inspect its 7-day trend and selling advice.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoRefresh((prev) => !prev)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-md border font-label text-[12px] font-semibold whitespace-nowrap ${
                autoRefresh
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-white border-light-outline text-light-on-surface-variant'
              }`}
            >
              Auto-Refresh (60s): {autoRefresh ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => void fetchRates(false)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:bg-forest-emerald whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                refresh
              </span>
              <span>Refresh Rates</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
              State / Union Territory
            </span>
            <select
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setDistrictFilter('All');
              }}
              className="min-h-[42px] rounded-md border border-light-outline bg-white px-3 text-[13px]"
            >
              <option value="All">All India (28 States + 8 UTs)</option>
              {STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
              District
            </span>
            <select
              disabled={stateFilter === 'All'}
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="min-h-[42px] rounded-md border border-light-outline bg-white px-3 text-[13px] disabled:bg-light-surface-container"
            >
              <option value="All">All Districts</option>
              {districtOptions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
              Search Crop, Mandi, or Market
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="e.g., Ragi, Tur, Onion, Byadgi, Arecanut, Tumakuru..."
              className="min-h-[42px] rounded-md border border-light-outline bg-white px-3.5 text-[14px]"
            />
          </label>
        </div>

        {/* Summary KPI Strip */}
        {data && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-4">
              <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
                Crops Tracked
              </span>
              <span className="font-mono text-[22px] font-bold text-light-on-surface tabular-nums">
                {data.totalRecords}
              </span>
            </div>
            <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-4">
              <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
                Avg Modal Price
              </span>
              <span className="font-mono text-[22px] font-bold text-light-primary tabular-nums">
                ₹{data.summary.avgModalPrice.toLocaleString('en-IN')}/Qtl
              </span>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4">
              <span className="font-label text-[12px] font-semibold text-emerald-900 block">
                Trading Above MSP
              </span>
              <span className="font-mono text-[22px] font-bold text-emerald-900 tabular-nums">
                {data.summary.aboveMspCount} Crops
              </span>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4">
              <span className="font-label text-[12px] font-semibold text-amber-900 block">
                Below MSP (Use Govt Slot)
              </span>
              <span className="font-mono text-[22px] font-bold text-amber-900 tabular-nums">
                {data.summary.belowMspCount} Crops
              </span>
            </div>
          </div>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-light-error bg-light-error-container px-4 py-3 text-light-on-error-container text-[14px] font-medium"
        >
          {error}
        </div>
      )}

      {/* Charts: MSP vs Market Comparison + Selected Crop 7-Day Trend */}
      {!loading && records.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-3">
            <h2 className="font-headline text-[18px] font-bold text-light-on-surface border-b border-light-outline-variant pb-2">
              MSP vs Open Market Modal Price (₹/Quintal)
            </h2>
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={mspComparisonData}
                  margin={{ top: 8, right: 12, left: 4, bottom: 32 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8DF" />
                  <XAxis
                    dataKey="crop"
                    tick={{ fontSize: 11, fill: '#334155' }}
                    angle={-25}
                    textAnchor="end"
                    interval={0}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#334155' }} />
                  <Tooltip
                    formatter={(value, name) => [
                      `₹${Number(value ?? 0).toLocaleString('en-IN')}/Qtl`,
                      String(name ?? ''),
                    ]}
                  />
                  <Legend verticalAlign="top" />
                  <Bar dataKey="Govt MSP" fill="#1B5E20" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Market Modal" fill="#D97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {selectedRecord && (
            <section className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-3">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-light-outline-variant pb-2">
                <div>
                  <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
                    {selectedRecord.commodity} — 7-Day Trend
                  </h2>
                  <p className="font-body text-[12px] text-light-on-surface-variant">
                    {selectedRecord.market}, {selectedRecord.district} ({selectedRecord.state})
                  </p>
                </div>
                <SpeakButton
                  label="Listen"
                  text={`${selectedRecord.commodity} modal rate at ${selectedRecord.market} is ${selectedRecord.modalPrice} rupees per quintal. ${selectedRecord.advice}`}
                />
              </div>

              <div className="h-[190px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={selectedRecord.trend7d}
                    margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8DF" />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#334155' }} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#334155' }}
                      domain={['auto', 'auto']}
                    />
                    <Tooltip
                      formatter={(value) => [
                        `₹${Number(value ?? 0).toLocaleString('en-IN')}/Qtl`,
                        'Modal Rate',
                      ]}
                    />
                    <Line
                      type="monotone"
                      dataKey="price"
                      stroke="#1B5E20"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#1B5E20' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-3.5 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex px-2.5 py-0.5 rounded border font-label text-[11px] font-semibold ${recommendationClass(
                      selectedRecord.recommendation
                    )}`}
                  >
                    {selectedRecord.recommendation}
                  </span>
                  <span className="font-mono text-[12px] font-bold text-light-primary tabular-nums">
                    Modal: ₹{selectedRecord.modalPrice.toLocaleString('en-IN')}/Qtl
                  </span>
                </div>
                <p className="font-body text-[13px] text-light-on-surface">
                  {selectedRecord.advice}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleBookForCrop(selectedRecord.commodity)}
                    className="min-h-[38px] px-4 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-[12px] font-semibold hover:bg-forest-emerald"
                  >
                    Place Order for {selectedRecord.commodity.split(' (')[0]}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('locator')}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-md border border-light-outline bg-white text-light-on-surface font-label text-[12px] font-semibold hover:bg-light-surface-container"
                  >
                    Find Nearest Mandi
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* All Crop Rates Table */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline-variant pb-3">
          <h2 className="font-headline text-[20px] font-bold text-light-on-surface">
            All Crop Market Rates ({records.length})
          </h2>
          <span className="font-body text-[12px] text-light-on-surface-variant">
            Prices shown in ₹ per Quintal (100 kg). Tap any row to view its 7-day trend.
          </span>
        </div>

        {loading ? (
          <div className="py-10 text-center text-light-on-surface-variant">
            Loading live market rates...
          </div>
        ) : records.length === 0 ? (
          <div className="py-10 text-center text-light-on-surface-variant">
            No crop rates matched your selected filters. Try choosing All India.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-light-outline-variant font-label text-[12px] font-semibold text-light-on-surface-variant">
                  <th className="py-2.5 pr-3">Crop / Variety</th>
                  <th className="py-2.5 px-3">Top Market</th>
                  <th className="py-2.5 px-3 text-right">Min (₹)</th>
                  <th className="py-2.5 px-3 text-right">Max (₹)</th>
                  <th className="py-2.5 px-3 text-right">Modal (₹)</th>
                  <th className="py-2.5 px-3 text-right">Govt MSP</th>
                  <th className="py-2.5 px-3 text-right">Change</th>
                  <th className="py-2.5 px-3">Advice</th>
                  <th className="py-2.5 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant tabular-nums">
                {records.map((r) => {
                  const isSelected = selectedRecord?.id === r.id;
                  const changePos = r.dailyChangePct >= 0;
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedCropId(r.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-emerald-50/70'
                          : 'hover:bg-light-surface-container-low'
                      }`}
                    >
                      <td className="py-3 pr-3">
                        <span className="font-semibold text-light-on-surface block">
                          {r.commodity}
                        </span>
                        <span className="text-[11px] text-light-on-surface-variant">
                          {r.variety} · {r.season}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-light-on-surface block">{r.market}</span>
                        <span className="text-[11px] text-light-on-surface-variant">
                          {r.district}, {r.state}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono">
                        ₹{r.minPrice.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono">
                        ₹{r.maxPrice.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-light-primary">
                        ₹{r.modalPrice.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono">
                        {r.mspRate ? `₹${r.mspRate.toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono font-semibold whitespace-nowrap ${
                          changePos ? 'text-emerald-800' : 'text-red-700'
                        }`}
                      >
                        {changePos ? '+' : ''}
                        {r.dailyChangePct}%
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded border font-label text-[11px] font-semibold ${recommendationClass(
                            r.recommendation
                          )}`}
                        >
                          {r.recommendation}
                        </span>
                      </td>
                      <td
                        className="py-3 pl-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleBookForCrop(r.commodity)}
                          className="min-h-[34px] px-3 py-1 rounded-md bg-light-primary text-light-on-primary font-label text-[12px] font-semibold hover:bg-forest-emerald"
                        >
                          Place Order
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

      {/* Detailed Farmer-Friendly Explanation Section */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-5">
        <div className="border-b border-light-outline-variant pb-3">
          <h2 className="font-headline text-[20px] font-bold text-light-on-surface">
            Simple Guide for Farmers: How to Read Rates &amp; Sell Smartly
          </h2>
          <p className="font-body text-[14px] text-light-on-surface-variant mt-0.5">
            Plain-language explanation of every price and booking option inside AgriProcure.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-[13px]">
          <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col gap-1.5">
            <span className="font-headline font-bold text-light-primary">
              Min, Max &amp; Modal Price
            </span>
            <p className="font-body text-light-on-surface-variant leading-relaxed">
              <strong>Min</strong> is the lowest auction price, <strong>Max</strong> is the top price for best-grade grain, and <strong>Modal</strong> is the most common price paid to farmers today.
            </p>
          </div>
          <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col gap-1.5">
            <span className="font-headline font-bold text-light-primary">
              When to Use Govt MSP
            </span>
            <p className="font-body text-light-on-surface-variant leading-relaxed">
              If the market modal price is below the Government MSP rate, book an AgriProcure MSP slot so you receive guaranteed MSP directly into your bank account with zero commission.
            </p>
          </div>
          <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col gap-1.5">
            <span className="font-headline font-bold text-light-primary">
              Live GPS Location Booking
            </span>
            <p className="font-body text-light-on-surface-variant leading-relaxed">
              On the Selling Place page, tap <strong>Detect My Live Location</strong> to sort open mandis by real distance (km) from your farm and save your pickup coordinates with your token.
            </p>
          </div>
          <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col gap-1.5">
            <span className="font-headline font-bold text-light-primary">
              Cancel Order Anytime
            </span>
            <p className="font-body text-light-on-surface-variant leading-relaxed">
              If prices rise or your tractor is delayed, open <strong>Place / Cancel Order</strong> before weighment, choose a cancellation reason, and cancel immediately — your slot reopens for others.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};

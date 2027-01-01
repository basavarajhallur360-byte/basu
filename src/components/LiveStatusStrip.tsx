import React, { useEffect, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { LiveMarketResponse, MarketRateRecord, RouteView } from '../types';

export const LiveStatusStrip: React.FC = () => {
  const {
    route,
    navigate,
    canGoBack,
    canGoForward,
    previousRoute,
    nextRoute,
    goBack,
    goForward,
    userLocation,
    detectingLocation,
    locationError,
    detectUserLocation,
    t,
  } = usePortal();

  const [now, setNow] = useState<Date>(() => new Date());
  const [rates, setRates] = useState<MarketRateRecord[]>([]);
  const [sourceLabel, setSourceLabel] = useState<string>('Reference');
  const [tickerIdx, setTickerIdx] = useState<number>(0);

  const routeNames: Record<RouteView, string> = {
    home: t.navHome,
    store: t.navStore,
    'mandi-3d': t.navMandi3d,
    schedules: t.navSchedules,
    market: t.navMarket,
    queues: t.navQueues,
    locator: t.navLocator,
    apply: t.navBookOrder,
    tracker: t.navTracker,
    notifications: t.navAlerts,
    about: t.navAbout,
    register: t.navRegister,
    login: t.cardLoginTitle,
    'forgot-password': t.cardLoginTitle,
    dashboard: t.navDashboard,
  };

  // Real-time ticking clock (1s)
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Live market rate feed (auto-refresh every 60s)
  useEffect(() => {
    let active = true;
    const fetchRates = async () => {
      try {
        const res = await fetch('/api/market/live-rates');
        if (!res.ok) return;
        const data = (await res.json()) as LiveMarketResponse;
        if (active && Array.isArray(data.records)) {
          setRates(data.records.slice(0, 12));
          setSourceLabel(data.apiConfigured ? 'Live API' : 'MSP Ref (Demo)');
        }
      } catch {
        // Ignore transient network error
      }
    };
    void fetchRates();
    const refreshId = window.setInterval(() => void fetchRates(), 60000);
    return () => {
      active = false;
      window.clearInterval(refreshId);
    };
  }, []);

  // Rotate featured rate every 4s
  useEffect(() => {
    if (rates.length === 0) return;
    const id = window.setInterval(() => {
      setTickerIdx((prev) => (prev + 1) % rates.length);
    }, 4000);
    return () => window.clearInterval(id);
  }, [rates.length]);

  const dateText = now.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeText = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const activeRate = rates[tickerIdx] ?? null;

  return (
    <div className="bg-light-surface-container-lowest border-b border-light-outline-variant">
      <div className="max-w-[1260px] w-full mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: Slide / Page History Back & Forward Arrows */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            disabled={!canGoBack}
            onClick={goBack}
            title={
              previousRoute ? `Back to ${routeNames[previousRoute]}` : 'No previous page'
            }
            className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-md border font-label text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
              canGoBack
                ? 'border-light-primary/40 bg-light-secondary-container/45 text-light-primary hover:bg-light-secondary-container'
                : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant/50 cursor-not-allowed'
            }`}
          >
            <span aria-hidden="true">←</span>
            <span className="max-w-[140px] truncate">
              {previousRoute ? routeNames[previousRoute] : 'Back'}
            </span>
          </button>

          <button
            type="button"
            disabled={!canGoForward}
            onClick={goForward}
            title={nextRoute ? `Forward to ${routeNames[nextRoute]}` : 'No next page'}
            aria-label={nextRoute ? `Forward to ${routeNames[nextRoute]}` : 'No next page'}
            className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-md border font-label text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
              canGoForward
                ? 'border-light-primary/40 bg-light-secondary-container/45 text-light-primary hover:bg-light-secondary-container'
                : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant/50 cursor-not-allowed'
            }`}
          >
            <span className="hidden sm:inline max-w-[110px] truncate">
              {nextRoute ? routeNames[nextRoute] : 'Next'}
            </span>
            <span aria-hidden="true">→</span>
          </button>

          <span className="hidden md:inline text-light-outline-variant mx-1" aria-hidden="true">
            |
          </span>
          <span className="hidden md:inline font-label text-[12px] font-semibold text-light-on-surface truncate max-w-[160px]">
            {routeNames[route]}
          </span>
        </div>

        {/* Right: Real-Time Date & Time + Live GPS Location + Live Market Rate */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[12px]">
          <div className="inline-flex items-center gap-1.5 text-light-on-surface font-mono tabular-nums whitespace-nowrap">
            <span className="material-symbols-outlined text-[15px] text-light-primary" aria-hidden="true">
              schedule
            </span>
            <span>{dateText}</span>
            <span className="text-light-outline" aria-hidden="true">·</span>
            <span className="font-bold">{timeText}</span>
          </div>

          <button
            type="button"
            onClick={detectUserLocation}
            className="inline-flex items-center gap-1 min-h-[30px] px-2.5 py-0.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:border-light-primary hover:text-light-primary font-label text-[12px] font-semibold whitespace-nowrap transition-colors"
            title="Click to detect your live GPS location"
          >
            <span className="material-symbols-outlined text-[15px] text-light-primary" aria-hidden="true">
              my_location
            </span>
            <span className="max-w-[170px] truncate">
              {detectingLocation
                ? 'Detecting...'
                : userLocation
                ? userLocation.label
                : locationError
                ? 'Retry Location'
                : 'Live Location'}
            </span>
          </button>

          {activeRate && (
            <button
              type="button"
              onClick={() => navigate('market')}
              className="hidden lg:inline-flex items-center gap-1.5 min-h-[30px] px-2.5 py-0.5 rounded-md bg-harvest-cream/70 border border-harvest-yellow/70 text-on-harvest font-mono text-[12px] font-semibold whitespace-nowrap tabular-nums hover:brightness-95 transition-all"
              title="Open Live Market Rates"
            >
              <span className="font-label text-[11px] font-bold">{sourceLabel}:</span>
              <span className="max-w-[130px] truncate font-body font-bold">
                {activeRate.commodity.split(' (')[0]}
              </span>
              <span>₹{activeRate.modalPrice.toLocaleString('en-IN')}/Qtl</span>
              <span
                className={
                  activeRate.dailyChangePct >= 0 ? 'text-light-primary' : 'text-light-error'
                }
              >
                ({activeRate.dailyChangePct >= 0 ? '+' : ''}
                {activeRate.dailyChangePct.toFixed(1)}%)
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

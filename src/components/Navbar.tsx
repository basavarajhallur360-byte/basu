import React from 'react';
import { usePortal } from '../context/PortalContext';
import { LanguageCode, RouteView } from '../types';

interface NavbarProps {
  onOpenSidebar?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenSidebar }) => {
  const {
    route,
    navigate,
    currentFarmer,
    language,
    setLanguage,
    t,
    bagTotalQtl,
    openBag,
  } = usePortal();

  const routeTitles: Record<RouteView, string> = {
    home: t.navHome,
    'mandi-3d': t.navMandi3d,
    schedules: t.navSchedules,
    store: t.navStore,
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

  const quickNavItems: {
    id: RouteView;
    label: string;
    activeMatch: RouteView[];
  }[] = [
    { id: 'store', label: t.navStore, activeMatch: ['store'] },
    { id: 'home', label: t.navHome, activeMatch: ['home'] },
    { id: 'market', label: t.navMarket, activeMatch: ['market'] },
    { id: 'schedules', label: t.navSchedules, activeMatch: ['schedules', 'apply'] },
    { id: 'about', label: t.navAbout, activeMatch: ['about'] },
    currentFarmer
      ? {
          id: 'dashboard',
          label: t.navDashboard,
          activeMatch: ['dashboard'],
        }
      : {
          id: 'tracker',
          label: t.navTracker,
          activeMatch: ['tracker'],
        },
  ];

  return (
    <header className="h-[66px] bg-light-primary-container text-light-on-primary-container border-b border-light-primary sticky top-0 z-30 shadow-sm flex items-center">
      <div className="max-w-[1260px] w-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Mobile Sidebar Trigger + Contextual Breadcrumb / Wordmark */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          {onOpenSidebar && (
            <button
              type="button"
              onClick={onOpenSidebar}
              aria-label="Open navigation sidebar"
              className="lg:hidden inline-flex w-9 h-9 rounded-md bg-light-primary text-light-on-primary items-center justify-center shrink-0 focus-visible:outline-2 focus-visible:outline-harvest-yellow"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                menu
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center gap-2 text-left rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harvest-yellow whitespace-nowrap shrink-0"
          >
            <span className="font-headline text-[17px] font-bold tracking-tight">
              AgriProcure
            </span>
          </button>

          <span className="text-white/45 hidden sm:inline" aria-hidden="true">
            /
          </span>
          <span className="font-label text-[13px] font-semibold text-harvest-cream hidden sm:inline whitespace-nowrap truncate max-w-[180px]">
            {routeTitles[route]}
          </span>
        </div>

        {/* Zone 2: Concise Quick Links on Desktop */}
        <nav
          className="hidden xl:flex items-center gap-1"
          aria-label="Quick Top Navigation"
        >
          {quickNavItems.map((item) => {
            const isActive = item.activeMatch.includes(route);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`px-3 py-1.5 rounded-md font-label text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isActive
                    ? 'bg-light-primary text-light-on-primary'
                    : 'hover:bg-light-primary text-light-on-primary-container'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Language + Admin Portal Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <label className="sr-only" htmlFor="portal-lang-select">
            {t.languageLabel}
          </label>
          <select
            id="portal-lang-select"
            value={language}
            onChange={(e) => setLanguage(e.target.value as LanguageCode)}
            className="min-h-[38px] rounded-md bg-light-primary text-light-on-primary border border-white/25 px-2.5 py-1 font-label text-[13px] font-semibold focus:outline-none focus:ring-2 focus:ring-harvest-yellow"
          >
            <option value="en">English</option>
            <option value="kn">ಕನ್ನಡ (Kannada)</option>
            <option value="hi">हिन्दी (Hindi)</option>
            <option value="mr">मराठी (Marathi)</option>
            <option value="pa">ਪੰਜਾਬੀ (Punjabi)</option>
          </select>

          <button
            type="button"
            onClick={openBag}
            aria-label={`Open Order Bag (${bagTotalQtl} quintals)`}
            className="btn-tactile inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-md bg-harvest-yellow text-on-harvest font-label text-[13px] font-bold hover:brightness-95 whitespace-nowrap shrink-0 tabular-nums"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              shopping_bag
            </span>
            <span>Bag{bagTotalQtl > 0 ? ` (${bagTotalQtl})` : ''}</span>
          </button>
        </div>
      </div>
    </header>
  );
};

import React from 'react';
import { usePortal } from '../context/PortalContext';
import { RouteView } from '../types';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

interface SidebarNavItem {
  id: RouteView;
  label: string;
  icon: string;
  activeMatch: RouteView[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  mobileOpen,
  onCloseMobile,
  collapsed,
  onToggleCollapse,
}) => {
  const {
    route,
    navigate,
    currentFarmer,
    logoutFarmer,
    t,
  } = usePortal();

  const workspaceItems: SidebarNavItem[] = [
    { id: 'store', label: t.navStore, icon: 'storefront', activeMatch: ['store'] },
    { id: 'home', label: t.navHome, icon: 'home', activeMatch: ['home'] },
    {
      id: 'mandi-3d',
      label: t.navMandi3d,
      icon: 'view_in_ar',
      activeMatch: ['mandi-3d'],
    },
    {
      id: 'schedules',
      label: t.navSchedules,
      icon: 'calendar_month',
      activeMatch: ['schedules'],
    },
    {
      id: 'market',
      label: t.navMarket,
      icon: 'monitoring',
      activeMatch: ['market'],
    },
    {
      id: 'queues',
      label: t.navQueues,
      icon: 'queue',
      activeMatch: ['queues'],
    },
    {
      id: 'locator',
      label: t.navLocator,
      icon: 'location_on',
      activeMatch: ['locator'],
    },
    {
      id: 'apply',
      label: t.navBookOrder,
      icon: 'event_available',
      activeMatch: ['apply'],
    },
    {
      id: 'tracker',
      label: t.navTracker,
      icon: 'qr_code_scanner',
      activeMatch: ['tracker'],
    },
    {
      id: 'notifications',
      label: t.navAlerts,
      icon: 'notifications',
      activeMatch: ['notifications'],
    },
  ];

  const portalItems: SidebarNavItem[] = [
    {
      id: 'dashboard',
      label: t.navDashboard,
      icon: 'dashboard',
      activeMatch: ['dashboard'],
    },
    ...(!currentFarmer
      ? [
          {
            id: 'register' as RouteView,
            label: t.navRegister,
            icon: 'how_to_reg',
            activeMatch: ['register'] as RouteView[],
          },
          {
            id: 'login' as RouteView,
            label: t.cardLoginTitle,
            icon: 'login',
            activeMatch: ['login', 'forgot-password'] as RouteView[],
          },
        ]
      : []),
    {
      id: 'about',
      label: t.navAbout,
      icon: 'info',
      activeMatch: ['about'],
    },
  ];

  const handleSelectRoute = (id: RouteView) => {
    navigate(id);
    onCloseMobile();
  };

  const renderNavSection = (heading: string, items: SidebarNavItem[]) => (
    <div className="flex flex-col gap-1">
      {!collapsed && (
        <p className="px-3 pb-1 font-label text-[11px] font-semibold text-light-on-surface-variant">
          {heading}
        </p>
      )}
      {items.map((item) => {
        const isActive = item.activeMatch.includes(route);
        return (
          <button
            key={item.id}
            type="button"
            title={collapsed ? item.label : undefined}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => handleSelectRoute(item.id)}
            className={`w-full min-h-[42px] px-3 py-2 rounded-lg flex items-center gap-3 font-label text-[14px] font-semibold transition-colors whitespace-nowrap ${
              collapsed ? 'justify-center' : 'justify-start'
            } ${
              isActive
                ? 'bg-light-primary text-light-on-primary shadow-xs'
                : 'text-light-on-surface hover:bg-light-surface-container hover:text-light-primary'
            }`}
          >
            <span
              className="material-symbols-outlined text-[20px] shrink-0"
              aria-hidden="true"
            >
              {item.icon}
            </span>
            {!collapsed && <span className="truncate">{item.label}</span>}
          </button>
        );
      })}
    </div>
  );

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between bg-light-surface-container-lowest border-r border-light-outline-variant text-light-on-surface">
      {/* Top Brand + Collapse Control */}
      <div>
        <div
          className={`h-[66px] px-4 border-b border-light-outline-variant flex items-center ${
            collapsed ? 'justify-center' : 'justify-between gap-2'
          }`}
        >
          {!collapsed && (
            <button
              type="button"
              onClick={() => handleSelectRoute('home')}
              className="flex items-center gap-2.5 text-left rounded-md focus-visible:outline-2 focus-visible:outline-light-primary shrink-0"
            >
              <div className="w-9 h-9 rounded-lg bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                <span
                  className="material-symbols-outlined text-[21px]"
                  aria-hidden="true"
                >
                  agriculture
                </span>
              </div>
              <div>
                <span className="font-headline text-[17px] leading-tight font-extrabold text-light-on-surface block whitespace-nowrap">
                  AgriProcure
                </span>
                <span className="font-body text-[11px] text-light-on-surface-variant block whitespace-nowrap">
                  MSP Mandi Portal
                </span>
              </div>
            </button>
          )}

          {/* Desktop collapse toggle */}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex w-9 h-9 rounded-lg border border-light-outline-variant items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              {collapsed ? 'chevron_right' : 'menu_open'}
            </span>
          </button>

          {/* Mobile close button */}
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden inline-flex w-9 h-9 rounded-lg border border-light-outline-variant items-center justify-center text-light-on-surface hover:bg-light-surface-container shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Navigation Links */}
        <nav
          aria-label="Sidebar Navigation"
          className="p-3 flex flex-col gap-5 overflow-y-auto"
        >
          {renderNavSection('Procurement Workspace', workspaceItems)}
          <div className="border-t border-light-outline-variant pt-4">
            {renderNavSection('Dashboard & Platform', portalItems)}
          </div>
        </nav>
      </div>

      {/* Bottom Account / Helpline Card */}
      <div className="p-3 border-t border-light-outline-variant">
        {currentFarmer ? (
          <div
            className={`rounded-xl bg-light-surface-container-low border border-light-outline-variant p-3 flex flex-col gap-2 ${
              collapsed ? 'items-center' : ''
            }`}
          >
            {!collapsed ? (
              <>
                <div className="min-w-0">
                  <p className="font-headline text-[13px] font-bold text-light-on-surface truncate">
                    {currentFarmer.full_name}
                  </p>
                  <p className="font-mono text-[11px] text-light-primary tabular-nums truncate">
                    {currentFarmer.farmer_code} · {currentFarmer.district}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    logoutFarmer();
                    onCloseMobile();
                  }}
                  className="w-full min-h-[34px] px-2.5 py-1 rounded-md border border-light-error/40 text-light-error font-label text-[12px] font-semibold hover:bg-light-error-container"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <button
                type="button"
                title="Farmer Dashboard"
                onClick={() => handleSelectRoute('dashboard')}
                className="w-9 h-9 rounded-lg bg-light-primary text-light-on-primary flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  person
                </span>
              </button>
            )}
          </div>
        ) : !collapsed ? (
          <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-3 flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-light-on-surface-variant">
              Kisan Helpline
            </span>
            <span className="font-mono text-[14px] font-bold text-light-primary tabular-nums">
              1800-180-1551
            </span>
            <span className="font-body text-[11px] text-light-on-surface-variant">
              06:00 AM – 09:00 PM
            </span>
          </div>
        ) : (
          <button
            type="button"
            title={t.navAbout}
            onClick={() => handleSelectRoute('about')}
            className="w-full h-9 rounded-lg border border-light-outline-variant flex items-center justify-center text-light-primary hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              support_agent
            </span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen z-20 ${
          collapsed ? 'w-[76px]' : 'w-[256px]'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation Drawer"
        >
          <div
            className="fixed inset-0 bg-black/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[272px] max-w-[85vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};

import React from 'react';
import { usePortal } from '../context/PortalContext';

export const Footer: React.FC = () => {
  const { navigate, currentFarmer, t } = usePortal();

  return (
    <footer className="border-t border-light-outline-variant bg-light-surface-container-low mt-12">
      <div className="max-w-[1260px] mx-auto px-6 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex flex-col gap-1">
          <span className="font-headline text-[16px] font-bold text-light-on-surface">
            {t.systemTitle}
          </span>
          <span className="font-body text-[13px] text-light-on-surface-variant">
            MSP Procurement Operations · Kisan Helpline: 1800-180-1551 (06:00 AM – 09:00 PM)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-[14px] font-label font-semibold text-light-primary">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="hover:underline whitespace-nowrap shrink-0"
          >
            {t.navHome}
          </button>
          <button
            type="button"
            onClick={() => navigate('mandi-3d')}
            className="hover:underline whitespace-nowrap shrink-0"
          >
            {t.navMandi3d}
          </button>
          <button
            type="button"
            onClick={() => navigate('schedules')}
            className="hover:underline whitespace-nowrap shrink-0"
          >
            {t.navSchedules}
          </button>
          <button
            type="button"
            onClick={() => navigate('tracker')}
            className="hover:underline whitespace-nowrap shrink-0"
          >
            {t.navTracker}
          </button>
          <button
            type="button"
            onClick={() => navigate('notifications')}
            className="hover:underline whitespace-nowrap shrink-0"
          >
            {t.navAlerts}
          </button>
          <button
            type="button"
            onClick={() => navigate('about')}
            className="hover:underline whitespace-nowrap shrink-0"
          >
            {t.navAbout}
          </button>
          <button
            type="button"
            onClick={() => navigate(currentFarmer ? 'dashboard' : 'login')}
            className="hover:underline whitespace-nowrap shrink-0"
          >
            {currentFarmer ? t.navDashboard : t.cardLoginTitle}
          </button>
        </div>
      </div>
    </footer>
  );
};

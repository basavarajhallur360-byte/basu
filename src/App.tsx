/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AboutView } from './components/AboutView';
import { ApplicationTrackerView } from './components/ApplicationTrackerView';
import { ApplyProcurementView } from './components/ApplyProcurementView';
import { CentreLocatorView } from './components/CentreLocatorView';
import { CropStorefrontView } from './components/CropStorefrontView';
import { FarmerDashboardView } from './components/FarmerDashboardView';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { LiveMarketView } from './components/LiveMarketView';
import { LiveQueueView } from './components/LiveQueueView';
import { LiveStatusStrip } from './components/LiveStatusStrip';
import { LoginView } from './components/LoginView';
import { Mandi3DWorkspace } from './components/Mandi3DWorkspace';
import { Navbar } from './components/Navbar';
import { NotificationsView } from './components/NotificationsView';
import { OrderBagDrawer } from './components/OrderBagDrawer';
import { RegisterView } from './components/RegisterView';
import { SchedulesView } from './components/SchedulesView';
import { Sidebar } from './components/Sidebar';
import { PortalProvider, usePortal } from './context/PortalContext';

const PortalShell: React.FC = () => {
  const { route, liveToast, dismissLiveToast, navigate } = usePortal();
  const [scheduleCropFilter, setScheduleCropFilter] = useState<string>('All');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);

  return (
    <div className="min-h-screen flex bg-light-surface text-light-on-surface font-body">
      <Sidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <Navbar onOpenSidebar={() => setMobileSidebarOpen(true)} />
        <LiveStatusStrip />
        <main className="flex-1 max-w-[1260px] w-full mx-auto px-4 sm:px-6 py-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={route}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {route === 'home' && (
                <HomeView
                  onSelectCropSchedule={(crop) => setScheduleCropFilter(crop)}
                />
              )}
              {route === 'mandi-3d' && <Mandi3DWorkspace />}
              {route === 'schedules' && (
                <SchedulesView
                  key={scheduleCropFilter}
                  initialCropFilter={scheduleCropFilter}
                />
              )}
              {route === 'store' && <CropStorefrontView />}
              {route === 'market' && <LiveMarketView />}
              {route === 'queues' && <LiveQueueView />}
              {route === 'locator' && <CentreLocatorView />}
              {route === 'apply' && <ApplyProcurementView />}
              {route === 'tracker' && <ApplicationTrackerView />}
              {route === 'notifications' && <NotificationsView />}
              {route === 'about' && <AboutView />}
              {route === 'register' && <RegisterView />}
              {(route === 'login' || route === 'forgot-password') && (
                <LoginView />
              )}
              {route === 'dashboard' && <FarmerDashboardView />}
            </motion.div>
          </AnimatePresence>
        </main>
        <Footer />
      </div>

      <AnimatePresence>
        {liveToast && (
          <motion.div
            key={liveToast.eventId}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.2 }}
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 max-w-sm w-[calc(100vw-2.5rem)] rounded-xl border border-light-primary/40 bg-light-surface-container-lowest shadow-lg p-4 flex flex-col gap-2"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-light-primary shrink-0" />
                <span className="font-label text-[12px] font-bold uppercase tracking-wide text-light-primary">
                  {liveToast.type === 'centre:updated'
                    ? 'Centre Details Updated'
                    : liveToast.type === 'notification:created'
                    ? 'Live Farmer Alert'
                    : liveToast.type === 'queue:updated'
                    ? 'Live Mandi Queue Update'
                    : liveToast.type === 'payment:updated'
                    ? 'DBT Payment Status Update'
                    : 'Live Schedule Update'}
                </span>
              </div>
              <button
                type="button"
                onClick={dismissLiveToast}
                aria-label="Dismiss live update"
                className="text-light-on-surface-variant hover:text-light-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <p className="font-body text-[13px] text-light-on-surface leading-snug">
              {liveToast.summary}
            </p>
            <div className="flex items-center justify-between pt-1">
              <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                {new Date(liveToast.timestamp).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>
              {liveToast.type === 'queue:updated' && route !== 'queues' ? (
                <button
                  type="button"
                  onClick={() => {
                    dismissLiveToast();
                    navigate('queues');
                  }}
                  className="font-label text-[12px] font-semibold text-light-primary hover:underline"
                >
                  View Live Queue
                </button>
              ) : liveToast.type === 'payment:updated' && route !== 'dashboard' ? (
                <button
                  type="button"
                  onClick={() => {
                    dismissLiveToast();
                    navigate('dashboard');
                  }}
                  className="font-label text-[12px] font-semibold text-light-primary hover:underline"
                >
                  View Payment Status
                </button>
              ) : (
                route !== 'schedules' && (
                  <button
                    type="button"
                    onClick={() => {
                      dismissLiveToast();
                      navigate('schedules');
                    }}
                    className="font-label text-[12px] font-semibold text-light-primary hover:underline"
                  >
                    View Live Schedule
                  </button>
                )
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <OrderBagDrawer />
    </div>
  );
};

export default function App() {
  return (
    <PortalProvider>
      <PortalShell />
    </PortalProvider>
  );
}

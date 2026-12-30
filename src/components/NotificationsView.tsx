import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { NotificationCategory, SmsLogItem } from '../types';
import { SpeakButton } from './SpeakButton';

const CATEGORIES: ('All' | NotificationCategory)[] = [
  'All',
  'New Schedule',
  'Weather & Date Update',
  'Token Confirmation',
  'Centre Guidelines',
];

function categoryIcon(category: NotificationCategory): string {
  switch (category) {
    case 'New Schedule':
      return 'calendar_add_on';
    case 'Weather & Date Update':
      return 'wb_cloudy';
    case 'Token Confirmation':
      return 'confirmation_number';
    case 'Centre Guidelines':
      return 'menu_book';
  }
}

export const NotificationsView: React.FC = () => {
  const { notifications, refreshNotifications, farmerToken, adminToken } =
    usePortal();
  const [selectedCategory, setSelectedCategory] = useState<
    'All' | NotificationCategory
  >('All');
  const [smsLogs, setSmsLogs] = useState<SmsLogItem[]>([]);
  const [smsLoading, setSmsLoading] = useState<boolean>(false);

  const loadSmsLogs = useCallback(async () => {
    setSmsLoading(true);
    try {
      const token = adminToken ?? farmerToken;
      const res = await fetch('/api/sms-logs', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (res.ok) {
        const data = (await res.json()) as { logs: SmsLogItem[] };
        setSmsLogs(data.logs ?? []);
      }
    } catch {
      // Keep previous logs if offline
    } finally {
      setSmsLoading(false);
    }
  }, [adminToken, farmerToken]);

  useEffect(() => {
    void loadSmsLogs();
  }, [loadSmsLogs, notifications.length]);

  // Automated SMS / WhatsApp / Missed-Call Alert Simulator (24h & 2h Reminders)
  const [ivrMobile, setIvrMobile] = useState('9812456789');
  const [ivrToken, setIvrToken] = useState('TKN-501');
  const [ivrChannel, setIvrChannel] = useState<'WhatsApp' | 'SMS' | 'IVR Call'>(
    'WhatsApp'
  );
  const [ivrEnabled, setIvrEnabled] = useState(true);

  const filtered = useMemo(() => {
    if (selectedCategory === 'All') return notifications;
    return notifications.filter((n) => n.category === selectedCategory);
  }, [notifications, selectedCategory]);

  const cleanPhone =
    ivrMobile.replace(/\D/g, '').slice(0, 10) || '9812456789';

  const reminder24hText = `24-Hour Reminder (${ivrChannel}) for +91 ${cleanPhone}: Token ${ivrToken} at Karnal New Grain Market is scheduled tomorrow (08:00 AM – 10:00 AM). Confirm grain moisture < 14% and carry your land record copy.`;
  const reminder2hText = `2-Hour Gate Alert (${ivrChannel}) for +91 ${cleanPhone}: Gate entry for token ${ivrToken} begins in 2 hours (08:00 AM – 10:00 AM). Show your Offline QR Pass at Gate 2.`;

  return (
    <div className="flex flex-col gap-6">
      {/* SMS / Missed-Call & WhatsApp Alert Simulator (24h & 2h) */}
      <section className="bg-harvest-cream border border-harvest-yellow rounded-xl p-6 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-md bg-harvest-yellow text-on-harvest flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                phone_in_talk
              </span>
            </div>
            <div>
              <h2 className="font-headline text-[18px] font-bold text-on-harvest">
                SMS, WhatsApp &amp; Missed-Call Alert Simulator (24h &amp; 2h)
              </h2>
              <p className="font-body text-[14px] text-on-harvest/90 mt-0.5">
                Built for rural feature phones &amp; low-connectivity zones — automatically sends reminders 24 hours and 2 hours before scheduled gate entry time.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIvrEnabled((prev) => !prev)}
            className={`min-h-[40px] px-4 py-1.5 rounded-md font-label text-[13px] font-semibold border whitespace-nowrap shrink-0 ${
              ivrEnabled
                ? 'bg-light-primary text-light-on-primary border-light-primary'
                : 'bg-white text-light-on-surface border-light-outline'
            }`}
          >
            {ivrEnabled ? '24h & 2h Alerts: ENABLED' : 'Alerts: PAUSED'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <label className="md:col-span-4 flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-on-harvest">
              Farmer Mobile Number
            </span>
            <input
              type="tel"
              value={ivrMobile}
              onChange={(e) => setIvrMobile(e.target.value)}
              className="min-h-[42px] rounded-md border border-harvest-yellow bg-white px-3 font-mono text-[14px]"
            />
          </label>
          <label className="md:col-span-3 flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-on-harvest">
              Token Number
            </span>
            <input
              type="text"
              value={ivrToken}
              onChange={(e) => setIvrToken(e.target.value)}
              className="min-h-[42px] rounded-md border border-harvest-yellow bg-white px-3 font-mono text-[14px]"
            />
          </label>
          <label className="md:col-span-3 flex flex-col gap-1">
            <span className="font-label text-[12px] font-semibold text-on-harvest">
              Alert Channel
            </span>
            <select
              value={ivrChannel}
              onChange={(e) =>
                setIvrChannel(e.target.value as 'WhatsApp' | 'SMS' | 'IVR Call')
              }
              className="min-h-[42px] rounded-md border border-harvest-yellow bg-white px-3 font-body text-[14px]"
            >
              <option value="WhatsApp">WhatsApp Confirmation</option>
              <option value="SMS">Rural Feature-Phone SMS</option>
              <option value="IVR Call">Missed-Call / Automated IVR</option>
            </select>
          </label>
          <div className="md:col-span-2 flex justify-end">
            <SpeakButton
              text={`${reminder24hText} ${reminder2hText}`}
              label="Play Voice"
            />
          </div>
        </div>

        {ivrEnabled && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-white border border-harvest-yellow rounded-lg p-4 text-[13px] font-body text-light-on-surface">
              <span className="font-label text-[12px] font-semibold text-light-primary block mb-1">
                24-Hour Advance Reminder ({ivrChannel}):
              </span>
              {reminder24hText}
            </div>
            <div className="bg-white border border-harvest-yellow rounded-lg p-4 text-[13px] font-body text-light-on-surface">
              <span className="font-label text-[12px] font-semibold text-light-primary block mb-1">
                2-Hour Gate Entry Call ({ivrChannel}):
              </span>
              {reminder2hText}
            </div>
          </div>
        )}
      </section>

      {/* Main Notifications Feed */}
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-6">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
          <div>
            <h1 className="font-headline text-[24px] md:text-[32px] font-bold text-light-on-surface">
              Notifications &amp; Announcements
            </h1>
            <p className="font-body text-[16px] text-light-on-surface-variant mt-1">
              Official updates on new procurement schedules, weather rescheduling, token confirmations, and mandi guidelines. Tap Listen to hear any alert aloud.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshNotifications()}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-md border border-light-outline text-light-on-surface font-label text-[14px] font-semibold hover:bg-light-surface-container whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              refresh
            </span>
            <span>Refresh Feed</span>
          </button>
        </header>

        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-light-surface-container rounded-lg w-fit">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 rounded-md font-label text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-light-primary shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 text-center text-light-on-surface-variant">
            No notifications found in this category.
          </div>
        ) : (
          <div className="divide-y divide-light-outline-variant border-t border-light-outline-variant">
            {filtered.map((item) => (
              <article key={item.id} className="py-5 flex items-start gap-4">
                <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0 mt-0.5">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {categoryIcon(item.category)}
                  </span>
                </div>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[12px] text-light-on-surface-variant">
                      <span className="font-semibold text-light-primary">
                        {item.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {item.created_at.slice(0, 10)}
                      </span>
                      {item.target_farmer_id !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-on-harvest">
                            Personal Farmer Alert
                          </span>
                        </>
                      )}
                    </div>
                    <SpeakButton
                      text={`${item.category}. ${item.title}. ${item.message}`}
                      label="Listen"
                    />
                  </div>
                  <h2 className="font-headline text-[17px] font-bold text-light-on-surface mt-1">
                    {item.title}
                  </h2>
                  <p className="font-body text-[15px] leading-[22px] text-light-on-surface-variant mt-1">
                    {item.message}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Database-Backed SMS Dispatch Log */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-light-outline-variant pb-4">
          <div>
            <h2 className="font-headline text-[20px] font-bold text-light-on-surface">
              SMS &amp; WhatsApp Dispatch Log
            </h2>
            <p className="font-body text-[14px] text-light-on-surface-variant mt-0.5">
              Automatic alerts recorded in the database for token bookings, cancellations, payment updates, and admin broadcasts. Public view masks mobile numbers for privacy.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadSmsLogs()}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-md border border-light-outline bg-white text-light-on-surface font-label text-[13px] font-semibold hover:bg-light-surface-container whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              refresh
            </span>
            <span>{smsLoading ? 'Syncing...' : 'Refresh Log'}</span>
          </button>
        </div>

        {smsLogs.length === 0 ? (
          <p className="text-[14px] text-light-on-surface-variant py-6 text-center">
            No SMS alerts logged yet. Book a token or broadcast an alert to see live dispatches.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-light-outline-variant font-label text-[12px] font-semibold text-light-on-surface-variant">
                  <th className="py-2 pr-3">Channel</th>
                  <th className="py-2 px-3">Recipient</th>
                  <th className="py-2 px-3">Event</th>
                  <th className="py-2 px-3">Message</th>
                  <th className="py-2 px-3">Gateway Status</th>
                  <th className="py-2 pl-3 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {smsLogs.slice(0, 20).map((log) => (
                  <tr key={log.id} className="align-top">
                    <td className="py-2.5 pr-3">
                      <span className="inline-flex px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-900 font-label text-[11px] font-semibold whitespace-nowrap">
                        {log.channel}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[12px] whitespace-nowrap">
                      {log.mobile}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-light-on-surface whitespace-nowrap">
                      {log.event_type}
                    </td>
                    <td className="py-2.5 px-3 text-light-on-surface-variant max-w-md">
                      {log.message}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="inline-flex px-2 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-900 font-label text-[11px] font-semibold whitespace-nowrap">
                        {log.delivery_status}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono text-[11px] text-light-on-surface-variant whitespace-nowrap tabular-nums">
                      {new Date(log.created_at).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

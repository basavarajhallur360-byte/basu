import React, { useEffect, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { translateStatus } from '../i18n/translations';
import { ApplicationStatus, PaymentStatus, ProcurementApplication } from '../types';
import { CustomerBookingStatusPanel } from './CustomerBookingStatusPanel';
import { DigitalReceiptModal } from './DigitalReceiptModal';
import { SpeakButton } from './SpeakButton';
import { TokenQrCode } from './TokenQrCode';

function paymentBadgeClass(status: PaymentStatus): string {
  switch (status) {
    case 'Completed':
      return 'bg-emerald-50 text-emerald-900 border-emerald-300';
    case 'Processing':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    case 'Cancelled':
      return 'bg-red-50 text-red-900 border-red-300';
    default:
      return 'bg-slate-50 text-slate-700 border-slate-300';
  }
}

const TRACKER_STEPS: {
  status: ApplicationStatus;
  label: string;
  desc: string;
  icon: string;
}[] = [
  {
    status: 'Application Submitted',
    label: 'Application Submitted',
    desc: 'Request registered with signed offline QR digital token issued',
    icon: 'assignment',
  },
  {
    status: 'Under Verification',
    label: 'Under Verification',
    desc: 'Land holding and crop details checked by mandi officer',
    icon: 'manage_search',
  },
  {
    status: 'Approved',
    label: 'Approved',
    desc: 'Eligible quantity cleared for MSP procurement',
    icon: 'verified',
  },
  {
    status: 'Scheduled',
    label: 'Scheduled',
    desc: 'Mandi bay date and 2-hour gate arrival window allocated',
    icon: 'event_available',
  },
  {
    status: 'Weighment Locked',
    label: 'Weighment Locked',
    desc: 'Net weight and moisture reading locked into tamper-proof J-Form receipt',
    icon: 'scale',
  },
  {
    status: 'Quality Approved',
    label: 'Quality Approved',
    desc: 'FAQ grain grade approved for full MSP settlement',
    icon: 'fact_check',
  },
  {
    status: 'Payment Sanctioned',
    label: 'Payment Sanctioned',
    desc: 'Escrow payout approved after mandi fee accounting',
    icon: 'receipt_long',
  },
  {
    status: 'Credited via DBT/UPI',
    label: 'Credited via DBT/UPI',
    desc: 'Direct Benefit Transfer / UPI settled to Aadhaar-linked account',
    icon: 'account_balance',
  },
];

function statusStyle(status: ApplicationStatus): {
  classes: string;
  icon: string;
} {
  if (
    status === 'Credited via DBT/UPI' ||
    status === 'Payment Sanctioned' ||
    status === 'Quality Approved' ||
    status === 'Weighment Locked' ||
    status === 'Approved'
  ) {
    return {
      classes:
        'bg-light-secondary-container text-light-on-secondary-container border-light-secondary/40',
      icon: 'check_circle',
    };
  }
  if (status === 'Scheduled') {
    return {
      classes: 'bg-harvest-yellow text-on-harvest border-harvest-yellow',
      icon: 'event_available',
    };
  }
  if (status === 'Rejected' || status === 'Cancelled') {
    return {
      classes:
        'bg-light-error-container text-light-on-error-container border-light-error/40',
      icon: 'cancel',
    };
  }
  return {
    classes: 'bg-harvest-cream text-on-harvest border-harvest-yellow',
    icon: 'hourglass_top',
  };
}

export const ApplicationTrackerView: React.FC = () => {
  const { language, selectedTrackerQuery, setSelectedTrackerQuery } =
    usePortal();
  const [searchInput, setSearchInput] = useState(selectedTrackerQuery);
  const [results, setResults] = useState<ProcurementApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [receiptApp, setReceiptApp] = useState<ProcurementApplication | null>(
    null
  );

  const runSearch = async (query: string) => {
    setLoading(true);
    setFetchError(null);
    const url = query.trim()
      ? `/api/tracker?query=${encodeURIComponent(query.trim())}`
      : '/api/tracker';

    try {
      let res: Response | null = null;
      let lastErr: unknown = null;

      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          res = await fetch(url);
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
          if (attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 600));
          }
        }
      }

      if (!res) {
        throw lastErr ?? new Error('Network error');
      }

      if (res.ok) {
        const data = (await res.json()) as {
          applications: ProcurementApplication[];
        };
        setResults(data.applications ?? []);
      } else {
        setFetchError('Could not load tracking records right now. Please try again.');
      }
    } catch {
      setFetchError(
        'Unable to reach the procurement server. The server may be restarting — please retry in a moment.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runSearch(selectedTrackerQuery);
  }, [selectedTrackerQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSelectedTrackerQuery(searchInput);
    void runSearch(searchInput);
  };

  const handleDownloadOfflineCard = (app: ProcurementApplication) => {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>AgriProcure Gate Pass ${app.token_number}</title></head><body style="font-family:sans-serif;padding:24px;max-width:520px;margin:auto;border:2px solid #1B5E20;border-radius:12px;">
      <h2 style="color:#1B5E20;margin:0 0 8px;">AgriProcure Offline Gate Pass</h2>
      <p><strong>Application ID:</strong> ${app.application_id}<br><strong>Token Number:</strong> ${app.token_number}<br><strong>Farmer:</strong> ${app.farmer_name} (${app.farmer_code})<br><strong>Centre:</strong> ${app.centre_name}<br><strong>Crop & Qty:</strong> ${app.crop_name} (${app.quantity_quintals} Qtls)<br><strong>Date & Window:</strong> ${app.allocated_date ?? app.preferred_date} (${app.arrival_window ?? '08:00 AM – 10:00 AM'})<br><strong>Vehicle:</strong> ${app.vehicle_number}</p>
      <p style="background:#F2F5EC;padding:10px;border-radius:6px;word-break:break-all;font-family:monospace;font-size:12px;"><strong>Signed Offline QR Verification String:</strong><br>${app.offline_qr_payload ?? `${app.application_id}|${app.token_number}`}</p>
    </body></html>`;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AgriProcure-GatePass-${app.token_number}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeApp = results[0] ?? null;
  const activeStepIdx = activeApp
    ? TRACKER_STEPS.findIndex((s) => s.status === activeApp.status)
    : -1;

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-5 no-print">
        <header className="border-b border-light-outline-variant pb-4">
          <h1 className="font-headline text-[24px] md:text-[32px] font-bold text-light-on-surface">
            Application &amp; DBT Payment Escrow Tracker
          </h1>
          <p className="font-body text-[16px] text-light-on-surface-variant mt-1">
            Public status lookup — enter your Application ID (e.g., APP-2026-1001) or Token Number (e.g., TKN-503) to view arrival window, locked J-Form grade/weight, and DBT/UPI settlement.
          </p>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 flex items-center">
            <span
              className="material-symbols-outlined absolute left-3.5 text-light-on-surface-variant text-[20px] pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Enter Application ID or Token Number (e.g., APP-2026-1001 or TKN-503)"
              className="min-h-[48px] w-full rounded-md border border-light-outline bg-white pl-11 pr-4 py-2 font-mono text-[15px] text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="min-h-[48px] px-6 py-2.5 rounded-md bg-light-primary text-light-on-primary font-label text-[15px] font-semibold hover:bg-forest-emerald transition-colors whitespace-nowrap shrink-0"
          >
            Check Status
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="font-label text-[12px] font-semibold text-light-on-surface-variant">
            Sample Lookups:
          </span>
          {['APP-2026-1001', 'TKN-502', 'TKN-503', 'APP-2026-1004'].map(
            (sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setSearchInput(sample);
                  setSelectedTrackerQuery(sample);
                }}
                className="px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low font-mono text-[12px] font-semibold text-light-primary hover:bg-light-surface-container"
              >
                {sample}
              </button>
            )
          )}
        </div>
      </div>

      {loading ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-10 text-center text-light-on-surface-variant">
          Checking application records...
        </div>
      ) : fetchError ? (
        <div
          role="alert"
          className="bg-light-surface-container-lowest border border-light-error/40 rounded-xl p-10 text-center flex flex-col items-center gap-3"
        >
          <span className="material-symbols-outlined text-[40px] text-light-error" aria-hidden="true">
            wifi_off
          </span>
          <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
            Connection Interrupted
          </h2>
          <p className="font-body text-[14px] text-light-on-surface-variant max-w-md">
            {fetchError}
          </p>
          <button
            type="button"
            onClick={() => void runSearch(searchInput || selectedTrackerQuery)}
            className="min-h-[42px] px-5 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:bg-forest-emerald"
          >
            Retry Lookup
          </button>
        </div>
      ) : !activeApp ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-10 text-center flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-[40px] text-light-outline" aria-hidden="true">
            search_off
          </span>
          <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
            No Matching Application or Token Found
          </h2>
          <p className="font-body text-[14px] text-light-on-surface-variant">
            Verify your Application ID (APP-2026-XXXX) or Token Number (TKN-XXX) and try again.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Token Summary & Digital J-Form Card */}
          <div className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-5">
            <div className="flex items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
              <div>
                <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
                  Signed Offline QR Token Pass
                </span>
                <h2 className="font-mono text-[20px] font-semibold text-light-primary tabular-nums mt-0.5">
                  {activeApp.application_id}
                </h2>
                <span className="font-mono text-[15px] font-semibold text-light-on-surface tabular-nums block">
                  Token: {activeApp.token_number}
                </span>
              </div>
              <TokenQrCode
                value={
                  activeApp.offline_qr_payload ??
                  `${activeApp.application_id}|${activeApp.token_number}`
                }
                size={92}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {(() => {
                const badge = statusStyle(activeApp.status);
                return (
                  <span
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-md border font-label text-[14px] font-semibold ${badge.classes}`}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {badge.icon}
                    </span>
                    <span>{translateStatus(activeApp.status, language)}</span>
                  </span>
                );
              })()}

              <SpeakButton
                label="Listen"
                text={`Application ${activeApp.application_id}, token ${activeApp.token_number} for ${activeApp.crop_name}, ${activeApp.quantity_quintals} quintals at ${activeApp.centre_name}. Date ${activeApp.allocated_date ?? activeApp.preferred_date}, window ${activeApp.arrival_window ?? '08:00 AM to 10:00 AM'}. Status is ${translateStatus(activeApp.status, language)}.`}
              />
            </div>

            <div className="grid grid-cols-2 gap-4 text-[14px]">
              <div>
                <span className="text-[12px] text-light-on-surface-variant block">
                  Farmer Name
                </span>
                <span className="font-semibold text-light-on-surface">
                  {activeApp.farmer_name}
                </span>
                <span className="font-mono text-[12px] text-light-on-surface-variant block">
                  {activeApp.farmer_code}
                </span>
              </div>
              <div>
                <span className="text-[12px] text-light-on-surface-variant block">
                  Procurement Centre
                </span>
                <span className="font-semibold text-light-on-surface">
                  {activeApp.centre_name}
                </span>
              </div>
              <div>
                <span className="text-[12px] text-light-on-surface-variant block">
                  Crop &amp; Quantity
                </span>
                <span className="font-semibold text-light-on-surface tabular-nums">
                  {activeApp.crop_name} · {activeApp.quantity_quintals} Qtls
                </span>
              </div>
              <div>
                <span className="text-[12px] text-light-on-surface-variant block">
                  Date &amp; 2-Hr Window
                </span>
                <span className="font-mono font-semibold text-light-on-surface tabular-nums block">
                  {activeApp.allocated_date ?? activeApp.preferred_date}
                </span>
                {activeApp.arrival_window && (
                  <span className="font-body text-[12px] text-light-primary font-medium">
                    {activeApp.arrival_window}
                  </span>
                )}
              </div>
            </div>

            <div className="bg-light-surface-container-low border border-light-outline-variant rounded-lg p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-[13px] font-semibold text-light-on-surface-variant">
                  Projected Net DBT Payout
                </span>
                <span className="font-mono text-[20px] font-semibold text-light-primary tabular-nums">
                  ₹{(activeApp.net_payable ?? activeApp.estimated_payout).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-light-outline-variant pt-2 text-[12px]">
                <span className="font-label font-semibold text-light-on-surface-variant">
                  Payment Status
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex px-2.5 py-0.5 rounded border font-label text-[11px] font-semibold ${paymentBadgeClass(
                      activeApp.payment_status ?? 'Pending'
                    )}`}
                  >
                    {activeApp.payment_status ?? 'Pending'}
                  </span>
                  {activeApp.payment_ref && (
                    <span className="font-mono text-[11px] text-light-on-surface-variant">
                      Ref: {activeApp.payment_ref}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {activeApp.j_form_locked === 1 && (
              <div className="bg-light-secondary-container/60 border border-light-secondary/40 rounded-lg p-4 flex flex-col gap-1.5 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-headline font-bold text-light-primary flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      verified_user
                    </span>
                    Tamper-Proof Digital J-Form
                  </span>
                  <span className="font-mono text-[12px] font-semibold bg-white px-2 py-0.5 rounded border border-light-secondary/40">
                    {activeApp.j_form_hash}
                  </span>
                </div>
                <p className="font-mono text-light-on-surface tabular-nums">
                  Net Weight: {activeApp.net_weight_quintals} Qtls · Moisture: {activeApp.moisture_reading}% · Grade: {activeApp.quality_grade ?? 'FAQ Grade A'}
                </p>
              </div>
            )}

            {activeApp.remarks && (
              <p className="font-body text-[13px] text-light-on-surface-variant bg-light-surface-container rounded-md p-3">
                <span className="font-semibold text-light-on-surface">Officer Remarks: </span>
                {activeApp.remarks}
              </p>
            )}

            <div className="no-print flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setReceiptApp(activeApp)}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:bg-forest-emerald"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  receipt_long
                </span>
                <span>Digital Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadOfflineCard(activeApp)}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-md border border-light-primary text-light-primary font-label text-[13px] font-semibold hover:bg-emerald-50"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  download
                </span>
                <span>Offline QR Pass</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-md border border-light-outline text-light-on-surface font-label text-[13px] font-semibold hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  print
                </span>
                <span>Print Slip</span>
              </button>
            </div>
          </div>

          {/* 8-Stage End-to-End DBT/UPI Escrow Progress Bar */}
          <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-5">
            <div className="border-b border-light-outline-variant pb-4">
              <h2 className="font-headline text-[20px] font-bold text-light-on-surface">
                End-to-End DBT / UPI Payment Escrow Timeline
              </h2>
              <p className="font-body text-[14px] text-light-on-surface-variant">
                Updated on{' '}
                <span className="font-mono tabular-nums">
                  {activeApp.updated_at.slice(0, 10)}
                </span>
              </p>
            </div>

            {activeApp.status === 'Rejected' || activeApp.status === 'Cancelled' ? (
              <div className="rounded-lg bg-light-error-container text-light-on-error-container p-5 flex items-start gap-3">
                <span className="material-symbols-outlined text-[24px] shrink-0" aria-hidden="true">
                  cancel
                </span>
                <div>
                  <h3 className="font-headline text-[16px] font-bold">
                    {translateStatus(activeApp.status, language)}
                  </h3>
                  <p className="font-body text-[14px] mt-1">
                    {activeApp.remarks ??
                      (activeApp.status === 'Cancelled'
                        ? 'Order was cancelled by the farmer and the procurement slot was released.'
                        : 'Application did not pass verification. Please verify your land and crop records.')}
                  </p>
                </div>
              </div>
            ) : (
              <ol className="divide-y divide-light-outline-variant">
                {TRACKER_STEPS.map((step, idx) => {
                  const isCompleted = idx < activeStepIdx;
                  const isCurrent = idx === activeStepIdx;
                  return (
                    <li
                      key={step.status}
                      className="py-3 first:pt-0 last:pb-0 flex items-start gap-4"
                    >
                      <div
                        className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${
                          isCompleted
                            ? 'bg-light-primary text-light-on-primary'
                            : isCurrent
                            ? 'bg-harvest-yellow text-on-harvest'
                            : 'bg-light-surface-container text-light-outline'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                          {isCompleted ? 'check' : step.icon}
                        </span>
                      </div>

                      <div className="flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3
                            className={`font-headline text-[15px] font-bold ${
                              isCompleted || isCurrent
                                ? 'text-light-on-surface'
                                : 'text-light-on-surface-variant'
                            }`}
                          >
                            {translateStatus(step.label, language)}
                          </h3>
                          <span
                            className={`font-label text-[12px] font-semibold ${
                              isCompleted
                                ? 'text-light-primary'
                                : isCurrent
                                ? 'text-on-harvest'
                                : 'text-light-outline'
                            }`}
                          >
                            {isCompleted
                              ? 'Completed'
                              : isCurrent
                              ? 'Current Stage'
                              : 'Pending'}
                          </span>
                        </div>
                        <p className="font-body text-[13px] text-light-on-surface-variant mt-0.5">
                          {step.desc}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>
      )}

      <CustomerBookingStatusPanel />

      {receiptApp && (
        <DigitalReceiptModal
          application={receiptApp}
          onClose={() => setReceiptApp(null)}
        />
      )}
    </div>
  );
};

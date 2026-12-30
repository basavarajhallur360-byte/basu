import React from 'react';
import { usePortal } from '../context/PortalContext';
import { CROP_RATES } from '../data/procurementData';

interface AboutViewProps {
  compact?: boolean;
}

export const AboutView: React.FC<AboutViewProps> = ({ compact = false }) => {
  const { analytics, schedules, currentFarmer, navigate, t } = usePortal();

  const totalCentres = analytics?.totalCentres ?? 7;
  const openSlots =
    analytics?.openSlots ??
    schedules.reduce((sum, item) => sum + item.available_slots, 0);
  const totalFarmers = analytics?.totalFarmers ?? 0;

  const platformPillars = [
    {
      num: '01.',
      title: 'Advance Slot & Digital Token Booking',
      desc: 'Reserve confirmed 2-hour mandi arrival windows in advance and download cryptographically signed offline QR gate passes to eliminate overnight queues.',
    },
    {
      num: '02.',
      title: '3D Digital Mandi Yard Inspection',
      desc: 'Inspect live centre bay capacity, electronic weighbridge lanes, WDRA steel silos, and weather advisories in an interactive 3D yard view.',
    },
    {
      num: '03.',
      title: 'AI Grain Pre-Grading & Tamper-Proof J-Form',
      desc: 'Screen grain photos against Fair Average Quality (FAQ) norms before harvest transport and verify locked moisture, net weight, and payout hashes.',
    },
    {
      num: '04.',
      title: 'Same-Village Tractor-Pool Sharing',
      desc: 'Automatically match farmers from the same village scheduled on the same mandi date so smallholders can share trolley transport costs.',
    },
    {
      num: '05.',
      title: 'WDRA Warehouse & e-NWR Pledge Option',
      desc: 'Avoid distress selling when slots fill or open-market prices dip by booking accredited WDRA silos with 75% instant e-NWR pledge loan eligibility.',
    },
    {
      num: '06.',
      title: '8-Stage DBT Payment Escrow Tracking',
      desc: 'Follow every application transparently from submission and weighment lock through payment sanction and Direct Benefit Transfer to your bank account.',
    },
  ];

  const workflowSteps = [
    {
      step: 'Step 1',
      title: 'Register Farm & Crop Details',
      detail:
        'Create a verified profile with village, district, state, land area in acres, and primary crop.',
    },
    {
      step: 'Step 2',
      title: 'Inspect Schedules & Crowd Level',
      detail:
        'Compare open procurement windows, live Green/Amber/Red gate congestion, and weather alerts.',
    },
    {
      step: 'Step 3',
      title: 'Receive Token & Gate Window',
      detail:
        'Complete the 4-point pre-visit readiness check to lock a token number and 2-hour entry slot.',
    },
    {
      step: 'Step 4',
      title: 'Weighbridge Lock & DBT Settlement',
      detail:
        'Electronic moisture and weight readings lock into a digital J-Form linked directly to your DBT payout.',
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Header / Mission Banner */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-6 md:p-8 shadow-sm flex flex-col gap-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-light-outline-variant pb-6">
          <div className="flex flex-col gap-2 max-w-[68ch]">
            <p className="font-label text-[13px] font-semibold text-light-primary">
              About This Platform
            </p>
            {compact ? (
              <h2
                className="font-headline text-[24px] md:text-[28px] font-bold text-light-on-surface leading-tight"
                style={{ textWrap: 'balance' }}
              >
                {t.systemTitle}
              </h2>
            ) : (
              <h1
                className="font-display text-[28px] md:text-[34px] font-extrabold text-light-on-surface leading-tight tracking-[-0.4px]"
                style={{ textWrap: 'balance' }}
              >
                {t.systemTitle}
              </h1>
            )}
            <p className="font-body text-[15px] leading-[24px] text-light-on-surface-variant">
              AgriProcure connects farmers directly with government Minimum Support Price (MSP) procurement mandis and WDRA-accredited warehouses, replacing unpredictable gate queues with scheduled arrival windows, transparent quality grading, and verifiable DBT settlement tracking.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('schedules')}
              className="btn-tactile min-h-[42px] px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:bg-forest-emerald whitespace-nowrap"
            >
              Browse Schedules
            </button>
            <button
              type="button"
              onClick={() => navigate('mandi-3d')}
              className="btn-tactile min-h-[42px] px-4 py-2 rounded-lg border border-light-outline bg-white text-light-on-surface font-label text-[13px] font-semibold hover:bg-light-surface-container whitespace-nowrap"
            >
              Open 3D Mandi Yard
            </button>
          </div>
        </div>

        {/* Live Platform Footprint */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-4">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Active Mandi Centres
            </span>
            <span className="font-mono text-[24px] font-bold text-light-on-surface tabular-nums mt-1 block">
              {totalCentres}
            </span>
          </div>
          <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-4">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Remaining Open Slots
            </span>
            <span className="font-mono text-[24px] font-bold text-light-primary tabular-nums mt-1 block">
              {openSlots.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-4">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Registered Farmers
            </span>
            <span className="font-mono text-[24px] font-bold text-light-on-surface tabular-nums mt-1 block">
              {totalFarmers.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-4">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              MSP Crops Supported
            </span>
            <span className="font-mono text-[24px] font-bold text-light-on-surface tabular-nums mt-1 block">
              {CROP_RATES.length}
            </span>
          </div>
        </div>
      </section>

      {/* Core Platform Capabilities */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-6 md:p-8 shadow-sm flex flex-col gap-5">
        <div className="border-b border-light-outline-variant pb-4">
          <h2 className="font-headline text-[20px] font-bold text-light-on-surface">
            How AgriProcure Protects Farmer Time &amp; Income
          </h2>
          <p className="font-body text-[14px] text-light-on-surface-variant mt-0.5">
            End-to-end logistics, quality transparency, and financial settlement tools built for rural accessibility.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {platformPillars.map((item) => (
            <div
              key={item.num}
              className="rounded-xl border border-light-outline-variant bg-light-surface-container-low p-5 flex flex-col gap-2"
            >
              <span className="font-mono text-[13px] font-bold text-light-primary">
                {item.num}
              </span>
              <h3 className="font-headline text-[16px] font-bold text-light-on-surface">
                {item.title}
              </h3>
              <p className="font-body text-[13px] leading-[20px] text-light-on-surface-variant">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 4-Stage Farmer Journey & Support Directory */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-6 md:p-7 shadow-sm flex flex-col gap-4">
          <div className="border-b border-light-outline-variant pb-3">
            <h2 className="font-headline text-[19px] font-bold text-light-on-surface">
              Four-Step Procurement Workflow
            </h2>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Standard process from registration to direct bank credit.
            </p>
          </div>

          <div className="divide-y divide-light-outline-variant">
            {workflowSteps.map((w) => (
              <div
                key={w.step}
                className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4"
              >
                <span className="font-mono text-[12px] font-bold text-light-primary shrink-0 w-16">
                  {w.step}
                </span>
                <div>
                  <h3 className="font-headline text-[15px] font-bold text-light-on-surface">
                    {w.title}
                  </h3>
                  <p className="font-body text-[13px] text-light-on-surface-variant mt-0.5">
                    {w.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-6 md:p-7 shadow-sm flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-3">
            <h2 className="font-headline text-[19px] font-bold text-light-on-surface border-b border-light-outline-variant pb-3">
              Farmer Assistance &amp; Governance
            </h2>
            <div className="flex flex-col gap-2.5 text-[14px]">
              <div>
                <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
                  Kisan Toll-Free Procurement Helpline
                </span>
                <span className="font-mono text-[17px] font-bold text-light-primary tabular-nums">
                  1800-180-1551
                </span>
                <span className="font-body text-[12px] text-light-on-surface-variant block">
                  Daily 06:00 AM – 09:00 PM · Multi-language IVR &amp; SMS guidance
                </span>
              </div>
              <div className="pt-2 border-t border-light-outline-variant">
                <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
                  Supported Portal Languages
                </span>
                <span className="font-body text-[13px] text-light-on-surface">
                  English · हिन्दी (Hindi) · ಕನ್ನಡ (Kannada) · मराठी (Marathi) · ਪੰਜਾਬੀ (Punjabi)
                </span>
              </div>
              <div className="pt-2 border-t border-light-outline-variant">
                <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
                  Privacy &amp; Security Standards
                </span>
                <span className="font-body text-[13px] text-light-on-surface-variant">
                  Optional Government ID fields are masked at rest, gate QR tokens use cryptographic signatures, and weighment J-Forms lock with tamper-evident hashes.
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => navigate(currentFarmer ? 'apply' : 'register')}
              className="btn-tactile flex-1 min-h-[42px] px-4 py-2 rounded-lg bg-harvest-yellow text-on-harvest font-label text-[13px] font-bold whitespace-nowrap"
            >
              {currentFarmer ? 'Book Mandi Slot' : 'Register as Farmer'}
            </button>
            <button
              type="button"
              onClick={() => navigate('tracker')}
              className="btn-tactile flex-1 min-h-[42px] px-4 py-2 rounded-lg border border-light-outline bg-white text-light-on-surface font-label text-[13px] font-semibold hover:bg-light-surface-container whitespace-nowrap"
            >
              Track Application
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

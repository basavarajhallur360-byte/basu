import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { usePortal } from '../context/PortalContext';
import { CROP_RATES } from '../data/procurementData';
import { CropType, WarehouseItem } from '../types';
import { CameraPreset, LightingPreset, Mandi3DScene } from './Mandi3DScene';

interface HomeViewProps {
  onSelectCropSchedule?: (crop: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({ onSelectCropSchedule }) => {
  const {
    navigate,
    currentFarmer,
    schedules,
    notifications,
    analytics,
    setSelectedScheduleIdForApply,
    t,
  } = usePortal();

  const [inspectImgFailed, setInspectImgFailed] = useState(false);

  // Interactive 3D Hero Preview state
  const [heroScheduleId, setHeroScheduleId] = useState<number | null>(null);
  const [heroPreset, setHeroPreset] = useState<CameraPreset>('aerial');
  const [heroLighting, setHeroLighting] = useState<LightingPreset>('daylight');

  // Profit Simulator state (MSP Sale vs. WDRA Warehouse e-NWR Pledge Loan)
  const [simCrop, setSimCrop] = useState<CropType>('Wheat (Sharbati)');
  const [simQuintals, setSimQuintals] = useState<number>(45);
  const [simMonths, setSimMonths] = useState<number>(3);
  const [simGainPct, setSimGainPct] = useState<number>(12);
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);

  useEffect(() => {
    if (!heroScheduleId && schedules.length > 0) {
      setHeroScheduleId(schedules[0].id);
    }
  }, [schedules, heroScheduleId]);

  useEffect(() => {
    let active = true;
    fetch('/api/warehouses')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { warehouses?: WarehouseItem[] } | null) => {
        if (active && data?.warehouses?.length) {
          setWarehouses(data.warehouses);
        }
      })
      .catch(() => {
        // Keep safe default WDRA rate
      });
    return () => {
      active = false;
    };
  }, []);

  const activeHeroSchedule = useMemo(
    () =>
      schedules.find((s) => s.id === heroScheduleId) ?? schedules[0] ?? null,
    [schedules, heroScheduleId]
  );

  const openSlotsCount = useMemo(
    () =>
      analytics?.openSlots ??
      schedules.reduce((sum, item) => sum + item.available_slots, 0),
    [analytics, schedules]
  );

  const activeSchedulesCount = useMemo(
    () =>
      analytics?.activeSchedules ??
      schedules.filter((s) => s.status !== 'Closed').length,
    [analytics, schedules]
  );

  const avgWarehouseRate = useMemo(() => {
    if (warehouses.length === 0) return 8.5;
    const total = warehouses.reduce(
      (sum, w) => sum + Number(w.storage_rate_per_qtl_month || 8.5),
      0
    );
    return Number((total / warehouses.length).toFixed(2));
  }, [warehouses]);

  const simulation = useMemo(() => {
    const rateInfo =
      CROP_RATES.find((r) => r.crop === simCrop) ?? CROP_RATES[0];
    const mspRate = rateInfo.mspPerQuintal;
    const directMspPayout = Math.round(mspRate * simQuintals);

    const storageFee = Math.round(simQuintals * avgWarehouseRate * simMonths);
    const pledgeLoan75 = Math.round(directMspPayout * 0.75);
    const interestAt7Pct = Math.round(
      pledgeLoan75 * 0.07 * (simMonths / 12)
    );
    const projectedSaleGross = Math.round(
      directMspPayout * (1 + simGainPct / 100)
    );
    const netStoragePayout = projectedSaleGross - storageFee - interestAt7Pct;
    const advantageVsMsp = netStoragePayout - directMspPayout;

    return {
      mspRate,
      directMspPayout,
      storageFee,
      pledgeLoan75,
      interestAt7Pct,
      projectedSaleGross,
      netStoragePayout,
      advantageVsMsp,
    };
  }, [simCrop, simQuintals, simMonths, simGainPct, avgWarehouseRate]);

  const quickActions = [
    {
      id: 'register',
      title: t.cardRegisterTitle,
      desc: t.cardRegisterDesc,
      icon: 'how_to_reg',
      iconWrap: 'bg-light-secondary-container text-light-on-secondary-container',
      onClick: () => navigate('register'),
    },
    {
      id: 'login',
      title: currentFarmer ? t.navDashboard : t.cardLoginTitle,
      desc: t.cardLoginDesc,
      icon: 'login',
      iconWrap: 'bg-harvest-cream text-on-harvest',
      onClick: () => navigate(currentFarmer ? 'dashboard' : 'login'),
    },
    {
      id: 'schedules',
      title: t.cardScheduleTitle,
      desc: t.cardScheduleDesc,
      icon: 'event_note',
      iconWrap: 'bg-light-secondary-container text-light-on-secondary-container',
      onClick: () => navigate('schedules'),
    },
    {
      id: 'tracker',
      title: t.cardTrackerTitle,
      desc: t.cardTrackerDesc,
      icon: 'qr_code_scanner',
      iconWrap: 'bg-harvest-yellow text-on-harvest',
      onClick: () => navigate('tracker'),
    },
  ];

  const cropBreakdown = useMemo(() => {
    if (analytics?.cropBreakdown?.length) {
      return analytics.cropBreakdown;
    }
    const grouped = new Map<
      string,
      {
        crop_name: string;
        msp_rate: number;
        open_slots: number;
        total_slots: number;
        schedules_count: number;
      }
    >();
    for (const s of schedules) {
      const existing = grouped.get(s.crop_name);
      if (existing) {
        existing.open_slots += s.available_slots;
        existing.total_slots += s.total_slots;
        existing.schedules_count += 1;
      } else {
        grouped.set(s.crop_name, {
          crop_name: s.crop_name,
          msp_rate: s.msp_rate,
          open_slots: s.available_slots,
          total_slots: s.total_slots,
          schedules_count: 1,
        });
      }
    }
    return Array.from(grouped.values());
  }, [analytics, schedules]);

  return (
    <div className="flex flex-col gap-10">
      {/* Hero Section with Interactive 3D Mandi Twin Viewport */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 p-6 md:p-9 flex flex-col justify-between gap-6">
            <div className="flex flex-col gap-3">
              <p className="font-label text-[13px] font-semibold text-light-primary">
                {t.heroEyebrow}
              </p>
              <h1
                className="font-display text-[28px] md:text-[36px] leading-[34px] md:leading-[44px] tracking-[-0.5px] font-extrabold text-light-on-surface"
                style={{ textWrap: 'balance' }}
              >
                {t.heroTitle}
              </h1>
              <p className="font-body text-[15px] leading-[23px] text-light-on-surface-variant max-w-[52ch]">
                {t.heroSubtitle}
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => navigate(currentFarmer ? 'apply' : 'register')}
                  className="btn-tactile inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:bg-forest-emerald whitespace-nowrap shrink-0"
                >
                  <span
                    className="material-symbols-outlined text-[20px]"
                    aria-hidden="true"
                  >
                    {currentFarmer ? 'event_available' : 'how_to_reg'}
                  </span>
                  <span>
                    {currentFarmer
                      ? 'Book Order'
                      : t.cardRegisterTitle}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('store')}
                  className="btn-tactile inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-lg border border-light-primary bg-white text-light-primary font-label text-[14px] font-semibold hover:bg-light-secondary-container/40 whitespace-nowrap shrink-0"
                >
                  <span
                    className="material-symbols-outlined text-[20px]"
                    aria-hidden="true"
                  >
                    storefront
                  </span>
                  <span>{t.navStore}</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('schedules')}
                  className="btn-tactile inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-lg border border-light-outline bg-light-surface-container-lowest text-light-on-surface font-label text-[14px] font-semibold hover:bg-light-surface-container whitespace-nowrap shrink-0"
                >
                  <span
                    className="material-symbols-outlined text-[20px]"
                    aria-hidden="true"
                  >
                    calendar_month
                  </span>
                  <span>{t.cardScheduleTitle}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => navigate('mandi-3d')}
                className="btn-tactile inline-flex items-center justify-between gap-3 w-full px-4 py-2.5 rounded-lg bg-harvest-cream/75 border border-harvest-yellow/60 text-on-harvest font-label text-[13px] font-bold hover:bg-harvest-cream"
              >
                <span className="inline-flex items-center gap-2">
                  <span
                    className="material-symbols-outlined text-[19px]"
                    aria-hidden="true"
                  >
                    view_in_ar
                  </span>
                  <span>Launch Full-Screen 3D Mandi Yard &amp; Silo Twin</span>
                </span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 relative h-[360px] lg:h-auto lg:min-h-[440px] agri-topographic-bg">
            <Mandi3DScene
              compact
              className="absolute inset-0 w-full h-full"
              schedules={schedules}
              selectedScheduleId={activeHeroSchedule?.id ?? null}
              onSelectSchedule={(sched) => setHeroScheduleId(sched.id)}
              cameraPreset={heroPreset}
              lightingPreset={heroLighting}
              explodeFactor={0}
            />

            {/* Top-left compact live bay context (solid-rgba HUD, zero backdrop-filter) */}
            {activeHeroSchedule && (
              <div className="pointer-events-none absolute top-3.5 left-3.5 right-3.5 flex flex-wrap items-start justify-between gap-2">
                <div className="pointer-events-auto hud-dock-surface rounded-xl px-3.5 py-2.5 text-white max-w-[330px]">
                  <p className="font-label text-[11px] font-semibold text-harvest-yellow">
                    Interactive 3D Mandi Preview · Drag to Orbit
                  </p>
                  <p className="font-headline text-[14px] font-bold leading-snug mt-0.5 truncate">
                    {activeHeroSchedule.centre_name}
                  </p>
                  <p className="font-mono text-[11px] text-white/85 tabular-nums mt-0.5">
                    {activeHeroSchedule.crop_name} · ₹
                    {activeHeroSchedule.msp_rate.toLocaleString('en-IN')}/Qtl ·{' '}
                    {activeHeroSchedule.available_slots} open
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('mandi-3d')}
                  className="pointer-events-auto btn-tactile px-3 py-2 rounded-xl bg-harvest-yellow text-on-harvest font-label text-[12px] font-bold shadow-md whitespace-nowrap shrink-0"
                >
                  Expand 3D →
                </button>
              </div>
            )}

            {/* Bottom quick camera & lighting strip */}
            <div className="pointer-events-none absolute bottom-3 left-3.5 right-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="pointer-events-auto hud-dock-surface rounded-xl p-1 flex flex-wrap items-center gap-1">
                {(
                  [
                    ['aerial', 'Aerial'],
                    ['weighbridge', 'Weighbridge'],
                    ['silos', 'Silos'],
                    ['tractor', 'Tractor'],
                  ] as [CameraPreset, string][]
                ).map(([presetId, label]) => (
                  <button
                    key={presetId}
                    type="button"
                    onClick={() => setHeroPreset(presetId)}
                    className={`px-2.5 py-1 rounded-lg font-label text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      heroPreset === presetId
                        ? 'bg-harvest-yellow text-on-harvest'
                        : 'text-white/90 hover:bg-white/15'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="pointer-events-auto hud-dock-surface rounded-xl p-1 flex items-center gap-1">
                {(
                  [
                    ['daylight', 'Day'],
                    ['golden', 'Dusk'],
                    ['monsoon', 'Rain'],
                  ] as [LightingPreset, string][]
                ).map(([lightId, label]) => (
                  <button
                    key={lightId}
                    type="button"
                    onClick={() => setHeroLighting(lightId)}
                    className={`px-2.5 py-1 rounded-lg font-label text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      heroLighting === lightId
                        ? 'bg-fresh-leaf text-white'
                        : 'text-white/90 hover:bg-white/15'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Prominent Quick-Access Action Cards */}
      <section
        aria-label="Quick Actions"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {quickActions.map((card, idx) => (
          <motion.button
            key={card.id}
            type="button"
            onClick={card.onClick}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.22,
              delay: idx * 0.04,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="card-3d-surface text-left bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 hover:border-light-primary hover:bg-light-surface-container-low flex flex-col justify-between gap-4 min-h-[164px]"
          >
            <div
              className={`w-11 h-11 rounded-lg flex items-center justify-center ${card.iconWrap}`}
            >
              <span
                className="material-symbols-outlined text-[24px]"
                aria-hidden="true"
              >
                {card.icon}
              </span>
            </div>
            <div>
              <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
                {card.title}
              </h2>
              <p className="font-body text-[14px] leading-[20px] text-light-on-surface-variant mt-1">
                {card.desc}
              </p>
            </div>
          </motion.button>
        ))}
      </section>

      {/* Live National Mandi Analytics & Capacity Pulse */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-6 md:p-8 shadow-sm flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant pb-4">
          <div>
            <p className="font-label text-[12px] font-semibold text-light-primary">
              Live Procurement Telemetry
            </p>
            <h2 className="font-headline text-[22px] font-bold text-light-on-surface">
              National Mandi Capacity &amp; DBT Volume
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('schedules')}
            className="btn-tactile px-4 py-2 rounded-lg bg-light-surface-container border border-light-outline-variant font-label text-[13px] font-semibold text-light-on-surface hover:border-light-primary whitespace-nowrap"
          >
            Browse All Centres →
          </button>
        </div>

        {/* Clean Tabular KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-4">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Registered Farmers
            </span>
            <span className="font-mono text-[24px] font-bold text-light-on-surface tabular-nums mt-1 block">
              {(analytics?.totalFarmers ?? 0).toLocaleString('en-IN')}
            </span>
          </div>

          <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-4">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Mandi Centres
            </span>
            <span className="font-mono text-[24px] font-bold text-light-on-surface tabular-nums mt-1 block">
              {analytics?.totalCentres ?? 4}
            </span>
          </div>

          <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-4">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Remaining Slots
            </span>
            <span className="font-mono text-[24px] font-bold text-light-primary tabular-nums mt-1 block">
              {openSlotsCount.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-4">
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Booked Tonnage
            </span>
            <span className="font-mono text-[24px] font-bold text-light-on-surface tabular-nums mt-1 block">
              {(analytics?.totalQuintals ?? 0).toLocaleString('en-IN')} Qtl
            </span>
          </div>

          <div className="col-span-2 md:col-span-1 rounded-xl bg-harvest-cream/70 border border-harvest-yellow/70 p-4">
            <span className="font-label text-[12px] font-semibold text-on-harvest/80 block">
              Projected DBT Pool
            </span>
            <span className="font-mono text-[22px] font-bold text-on-harvest tabular-nums mt-1 block">
              ₹
              {((analytics?.totalProjectedDbtInr ?? 0) / 100000).toFixed(2)} L
            </span>
          </div>
        </div>

        {/* Crop Utilization & State Coverage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 flex flex-col gap-3">
            <h3 className="font-headline text-[16px] font-bold text-light-on-surface">
              Crop-Wise Slot Availability
            </h3>
            <div className="flex flex-col gap-3">
              {cropBreakdown.map((item) => {
                const pct =
                  item.total_slots > 0
                    ? Math.round((item.open_slots / item.total_slots) * 100)
                    : 0;
                return (
                  <div
                    key={item.crop_name}
                    className="rounded-xl border border-light-outline-variant bg-light-surface-container-low p-3.5 flex flex-col gap-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-body text-[14px] font-bold text-light-on-surface">
                          {item.crop_name}
                        </span>
                        <span className="font-mono text-[12px] text-light-primary font-semibold tabular-nums">
                          ₹{item.msp_rate.toLocaleString('en-IN')}/Qtl
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[12px]">
                        <span className="font-mono text-light-on-surface-variant tabular-nums">
                          {item.open_slots}/{item.total_slots} open ({pct}%)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (onSelectCropSchedule) {
                              onSelectCropSchedule(item.crop_name);
                            }
                            navigate('schedules');
                          }}
                          className="font-label font-semibold text-light-primary hover:underline whitespace-nowrap"
                        >
                          Slots →
                        </button>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-light-surface-container-highest overflow-hidden">
                      <div
                        className="h-full rounded-full bg-light-primary transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-3">
            <h3 className="font-headline text-[16px] font-bold text-light-on-surface">
              State Procurement Network
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
              {(analytics?.stateBreakdown ?? []).map((st) => (
                <div
                  key={st.state}
                  className="card-3d-surface rounded-xl border border-light-outline-variant bg-light-surface-container-low p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-headline text-[15px] font-bold text-light-on-surface">
                      {st.state}
                    </p>
                    <p className="font-body text-[12px] text-light-on-surface-variant">
                      {st.centres_count} active procurement{' '}
                      {st.centres_count === 1 ? 'centre' : 'centres'}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-[18px] font-bold text-light-primary tabular-nums block">
                      {st.open_slots}
                    </span>
                    <span className="font-label text-[11px] text-light-on-surface-variant">
                      open slots
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive MSP Direct Sale vs. WDRA Warehouse e-NWR Profit Simulator */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-2xl p-6 md:p-8 shadow-sm flex flex-col gap-6">
        <div className="border-b border-light-outline-variant pb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-label text-[12px] font-semibold text-light-primary">
              Smart Payout &amp; Storage Planner
            </p>
            <h2 className="font-headline text-[22px] font-bold text-light-on-surface">
              MSP Direct Sale vs. WDRA e-NWR Pledge-Loan Simulator
            </h2>
            <p className="font-body text-[14px] text-light-on-surface-variant mt-0.5">
              Compare immediate government MSP bank transfer against storing grain in an accredited WDRA silo with a 75% instant e-NWR bank pledge loan.
            </p>
          </div>
          <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
            Live Avg Storage Fee: ₹{avgWarehouseRate.toFixed(2)} / Qtl / month
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Simulator Controls */}
          <div className="lg:col-span-5 rounded-xl bg-light-surface-container-low border border-light-outline-variant p-5 flex flex-col gap-4">
            <div>
              <label
                htmlFor="sim-crop"
                className="block font-label text-[13px] font-semibold text-light-on-surface mb-1.5"
              >
                Select Crop
              </label>
              <select
                id="sim-crop"
                value={simCrop}
                onChange={(e) => setSimCrop(e.target.value as CropType)}
                className="w-full min-h-[42px] rounded-lg border border-light-outline bg-white px-3 font-body text-[14px] text-light-on-surface"
              >
                {CROP_RATES.map((r) => (
                  <option key={r.crop} value={r.crop}>
                    {r.crop} (MSP ₹{r.mspPerQuintal.toLocaleString('en-IN')}/Qtl)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="sim-quintals"
                  className="font-label text-[13px] font-semibold text-light-on-surface"
                >
                  Harvest Quantity (Quintals)
                </label>
                <span className="font-mono text-[14px] font-bold text-light-primary tabular-nums">
                  {simQuintals} Qtl
                </span>
              </div>
              <input
                id="sim-quintals"
                type="range"
                min={10}
                max={250}
                step={5}
                value={simQuintals}
                onChange={(e) => setSimQuintals(Number(e.target.value))}
                className="w-full accent-light-primary cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="sim-months"
                  className="font-label text-[13px] font-semibold text-light-on-surface"
                >
                  WDRA Warehouse Hold Duration
                </label>
                <span className="font-mono text-[14px] font-bold text-light-on-surface tabular-nums">
                  {simMonths} {simMonths === 1 ? 'month' : 'months'}
                </span>
              </div>
              <input
                id="sim-months"
                type="range"
                min={1}
                max={6}
                step={1}
                value={simMonths}
                onChange={(e) => setSimMonths(Number(e.target.value))}
                className="w-full accent-light-primary cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="sim-gain"
                  className="font-label text-[13px] font-semibold text-light-on-surface"
                >
                  Expected Off-Season Price Gain
                </label>
                <span className="font-mono text-[14px] font-bold text-light-on-surface tabular-nums">
                  +{simGainPct}%
                </span>
              </div>
              <input
                id="sim-gain"
                type="range"
                min={0}
                max={25}
                step={1}
                value={simGainPct}
                onChange={(e) => setSimGainPct(Number(e.target.value))}
                className="w-full accent-harvest-yellow cursor-pointer"
              />
            </div>
          </div>

          {/* Side-by-Side Comparison Cards */}
          <div className="lg:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="card-3d-surface rounded-xl border border-light-outline-variant bg-light-surface-container-low p-5 flex flex-col justify-between gap-4">
              <div>
                <p className="font-label text-[12px] font-bold text-light-primary">
                  Option A · Zero Storage Wait
                </p>
                <h3 className="font-headline text-[18px] font-bold text-light-on-surface mt-1">
                  Immediate MSP Direct Sale
                </h3>
                <p className="font-mono text-[28px] font-extrabold text-light-primary tabular-nums mt-3">
                  ₹{simulation.directMspPayout.toLocaleString('en-IN')}
                </p>
                <p className="font-body text-[12px] text-light-on-surface-variant mt-1">
                  Zero mandi fee · Direct DBT bank credit in 48 hours after J-Form weighment lock
                </p>
              </div>

              <div className="border-t border-light-outline-variant pt-3 flex flex-col gap-1.5 text-[13px]">
                <div className="flex justify-between">
                  <span className="text-light-on-surface-variant">MSP Rate</span>
                  <span className="font-mono font-semibold tabular-nums">
                    ₹{simulation.mspRate.toLocaleString('en-IN')}/Qtl
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-light-on-surface-variant">Mandi / Storage Fee</span>
                  <span className="font-mono font-semibold text-light-primary tabular-nums">
                    ₹0
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const match = schedules.find(
                    (s) => s.crop_name === simCrop && s.available_slots > 0
                  );
                  if (match) {
                    setSelectedScheduleIdForApply(match.id);
                    navigate(currentFarmer ? 'apply' : 'login');
                  } else {
                    if (onSelectCropSchedule) {
                      onSelectCropSchedule(simCrop);
                    }
                    navigate('schedules');
                  }
                }}
                className="btn-tactile w-full min-h-[42px] rounded-lg bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:bg-forest-emerald"
              >
                Book MSP Procurement Slot →
              </button>
            </div>

            <div className="card-3d-surface rounded-xl border border-harvest-yellow bg-harvest-cream/40 p-5 flex flex-col justify-between gap-4">
              <div>
                <p className="font-label text-[12px] font-bold text-on-harvest">
                  Option B · Avoid Distress Sale
                </p>
                <h3 className="font-headline text-[18px] font-bold text-light-on-surface mt-1">
                  WDRA Silo + e-NWR Loan
                </h3>
                <p className="font-mono text-[28px] font-extrabold text-light-on-surface tabular-nums mt-3">
                  ₹{simulation.netStoragePayout.toLocaleString('en-IN')}
                </p>
                <p className="font-body text-[12px] text-light-on-surface-variant mt-1">
                  Includes{' '}
                  <strong className="font-mono text-light-on-surface">
                    ₹{simulation.pledgeLoan75.toLocaleString('en-IN')}
                  </strong>{' '}
                  instant 75% bank pledge liquidity on deposit
                </p>
              </div>

              <div className="border-t border-harvest-yellow/50 pt-3 flex flex-col gap-1.5 text-[13px]">
                <div className="flex justify-between">
                  <span className="text-light-on-surface-variant">Storage + KCC Interest</span>
                  <span className="font-mono font-semibold tabular-nums">
                    -₹
                    {(
                      simulation.storageFee + simulation.interestAt7Pct
                    ).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-light-on-surface-variant">Net Difference vs. MSP</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      simulation.advantageVsMsp >= 0
                        ? 'text-light-primary'
                        : 'text-light-error'
                    }`}
                  >
                    {simulation.advantageVsMsp >= 0 ? '+' : ''}₹
                    {simulation.advantageVsMsp.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate(currentFarmer ? 'apply' : 'schedules')}
                className="btn-tactile w-full min-h-[42px] rounded-lg bg-harvest-yellow text-on-harvest font-label text-[13px] font-bold hover:brightness-95"
              >
                Explore WDRA Storage Booking →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Live Procurement Summary + Grain Inspection + Latest Alerts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="card-3d-surface lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden flex flex-col">
          <div className="relative h-[220px] bg-light-surface-variant">
            {!inspectImgFailed ? (
              <img
                src="/src/assets/images/mandi_grain_inspection_1796305770031.jpg"
                alt="Sharbati wheat and Basmati paddy grain inspection in steel scoops"
                referrerPolicy="no-referrer"
                onError={() => setInspectImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 agri-topographic-bg text-white">
                <span
                  className="material-symbols-outlined text-[42px] text-harvest-yellow"
                  aria-hidden="true"
                >
                  grain
                </span>
                <span className="font-label text-[13px] font-semibold">
                  FAQ Grain Quality &amp; Moisture Pre-Check
                </span>
              </div>
            )}
          </div>
          <div className="p-6 flex-1 flex flex-col justify-between gap-4">
            <div>
              <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
                Live Mandi Slot Availability
              </h2>
              <p className="font-body text-[14px] text-light-on-surface-variant mt-1">
                Book an advance slot to receive an electronic token, Tractor-Pool pairing, and guaranteed weighbridge priority.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-light-outline-variant">
              <div>
                <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
                  Open Windows
                </span>
                <span className="font-mono text-[22px] font-semibold text-light-primary tabular-nums">
                  {activeSchedulesCount}
                </span>
              </div>
              <div>
                <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
                  Remaining Slots
                </span>
                <span className="font-mono text-[22px] font-semibold text-light-on-surface tabular-nums">
                  {openSlotsCount}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-7 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant pb-4">
            <div>
              <h2 className="font-headline text-[20px] font-bold text-light-on-surface">
                Latest Mandi Announcements &amp; Alerts
              </h2>
              <p className="font-body text-[14px] text-light-on-surface-variant">
                Schedule updates, weather advisories, and centre guidelines.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('notifications')}
              className="font-label text-[14px] font-semibold text-light-primary hover:underline whitespace-nowrap"
            >
              View All Alerts
            </button>
          </div>

          <div className="divide-y divide-light-outline-variant">
            {notifications.slice(0, 3).map((item) => (
              <div key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2 text-[12px] text-light-on-surface-variant">
                  <span className="font-semibold text-light-primary">
                    {item.category}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {item.created_at.slice(0, 10)}
                  </span>
                </div>
                <h3 className="font-headline text-[15px] font-bold text-light-on-surface mt-1">
                  {item.title}
                </h3>
                <p className="font-body text-[14px] text-light-on-surface-variant mt-0.5 line-clamp-2">
                  {item.message}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Official MSP Procurement Rates Table */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-5">
        <div className="border-b border-light-outline-variant pb-4">
          <h2 className="font-headline text-[22px] font-bold text-light-on-surface">
            Minimum Support Price (MSP) Reference Table
          </h2>
          <p className="font-body text-[14px] text-light-on-surface-variant">
            Official procurement rates per quintal and FAQ moisture limits.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant text-[13px] font-label font-semibold text-light-on-surface-variant">
                <th className="py-3 pr-4">Crop Name</th>
                <th className="py-3 px-4">Season</th>
                <th className="py-3 px-4 text-right">MSP (₹ / Quintal)</th>
                <th className="py-3 px-4 text-right">Max Moisture</th>
                <th className="py-3 pl-4 text-right">Schedule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant text-[14px]">
              {CROP_RATES.map((rate) => (
                <tr
                  key={rate.crop}
                  className="hover:bg-light-surface-container-low transition-colors"
                >
                  <td className="py-3.5 pr-4 font-body font-semibold text-light-on-surface">
                    {rate.crop}
                  </td>
                  <td className="py-3.5 px-4 font-body text-light-on-surface-variant">
                    {rate.season}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold text-light-primary tabular-nums">
                    ₹{rate.mspPerQuintal.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-light-on-surface tabular-nums">
                    {rate.maxMoisturePercent > 0
                      ? `${rate.maxMoisturePercent.toFixed(1)}%`
                      : 'N/A'}
                  </td>
                  <td className="py-3.5 pl-4 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        if (onSelectCropSchedule) {
                          onSelectCropSchedule(rate.crop);
                        }
                        navigate('schedules');
                      }}
                      className="font-label text-[13px] font-semibold text-light-primary hover:underline whitespace-nowrap"
                    >
                      Check Slots
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

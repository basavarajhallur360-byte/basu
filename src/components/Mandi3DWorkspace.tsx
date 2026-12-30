import React, { useMemo, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { translateStatus } from '../i18n/translations';
import { ProcurementScheduleItem } from '../types';
import { CameraPreset, LightingPreset, Mandi3DScene } from './Mandi3DScene';

export const Mandi3DWorkspace: React.FC = () => {
  const {
    schedules,
    currentFarmer,
    language,
    navigate,
    setSelectedScheduleIdForApply,
  } = usePortal();

  const [stateFilter, setStateFilter] = useState<string>('All');
  const [bayPage, setBayPage] = useState<number>(0);
  const [selectedScheduleId, setSelectedScheduleId] = useState<number | null>(
    schedules[0]?.id ?? null
  );
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('aerial');
  const [lightingPreset, setLightingPreset] =
    useState<LightingPreset>('daylight');
  const [explodeFactor, setExplodeFactor] = useState<number>(0);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);

  const availableStates = useMemo(
    () => Array.from(new Set(schedules.map((s) => s.state))).sort(),
    [schedules]
  );

  const filteredSchedules = useMemo(
    () =>
      schedules.filter((s) => stateFilter === 'All' || s.state === stateFilter),
    [schedules, stateFilter]
  );

  const pageCount = Math.max(1, Math.ceil(filteredSchedules.length / 6));
  const safePage = Math.min(bayPage, pageCount - 1);
  const visibleBays = useMemo(
    () => filteredSchedules.slice(safePage * 6, safePage * 6 + 6),
    [filteredSchedules, safePage]
  );

  const selectedSchedule = useMemo<ProcurementScheduleItem | null>(
    () =>
      visibleBays.find((s) => s.id === selectedScheduleId) ??
      filteredSchedules.find((s) => s.id === selectedScheduleId) ??
      visibleBays[0] ??
      schedules[0] ??
      null,
    [visibleBays, filteredSchedules, schedules, selectedScheduleId]
  );

  const handleBookFrom3D = (sched: ProcurementScheduleItem) => {
    setSelectedScheduleIdForApply(sched.id);
    navigate(currentFarmer ? 'apply' : 'login');
  };

  return (
    <div className="flex flex-col gap-6 animate-fade-slide-up">
      {/* Unobstructed Full-Span 3D Spatial Viewport */}
      <section className="relative w-full h-[640px] md:h-[700px] rounded-2xl overflow-hidden border border-light-outline-variant shadow-sm agri-topographic-bg">
        <Mandi3DScene
          schedules={visibleBays}
          selectedScheduleId={selectedSchedule?.id ?? null}
          onSelectSchedule={(sched) => setSelectedScheduleId(sched.id)}
          cameraPreset={cameraPreset}
          lightingPreset={lightingPreset}
          explodeFactor={explodeFactor}
        />

        {/* Minimal Top-Left Context Header (No Side-Panel Clutter) */}
        <div className="pointer-events-none absolute top-4 left-4 right-4 flex flex-wrap items-start justify-between gap-3">
          <div className="pointer-events-auto hud-dock-surface rounded-xl px-4 py-3 text-white max-w-[380px]">
            <p className="font-label text-[11px] font-semibold text-harvest-yellow">
              Interactive 3D Digital Mandi Twin
            </p>
            <h1 className="font-headline text-[18px] font-extrabold leading-snug mt-0.5">
              {selectedSchedule
                ? selectedSchedule.centre_name
                : 'National MSP Procurement Yard'}
            </h1>
            {selectedSchedule && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-white/85 font-mono tabular-nums">
                <span>{selectedSchedule.crop_name}</span>
                <span aria-hidden="true">·</span>
                <span>₹{selectedSchedule.msp_rate.toLocaleString('en-IN')}/Qtl</span>
                <span aria-hidden="true">·</span>
                <span>
                  {selectedSchedule.available_slots}/{selectedSchedule.total_slots} slots
                </span>
                <span aria-hidden="true">·</span>
                <span>{translateStatus(selectedSchedule.status, language)}</span>
              </div>
            )}
          </div>

          {selectedSchedule && (
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleBookFrom3D(selectedSchedule)}
                disabled={selectedSchedule.available_slots <= 0}
                className="btn-tactile min-h-[42px] px-4 py-2 rounded-xl bg-harvest-yellow text-on-harvest font-label text-[13px] font-bold shadow-md disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {selectedSchedule.available_slots > 0
                  ? 'Book Selected Bay →'
                  : 'Bay Full'}
              </button>
            </div>
          )}
        </div>

        {/* Collapsible Bottom Control Dock (Zero Viewport Center Occlusion) */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-[min(920px,94%)] flex flex-col items-center pointer-events-none">
          <button
            type="button"
            onClick={() => setDockCollapsed((prev) => !prev)}
            className="pointer-events-auto mb-2 px-3.5 py-1.5 rounded-t-lg hud-dock-surface text-white font-label text-[12px] font-semibold hover:text-harvest-yellow transition-colors whitespace-nowrap"
          >
            {dockCollapsed ? '▴ Show 3D Controls' : '▾ Hide Controls'}
          </button>

          {!dockCollapsed && (
            <div className="pointer-events-auto w-full hud-dock-surface rounded-2xl px-4 py-3.5 text-white flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              {/* Camera Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['aerial', 'Aerial Yard'],
                    ['weighbridge', 'Weighbridge'],
                    ['silos', 'WDRA Silos'],
                    ['tractor', 'Tractor Lane'],
                  ] as [CameraPreset, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCameraPreset(id)}
                    className={`px-3 py-1.5 rounded-lg font-label text-[12px] font-semibold whitespace-nowrap transition-colors ${
                      cameraPreset === id
                        ? 'bg-harvest-yellow text-on-harvest'
                        : 'bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Lighting / Monsoon Check */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['daylight', 'Daylight'],
                    ['golden', 'Harvest Dusk'],
                    ['monsoon', 'Rain Advisory'],
                  ] as [LightingPreset, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLightingPreset(id)}
                    className={`px-3 py-1.5 rounded-lg font-label text-[12px] font-semibold whitespace-nowrap transition-colors ${
                      lightingPreset === id
                        ? 'bg-fresh-leaf text-white'
                        : 'bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Structural Cutaway / Explode Slider */}
              <div className="flex items-center gap-2.5 min-w-[180px]">
                <label
                  htmlFor="silo-explode-range"
                  className="font-label text-[12px] font-semibold text-white/85 whitespace-nowrap"
                >
                  Cutaway
                </label>
                <input
                  id="silo-explode-range"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={explodeFactor}
                  onChange={(e) => setExplodeFactor(Number(e.target.value))}
                  className="w-full accent-harvest-yellow cursor-pointer"
                />
                <span className="font-mono text-[12px] tabular-nums w-9 text-right">
                  {Math.round(explodeFactor * 100)}%
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Interactive Bay Selector Strip Below Viewport */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-[18px] font-bold text-light-on-surface">
              Click Any 3D Mandi Bay or Select Below to Inspect Live Queue &amp; Crowd
            </h2>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Filter by state (including all 31 Karnataka districts) or page through active bays to fly directly to that centre.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter 3D Mandi Bays by State"
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setBayPage(0);
              }}
              className="min-h-[38px] rounded-md border border-light-outline bg-white px-3 py-1.5 font-body text-[13px] text-light-on-surface"
            >
              <option value="All">All States ({schedules.length})</option>
              {availableStates.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            {pageCount > 1 && (
              <div className="flex items-center gap-1.5 font-mono text-[12px]">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setBayPage((p) => Math.max(0, p - 1))}
                  className="px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low disabled:opacity-40"
                >
                  Prev
                </button>
                <span className="px-1.5 tabular-nums text-light-on-surface-variant">
                  {safePage + 1}/{pageCount}
                </span>
                <button
                  type="button"
                  disabled={safePage >= pageCount - 1}
                  onClick={() => setBayPage((p) => Math.min(pageCount - 1, p + 1))}
                  className="px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => navigate('schedules')}
              className="font-label text-[13px] font-semibold text-light-primary hover:underline whitespace-nowrap"
            >
              Open Full Schedule Table →
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleBays.map((sched) => {
            const active = selectedSchedule?.id === sched.id;
            return (
              <button
                key={sched.id}
                type="button"
                onClick={() => setSelectedScheduleId(sched.id)}
                className={`card-3d-surface text-left rounded-xl border p-4 transition-colors ${
                  active
                    ? 'border-light-primary bg-light-secondary-container/35'
                    : 'border-light-outline-variant bg-light-surface-container-low hover:border-light-primary'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[12px] text-light-on-surface-variant font-mono">
                  <span>{sched.centre_code} · {sched.district}</span>
                  <span>
                    {sched.crowd_level} · {sched.wait_minutes} min wait
                  </span>
                </div>
                <p className="font-headline text-[15px] font-bold text-light-on-surface mt-1">
                  {sched.centre_name}
                </p>
                <div className="flex items-center justify-between gap-2 mt-2 text-[13px] font-body">
                  <span className="text-light-primary font-semibold">
                    {sched.crop_name}
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {sched.available_slots} open
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

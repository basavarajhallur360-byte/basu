import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import {
  getDistrictsForState,
  getTalukasForDistrict,
} from '../data/indiaLocations';
import { CROPS, STATES } from '../data/procurementData';
import { ProcurementApplication } from '../types';
import { GrainGraderPanel } from './GrainGraderPanel';
import { TokenQrCode } from './TokenQrCode';
import { WarehouseBookingPanel } from './WarehouseBookingPanel';

const CANCEL_REASONS = [
  'Price changed / better offer elsewhere',
  'Transport / tractor vehicle delayed',
  'Crop not yet harvested or dried (< 14% moisture)',
  'Switching to a nearer procurement centre',
  'Storing crop in warehouse (e-NWR) instead',
  'Personal / weather emergency',
  'Other',
];

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

interface ExtraCropLot {
  uid: string;
  scheduleId: number;
  quantityQuintals: string;
  preferredDate: string;
}

export const ApplyProcurementView: React.FC = () => {
  const {
    currentFarmer,
    farmerToken,
    schedules,
    queues,
    refreshSchedules,
    refreshNotifications,
    selectedScheduleIdForApply,
    setSelectedTrackerQuery,
    navigate,
    orderBag,
    bagTotalQtl,
    bagTotalValue,
    openBag,
    clearBag,
  } = usePortal();

  const openSchedules = useMemo(
    () =>
      schedules.filter(
        (s) =>
          (s.status === 'Open' || s.status === 'Filling Fast') &&
          s.available_slots > 0
      ),
    [schedules]
  );

  const initialSchedule =
    openSchedules.find((s) => s.id === selectedScheduleIdForApply) ??
    (currentFarmer
      ? openSchedules.find(
          (s) =>
            s.state === currentFarmer.state &&
            s.district.toLowerCase() === currentFarmer.district.toLowerCase()
        ) ?? openSchedules.find((s) => s.state === currentFarmer.state)
      : undefined) ??
    openSchedules.find((s) => s.state === 'Karnataka') ??
    openSchedules[0] ??
    null;

  const [bookingMode, setBookingMode] = useState<'mandi' | 'cancel' | 'warehouse'>('mandi');
  const [selectedState, setSelectedState] = useState<string>(
    initialSchedule?.state ?? currentFarmer?.state ?? 'All'
  );
  const [selectedDistrict, setSelectedDistrict] = useState<string>(
    initialSchedule?.district ?? 'All'
  );
  const [selectedTaluka, setSelectedTaluka] = useState<string>(
    currentFarmer?.taluka ?? ''
  );
  const [customTaluka, setCustomTaluka] = useState<string>('');
  const [selectedCrop, setSelectedCrop] = useState<string>(
    selectedScheduleIdForApply && initialSchedule
      ? initialSchedule.crop_name
      : 'All'
  );
  const [scheduleId, setScheduleId] = useState<number>(
    initialSchedule?.id ?? 0
  );
  const [quantityQuintals, setQuantityQuintals] = useState<string>('25');
  const [preferredDate, setPreferredDate] = useState<string>(
    initialSchedule?.start_date && initialSchedule.start_date >= '2027-01-01'
      ? initialSchedule.start_date
      : '2027-01-06'
  );
  const [vehicleNumber, setVehicleNumber] = useState<string>(
    initialSchedule?.state === 'Karnataka' ? 'KA-25-TR-4412' : 'HR-05-AT-4412'
  );
  const [extraLots, setExtraLots] = useState<ExtraCropLot[]>([]);

  // Live GPS location state for booking purpose
  const [liveGps, setLiveGps] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
    label: string;
    capturedAt: string;
  } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Cancel Order inside Selling Place state
  const [myOrders, setMyOrders] = useState<ProcurementApplication[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelReasonChoice, setCancelReasonChoice] = useState<string>(CANCEL_REASONS[0]);
  const [cancelCustomReason, setCancelCustomReason] = useState<string>('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelBanner, setCancelBanner] = useState<string | null>(null);

  // Mandatory 4-Point Interactive Pre-Visit Readiness Checklist
  const [checkMoisture, setCheckMoisture] = useState(false);
  const [checkGunnyBags, setCheckGunnyBags] = useState(false);
  const [checkBankActive, setCheckBankActive] = useState(false);
  const [checkLandRecord, setCheckLandRecord] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdApps, setCreatedApps] = useState<ProcurementApplication[]>([]);

  const centreCoordsMap = useMemo(() => {
    const map = new Map<number, { lat: number; lng: number }>();
    for (const q of queues) {
      if (q.latitude !== null && q.longitude !== null) {
        map.set(q.centre_id, { lat: q.latitude, lng: q.longitude });
      }
    }
    return map;
  }, [queues]);

  const availableStates = useMemo(
    () =>
      Array.from(
        new Set([...STATES, ...openSchedules.map((s) => s.state)])
      ).sort(),
    [openSchedules]
  );

  const availableDistricts = useMemo(() => {
    const fromOpen = openSchedules
      .filter((s) => selectedState === 'All' || s.state === selectedState)
      .map((s) => s.district);
    const fromAllIndia =
      selectedState === 'All' ? [] : getDistrictsForState(selectedState);
    return Array.from(new Set([...fromAllIndia, ...fromOpen])).sort();
  }, [openSchedules, selectedState]);

  const talukaOptions = useMemo(() => {
    if (selectedDistrict === 'All') return [];
    return getTalukasForDistrict(selectedDistrict);
  }, [selectedDistrict]);

  const effectiveTaluka =
    selectedTaluka === '__other__' ? customTaluka.trim() : selectedTaluka;

  const loadMyOrders = useCallback(async () => {
    if (!farmerToken) return;
    setLoadingOrders(true);
    try {
      const res = await fetch('/api/farmer/dashboard', {
        headers: { Authorization: `Bearer ${farmerToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          applications: ProcurementApplication[];
        };
        setMyOrders(data.applications ?? []);
      }
    } catch {
      // Non-blocking error
    } finally {
      setLoadingOrders(false);
    }
  }, [farmerToken]);

  useEffect(() => {
    if (bookingMode === 'cancel' && farmerToken) {
      void loadMyOrders();
    }
  }, [bookingMode, farmerToken, loadMyOrders]);

  const handleCaptureLiveGps = () => {
    setGpsError(null);
    if (!('geolocation' in navigator)) {
      setGpsError('Live GPS is not supported by this browser.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy);
        let label = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        try {
          const ctrl = new AbortController();
          const t = window.setTimeout(() => ctrl.abort(), 3500);
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
            { signal: ctrl.signal }
          );
          window.clearTimeout(t);
          if (geoRes.ok) {
            const geoJson = (await geoRes.json()) as {
              display_name?: string;
            };
            if (geoJson.display_name) {
              label = geoJson.display_name.split(',').slice(0, 3).join(', ');
            }
          }
        } catch {
          // Fallback to lat/lng label if reverse geocoding unavailable
        }
        setLiveGps({
          lat,
          lng,
          accuracy,
          label,
          capturedAt: new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        });
        setGpsLoading(false);
      },
      () => {
        setGpsError('Location permission denied or unavailable. Allow GPS in your browser or choose State/District/Taluka manually.');
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleCancelWithReason = async (app: ProcurementApplication) => {
    if (!farmerToken) return;
    const finalReason =
      cancelReasonChoice === 'Other'
        ? cancelCustomReason.trim()
        : cancelCustomReason.trim()
        ? `${cancelReasonChoice} — ${cancelCustomReason.trim()}`
        : cancelReasonChoice;
    if (!finalReason) {
      setError('Please select or type a reason for cancelling the order.');
      return;
    }
    setError(null);
    setCancelSubmitting(true);
    try {
      const res = await fetch(
        `/api/farmer/applications/${encodeURIComponent(app.application_id)}/cancel`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${farmerToken}`,
          },
          body: JSON.stringify({ reason: finalReason }),
        }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Could not cancel this order.');
        return;
      }
      setCancelTargetId(null);
      setCancelCustomReason('');
      setCancelBanner(
        `Order ${app.application_id} (${app.token_number}) cancelled. Reason recorded: "${finalReason}". Slot reopened at ${app.centre_name}.`
      );
      await Promise.all([loadMyOrders(), refreshSchedules(), refreshNotifications()]);
    } catch {
      setError('Network error while cancelling order.');
    } finally {
      setCancelSubmitting(false);
    }
  };

  const schedulesForLocation = useMemo(() => {
    const byLocation = openSchedules.filter(
      (s) =>
        (selectedState === 'All' || s.state === selectedState) &&
        (selectedDistrict === 'All' || s.district === selectedDistrict)
    );
    return byLocation.length > 0 ? byLocation : openSchedules;
  }, [openSchedules, selectedState, selectedDistrict]);

  const schedulesForSelection = useMemo(() => {
    const byCrop =
      selectedCrop === 'All'
        ? schedulesForLocation
        : schedulesForLocation.filter((s) => s.crop_name === selectedCrop);

    const base = byCrop.length > 0 ? byCrop : schedulesForLocation;
    if (!liveGps) return base;
    return [...base].sort((a, b) => {
      const ca = centreCoordsMap.get(a.centre_id);
      const cb = centreCoordsMap.get(b.centre_id);
      const da = ca ? distanceKm(liveGps.lat, liveGps.lng, ca.lat, ca.lng) : 99999;
      const db = cb ? distanceKm(liveGps.lat, liveGps.lng, cb.lat, cb.lng) : 99999;
      return da - db;
    });
  }, [schedulesForLocation, selectedCrop, liveGps, centreCoordsMap]);

  const activeSchedule =
    schedulesForSelection.find((s) => s.id === scheduleId) ??
    schedulesForSelection[0] ??
    null;

  useEffect(() => {
    if (activeSchedule && activeSchedule.id !== scheduleId) {
      setScheduleId(activeSchedule.id);
      setPreferredDate(activeSchedule.start_date);
    }
  }, [activeSchedule, scheduleId]);

  if (!currentFarmer || !farmerToken) {
    return (
      <div className="max-w-xl mx-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-8 shadow-sm text-center flex flex-col items-center gap-4">
        <span className="material-symbols-outlined text-[40px] text-light-primary" aria-hidden="true">
          lock
        </span>
        <h1 className="font-headline text-[24px] font-bold text-light-on-surface">
          Farmer Login Required
        </h1>
        <p className="font-body text-[15px] text-light-on-surface-variant">
          Please sign in to your verified farmer account to apply for mandi slots, mint offline QR passes, or book accredited warehouse e-NWR receipts.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('login')}
            className="min-h-[46px] px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary font-label text-[15px] font-semibold"
          >
            Farmer Login
          </button>
          <button
            type="button"
            onClick={() => navigate('register')}
            className="min-h-[46px] px-5 py-2.5 rounded-md border border-light-outline text-light-on-surface font-label text-[15px] font-semibold"
          >
            Register Account
          </button>
        </div>
      </div>
    );
  }

  const parsedQty = parseFloat(quantityQuintals) || 0;
  const mspRate = activeSchedule?.msp_rate ?? 0;

  const extraLotCalculations = extraLots.map((lot) => {
    const sched =
      openSchedules.find((s) => s.id === lot.scheduleId) ?? activeSchedule;
    const qty = parseFloat(lot.quantityQuintals) || 0;
    const rate = sched?.msp_rate ?? 0;
    return {
      lot,
      schedule: sched,
      qty,
      payout: Math.round(qty * rate),
    };
  });

  const totalQuintals =
    parsedQty + extraLotCalculations.reduce((acc, item) => acc + item.qty, 0);
  const grossPayout =
    Math.round(parsedQty * mspRate) +
    extraLotCalculations.reduce((acc, item) => acc + item.payout, 0);
  const mandiFee = 0; // Direct Govt MSP procurement waives mandi commission
  const netDbtPayout = grossPayout - mandiFee;
  const checklistReady =
    checkMoisture && checkGunnyBags && checkBankActive && checkLandRecord;

  const handleAddCropLot = () => {
    if (!activeSchedule) return;
    const usedIds = new Set([
      activeSchedule.id,
      ...extraLots.map((l) => l.scheduleId),
    ]);
    const nextCandidate =
      schedulesForLocation.find((s) => !usedIds.has(s.id)) ??
      openSchedules.find((s) => !usedIds.has(s.id)) ??
      schedulesForLocation[0] ??
      activeSchedule;

    setExtraLots((prev) => [
      ...prev,
      {
        uid: `lot-${Date.now()}-${prev.length + 2}`,
        scheduleId: nextCandidate.id,
        quantityQuintals: '15',
        preferredDate: nextCandidate.start_date,
      },
    ]);
  };

  const handleRemoveCropLot = (uid: string) => {
    setExtraLots((prev) => prev.filter((l) => l.uid !== uid));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSchedule) {
      setError('No open procurement schedule is selected.');
      return;
    }
    if (!checklistReady) {
      setError(
        'Please complete all 4 mandatory Pre-Visit Readiness Checklist confirmations before generating your token.'
      );
      return;
    }

    const lotsToSubmit = [
      {
        scheduleId: activeSchedule.id,
        quantityQuintals: parsedQty,
        preferredDate,
      },
      ...extraLots.map((lot) => ({
        scheduleId: lot.scheduleId,
        quantityQuintals: parseFloat(lot.quantityQuintals) || 0,
        preferredDate: lot.preferredDate,
      })),
    ];

    for (const lot of lotsToSubmit) {
      if (lot.quantityQuintals < 0.5 || lot.quantityQuintals > 1000) {
        setError('Each crop lot quantity must be between 0.5 and 1000 quintals.');
        return;
      }
      if (!lot.preferredDate) {
        setError('Please select a valid procurement date for every crop lot.');
        return;
      }
    }

    setError(null);
    setSubmitting(true);

    try {
      const issued: ProcurementApplication[] = [];
      for (const lot of lotsToSubmit) {
        const res = await fetch('/api/applications', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${farmerToken}`,
          },
          body: JSON.stringify({
            scheduleId: lot.scheduleId,
            quantityQuintals: lot.quantityQuintals,
            preferredDate: lot.preferredDate,
            vehicleNumber,
            taluka: effectiveTaluka || undefined,
            bookingLatitude: liveGps?.lat ?? null,
            bookingLongitude: liveGps?.lng ?? null,
            bookingLocationLabel: liveGps?.label ?? undefined,
          }),
        });
        const data = (await res.json()) as {
          application?: ProcurementApplication;
          error?: string;
        };
        if (!res.ok || !data.application) {
          setError(
            data.error ?? 'Could not submit one or more crop procurement lots.'
          );
          if (issued.length > 0) {
            await Promise.all([refreshSchedules(), refreshNotifications()]);
          }
          return;
        }
        issued.push(data.application);
      }

      setCreatedApps(issued);
      setExtraLots([]);
      await Promise.all([refreshSchedules(), refreshNotifications()]);
    } catch {
      setError('Network error while submitting application.');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdApps.length > 0) {
    const combinedPayout = createdApps.reduce(
      (sum, app) => sum + (app.net_payable ?? app.estimated_payout),
      0
    );
    return (
      <div className="max-w-3xl mx-auto flex flex-col gap-5">
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="font-label text-[12px] font-semibold text-light-primary block">
              Offline-Ready Gate {createdApps.length > 1 ? 'Passes' : 'Pass'} Issued
            </span>
            <h1 className="font-headline text-[24px] md:text-[30px] font-bold text-light-on-surface mt-0.5">
              {createdApps.length === 1
                ? `Token ${createdApps[0].token_number} Confirmed`
                : `${createdApps.length} Multi-Crop Tokens Confirmed`}
            </h1>
            <p className="font-body text-[14px] text-light-on-surface-variant mt-1">
              Total Projected Net DBT Payout:{' '}
              <span className="font-mono font-bold text-light-primary tabular-nums">
                ₹{combinedPayout.toLocaleString('en-IN')}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="min-h-[44px] px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:bg-forest-emerald whitespace-nowrap shrink-0"
            >
              Manage / Cancel Orders
            </button>
            <button
              type="button"
              onClick={() => setCreatedApps([])}
              className="min-h-[44px] px-4 py-2 rounded-md border border-light-outline text-light-on-surface font-label text-[14px] font-semibold hover:bg-light-surface-container whitespace-nowrap shrink-0"
            >
              Book More Crops
            </button>
          </div>
        </div>

        {createdApps.map((createdApp) => (
          <div
            key={createdApp.application_id}
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-7 shadow-sm flex flex-col gap-5"
          >
            <div className="flex items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
              <div>
                <span className="font-label text-[12px] font-semibold text-light-primary block">
                  {createdApp.crop_name}
                </span>
                <h2 className="font-headline text-[20px] md:text-[24px] font-bold text-light-on-surface mt-0.5">
                  Token {createdApp.token_number} · {createdApp.application_id}
                </h2>
                <p className="font-body text-[14px] text-light-on-surface-variant mt-1">
                  2-Hour Gate Arrival Window:{' '}
                  <span className="font-semibold text-light-on-surface">
                    {createdApp.arrival_window ?? '08:00 AM – 10:00 AM'}
                  </span>
                </p>
              </div>
              <TokenQrCode
                value={
                  createdApp.offline_qr_payload ??
                  `${createdApp.application_id}|${createdApp.token_number}`
                }
                size={96}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-light-surface-container-low border border-light-outline-variant rounded-lg p-4">
              <div>
                <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
                  Crop &amp; Quantity
                </span>
                <span className="font-body text-[15px] font-semibold text-light-on-surface tabular-nums">
                  {createdApp.crop_name} · {createdApp.quantity_quintals} Qtls
                </span>
              </div>
              <div>
                <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
                  Procurement Centre &amp; Date
                </span>
                <span className="font-body text-[14px] font-semibold text-light-on-surface">
                  {createdApp.centre_name} · {createdApp.preferred_date}
                </span>
              </div>
              <div>
                <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
                  Projected Net DBT Payout
                </span>
                <span className="font-mono text-[17px] font-semibold text-light-primary tabular-nums">
                  ₹{(createdApp.net_payable ?? createdApp.estimated_payout).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {createdApp.offline_qr_payload && (
              <div className="bg-light-surface-container rounded-md p-3 text-[12px] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <span className="font-label font-semibold text-light-on-surface-variant block mb-1">
                    Signed Offline QR Verification Code
                  </span>
                  <code className="font-mono text-light-on-surface break-all">
                    {createdApp.offline_qr_payload}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTrackerQuery(createdApp.application_id);
                    navigate('tracker');
                  }}
                  className="px-3.5 py-2 rounded-md border border-light-outline bg-white text-light-on-surface font-label text-[13px] font-semibold hover:bg-light-surface-container whitespace-nowrap shrink-0"
                >
                  Track Token
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-4xl mx-auto">
      {orderBag.length > 0 && bookingMode === 'mandi' && (
        <section className="rounded-xl border border-light-primary/35 bg-light-secondary-container/40 p-4 md:p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-[16px] font-bold text-light-on-surface">
                Order Bag Ready for Checkout ({orderBag.length}{' '}
                {orderBag.length === 1 ? 'crop' : 'crops'} · {bagTotalQtl} Qtl)
              </h2>
              <p className="font-body text-[13px] text-light-on-surface-variant tabular-nums">
                Estimated total payout: ₹{bagTotalValue.toLocaleString('en-IN')} · Complete mandi slot details below.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openBag}
                className="min-h-[36px] px-3 py-1.5 rounded-md border border-light-primary bg-white text-light-primary font-label text-[12px] font-semibold hover:bg-light-surface-container whitespace-nowrap"
              >
                Edit Bag
              </button>
              <button
                type="button"
                onClick={() => {
                  const first = orderBag[0];
                  if (first) {
                    setQuantityQuintals(String(first.quantityQtl));
                    const match = openSchedules.find((s) =>
                      s.crop_name
                        .toLowerCase()
                        .includes(first.commodity.toLowerCase().split(' (')[0])
                    );
                    if (match) {
                      setSelectedCrop(match.crop_name);
                      setScheduleId(match.id);
                    }
                  }
                }}
                className="min-h-[36px] px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-[12px] font-semibold hover:bg-forest-emerald whitespace-nowrap"
              >
                Apply Qty
              </button>
              <button
                type="button"
                onClick={clearBag}
                className="min-h-[36px] px-2.5 py-1.5 rounded-md font-label text-[12px] font-semibold text-light-error hover:underline whitespace-nowrap"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-[12px] text-light-on-surface">
            {orderBag.map((item) => (
              <span
                key={item.id}
                className="px-2.5 py-1 rounded-md bg-white border border-light-outline-variant font-body tabular-nums"
              >
                {item.commodity} · {item.quantityQtl} Qtl
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Mode Switcher: Place Order | Cancel Existing Order | Warehouse Storage */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 shadow-sm">
        <span className="font-label text-[14px] font-semibold text-light-on-surface">
          Selling Place Action:
        </span>
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-light-surface-container rounded-lg">
          <button
            type="button"
            onClick={() => {
              setBookingMode('mandi');
              setError(null);
            }}
            className={`px-4 py-2 rounded-md font-label text-[13px] font-semibold transition-colors whitespace-nowrap ${
              bookingMode === 'mandi'
                ? 'bg-white text-light-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Place Order (Book Slot)
          </button>
          <button
            type="button"
            onClick={() => {
              setBookingMode('cancel');
              setError(null);
              setCancelBanner(null);
            }}
            className={`px-4 py-2 rounded-md font-label text-[13px] font-semibold transition-colors whitespace-nowrap ${
              bookingMode === 'cancel'
                ? 'bg-white text-light-error shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Cancel Order &amp; Reason
          </button>
          <button
            type="button"
            onClick={() => {
              setBookingMode('warehouse');
              setError(null);
            }}
            className={`px-4 py-2 rounded-md font-label text-[13px] font-semibold transition-colors whitespace-nowrap ${
              bookingMode === 'warehouse'
                ? 'bg-white text-light-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Warehouse Storage (e-NWR)
          </button>
        </div>
      </div>

      {bookingMode === 'cancel' ? (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-5">
          <header className="border-b border-light-outline-variant pb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-headline text-[24px] font-bold text-light-on-surface">
                Cancel Placed Order &amp; Record Reason
              </h1>
              <p className="font-body text-[14px] text-light-on-surface-variant mt-1">
                Cancel any active order before weighbridge J-Form lock. Choose your cancellation reason so the mandi slot reopens immediately for other farmers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadMyOrders()}
              className="min-h-[38px] px-3.5 py-1.5 rounded-md border border-light-outline bg-white font-label text-[12px] font-semibold"
            >
              Refresh Orders
            </button>
          </header>

          {cancelBanner && (
            <div className="rounded-md bg-light-secondary-container text-light-on-secondary-container px-4 py-3 text-[14px] font-medium">
              {cancelBanner}
            </div>
          )}
          {error && (
            <div
              role="alert"
              className="rounded-md border border-light-error bg-light-error-container px-4 py-3 text-light-on-error-container text-[14px] font-medium"
            >
              {error}
            </div>
          )}

          {loadingOrders ? (
            <p className="text-light-on-surface-variant py-6">Loading your orders...</p>
          ) : myOrders.length === 0 ? (
            <div className="py-10 text-center flex flex-col items-center gap-3">
              <p className="text-light-on-surface-variant">You have no orders yet.</p>
              <button
                type="button"
                onClick={() => setBookingMode('mandi')}
                className="min-h-[42px] px-5 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[14px] font-semibold"
              >
                Place Your First Order
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {myOrders.map((ord) => {
                const locked =
                  ord.j_form_locked === 1 ||
                  ['Weighment Locked', 'Quality Approved', 'Payment Sanctioned', 'Credited via DBT/UPI'].includes(ord.status);
                const isCancelled = ord.status === 'Cancelled' || ord.status === 'Rejected';
                const canCancel = !locked && !isCancelled;

                return (
                  <div
                    key={ord.application_id}
                    className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-col gap-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-mono font-bold text-[15px] text-light-primary">
                          {ord.token_number} · {ord.application_id}
                        </p>
                        <p className="font-body text-[14px] text-light-on-surface font-semibold">
                          {ord.crop_name} ({ord.quantity_quintals} Qtls) — {ord.centre_name}
                        </p>
                        <p className="font-body text-[12px] text-light-on-surface-variant">
                          Date: {ord.allocated_date ?? ord.preferred_date} · Status: <strong>{ord.status}</strong>
                          {ord.booking_location_label ? ` · GPS: ${ord.booking_location_label}` : ''}
                        </p>
                        {isCancelled && (ord.cancellation_reason || ord.remarks) && (
                          <p className="font-body text-[12px] text-light-error mt-1">
                            <strong>Reason recorded:</strong> {ord.cancellation_reason ?? ord.remarks}
                          </p>
                        )}
                      </div>

                      {canCancel && cancelTargetId !== ord.application_id && (
                        <button
                          type="button"
                          onClick={() => {
                            setCancelTargetId(ord.application_id);
                            setCancelReasonChoice(CANCEL_REASONS[0]);
                            setCancelCustomReason('');
                            setError(null);
                          }}
                          className="min-h-[38px] px-4 py-1.5 rounded-md border border-light-error text-light-error bg-white font-label text-[13px] font-semibold hover:bg-light-error-container whitespace-nowrap"
                        >
                          Cancel Order
                        </button>
                      )}
                    </div>

                    {cancelTargetId === ord.application_id && (
                      <div className="bg-white border border-light-error/40 rounded-lg p-4 flex flex-col gap-3">
                        <label className="flex flex-col gap-1">
                          <span className="font-label text-[13px] font-semibold text-light-error">
                            Reason for Cancelling Order *
                          </span>
                          <select
                            value={cancelReasonChoice}
                            onChange={(e) => setCancelReasonChoice(e.target.value)}
                            className="min-h-[42px] rounded-md border border-light-outline bg-white px-3 text-[14px]"
                          >
                            {CANCEL_REASONS.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </label>
                        <input
                          type="text"
                          value={cancelCustomReason}
                          maxLength={180}
                          onChange={(e) => setCancelCustomReason(e.target.value)}
                          placeholder={
                            cancelReasonChoice === 'Other'
                              ? 'Enter your reason for cancellation *'
                              : 'Optional extra details (e.g., tractor repair until Friday)'
                          }
                          className="min-h-[40px] rounded-md border border-light-outline px-3 text-[13px]"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={cancelSubmitting}
                            onClick={() => void handleCancelWithReason(ord)}
                            className="min-h-[38px] px-4 py-1.5 rounded-md bg-light-error text-white font-label text-[13px] font-semibold hover:opacity-90 disabled:opacity-60"
                          >
                            {cancelSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
                          </button>
                          <button
                            type="button"
                            disabled={cancelSubmitting}
                            onClick={() => setCancelTargetId(null)}
                            className="min-h-[38px] px-4 py-1.5 rounded-md border border-light-outline bg-white font-label text-[13px] font-semibold"
                          >
                            Keep Order
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : bookingMode === 'warehouse' ? (
        <WarehouseBookingPanel
          defaultCrop={
            activeSchedule?.crop_name ??
            (selectedCrop === 'All' ? CROPS[0] : selectedCrop)
          }
        />
      ) : (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-6">
          <header className="border-b border-light-outline-variant pb-4">
            <h1 className="font-headline text-[24px] md:text-[32px] font-bold text-light-on-surface">
              Book Procurement Order &amp; Mint Offline QR Token
            </h1>
            <p className="font-body text-[16px] text-light-on-surface-variant mt-1">
              Choose your State and District (all 31 Karnataka districts supported), calculate your exact MSP payout, and book your 2-hour gate arrival window. Need changes later? Cancel anytime from your dashboard before weighbridge J-Form lock.
            </p>
          </header>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-light-error bg-light-error-container px-4 py-3 text-light-on-error-container text-[14px] font-medium"
            >
              {error}
            </div>
          )}

          {openSchedules.length === 0 ? (
            <div className="py-10 text-center flex flex-col items-center gap-3 text-light-on-surface-variant">
              <p>All mandi procurement schedules are currently full.</p>
              <button
                type="button"
                onClick={() => setBookingMode('warehouse')}
                className="min-h-[44px] px-5 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[14px] font-semibold"
              >
                Switch to Warehouse / e-NWR Storage
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Live GPS Location Capture Banner */}
              <div className="md:col-span-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[13px] font-semibold text-emerald-900 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      my_location
                    </span>
                    Live Location for Booking &amp; Nearest Mandi Sorting
                  </span>
                  {liveGps ? (
                    <span className="font-body text-[12px] text-emerald-900">
                      Captured: <strong>{liveGps.label}</strong> ({liveGps.lat.toFixed(4)}, {liveGps.lng.toFixed(4)}) · ±{liveGps.accuracy}m at {liveGps.capturedAt}
                    </span>
                  ) : (
                    <span className="font-body text-[12px] text-light-on-surface-variant">
                      Tap to detect your live GPS location so centres are sorted nearest-first and saved with your booking.
                    </span>
                  )}
                  {gpsError && (
                    <span className="font-body text-[12px] text-light-error mt-0.5">
                      {gpsError}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={gpsLoading}
                  onClick={handleCaptureLiveGps}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:bg-forest-emerald disabled:opacity-60 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    gps_fixed
                  </span>
                  <span>
                    {gpsLoading
                      ? 'Detecting GPS...'
                      : liveGps
                      ? 'Update Live Location'
                      : 'Detect My Live Location'}
                  </span>
                </button>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[15px] font-semibold text-light-on-surface">
                  Procurement State *
                </span>
                <select
                  value={selectedState}
                  onChange={(e) => {
                    const nextState = e.target.value;
                    setSelectedState(nextState);
                    setSelectedDistrict('All');
                    if (
                      selectedCrop !== 'All' &&
                      !openSchedules.some(
                        (s) =>
                          (nextState === 'All' || s.state === nextState) &&
                          s.crop_name === selectedCrop
                      )
                    ) {
                      setSelectedCrop('All');
                    }
                    if (
                      nextState === 'Karnataka' &&
                      vehicleNumber === 'HR-05-AT-4412'
                    ) {
                      setVehicleNumber('KA-25-TR-4412');
                    } else if (
                      nextState !== 'Karnataka' &&
                      nextState !== 'All' &&
                      vehicleNumber === 'KA-25-TR-4412'
                    ) {
                      setVehicleNumber('HR-05-AT-4412');
                    }
                  }}
                  className="min-h-[48px] rounded-md border border-light-outline bg-white px-4 py-2.5 font-body text-[16px]"
                >
                  <option value="All">All Procurement States</option>
                  {availableStates.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[15px] font-semibold text-light-on-surface">
                  District {selectedState === 'Karnataka' ? `(${availableDistricts.length} Districts)` : ''} *
                </span>
                <select
                  value={selectedDistrict}
                  onChange={(e) => {
                    const nextDistrict = e.target.value;
                    setSelectedDistrict(nextDistrict);
                    if (
                      selectedCrop !== 'All' &&
                      !openSchedules.some(
                        (s) =>
                          (selectedState === 'All' || s.state === selectedState) &&
                          (nextDistrict === 'All' || s.district === nextDistrict) &&
                          s.crop_name === selectedCrop
                      )
                    ) {
                      setSelectedCrop('All');
                    }
                  }}
                  className="min-h-[48px] rounded-md border border-light-outline bg-white px-4 py-2.5 font-body text-[16px]"
                >
                  <option value="All">All Districts</option>
                  {availableDistricts.map((dist) => (
                    <option key={dist} value={dist}>
                      {dist}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[15px] font-semibold text-light-on-surface">
                  Taluka / Tehsil / Block
                </span>
                <select
                  disabled={selectedDistrict === 'All'}
                  value={selectedTaluka}
                  onChange={(e) => {
                    setSelectedTaluka(e.target.value);
                    setCustomTaluka('');
                  }}
                  className="min-h-[48px] rounded-md border border-light-outline bg-white px-4 py-2.5 font-body text-[16px] disabled:bg-light-surface-container"
                >
                  <option value="">
                    {selectedDistrict === 'All' ? 'Select District first' : 'Select Taluka / Tehsil'}
                  </option>
                  {talukaOptions.map((tq) => (
                    <option key={tq} value={tq}>
                      {tq}
                    </option>
                  ))}
                  <option value="__other__">Other Taluka (Enter manually)</option>
                </select>
                {selectedTaluka === '__other__' && (
                  <input
                    type="text"
                    value={customTaluka}
                    onChange={(e) => setCustomTaluka(e.target.value)}
                    placeholder="Enter your Taluka name"
                    className="mt-1 min-h-[42px] rounded-md border border-light-outline bg-white px-3.5 text-[14px]"
                  />
                )}
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[15px] font-semibold text-light-on-surface">
                  Select Crop *
                </span>
                <select
                  value={selectedCrop}
                  onChange={(e) => setSelectedCrop(e.target.value)}
                  className="min-h-[48px] rounded-md border border-light-outline bg-white px-4 py-2.5 font-body text-[16px]"
                >
                  <option value="All">All Crops (By Selected District)</option>
                  {CROPS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[15px] font-semibold text-light-on-surface">
                  Quantity (Quintals) *
                </span>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="1000"
                  required
                  value={quantityQuintals}
                  onChange={(e) => setQuantityQuintals(e.target.value)}
                  className="min-h-[48px] rounded-md border border-light-outline px-4 py-2.5 font-mono text-[16px] tabular-nums"
                />
              </label>

              <label className="md:col-span-2 flex flex-col gap-1.5">
                <span className="font-label text-[15px] font-semibold text-light-on-surface">
                  Procurement Centre &amp; 2-Hour Crowd Window *
                </span>
                <select
                  value={activeSchedule?.id ?? ''}
                  onChange={(e) => {
                    const nextId = Number(e.target.value);
                    setScheduleId(nextId);
                    const nextSched = schedulesForSelection.find(
                      (s) => s.id === nextId
                    );
                    if (nextSched) {
                      setPreferredDate(nextSched.start_date);
                    }
                  }}
                  className="min-h-[48px] rounded-md border border-light-outline bg-white px-4 py-2.5 font-body text-[15px]"
                >
                  {schedulesForSelection.map((s) => {
                    const coords = centreCoordsMap.get(s.centre_id);
                    const km =
                      liveGps && coords
                        ? distanceKm(liveGps.lat, liveGps.lng, coords.lat, coords.lng)
                        : null;
                    return (
                      <option key={s.id} value={s.id}>
                        {km !== null ? `[${km} km] ` : ''}
                        {s.centre_name} ({s.district}, {s.state}) — {s.crop_name} · {s.crowd_level} Crowd ({s.suggested_window}) · {s.available_slots} slots left
                      </option>
                    );
                  })}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[15px] font-semibold text-light-on-surface">
                  Available Procurement Date *
                </span>
                <input
                  type="date"
                  required
                  min={
                    activeSchedule?.start_date && activeSchedule.start_date >= '2027-01-01'
                      ? activeSchedule.start_date
                      : '2027-01-01'
                  }
                  max={activeSchedule?.last_date}
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  className="min-h-[48px] rounded-md border border-light-outline px-4 py-2.5 font-mono text-[15px]"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[15px] font-semibold text-light-on-surface">
                  Tractor / Transport Vehicle No. *
                </span>
                <input
                  type="text"
                  required
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  placeholder={
                    selectedState === 'Karnataka'
                      ? 'e.g., KA-25-TR-4412'
                      : 'e.g., HR-05-AT-4412'
                  }
                  className="min-h-[48px] rounded-md border border-light-outline px-4 py-2.5 font-mono text-[15px] uppercase"
                />
              </label>

              {/* Additional Crop Lots (Multi-Crop Booking) */}
              <div className="md:col-span-2 bg-light-surface-container-low border border-light-outline-variant rounded-lg p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-label text-[14px] font-semibold text-light-on-surface block">
                      Multi-Crop Booking ({1 + extraLots.length}{' '}
                      {extraLots.length === 0 ? 'Crop Lot' : 'Crop Lots'} Selected)
                    </span>
                    <span className="font-body text-[12px] text-light-on-surface-variant">
                      Selling Ragi, Tur, Maize, Paddy, or Cotton together? Add extra crop lots to mint all QR tokens in one submission.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddCropLot}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-md border border-light-primary text-light-primary bg-white font-label text-[13px] font-semibold hover:bg-light-secondary-container/40 whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      add_circle
                    </span>
                    <span>Add Another Crop</span>
                  </button>
                </div>

                {extraLots.length > 0 && (
                  <div className="flex flex-col gap-3 pt-2 border-t border-light-outline-variant">
                    {extraLots.map((lot, idx) => {
                      const lotSched =
                        openSchedules.find((s) => s.id === lot.scheduleId) ??
                        activeSchedule;
                      const lotOptions =
                        schedulesForLocation.length >= 2
                          ? schedulesForLocation
                          : openSchedules;
                      return (
                        <div
                          key={lot.uid}
                          className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end bg-white border border-light-outline-variant rounded-md p-3"
                        >
                          <label className="md:col-span-6 flex flex-col gap-1">
                            <span className="font-label text-[12px] font-semibold text-light-on-surface">
                              Crop Lot #{idx + 2} (Centre &amp; Crop)
                            </span>
                            <select
                              value={lot.scheduleId}
                              onChange={(e) => {
                                const nextId = Number(e.target.value);
                                const nextSched = openSchedules.find(
                                  (s) => s.id === nextId
                                );
                                setExtraLots((prev) =>
                                  prev.map((item) =>
                                    item.uid === lot.uid
                                      ? {
                                          ...item,
                                          scheduleId: nextId,
                                          preferredDate:
                                            nextSched?.start_date ??
                                            item.preferredDate,
                                        }
                                      : item
                                  )
                                );
                              }}
                              className="min-h-[42px] rounded-md border border-light-outline bg-white px-3 text-[13px]"
                            >
                              {lotOptions.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.crop_name} — {s.centre_name} ({s.district}) · ₹
                                  {s.msp_rate.toLocaleString('en-IN')}/Qtl ({s.available_slots} slots)
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="md:col-span-2 flex flex-col gap-1">
                            <span className="font-label text-[12px] font-semibold text-light-on-surface">
                              Qty (Qtls)
                            </span>
                            <input
                              type="number"
                              step="0.5"
                              min="0.5"
                              max="1000"
                              required
                              value={lot.quantityQuintals}
                              onChange={(e) => {
                                const val = e.target.value;
                                setExtraLots((prev) =>
                                  prev.map((item) =>
                                    item.uid === lot.uid
                                      ? { ...item, quantityQuintals: val }
                                      : item
                                  )
                                );
                              }}
                              className="min-h-[42px] rounded-md border border-light-outline px-3 font-mono text-[13px] tabular-nums"
                            />
                          </label>

                          <label className="md:col-span-3 flex flex-col gap-1">
                            <span className="font-label text-[12px] font-semibold text-light-on-surface">
                              Date
                            </span>
                            <input
                              type="date"
                              required
                              min={
                                lotSched?.start_date && lotSched.start_date >= '2027-01-01'
                                  ? lotSched.start_date
                                  : '2027-01-01'
                              }
                              max={lotSched?.last_date}
                              value={lot.preferredDate}
                              onChange={(e) => {
                                const val = e.target.value;
                                setExtraLots((prev) =>
                                  prev.map((item) =>
                                    item.uid === lot.uid
                                      ? { ...item, preferredDate: val }
                                      : item
                                  )
                                );
                              }}
                              className="min-h-[42px] rounded-md border border-light-outline px-3 font-mono text-[13px]"
                            />
                          </label>

                          <div className="md:col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => handleRemoveCropLot(lot.uid)}
                              aria-label={`Remove crop lot ${idx + 2}`}
                              className="min-h-[42px] px-2.5 rounded-md border border-light-error/40 text-light-error hover:bg-light-error-container text-[12px] font-semibold"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Instant MSP & Net-Payout Breakdown */}
              <div className="md:col-span-2 bg-harvest-cream border border-harvest-yellow rounded-lg p-5 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-harvest-yellow/60 pb-2">
                  <span className="font-label text-[14px] font-semibold text-on-harvest">
                    Instant MSP &amp; Net-Payout Calculator
                  </span>
                  <span className="font-mono text-[13px] text-on-harvest tabular-nums">
                    {activeSchedule?.suggested_window} · {activeSchedule?.crowd_label}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[14px]">
                  <div>
                    <span className="text-[12px] text-on-harvest/80 block">
                      {extraLots.length === 0
                        ? `Gross MSP (${parsedQty.toFixed(1)} Qtls × ₹${mspRate.toLocaleString('en-IN')})`
                        : `Combined MSP (${totalQuintals.toFixed(1)} Qtls across ${1 + extraLots.length} lots)`}
                    </span>
                    <span className="font-mono text-[18px] font-semibold text-on-harvest tabular-nums">
                      ₹{grossPayout.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div>
                    <span className="text-[12px] text-on-harvest/80 block">
                      Mandi / Handling Fee (MSP Waived)
                    </span>
                    <span className="font-mono text-[18px] font-semibold text-on-harvest tabular-nums">
                      ₹{mandiFee}
                    </span>
                  </div>
                  <div>
                    <span className="text-[12px] text-on-harvest/80 block">
                      Projected Net DBT Payout
                    </span>
                    <span className="font-mono text-[22px] font-semibold text-light-primary tabular-nums">
                      ₹{netDbtPayout.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Mandatory 4-Point Pre-Visit Readiness Checklist */}
              <div className="md:col-span-2 bg-light-surface-container-low border border-light-outline-variant rounded-lg p-5 flex flex-col gap-3">
                <span className="font-headline text-[16px] font-bold text-light-on-surface">
                  Mandatory 4-Point Pre-Visit Readiness Checklist (Prevents Gate Turn-Aways)
                </span>
                <label className="flex items-start gap-3 cursor-pointer text-[14px]">
                  <input
                    type="checkbox"
                    checked={checkMoisture}
                    onChange={(e) => setCheckMoisture(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-light-outline text-light-primary"
                  />
                  <span>
                    <strong>1. Moisture Level &lt; 14%:</strong> Harvest is sun-dried below 14% moisture norms to avoid rejection at the meter.
                  </span>
                </label>
                <label className="flex items-start gap-3 cursor-pointer text-[14px]">
                  <input
                    type="checkbox"
                    checked={checkGunnyBags}
                    onChange={(e) => setCheckGunnyBags(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-light-outline text-light-primary"
                  />
                  <span>
                    <strong>2. Clean / Stitched Gunny Bags:</strong> Grain is sieved clean of chaff and packed in stitched gunny bags.
                  </span>
                </label>
                <label className="flex items-start gap-3 cursor-pointer text-[14px]">
                  <input
                    type="checkbox"
                    checked={checkBankActive}
                    onChange={(e) => setCheckBankActive(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-light-outline text-light-primary"
                  />
                  <span>
                    <strong>3. Active DBT Bank Account:</strong> Aadhaar-seeded bank account / UPI handle is active for direct payout.
                  </span>
                </label>
                <label className="flex items-start gap-3 cursor-pointer text-[14px]">
                  <input
                    type="checkbox"
                    checked={checkLandRecord}
                    onChange={(e) => setCheckLandRecord(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-light-outline text-light-primary"
                  />
                  <span>
                    <strong>4. Land Record Copy Ready:</strong> Carrying original/photocopy of Khasra / Khatauni / Jamabandi land record.
                  </span>
                </label>
              </div>

              <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => navigate('schedules')}
                  className="min-h-[46px] px-5 py-2.5 rounded-md border border-light-outline text-light-on-surface font-label text-[14px] font-semibold"
                >
                  Compare Centres
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-md bg-light-primary text-light-on-primary font-label text-[15px] font-semibold hover:bg-forest-emerald transition-colors disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    qr_code_2
                  </span>
                  <span>
                    {submitting
                      ? 'Booking Order & Minting QR...'
                      : extraLots.length === 0
                      ? 'Confirm 4 Checks & Book Order'
                      : `Confirm 4 Checks & Book ${1 + extraLots.length} Orders`}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* AI Photo-Based Grain Pre-Grading Panel */}
      <GrainGraderPanel
        defaultCrop={
          activeSchedule?.crop_name ??
          (selectedCrop === 'All' ? CROPS[0] : selectedCrop)
        }
      />
    </div>
  );
};

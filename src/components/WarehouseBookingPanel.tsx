import React, { useEffect, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { CROPS, CROP_RATES } from '../data/procurementData';
import { WarehouseBooking, WarehouseItem } from '../types';
import { SpeakButton } from './SpeakButton';
import { TokenQrCode } from './TokenQrCode';

interface WarehouseBookingPanelProps {
  defaultCrop?: string;
  onBookingCreated?: (booking: WarehouseBooking) => void;
}

export const WarehouseBookingPanel: React.FC<WarehouseBookingPanelProps> = ({
  defaultCrop,
  onBookingCreated,
}) => {
  const { farmerToken, currentFarmer, navigate, refreshNotifications } =
    usePortal();
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [warehouseId, setWarehouseId] = useState<number>(0);
  const [cropName, setCropName] = useState<string>(defaultCrop ?? CROPS[0]);
  const [quantityQuintals, setQuantityQuintals] = useState<string>('40');
  const [durationMonths, setDurationMonths] = useState<string>('3');
  const [depositDate, setDepositDate] = useState<string>('2027-01-08');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issuedReceipt, setIssuedReceipt] = useState<WarehouseBooking | null>(
    null
  );

  useEffect(() => {
    fetch('/api/warehouses')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { warehouses: WarehouseItem[] } | null) => {
        if (data?.warehouses && data.warehouses.length > 0) {
          setWarehouses(data.warehouses);
          setWarehouseId(data.warehouses[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const selectedWh =
    warehouses.find((w) => w.id === warehouseId) ?? warehouses[0] ?? null;
  const qty = Math.max(0, parseFloat(quantityQuintals) || 0);
  const months = Math.max(1, parseInt(durationMonths, 10) || 1);
  const cropInfo =
    CROP_RATES.find((c) => c.crop === cropName) ?? CROP_RATES[0];
  const estStorageFee = selectedWh
    ? Math.round(qty * selectedWh.storage_rate_per_qtl_month * months)
    : 0;
  const estPledgeLoan = Math.round(qty * cropInfo.mspPerQuintal * 0.75);

  const handleBookWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmerToken || !selectedWh) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/warehouses/book', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${farmerToken}`,
        },
        body: JSON.stringify({
          warehouseId: selectedWh.id,
          cropName,
          quantityQuintals: qty,
          durationMonths: months,
          depositDate,
        }),
      });
      const data = (await res.json()) as {
        booking?: WarehouseBooking;
        error?: string;
      };
      if (!res.ok || !data.booking) {
        setError(data.error ?? 'Could not reserve warehouse storage slot.');
        return;
      }
      setIssuedReceipt(data.booking);
      if (onBookingCreated) onBookingCreated(data.booking);
      await refreshNotifications();
    } catch {
      setError('Network error while generating e-NWR receipt.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-5">
      <header className="border-b border-light-outline-variant pb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="font-label text-[12px] font-semibold text-light-primary block">
            Anti-Distress-Sale Backup · WDRA Accredited Silos
          </span>
          <h2 className="font-headline text-[20px] md:text-[24px] font-bold text-light-on-surface mt-0.5">
            Warehouse Slot &amp; Digital e-NWR Storage Receipt
          </h2>
          <p className="font-body text-[14px] text-light-on-surface-variant mt-1">
            If mandi slots are full or market rates are temporarily low, store produce safely in a WDRA-accredited warehouse and generate an electronic Negotiable Warehouse Receipt (e-NWR) for up to 75% bank pledge credit.
          </p>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-light-error bg-light-error-container px-4 py-3 text-light-on-error-container text-[14px] font-medium"
        >
          {error}
        </div>
      )}

      {issuedReceipt ? (
        <div className="bg-light-surface-container-low border border-light-secondary/40 rounded-lg p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
            <div>
              <span className="font-label text-[12px] font-semibold text-light-primary block">
                Digital e-NWR Issued
              </span>
              <h3 className="font-mono text-[20px] font-bold text-light-on-surface">
                {issuedReceipt.enwr_number}
              </h3>
              <p className="font-body text-[14px] text-light-on-surface-variant mt-0.5">
                {issuedReceipt.warehouse_name} ({issuedReceipt.warehouse_code})
              </p>
            </div>
            <TokenQrCode value={issuedReceipt.qr_payload} size={86} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[14px]">
            <div>
              <span className="text-[12px] text-light-on-surface-variant block">
                Stored Crop &amp; Quantity
              </span>
              <span className="font-semibold tabular-nums">
                {issuedReceipt.crop_name} · {issuedReceipt.quantity_quintals} Qtls
              </span>
            </div>
            <div>
              <span className="text-[12px] text-light-on-surface-variant block">
                Duration &amp; Storage Fee
              </span>
              <span className="font-mono font-semibold tabular-nums">
                {issuedReceipt.duration_months} Mo · ₹
                {issuedReceipt.estimated_storage_fee.toLocaleString('en-IN')}
              </span>
            </div>
            <div>
              <span className="text-[12px] text-light-on-surface-variant block">
                Eligible e-NWR Pledge Loan (75%)
              </span>
              <span className="font-mono font-semibold text-light-primary tabular-nums">
                ₹{issuedReceipt.estimated_pledge_loan.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SpeakButton
              label="Listen Receipt"
              text={`Digital e-NWR ${issuedReceipt.enwr_number} issued for ${issuedReceipt.quantity_quintals} quintals of ${issuedReceipt.crop_name} at ${issuedReceipt.warehouse_name}. Eligible bank pledge loan is ${issuedReceipt.estimated_pledge_loan} rupees.`}
            />
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="min-h-[40px] px-4 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-[13px] font-semibold"
            >
              View on Farmer Dashboard
            </button>
            <button
              type="button"
              onClick={() => setIssuedReceipt(null)}
              className="min-h-[40px] px-4 py-1.5 rounded-md border border-light-outline font-label text-[13px] font-semibold"
            >
              Book Another Receipt
            </button>
          </div>
        </div>
      ) : !currentFarmer || !farmerToken ? (
        <div className="bg-light-surface-container-low border border-light-outline-variant rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
          <p className="font-body text-[14px] text-light-on-surface-variant">
            Sign in as a registered farmer to reserve storage space and generate an e-NWR receipt.
          </p>
          <button
            type="button"
            onClick={() => navigate('login')}
            className="min-h-[42px] px-5 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[14px] font-semibold"
          >
            Farmer Login
          </button>
        </div>
      ) : (
        <form onSubmit={handleBookWarehouse} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="md:col-span-2 flex flex-col gap-1.5">
            <span className="font-label text-[14px] font-semibold text-light-on-surface">
              Select Accredited WDRA Warehouse *
            </span>
            <select
              value={warehouseId}
              onChange={(e) => setWarehouseId(Number(e.target.value))}
              className="min-h-[46px] rounded-md border border-light-outline bg-white px-3.5 text-[14px]"
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.district}, {w.state}) — {w.available_mt} MT open · ₹{w.storage_rate_per_qtl_month}/Qtl/mo
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-[14px] font-semibold text-light-on-surface">
              Crop to Store *
            </span>
            <select
              value={cropName}
              onChange={(e) => setCropName(e.target.value)}
              className="min-h-[46px] rounded-md border border-light-outline bg-white px-3.5 text-[14px]"
            >
              {CROPS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-[14px] font-semibold text-light-on-surface">
              Quantity (Quintals) *
            </span>
            <input
              type="number"
              min="1"
              step="0.5"
              required
              value={quantityQuintals}
              onChange={(e) => setQuantityQuintals(e.target.value)}
              className="min-h-[46px] rounded-md border border-light-outline px-3.5 font-mono text-[15px]"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-[14px] font-semibold text-light-on-surface">
              Storage Duration (Months) *
            </span>
            <select
              value={durationMonths}
              onChange={(e) => setDurationMonths(e.target.value)}
              className="min-h-[46px] rounded-md border border-light-outline bg-white px-3.5 font-mono text-[14px]"
            >
              {[1, 2, 3, 4, 6, 9, 12].map((m) => (
                <option key={m} value={m}>
                  {m} {m === 1 ? 'Month' : 'Months'}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-[14px] font-semibold text-light-on-surface">
              Preferred Deposit Date *
            </span>
            <input
              type="date"
              required
              min="2027-01-01"
              value={depositDate}
              onChange={(e) => setDepositDate(e.target.value)}
              className="min-h-[46px] rounded-md border border-light-outline px-3.5 font-mono text-[14px]"
            />
          </label>

          <div className="md:col-span-2 bg-harvest-cream border border-harvest-yellow rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-[14px]">
            <div>
              <span className="text-[12px] text-on-harvest/80 block">
                Estimated Storage Cost ({months} mo)
              </span>
              <span className="font-mono text-[18px] font-semibold text-on-harvest tabular-nums">
                ₹{estStorageFee.toLocaleString('en-IN')}
              </span>
            </div>
            <div>
              <span className="text-[12px] text-on-harvest/80 block">
                Instant e-NWR Pledge Loan Eligibility (75% MSP Value)
              </span>
              <span className="font-mono text-[18px] font-semibold text-light-primary tabular-nums">
                ₹{estPledgeLoan.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={submitting || warehouses.length === 0}
              className="inline-flex items-center gap-2 min-h-[46px] px-6 py-2.5 rounded-md bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:bg-forest-emerald disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                warehouse
              </span>
              <span>
                {submitting
                  ? 'Issuing Digital e-NWR...'
                  : 'Book Warehouse Slot & Generate e-NWR'}
              </span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
};

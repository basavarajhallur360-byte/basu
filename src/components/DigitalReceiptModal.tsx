import React from 'react';
import { FarmerProfile, ProcurementApplication } from '../types';
import { TokenQrCode } from './TokenQrCode';

interface DigitalReceiptModalProps {
  application: ProcurementApplication;
  farmer?: FarmerProfile | null;
  onClose: () => void;
}

export const DigitalReceiptModal: React.FC<DigitalReceiptModalProps> = ({
  application,
  farmer,
  onClose,
}) => {
  const grossValue = Math.round(
    (application.net_weight_quintals ?? application.quantity_quintals) *
      application.msp_rate
  );
  const mandiFee = Math.round(application.mandi_fee ?? 0);
  const netPayable = Math.round(application.net_payable ?? application.estimated_payout);
  const paymentStatus = application.payment_status ?? 'Pending';
  const receiptNo =
    application.j_form_hash ?? `RCP-${application.application_id.replace('APP-', '')}`;

  const farmerName = farmer?.full_name ?? application.farmer_name ?? 'Registered Farmer';
  const farmerCode = farmer?.farmer_code ?? application.farmer_code ?? '—';
  const farmerMobile = farmer?.mobile ?? application.farmer_mobile ?? '—';
  const farmerLocation = farmer
    ? `${farmer.village}, ${farmer.district}, ${farmer.state}`
    : [
        application.farmer_village,
        application.farmer_district,
        application.farmer_state,
      ]
        .filter(Boolean)
        .join(', ') || '—';

  const handleDownloadHtml = () => {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>AgriProcure Receipt ${receiptNo}</title></head>
    <body style="font-family:Arial,sans-serif;padding:28px;max-width:680px;margin:auto;border:2px solid #00450D;border-radius:12px;color:#191D17;">
      <div style="border-bottom:2px solid #1B5E20;padding-bottom:12px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <h1 style="margin:0;color:#00450D;font-size:22px;">AgriProcure Digital Procurement Receipt</h1>
          <p style="margin:4px 0 0;font-size:12px;color:#41493E;">Farmers' Procurement Schedule and Status Information System</p>
        </div>
        <div style="text-align:right;font-family:monospace;font-size:12px;">
          <strong>${receiptNo}</strong><br>${new Date(application.updated_at).toLocaleString('en-IN')}
        </div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:16px;">
        <tr><td style="padding:6px 0;color:#41493E;">Application ID</td><td style="padding:6px 0;font-weight:700;font-family:monospace;">${application.application_id}</td></tr>
        <tr><td style="padding:6px 0;color:#41493E;">Token Number</td><td style="padding:6px 0;font-weight:700;font-family:monospace;">${application.token_number}</td></tr>
        <tr><td style="padding:6px 0;color:#41493E;">Farmer</td><td style="padding:6px 0;font-weight:700;">${farmerName} (${farmerCode}) · +91 ${farmerMobile}</td></tr>
        <tr><td style="padding:6px 0;color:#41493E;">Location</td><td style="padding:6px 0;">${farmerLocation}</td></tr>
        <tr><td style="padding:6px 0;color:#41493E;">Procurement Centre</td><td style="padding:6px 0;font-weight:700;">${application.centre_name ?? '—'}</td></tr>
        <tr><td style="padding:6px 0;color:#41493E;">Crop</td><td style="padding:6px 0;font-weight:700;">${application.crop_name}</td></tr>
        <tr><td style="padding:6px 0;color:#41493E;">Quantity / Net Weight</td><td style="padding:6px 0;font-family:monospace;">${application.net_weight_quintals ?? application.quantity_quintals} Quintals</td></tr>
        <tr><td style="padding:6px 0;color:#41493E;">Moisture & Grade</td><td style="padding:6px 0;">${application.moisture_reading ? `${application.moisture_reading}%` : 'Pending Inspection'} · ${application.quality_grade ?? 'Standard FAQ'}</td></tr>
        <tr><td style="padding:6px 0;color:#41493E;">MSP Rate</td><td style="padding:6px 0;font-family:monospace;">Rs. ${application.msp_rate.toLocaleString('en-IN')} / Qtl</td></tr>
        <tr><td style="padding:6px 0;color:#41493E;">Gross Value</td><td style="padding:6px 0;font-family:monospace;">Rs. ${grossValue.toLocaleString('en-IN')}</td></tr>
        <tr><td style="padding:6px 0;color:#41493E;">Mandi Fee / Deductions</td><td style="padding:6px 0;font-family:monospace;">Rs. ${mandiFee.toLocaleString('en-IN')}</td></tr>
        <tr style="border-top:2px solid #C0C9BB;"><td style="padding:10px 0;font-weight:700;color:#00450D;">Net Payable (DBT)</td><td style="padding:10px 0;font-weight:700;font-size:18px;color:#00450D;font-family:monospace;">Rs. ${netPayable.toLocaleString('en-IN')}</td></tr>
        <tr><td style="padding:6px 0;color:#41493E;">Payment Status</td><td style="padding:6px 0;font-weight:700;">${paymentStatus}${application.payment_ref ? ` (Ref: ${application.payment_ref})` : ''}</td></tr>
        <tr><td style="padding:6px 0;color:#41493E;">Procurement Status</td><td style="padding:6px 0;font-weight:700;">${application.status}</td></tr>
      </table>
      <p style="background:#F2F5EC;padding:10px;border-radius:6px;font-family:monospace;font-size:11px;word-break:break-all;">
        <strong>Verification Payload:</strong> ${application.offline_qr_payload ?? `${application.application_id}|${application.token_number}`}
      </p>
    </body></html>`;

    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AgriProcure-Receipt-${application.token_number}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Digital Procurement Receipt"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="bg-white border-2 border-light-primary rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl p-6 md:p-8 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
          <div>
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-light-primary block">
              Official Digital Procurement Receipt
            </span>
            <h2 className="font-headline text-[22px] font-bold text-light-on-surface">
              AgriProcure — {receiptNo}
            </h2>
            <p className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
              Generated: {new Date(application.updated_at).toLocaleString('en-IN')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="no-print w-9 h-9 rounded-md border border-light-outline-variant flex items-center justify-center hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-start justify-between gap-5 bg-emerald-50/60 border border-emerald-200 rounded-xl p-4">
          <div className="flex flex-col gap-1 text-[13px]">
            <span className="font-mono font-bold text-light-primary text-[15px]">
              {application.application_id} · {application.token_number}
            </span>
            <span className="font-semibold text-light-on-surface">
              {farmerName} ({farmerCode})
            </span>
            <span className="text-light-on-surface-variant">
              +91 {farmerMobile} · {farmerLocation}
            </span>
            <span className="text-light-on-surface font-medium mt-1">
              Centre: {application.centre_name ?? '—'}
            </span>
          </div>
          <TokenQrCode
            value={
              application.offline_qr_payload ??
              `${application.application_id}|${application.token_number}`
            }
            size={84}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[13px]">
          <div className="rounded-lg border border-light-outline-variant p-3">
            <span className="text-[11px] font-label font-semibold text-light-on-surface-variant block">
              Crop
            </span>
            <span className="font-semibold text-light-on-surface">
              {application.crop_name}
            </span>
          </div>
          <div className="rounded-lg border border-light-outline-variant p-3">
            <span className="text-[11px] font-label font-semibold text-light-on-surface-variant block">
              Net Weight
            </span>
            <span className="font-mono font-semibold tabular-nums">
              {application.net_weight_quintals ?? application.quantity_quintals} Qtls
            </span>
          </div>
          <div className="rounded-lg border border-light-outline-variant p-3">
            <span className="text-[11px] font-label font-semibold text-light-on-surface-variant block">
              MSP Rate
            </span>
            <span className="font-mono font-semibold tabular-nums">
              ₹{application.msp_rate.toLocaleString('en-IN')}/Qtl
            </span>
          </div>
          <div className="rounded-lg border border-light-outline-variant p-3">
            <span className="text-[11px] font-label font-semibold text-light-on-surface-variant block">
              Moisture / Grade
            </span>
            <span className="font-semibold">
              {application.moisture_reading
                ? `${application.moisture_reading}%`
                : 'Pending'}{' '}
              · {application.quality_grade ?? 'Standard FAQ'}
            </span>
          </div>
          <div className="rounded-lg border border-light-outline-variant p-3">
            <span className="text-[11px] font-label font-semibold text-light-on-surface-variant block">
              Vehicle No.
            </span>
            <span className="font-mono font-semibold">
              {application.vehicle_number}
            </span>
          </div>
          <div className="rounded-lg border border-light-outline-variant p-3">
            <span className="text-[11px] font-label font-semibold text-light-on-surface-variant block">
              Scheduled Date
            </span>
            <span className="font-mono font-semibold tabular-nums">
              {application.allocated_date ?? application.preferred_date}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-light-outline-variant divide-y divide-light-outline-variant text-[14px]">
          <div className="flex justify-between px-4 py-2.5">
            <span className="text-light-on-surface-variant">Gross MSP Value</span>
            <span className="font-mono font-semibold tabular-nums">
              ₹{grossValue.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="flex justify-between px-4 py-2.5">
            <span className="text-light-on-surface-variant">Mandi Fee / Deductions</span>
            <span className="font-mono tabular-nums">
              ₹{mandiFee.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="flex justify-between px-4 py-3 bg-emerald-50 font-bold text-light-primary text-[16px]">
            <span>Net Payable Amount (DBT)</span>
            <span className="font-mono tabular-nums">
              ₹{netPayable.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[13px]">
            <span className="text-light-on-surface-variant">Payment Status</span>
            <span
              className={`px-2.5 py-0.5 rounded border font-label font-semibold ${
                paymentStatus === 'Completed'
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                  : paymentStatus === 'Processing'
                  ? 'bg-amber-50 text-amber-900 border-amber-300'
                  : paymentStatus === 'Cancelled'
                  ? 'bg-light-error-container text-light-on-error-container border-light-error/30'
                  : 'bg-slate-100 text-slate-800 border-slate-300'
              }`}
            >
              {paymentStatus}
              {application.payment_ref ? ` · Ref: ${application.payment_ref}` : ''}
            </span>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-md border border-light-primary text-light-primary font-label text-[13px] font-semibold hover:bg-emerald-50"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              print
            </span>
            Print Receipt
          </button>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[13px] font-semibold hover:bg-forest-emerald"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              download
            </span>
            Download Receipt
          </button>
        </div>
      </div>
    </div>
  );
};

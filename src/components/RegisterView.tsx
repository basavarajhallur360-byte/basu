import React, { useState } from 'react';
import { usePortal } from '../context/PortalContext';
import {
  getDistrictsForState,
  getTalukasForDistrict,
} from '../data/indiaLocations';
import {
  CROPS,
  INDIAN_STATES_ONLY,
  UNION_TERRITORIES,
} from '../data/procurementData';
import { CropType, FarmerProfile, IndianState } from '../types';

export const RegisterView: React.FC = () => {
  const { setFarmerSession, navigate } = usePortal();

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [village, setVillage] = useState('');
  const [taluka, setTaluka] = useState('');
  const [customTaluka, setCustomTaluka] = useState('');
  const [district, setDistrict] = useState('');
  const [customDistrict, setCustomDistrict] = useState('');
  const [state, setState] = useState<IndianState | ''>('');
  const [govtIdMasked, setGovtIdMasked] = useState('');
  const [landAreaAcres, setLandAreaAcres] = useState('');
  const [mainCrop, setMainCrop] = useState<CropType>('Wheat (Sharbati)');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const districtOptions = state ? getDistrictsForState(state) : [];
  const effectiveDistrict = district === '__other__' ? customDistrict.trim() : district;
  const talukaOptions = effectiveDistrict ? getTalukasForDistrict(effectiveDistrict) : [];
  const effectiveTaluka = taluka === '__other__' ? customTaluka.trim() : taluka;

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdFarmer, setCreatedFarmer] = useState<FarmerProfile | null>(null);

  const handleMobileChange = (value: string) => {
    setMobile(value.replace(/\D/g, '').slice(0, 10));
  };

  const handleGovtIdBlur = () => {
    const trimmed = govtIdMasked.trim();
    if (!trimmed) return;
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length >= 4 && !trimmed.startsWith('XXXX')) {
      setGovtIdMasked(`XXXX-XXXX-${digits.slice(-4)}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mobile.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!state) {
      setError('Please select your State or Union Territory.');
      return;
    }
    if (!effectiveDistrict) {
      setError('Please select or enter your District.');
      return;
    }
    if (!effectiveTaluka) {
      setError('Please select or enter your Taluka / Tehsil.');
      return;
    }
    const parsedArea = parseFloat(landAreaAcres);
    if (!Number.isFinite(parsedArea) || parsedArea <= 0) {
      setError('Please enter a valid land area in acres.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/farmers/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          mobile,
          village,
          taluka: effectiveTaluka,
          district: effectiveDistrict,
          state,
          govtIdMasked,
          landAreaAcres: parsedArea,
          mainCrop,
          password,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        farmer?: FarmerProfile;
        error?: string;
      };
      if (!res.ok || !data.token || !data.farmer) {
        setError(data.error ?? 'Registration could not be completed.');
        return;
      }

      setFarmerSession(data.token, data.farmer);
      setCreatedFarmer(data.farmer);
    } catch {
      setError('Network error while connecting to the server.');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdFarmer) {
    return (
      <div className="max-w-3xl mx-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-6">
        <div className="flex items-start gap-4 border-b border-light-outline-variant pb-6">
          <div className="w-12 h-12 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
              verified_user
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-[24px] md:text-[32px] font-bold text-light-on-surface">
              Farmer Account Verified
            </h1>
            <p className="font-body text-[16px] text-light-on-surface-variant">
              Your profile has been saved securely in the procurement database.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-light-surface-container-low border border-light-outline-variant rounded-lg p-5">
          <div>
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Farmer ID
            </span>
            <span className="font-mono text-[16px] font-semibold text-light-primary tabular-nums">
              {createdFarmer.farmer_code}
            </span>
          </div>
          <div>
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Registered Mobile
            </span>
            <span className="font-mono text-[16px] font-semibold text-light-on-surface tabular-nums">
              +91 {createdFarmer.mobile}
            </span>
          </div>
          <div>
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Farmer &amp; Village
            </span>
            <span className="font-body text-[15px] font-medium text-light-on-surface">
              {createdFarmer.full_name} · {createdFarmer.village}
              {createdFarmer.taluka ? `, ${createdFarmer.taluka} Tq` : ''}, {createdFarmer.district}, {createdFarmer.state}
            </span>
          </div>
          <div>
            <span className="font-label text-[12px] font-semibold text-light-on-surface-variant block">
              Land Area &amp; Main Crop
            </span>
            <span className="font-body text-[15px] font-medium text-light-on-surface tabular-nums">
              {createdFarmer.land_area_acres} Acres · {createdFarmer.main_crop}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="min-h-[48px] px-5 py-2.5 rounded-md border border-light-outline text-light-on-surface font-label text-[15px] font-semibold hover:bg-light-surface-container transition-colors whitespace-nowrap"
          >
            Go to Farmer Dashboard
          </button>
          <button
            type="button"
            onClick={() => navigate('apply')}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-md bg-light-primary text-light-on-primary font-label text-[15px] font-semibold hover:bg-forest-emerald transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              event_available
            </span>
            <span>Apply for Procurement Slot</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 md:p-8 shadow-sm flex flex-col gap-6">
      <header className="flex flex-col gap-1 border-b border-light-outline-variant pb-4">
        <h1 className="font-headline text-[24px] md:text-[32px] leading-[32px] md:leading-[40px] tracking-[-0.25px] font-bold text-light-on-surface">
          Farmer Registration
        </h1>
        <p className="font-body text-[16px] leading-[24px] text-light-on-surface-variant">
          Create your verified farmer account to book procurement slots and receive digital mandi tokens.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-md border border-light-error bg-light-error-container px-4 py-3 text-light-on-error-container"
        >
          <span className="material-symbols-outlined text-[20px] shrink-0 mt-0.5" aria-hidden="true">
            error
          </span>
          <span className="font-body text-[14px] leading-[20px] font-medium">
            {error}
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="font-label text-[15px] font-semibold text-light-on-surface">
            Farmer Full Name *
          </span>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g., Rameshwar Singh"
            className="min-h-[48px] w-full rounded-md border border-light-outline bg-light-surface-container-lowest px-4 py-2.5 font-body text-[16px] text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="font-label text-[15px] font-semibold text-light-on-surface">
            Mobile Number *
          </span>
          <div className="relative flex items-center">
            <span
              className="material-symbols-outlined absolute left-3.5 text-light-on-surface-variant text-[20px] pointer-events-none"
              aria-hidden="true"
            >
              call
            </span>
            <input
              type="tel"
              required
              value={mobile}
              onChange={(e) => handleMobileChange(e.target.value)}
              placeholder="10-digit mobile number"
              inputMode="numeric"
              pattern="[0-9]{10}"
              className="min-h-[48px] w-full rounded-md border border-light-outline bg-light-surface-container-lowest pl-11 pr-4 py-2.5 font-body text-[16px] text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none tabular-nums"
            />
          </div>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="font-label text-[15px] font-semibold text-light-on-surface">
            State / Union Territory (All 28 States + 8 UTs) *
          </span>
          <select
            required
            value={state}
            onChange={(e) => {
              setState(e.target.value as IndianState);
              setDistrict('');
              setCustomDistrict('');
              setTaluka('');
              setCustomTaluka('');
            }}
            className="min-h-[48px] w-full rounded-md border border-light-outline bg-light-surface-container-lowest px-4 py-2.5 font-body text-[16px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          >
            <option value="" disabled>
              Select State / Union Territory
            </option>
            <optgroup label="States (28)">
              {INDIAN_STATES_ONLY.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </optgroup>
            <optgroup label="Union Territories (8)">
              {UNION_TERRITORIES.map((ut) => (
                <option key={ut} value={ut}>
                  {ut}
                </option>
              ))}
            </optgroup>
          </select>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="font-label text-[15px] font-semibold text-light-on-surface">
            District {state ? `(${districtOptions.length} listed)` : ''} *
          </span>
          <select
            required
            disabled={!state}
            value={district}
            onChange={(e) => {
              setDistrict(e.target.value);
              setCustomDistrict('');
              setTaluka('');
              setCustomTaluka('');
            }}
            className="min-h-[48px] w-full rounded-md border border-light-outline bg-light-surface-container-lowest px-4 py-2.5 font-body text-[16px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none disabled:bg-light-surface-container disabled:text-light-on-surface-variant"
          >
            <option value="" disabled>
              {state ? 'Select District' : 'Select State first'}
            </option>
            {districtOptions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
            <option value="__other__">Other District (Enter manually)</option>
          </select>
          {district === '__other__' && (
            <input
              type="text"
              required
              value={customDistrict}
              onChange={(e) => setCustomDistrict(e.target.value)}
              placeholder="Enter your District name"
              className="mt-1 min-h-[44px] w-full rounded-md border border-light-outline bg-white px-3.5 py-2 font-body text-[15px]"
            />
          )}
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="font-label text-[15px] font-semibold text-light-on-surface">
            Taluka / Tehsil / Block *
          </span>
          <select
            required
            disabled={!effectiveDistrict}
            value={taluka}
            onChange={(e) => {
              setTaluka(e.target.value);
              setCustomTaluka('');
            }}
            className="min-h-[48px] w-full rounded-md border border-light-outline bg-light-surface-container-lowest px-4 py-2.5 font-body text-[16px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none disabled:bg-light-surface-container disabled:text-light-on-surface-variant"
          >
            <option value="" disabled>
              {effectiveDistrict ? 'Select Taluka / Tehsil' : 'Select District first'}
            </option>
            {talukaOptions.map((tq) => (
              <option key={tq} value={tq}>
                {tq}
              </option>
            ))}
            <option value="__other__">Other Taluka (Enter manually)</option>
          </select>
          {taluka === '__other__' && (
            <input
              type="text"
              required
              value={customTaluka}
              onChange={(e) => setCustomTaluka(e.target.value)}
              placeholder="Enter your Taluka / Tehsil name"
              className="mt-1 min-h-[44px] w-full rounded-md border border-light-outline bg-white px-3.5 py-2 font-body text-[15px]"
            />
          )}
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="font-label text-[15px] font-semibold text-light-on-surface">
            Village / Town *
          </span>
          <input
            type="text"
            required
            value={village}
            onChange={(e) => setVillage(e.target.value)}
            placeholder="e.g., Nilokheri / Kundgol"
            className="min-h-[48px] w-full rounded-md border border-light-outline bg-light-surface-container-lowest px-4 py-2.5 font-body text-[16px] text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="font-label text-[15px] font-semibold text-light-on-surface">
            Optional Government ID (Masked)
          </span>
          <input
            type="text"
            value={govtIdMasked}
            onChange={(e) => setGovtIdMasked(e.target.value)}
            onBlur={handleGovtIdBlur}
            placeholder="e.g., XXXX-XXXX-4821"
            className="min-h-[48px] w-full rounded-md border border-light-outline bg-light-surface-container-lowest px-4 py-2.5 font-body text-[16px] text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="font-label text-[15px] font-semibold text-light-on-surface">
            Land Area (Acres) *
          </span>
          <input
            type="number"
            step="0.1"
            min="0.1"
            required
            value={landAreaAcres}
            onChange={(e) => setLandAreaAcres(e.target.value)}
            placeholder="e.g., 6.5"
            className="min-h-[48px] w-full rounded-md border border-light-outline bg-light-surface-container-lowest px-4 py-2.5 font-body text-[16px] text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none tabular-nums"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="font-label text-[15px] font-semibold text-light-on-surface">
            Main Crop *
          </span>
          <select
            required
            value={mainCrop}
            onChange={(e) => setMainCrop(e.target.value as CropType)}
            className="min-h-[48px] w-full rounded-md border border-light-outline bg-light-surface-container-lowest px-4 py-2.5 font-body text-[16px] text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
          >
            {CROPS.map((crop) => (
              <option key={crop} value={crop}>
                {crop}
              </option>
            ))}
          </select>
        </label>

        <label className="md:col-span-2 flex flex-col gap-1.5">
          <span className="font-label text-[15px] font-semibold text-light-on-surface">
            Create Password *
          </span>
          <div className="relative flex items-center">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="min-h-[48px] w-full rounded-md border border-light-outline bg-light-surface-container-lowest px-4 pr-12 py-2.5 font-body text-[16px] text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 text-light-on-surface-variant hover:text-light-on-surface p-1 rounded"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {showPassword ? 'visibility_off' : 'visibility'}
              </span>
            </button>
          </div>
        </label>

        <div className="md:col-span-2 pt-2 flex flex-wrap items-center justify-between gap-4">
          <p className="font-body text-[14px] text-light-on-surface-variant">
            Already registered?{' '}
            <button
              type="button"
              onClick={() => navigate('login')}
              className="font-label font-semibold text-light-primary underline hover:text-forest-emerald"
            >
              Login here
            </button>
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-md bg-light-primary text-light-on-primary font-label text-[15px] font-semibold hover:bg-forest-emerald transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              how_to_reg
            </span>
            <span>{submitting ? 'Registering...' : 'Complete Registration'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

import React, { useState } from 'react';
import { CROPS } from '../data/procurementData';
import { GrainGradeAssessment } from '../types';

interface GrainGraderPanelProps {
  defaultCrop?: string;
}

export const GrainGraderPanel: React.FC<GrainGraderPanelProps> = ({
  defaultCrop = CROPS[0],
}) => {
  const [cropName, setCropName] = useState(defaultCrop);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imagePayload, setImagePayload] = useState<{
    base64: string;
    mimeType: string;
  } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GrainGradeAssessment | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setResult(null);

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPEG, PNG, or WebP grain image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const base64 = dataUrl.split(',')[1] ?? '';
      setPreviewUrl(dataUrl);
      setImagePayload({ base64, mimeType: file.type });
    };
    reader.readAsDataURL(file);
  };

  const handleUseSamplePhoto = async () => {
    setError(null);
    setResult(null);
    try {
      const resp = await fetch(
        '/src/assets/images/mandi_grain_inspection_1796305770031.jpg'
      );
      const blob = await resp.blob();
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result ?? '');
        const base64 = dataUrl.split(',')[1] ?? '';
        setPreviewUrl(dataUrl);
        setImagePayload({ base64, mimeType: 'image/jpeg' });
      };
      reader.readAsDataURL(blob);
    } catch {
      setError('Could not load sample grain inspection photo.');
    }
  };

  const handleAnalyze = async () => {
    if (!imagePayload) {
      setError('Upload a grain sample photo first.');
      return;
    }
    setAnalyzing(true);
    setError(null);
    try {
      const res = await fetch('/api/grain-grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: imagePayload.base64,
          mimeType: imagePayload.mimeType,
          cropName,
        }),
      });
      const data = (await res.json()) as {
        assessment?: GrainGradeAssessment;
        error?: string;
      };
      if (!res.ok || !data.assessment) {
        setError(data.error ?? 'Grain pre-grading failed.');
        return;
      }
      setResult(data.assessment);
    } catch {
      setError('Network error during grain photo analysis.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-light-outline-variant pb-3">
        <div>
          <h2 className="font-headline text-[19px] font-bold text-light-on-surface">
            AI Photo-Based Grain Pre-Grading (FAQ Check)
          </h2>
          <p className="font-body text-[14px] text-light-on-surface-variant mt-0.5">
            Upload a clear photo of your grain sample on a plain surface before traveling to estimate broken grain % and FAQ readiness.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleUseSamplePhoto()}
          className="px-3.5 py-2 rounded-md border border-light-outline bg-light-surface-container-low text-light-primary font-label text-[13px] font-semibold hover:bg-light-surface-container whitespace-nowrap shrink-0"
        >
          Use Sample Grain Photo
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <label className="md:col-span-4 flex flex-col gap-1">
          <span className="font-label text-[13px] font-semibold text-light-on-surface">
            Crop Sample Type
          </span>
          <select
            value={cropName}
            onChange={(e) => setCropName(e.target.value)}
            className="min-h-[44px] rounded-md border border-light-outline bg-white px-3 text-[14px]"
          >
            {CROPS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>

        <label className="md:col-span-5 flex flex-col gap-1">
          <span className="font-label text-[13px] font-semibold text-light-on-surface">
            Upload Grain Photo (JPEG / PNG / WebP)
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="min-h-[44px] rounded-md border border-light-outline bg-white px-3 py-2 text-[13px]"
          />
        </label>

        <div className="md:col-span-3 md:pt-5">
          <button
            type="button"
            disabled={analyzing || !imagePayload}
            onClick={() => void handleAnalyze()}
            className="w-full min-h-[44px] px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-[14px] font-semibold hover:bg-forest-emerald disabled:opacity-50 whitespace-nowrap"
          >
            {analyzing ? 'Grading...' : 'Check Grain Quality'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-light-error bg-light-error-container px-4 py-3 text-light-on-error-container text-[14px]"
        >
          {error}
        </div>
      )}

      {(previewUrl || result) && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2 border-t border-light-outline-variant items-start">
          {previewUrl && (
            <div className="md:col-span-4">
              <img
                src={previewUrl}
                alt="Uploaded grain sample for FAQ pre-grading"
                className="w-full h-[170px] object-cover rounded-lg border border-light-outline-variant"
              />
            </div>
          )}

          {result && (
            <div className="md:col-span-8 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border font-label text-[13px] font-semibold ${
                    result.meetsFaqNorms
                      ? 'bg-light-secondary-container text-light-on-secondary-container border-light-secondary/40'
                      : 'bg-harvest-cream text-on-harvest border-harvest-yellow'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {result.meetsFaqNorms ? 'verified' : 'warning'}
                  </span>
                  <span>
                    {result.estimatedGrade} ·{' '}
                    {result.meetsFaqNorms ? 'Meets FAQ Norms' : 'Needs Cleaning / Drying'}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 bg-light-surface-container-low border border-light-outline-variant rounded-lg p-3 text-center">
                <div>
                  <span className="text-[11px] font-semibold text-light-on-surface-variant block">
                    Broken Grain
                  </span>
                  <span className="font-mono text-[16px] font-semibold tabular-nums">
                    {result.brokenGrainPercent.toFixed(1)}%
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-light-on-surface-variant block">
                    Discoloration
                  </span>
                  <span className="font-mono text-[16px] font-semibold tabular-nums">
                    {result.discolorationPercent.toFixed(1)}%
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-light-on-surface-variant block">
                    Foreign Matter
                  </span>
                  <span className="font-mono text-[16px] font-semibold tabular-nums">
                    {result.foreignMatterPercent.toFixed(1)}%
                  </span>
                </div>
              </div>

              <p className="font-body text-[14px] text-light-on-surface">
                {result.summary}
              </p>

              {result.recommendations.length > 0 && (
                <ul className="list-disc pl-5 text-[13px] text-light-on-surface-variant space-y-0.5">
                  {result.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

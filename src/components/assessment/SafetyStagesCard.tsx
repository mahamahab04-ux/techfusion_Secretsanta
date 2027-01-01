import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Gauge,
  PhoneCall,
  ShieldCheck,
} from 'lucide-react';
import type { PerImageSafetyResult, SafetyStageLevel, StoredPhoto } from '../../types';
import { cn, formatINR } from '../../utils/format';

interface SafetyStagesCardProps {
  photos: StoredPhoto[];
  activePhotoId?: string | null;
  onSelectPhoto?: (photoId: string) => void;
  overrideStage?: {
    stage: SafetyStageLevel;
    colorTone: 'red' | 'yellow' | 'green';
    score: number;
    headline: string;
    maxSpeedKmh: number;
    towingRecommended: boolean;
  } | null;
}

export const SafetyStagesCard: React.FC<SafetyStagesCardProps> = ({
  photos,
  activePhotoId,
  onSelectPhoto,
  overrideStage,
}) => {
  const stagedPhotos = photos.filter((p) => p.safetyStage);
  if (!stagedPhotos.length && !overrideStage) return null;

  const selectedPhoto =
    stagedPhotos.find((p) => p.id === activePhotoId) ||
    [...stagedPhotos].sort(
      (a, b) => (b.safetyStage?.stage ?? 1) - (a.safetyStage?.stage ?? 1)
    )[0];

  const imgResult: PerImageSafetyResult | undefined = selectedPhoto?.safetyStage;
  const activeLevel: SafetyStageLevel = overrideStage?.stage ?? imgResult?.stage ?? 1;
  const tone: 'red' | 'yellow' | 'green' =
    overrideStage?.colorTone ?? imgResult?.colorTone ?? (activeLevel >= 3 ? 'red' : activeLevel === 2 ? 'yellow' : 'green');
  const activeScore = overrideStage?.score ?? imgResult?.score ?? 90;
  const activeSpeed = overrideStage?.maxSpeedKmh ?? imgResult?.maxSpeedKmh ?? 75;
  const towingRequired = overrideStage?.towingRecommended ?? imgResult?.towingRequired ?? false;
  const activeHeadline = overrideStage?.headline ?? imgResult?.verdictText ?? '';
  const quality = selectedPhoto?.qualitySignal;

  const bannerCls =
    tone === 'red'
      ? 'border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-500/15 dark:text-rose-100'
      : tone === 'yellow'
      ? 'border-amber-400 bg-amber-50 text-amber-950 dark:bg-amber-500/15 dark:text-amber-100'
      : 'border-emerald-500 bg-emerald-50 text-emerald-950 dark:bg-emerald-500/15 dark:text-emerald-100';

  const pillCls =
    tone === 'red'
      ? 'bg-rose-600 text-white'
      : tone === 'yellow'
      ? 'bg-amber-500 text-white'
      : 'bg-emerald-600 text-white';

  const VerdictIcon = tone === 'red' ? AlertOctagon : tone === 'yellow' ? AlertTriangle : ShieldCheck;

  return (
    <div className={cn('overflow-hidden rounded-2xl border-2 p-4 shadow-sm sm:p-5', bannerCls)}>
      {/* Prominent RED / YELLOW / GREEN Safety Verdict Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-sm', pillCls)}>
            <VerdictIcon className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn('rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide', pillCls)}>
                {tone === 'red'
                  ? 'RED · HIGHLY RISKY'
                  : tone === 'yellow'
                  ? 'YELLOW · MODERATE'
                  : 'GREEN · OKAY TO DRIVE'}
              </span>
              <span className="font-mono text-xs font-bold">
                Score {activeScore}/100 · {activeSpeed === 0 ? 'DO NOT DRIVE' : `Max ${activeSpeed} km/h`}
              </span>
            </div>
            <h3 className="mt-1 font-display text-lg font-bold leading-snug">{activeHeadline}</h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-current/25 bg-white/80 px-3 py-1 font-mono text-xs font-bold text-onyx-900">
            <Gauge className="h-3.5 w-3.5" />
            Stage {activeLevel}/4
          </span>
          {towingRequired && (
            <a
              href="tel:1073"
              className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white shadow hover:bg-rose-700"
            >
              <PhoneCall className="h-3.5 w-3.5" /> Call Tow 1073
            </a>
          )}
        </div>
      </div>

      {/* 3-Color Traffic-Light Safety Scale */}
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {[
          {
            toneKey: 'green' as const,
            title: 'GREEN · Okay to Drive',
            sub: 'Minor cosmetic damage (≤ 75 km/h)',
            activeCls: 'border-emerald-600 bg-emerald-600 text-white shadow',
          },
          {
            toneKey: 'yellow' as const,
            title: 'YELLOW · Moderate',
            sub: 'Drive with caution (≤ 40 km/h, daylight)',
            activeCls: 'border-amber-500 bg-amber-500 text-white shadow',
          },
          {
            toneKey: 'red' as const,
            title: 'RED · Highly Risky',
            sub: 'Do NOT drive · Tow required immediately',
            activeCls: 'border-rose-600 bg-rose-600 text-white shadow',
          },
        ].map((band) => {
          const isCurrent = tone === band.toneKey;
          return (
            <div
              key={band.toneKey}
              className={cn(
                'rounded-xl border px-3 py-2.5 transition',
                isCurrent ? band.activeCls : 'border-current/15 bg-white/60 text-onyx-900/60'
              )}
            >
              <p className="text-xs font-extrabold">{band.title}</p>
              <p className={cn('text-[10px]', isCurrent ? 'text-white/90' : 'text-[#6B6152]')}>{band.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Deterministic Per-Image Breakdown + Signal Telemetry */}
      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="rounded-xl border border-black/10 bg-white/85 p-3.5 text-xs text-onyx-900 lg:col-span-7">
          {imgResult && (
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-gold-100 px-2.5 py-1 font-mono text-xs font-extrabold text-gold-800">
                Deterministic Photo Estimate: {formatINR(imgResult.exactEstCostInr)}
              </span>
              <span className="text-[11px] font-medium text-[#6B6152]">
                ({imgResult.hotspots.length} damaged spot(s) marked on image)
              </span>
            </div>
          )}
          <ul className="space-y-1 text-[11px] text-[#4A4135]">
            {(imgResult?.drivers || ['Combined exterior, interior, engine bay & underbody safety checks applied.']).map((d) => (
              <li key={d} className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-600" />
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>

        {quality && (
          <div className="rounded-xl border border-black/10 bg-white/85 p-3.5 text-onyx-900 lg:col-span-5">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-gold-700">
              Live Image Signal Metrics
            </p>
            <div className="space-y-1.5 text-[11px]">
              {[
                { label: 'Edge / Crack Density', val: quality.edgeDensity },
                { label: 'Dark Deformation Depth', val: quality.darkFractureRatio },
                { label: 'Rust / Oxidation Cue', val: quality.redRustRatio },
                { label: 'Visual Texture Entropy', val: quality.entropyScore },
              ].map((m) => (
                <div key={m.label}>
                  <div className="mb-0.5 flex justify-between font-medium">
                    <span>{m.label}</span>
                    <span className="font-mono font-bold">{m.val}/100</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        tone === 'red' ? 'bg-rose-600' : tone === 'yellow' ? 'bg-amber-500' : 'bg-emerald-600'
                      )}
                      style={{ width: `${Math.min(100, m.val)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Multi-Photo Selector */}
      {stagedPhotos.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {stagedPhotos.map((p, idx) => {
            const st = p.safetyStage!;
            const isSel = selectedPhoto?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPhoto?.(p.id)}
                className={cn(
                  'flex shrink-0 items-center gap-2 rounded-xl border bg-white px-2.5 py-1.5 text-left text-[11px] text-onyx-900 transition',
                  isSel ? 'border-onyx-900 ring-2 ring-onyx-900/20' : 'border-black/10'
                )}
              >
                <img src={p.previewDataUrl || p.url} alt={`Photo ${idx + 1}`} className="h-7 w-9 rounded object-cover" />
                <div>
                  <p className="font-bold">#{idx + 1} · {(p.inspectionZone || 'exterior').replace('_', ' ')}</p>
                  <p
                    className={cn(
                      'font-mono text-[10px] font-bold uppercase',
                      st.colorTone === 'red' ? 'text-rose-600' : st.colorTone === 'yellow' ? 'text-amber-600' : 'text-emerald-600'
                    )}
                  >
                    {st.shortLabel} · {formatINR(st.exactEstCostInr)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

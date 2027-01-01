import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FilePlus2,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../context/AppContext';
import { downloadClaimPdf } from '../services/pdfReport';
import type { ClaimStatus } from '../types';
import { cn, formatDateShort, formatDateTime, formatINR } from '../utils/format';
import { PlateBadge } from '../components/common/PlateBadge';

const PIPELINE_STEPS: Array<{ key: ClaimStatus; label: string }> = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'pending_review', label: 'Adjuster Review' },
  { key: 'approved', label: 'Approved' },
  { key: 'parts_ordered', label: 'Parts Ordered' },
  { key: 'in_repair', label: 'In Repair' },
  { key: 'ready_for_pickup', label: 'Ready' },
];

function pipelineIndex(status: ClaimStatus): number {
  if (status === 'flagged' || status === 'rescan_requested') return 1;
  if (status === 'rejected') return -1;
  const idx = PIPELINE_STEPS.findIndex((s) => s.key === status);
  return idx >= 0 ? idx : 0;
}

export const ClaimsPage: React.FC = () => {
  const { vehicles, claims, profile, setActiveClaimForFlow } = useApp();
  const navigate = useNavigate();

  const chartData = claims.slice(0, 6).map((c) => ({
    id: c.id.slice(-5),
    gross: Math.round(c.costBreakdown.grossTotalInr),
    covered: Math.round(c.costBreakdown.insuranceCoversInr),
  }));

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-onyx-900 dark:text-white">Valid Insurance & Live Claims</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track live claim stages, active Indian motor policies, NCB bonuses & download official PDF reports.
          </p>
        </div>
        <button
          onClick={() => navigate('/dashboard')}
          className="cobalt-gradient flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-gold-600/20"
        >
          <FilePlus2 className="h-4 w-4" />
          Start New AI Scan
        </button>
      </div>

      {/* Active Policy Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {vehicles.map((v) => {
          const daysLeft = Math.ceil((new Date(v.policy.validTo).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
          return (
            <div key={v.id} className="panel-card rounded-2xl p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    {daysLeft > 0 ? 'Active Policy' : 'Renewal Due'}
                  </span>
                  <h3 className="mt-2 text-base font-extrabold text-onyx-900 dark:text-white">
                    {v.year} {v.make} {v.model}
                  </h3>
                  <p className="text-xs text-slate-500">{v.policy.insurer}</p>
                </div>
                <PlateBadge plate={v.plateNumber} vehicleType={v.vehicleType} />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#EAE1CC] bg-[#FCF9F2] p-3 text-xs dark:border-white/5 dark:bg-obsidian-950/60">
                <div><span className="text-slate-500">Plan</span><p className="font-bold text-onyx-900 dark:text-white">{v.policy.policyType}</p></div>
                <div><span className="text-slate-500">IDV</span><p className="font-mono font-bold text-onyx-900 dark:text-white">{formatINR(v.policy.idv)}</p></div>
                <div><span className="text-slate-500">NCB Bonus</span><p className="font-bold text-emerald-600">{v.policy.ncbPercent}%</p></div>
                <div><span className="text-slate-500">Valid Till</span><p className={cn('font-semibold', daysLeft < 30 ? 'text-amber-600' : 'text-slate-700 dark:text-slate-200')}>{formatDateShort(v.policy.validTo)}</p></div>
              </div>
              <p className="mt-3 font-mono text-[11px] text-slate-500">Policy #: {v.policy.policyNumber}</p>
            </div>
          );
        })}
      </div>

      {/* Claims Analytics Bar Chart */}
      {chartData.length > 0 && (
        <div className="panel-card rounded-2xl p-5">
          <h3 className="mb-3 text-sm font-extrabold text-onyx-900 dark:text-white">Claim Estimate vs. Insurance Payout (₹)</h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="id" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Bar dataKey="gross" name="Total Estimate" fill="#B5A68C" radius={[6, 6, 0, 0]} />
                <Bar dataKey="covered" name="Insurer Covers" fill="#B88A3B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Real-Time Claim Tracker */}
      <div className="space-y-4">
        <h2 className="text-lg font-extrabold text-onyx-900 dark:text-white">Claim Status Pipeline ({claims.length})</h2>
        {claims.map((claim) => {
          const idx = pipelineIndex(claim.status);
          return (
            <div key={claim.id} className="panel-card rounded-2xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-onyx-900 dark:text-white">{claim.id}</span>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase',
                        claim.status === 'approved' || claim.status === 'ready_for_pickup'
                          ? 'bg-emerald-100 text-emerald-700'
                          : claim.status === 'flagged' || claim.status === 'rejected'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-gold-100 text-gold-700'
                      )}
                    >
                      {claim.status.replace(/_/g, ' ')}
                    </span>
                    <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-white/10 dark:text-slate-300">
                      {claim.authenticity.verdict === 'verified' ? (
                        <ShieldCheck className="h-3 w-3 text-emerald-600" />
                      ) : claim.authenticity.verdict === 'flagged_spam' ? (
                        <ShieldAlert className="h-3 w-3 text-rose-600" />
                      ) : (
                        <AlertTriangle className="h-3 w-3 text-amber-600" />
                      )}
                      Trust {claim.authenticity.overallScore}%
                    </span>
                    {claim.safetyAssessment && (
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase text-white',
                          claim.safetyAssessment.colorTone === 'red'
                            ? 'bg-rose-600'
                            : claim.safetyAssessment.colorTone === 'yellow'
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                        )}
                      >
                        {claim.safetyAssessment.colorTone === 'red'
                          ? 'High Risk'
                          : claim.safetyAssessment.colorTone === 'yellow'
                          ? 'Moderate'
                          : 'Okay'}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm font-bold text-slate-800 dark:text-slate-200">
                    {claim.vehicleSummary.year} {claim.vehicleSummary.make} {claim.vehicleSummary.model} · {claim.vehicleSummary.plateNumber}
                  </p>
                  <p className="text-xs text-slate-500">
                    Filed {formatDateTime(claim.createdAt)} · {claim.damageItems.length} item(s) · Ext {formatINR(claim.costBreakdown.exteriorTotalInr)} / Int {formatINR(claim.costBreakdown.interiorTotalInr)} / Eng {formatINR(claim.costBreakdown.engineBayTotalInr)}
                  </p>
                </div>

                <div className="text-right">
                  <p className="font-mono font-display text-xl font-bold text-onyx-900 dark:text-white">
                    {formatINR(claim.costBreakdown.grossTotalInr)}
                  </p>
                  <p className="text-[11px] font-bold text-emerald-600">
                    Covers {formatINR(claim.costBreakdown.insuranceCoversInr)}
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
                {PIPELINE_STEPS.map((st, sIdx) => {
                  const done = idx >= sIdx && idx >= 0;
                  return (
                    <div
                      key={st.key}
                      className={cn(
                        'rounded-xl border px-2.5 py-2 text-center text-[10px] font-bold',
                        done
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : claim.status === 'rejected'
                          ? 'border-rose-200 bg-rose-50 text-rose-600'
                          : 'border-[#EAE1CC] bg-[#FCF9F2] text-slate-400 dark:border-white/5 dark:bg-white/[0.02]'
                      )}
                    >
                      {done ? <CheckCircle2 className="mx-auto mb-1 h-3.5 w-3.5" /> : <Clock className="mx-auto mb-1 h-3.5 w-3.5 opacity-60" />}
                      {st.label}
                    </div>
                  );
                })}
              </div>

              {claim.adjusterNotes && (
                <div className="mt-3 rounded-xl border border-[#E6D9BD] bg-gold-100 px-3.5 py-2 text-xs text-onyx-900">
                  <strong>Adjuster Note:</strong> {claim.adjusterNotes}
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() => downloadClaimPdf(claim, profile)}
                  className="flex items-center gap-1.5 rounded-xl border border-[#DDD0B5] bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-[#FCF9F2] dark:border-white/10 dark:bg-white/5 dark:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PDF Report
                </button>
                <button
                  onClick={() => {
                    const txt = `*AutoScan AI Claim*\nRef: ${claim.id}\nVehicle: ${claim.vehicleSummary.year} ${claim.vehicleSummary.make} ${claim.vehicleSummary.model} (${claim.vehicleSummary.plateNumber})\nSafety: ${(claim.safetyAssessment?.colorTone || 'pending').toUpperCase()}\nTrust: ${claim.authenticity.overallScore}%\nEst: ${formatINR(claim.costBreakdown.grossTotalInr)} | Payout: ${formatINR(claim.costBreakdown.insuranceCoversInr)}`;
                    window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noreferrer');
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  WhatsApp
                </button>
                <button
                  onClick={() => {
                    setActiveClaimForFlow(claim);
                    navigate('/parts');
                  }}
                  className="flex items-center gap-1.5 rounded-xl bg-gold-100 px-3.5 py-2 text-xs font-bold text-gold-700 hover:bg-gold-100"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Order Claim Parts
                </button>
              </div>
            </div>
          );
        })}

        {claims.length === 0 && (
          <div className="panel-card rounded-2xl p-10 text-center">
            <ShieldCheck className="mx-auto mb-3 h-10 w-10 text-slate-400" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No claims filed yet</p>
            <p className="mt-1 text-xs text-slate-500">Your clean record protects your No-Claim Bonus (NCB)!</p>
          </div>
        )}
      </div>
    </div>
  );
};

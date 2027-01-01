import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, Lock, RefreshCcw, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { subscribeAllClaimsForAdjuster, updateClaimByAdjuster } from '../services/db';
import { downloadClaimPdf } from '../services/pdfReport';
import type { ClaimRecord, ClaimStatus } from '../types';
import { cn, formatDateTime, formatINR } from '../utils/format';

export const AdjusterPage: React.FC = () => {
  const { authUser, isAdjusterClaim, firebaseConfigured, claims: ownerClaims, notify } = useApp();
  const [queue, setQueue] = useState<ClaimRecord[]>([]);
  const [filter, setFilter] = useState<'all' | 'flagged' | 'pending_review' | 'approved'>('all');
  const [selected, setSelected] = useState<ClaimRecord | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isAdjusterClaim) {
      setQueue(ownerClaims);
      return;
    }
    const unsub = subscribeAllClaimsForAdjuster(
      (list) => setQueue(list),
      (err) => {
        notify('Adjuster access restricted', err.message, 'warning');
        setQueue(ownerClaims);
      }
    );
    return () => unsub();
  }, [isAdjusterClaim, ownerClaims, notify]);

  const filtered = useMemo(() => {
    if (filter === 'all') return queue;
    if (filter === 'approved') return queue.filter((c) => ['approved', 'parts_ordered', 'in_repair', 'ready_for_pickup'].includes(c.status));
    return queue.filter((c) => c.status === filter);
  }, [queue, filter]);

  const stats = useMemo(() => {
    const flagged = queue.filter((c) => c.status === 'flagged' || c.authenticity.verdict === 'flagged_spam');
    const approved = queue.filter((c) => ['approved', 'parts_ordered', 'in_repair', 'ready_for_pickup'].includes(c.status));
    return {
      total: queue.length,
      flagged: flagged.length,
      approved: approved.length,
      fraudSavings: flagged.reduce((s, c) => s + c.costBreakdown.grossTotalInr, 0),
      totalPayout: approved.reduce((s, c) => s + c.costBreakdown.insuranceCoversInr, 0),
    };
  }, [queue]);

  const handleAction = async (claim: ClaimRecord, status: ClaimStatus, label: string, decision?: 'approved' | 'rejected' | 'rescan_requested') => {
    if (!isAdjusterClaim || !authUser) {
      notify('Adjuster Custom Claim Required', 'Set Auth custom claim { role: "adjuster" } via Admin SDK.', 'warning');
      return;
    }
    setBusy(true);
    try {
      await updateClaimByAdjuster(claim.id, {
        status,
        adjusterDecision: decision,
        adjusterNotes: notes.trim() || undefined,
        reviewedBy: authUser.uid,
        timelineEntryLabel: label,
        existingTimeline: claim.timeline,
      });
      setNotes('');
      setSelected(null);
      notify('Claim updated live!', `${claim.id} → ${status.replace(/_/g, ' ')}`, 'success');
    } catch (err) {
      notify('Action failed', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-onyx-900 dark:text-white">Insurance Adjuster Portal</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Audit spam & plate-mismatch alerts, approve payouts & download official reports.</p>
        </div>
        <span className={cn('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold', isAdjusterClaim ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800')}>
          {isAdjusterClaim ? <ShieldCheck className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
          {isAdjusterClaim ? (firebaseConfigured ? 'Authorized Adjuster' : 'Interactive Adjuster') : 'Read-Only Preview'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="panel-card rounded-2xl p-4"><p className="text-xs font-medium text-slate-500">Claims in Queue</p><p className="mt-1 font-mono font-display text-2xl font-bold text-onyx-900 dark:text-white">{stats.total}</p></div>
        <div className="panel-card rounded-2xl p-4"><p className="text-xs font-medium text-slate-500">Flagged / Spam Alerts</p><p className="mt-1 font-mono text-2xl font-extrabold text-rose-600">{stats.flagged}</p></div>
        <div className="panel-card rounded-2xl p-4"><p className="text-xs font-medium text-slate-500">Approved Payouts</p><p className="mt-1 font-mono text-2xl font-extrabold text-emerald-600">{formatINR(stats.totalPayout)}</p></div>
        <div className="panel-card rounded-2xl p-4"><p className="text-xs font-medium text-slate-500">Fraud Blocked</p><p className="mt-1 font-mono text-2xl font-extrabold text-amber-600">{formatINR(stats.fraudSavings)}</p></div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[{ key: 'all' as const, label: 'All Claims' }, { key: 'flagged' as const, label: 'Flagged / Spam' }, { key: 'pending_review' as const, label: 'Pending Review' }, { key: 'approved' as const, label: 'Approved' }].map((f) => (
          <button key={f.key} onClick={() => setFilter(f.key)} className={cn('rounded-full px-4 py-1.5 text-xs font-bold transition', filter === f.key ? 'cobalt-gradient text-white' : 'border border-[#EAE1CC] bg-white text-slate-600 hover:bg-[#FCF9F2] dark:border-white/10 dark:bg-obsidian-900 dark:text-slate-400')}>
            {f.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-6">
          {filtered.map((c) => (
            <button key={c.id} onClick={() => setSelected(c)} className={cn('panel-card w-full rounded-2xl p-4 text-left transition hover:border-gold-400', selected?.id === c.id && 'ring-2 ring-gold-500')}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-extrabold text-onyx-900 dark:text-white">{c.id}</span>
                    <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold uppercase', c.authenticity.verdict === 'flagged_spam' ? 'bg-rose-100 text-rose-700' : c.authenticity.verdict === 'verified' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800')}>Trust {c.authenticity.overallScore}%</span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-onyx-900 dark:text-white">{c.ownerName} · {c.vehicleSummary.make} {c.vehicleSummary.model}</p>
                  <p className="text-[11px] text-slate-500">{c.vehicleSummary.plateNumber} · {formatDateTime(c.createdAt)}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-extrabold text-onyx-900 dark:text-white">{formatINR(c.costBreakdown.grossTotalInr)}</p>
                  <p className="text-[10px] font-bold uppercase text-gold-600">{c.status.replace(/_/g, ' ')}</p>
                </div>
              </div>
            </button>
          ))}
          {filtered.length === 0 && <div className="panel-card rounded-2xl p-8 text-center text-xs text-slate-500">No claims in this filter.</div>}
        </div>

        <div className="lg:col-span-6">
          {selected ? (
            <div className="panel-card sticky top-4 space-y-4 rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <div><h3 className="text-base font-extrabold text-onyx-900 dark:text-white">Forensic Audit: {selected.id}</h3><p className="text-xs text-slate-500">{selected.authenticity.summary}</p></div>
                {selected.authenticity.verdict === 'flagged_spam' ? <ShieldAlert className="h-6 w-6 text-rose-600" /> : <ShieldCheck className="h-6 w-6 text-emerald-600" />}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {selected.uploadedPhotos.slice(0, 4).map((p) => (
                  <div key={p.id} className="overflow-hidden rounded-xl border border-[#EAE1CC] bg-slate-100">
                    <img src={p.url} alt={p.angle} className="h-28 w-full object-cover" />
                    <div className="flex justify-between px-2 py-1 font-mono text-[10px] text-slate-600"><span>{p.source === 'live_camera' ? 'LIVE' : 'UPLOAD'}</span><span>ELA {p.elaScore ?? '—'}</span></div>
                  </div>
                ))}
              </div>
              <div className="space-y-1.5">
                {selected.authenticity.checks.map((ck) => (
                  <div key={ck.id} className="surface-card flex items-center justify-between rounded-xl px-3 py-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{ck.label}</span>
                    <span className={cn('font-bold uppercase', ck.status === 'pass' ? 'text-emerald-600' : ck.status === 'fail' ? 'text-rose-600' : 'text-amber-600')}>{ck.status} ({ck.score}%)</span>
                  </div>
                ))}
              </div>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Adjuster survey notes…" className="app-input w-full rounded-xl px-3 py-2 text-xs" />
              <div className="grid grid-cols-3 gap-2">
                <button disabled={busy} onClick={() => handleAction(selected, 'approved', 'Claim approved', 'approved')} className="flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white"><CheckCircle2 className="h-3.5 w-3.5" /> Approve</button>
                <button disabled={busy} onClick={() => handleAction(selected, 'rescan_requested', 'Re-scan requested', 'rescan_requested')} className="flex items-center justify-center gap-1 rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-white"><RefreshCcw className="h-3.5 w-3.5" /> Re-scan</button>
                <button disabled={busy} onClick={() => handleAction(selected, 'rejected', 'Rejected as spam/fraud', 'rejected')} className="flex items-center justify-center gap-1 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white"><XCircle className="h-3.5 w-3.5" /> Reject</button>
              </div>
              <button onClick={() => downloadClaimPdf(selected)} className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#DDD0B5] bg-white py-2 text-xs font-bold text-slate-700 hover:bg-[#FCF9F2]">
                <Download className="h-3.5 w-3.5" /> Download Audit PDF Report
              </button>
            </div>
          ) : (
            <div className="panel-card flex h-64 items-center justify-center rounded-2xl text-sm text-slate-500">Select a claim on the left to inspect forensics.</div>
          )}
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, FolderOpen, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { deleteDraft } from '../services/db';
import { formatDateTime } from '../utils/format';

export const DraftsPage: React.FC = () => {
  const { authUser, drafts, setPendingDraftToLoad, notify } = useApp();
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-onyx-900 dark:text-white">Saved Draft Assessments</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Pick up an unfinished safety or damage survey anytime.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {drafts.map((d) => (
          <div key={d.id} className="panel-card rounded-2xl p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600"><FolderOpen className="h-5 w-5" /></div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">Step {d.step}/3</span>
            </div>
            <h3 className="mt-3 text-sm font-bold text-onyx-900 dark:text-white">{d.title}</h3>
            <p className="mt-1 text-xs text-slate-500">{d.uploadedPhotos.length} photo(s) · {d.damageItems.length} zone(s) · {formatDateTime(d.updatedAt)}</p>
            <div className="mt-4 flex gap-2">
              <button onClick={() => { setPendingDraftToLoad(d); navigate('/dashboard'); }} className="cobalt-gradient flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold text-white">Resume Draft <ArrowRight className="h-3.5 w-3.5" /></button>
              <button onClick={async () => { if (!authUser) return; await deleteDraft(authUser.uid, d.id); notify('Draft deleted', undefined, 'info'); }} className="rounded-xl border border-[#EAE1CC] p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
        {drafts.length === 0 && (
          <div className="panel-card col-span-full rounded-2xl p-10 text-center text-sm text-slate-500">
            No saved drafts yet. Click “Save Draft” inside Damage Assessment anytime.
          </div>
        )}
      </div>
    </div>
  );
};

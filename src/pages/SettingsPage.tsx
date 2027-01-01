import React from 'react';
import { CheckCircle2, Database, KeyRound, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hasGeminiKey } from '../services/gemini';

export const SettingsPage: React.FC = () => {
  const { profile, firebaseConfigured, firebaseProjectId, theme, toggleTheme, setSetupModalOpen } = useApp();

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-onyx-900 dark:text-white">Settings & Integrations</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Optional cloud sync, Gemini AI key, appearance & security summary.</p>
      </div>

      <div className="panel-card space-y-4 rounded-2xl p-6">
        <h2 className="text-base font-extrabold text-onyx-900 dark:text-white">Cloud & AI Connections (Optional)</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="surface-card flex items-center gap-3 rounded-xl p-4">
            <Database className={firebaseConfigured ? 'h-5 w-5 text-emerald-600' : 'h-5 w-5 text-gold-600'} />
            <div>
              <p className="text-xs text-slate-500">Storage Mode</p>
              <p className="text-sm font-bold text-onyx-900 dark:text-white">{firebaseConfigured ? firebaseProjectId || 'Firebase Live' : 'Local Real-Time Mode'}</p>
            </div>
          </div>
          <div className="surface-card flex items-center gap-3 rounded-xl p-4">
            <KeyRound className={hasGeminiKey() ? 'h-5 w-5 text-emerald-600' : 'h-5 w-5 text-gold-600'} />
            <div>
              <p className="text-xs text-slate-500">AI Vision Engine</p>
              <p className="text-sm font-bold text-onyx-900 dark:text-white">{hasGeminiKey() ? 'Gemini Live (gemini-helium)' : 'On-Device CLIP AI Vision'}</p>
            </div>
          </div>
        </div>
        <button onClick={() => setSetupModalOpen(true)} className="cobalt-gradient rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-sm">
          Connect Firebase / Gemini Keys
        </button>
      </div>

      <div className="panel-card flex items-center justify-between rounded-2xl p-6">
        <div>
          <h3 className="text-sm font-extrabold text-onyx-900 dark:text-white">Interface Theme</h3>
          <p className="text-xs text-slate-500">Crisp White Studio (default) or Dark Obsidian mode.</p>
        </div>
        <button onClick={toggleTheme} className="flex items-center gap-2 rounded-xl border border-[#DDD0B5] bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-[#FCF9F2] dark:border-white/10 dark:bg-white/5 dark:text-white">
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          {theme === 'dark' ? 'Switch to White' : 'Switch to Dark'}
        </button>
      </div>

      <div className="panel-card space-y-2 rounded-2xl p-6 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-2 text-sm font-extrabold text-onyx-900 dark:text-white">
          <ShieldCheck className="h-4 w-4 text-emerald-600" /> Account & Currency
        </div>
        <p>Signed in as: <strong className="text-onyx-900 dark:text-white">{profile?.email || '—'}</strong></p>
        <p className="flex items-center gap-1.5 font-semibold text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /> Currency: Indian Rupee (₹ INR) · Indian RTO Plate Validator Enabled</p>
      </div>
    </div>
  );
};

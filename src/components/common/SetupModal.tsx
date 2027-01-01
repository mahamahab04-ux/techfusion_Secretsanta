import React, { useState } from 'react';
import { CheckCircle2, Copy, Database, KeyRound, ShieldAlert, X } from 'lucide-react';
import {
  clearRuntimeFirebaseConfig,
  getActiveFirebaseConfig,
  resetFirebaseInstance,
  saveRuntimeFirebaseConfig,
} from '../../services/firebase';
import { getGeminiApiKey, setSessionGeminiApiKey } from '../../services/gemini';
import { useApp } from '../../context/AppContext';

export const SetupModal: React.FC = () => {
  const { setupModalOpen, setSetupModalOpen, notify, firebaseConfigured } = useApp();
  const existing = getActiveFirebaseConfig();

  const [apiKey, setApiKey] = useState(existing?.apiKey || '');
  const [authDomain, setAuthDomain] = useState(existing?.authDomain || '');
  const [projectId, setProjectId] = useState(existing?.projectId || '');
  const [storageBucket, setStorageBucket] = useState(existing?.storageBucket || '');
  const [messagingSenderId, setMessagingSenderId] = useState(existing?.messagingSenderId || '');
  const [appId, setAppId] = useState(existing?.appId || '');
  const [geminiKey, setGeminiKey] = useState(getGeminiApiKey() || '');
  const [pasteRaw, setPasteRaw] = useState('');

  if (!setupModalOpen) return null;

  const parseSnippet = () => {
    const pick = (name: string) => {
      const m = pasteRaw.match(new RegExp(`${name}\\s*:\\s*["'\`]([^"'\`]+)["'\`]`));
      return m ? m[1] : '';
    };
    if (pick('apiKey')) setApiKey(pick('apiKey'));
    if (pick('authDomain')) setAuthDomain(pick('authDomain'));
    if (pick('projectId')) setProjectId(pick('projectId'));
    if (pick('storageBucket')) setStorageBucket(pick('storageBucket'));
    if (pick('messagingSenderId')) setMessagingSenderId(pick('messagingSenderId'));
    if (pick('appId')) setAppId(pick('appId'));
    notify('Config parsed', 'Review fields below and click Save & Reconnect.', 'info');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (geminiKey.trim()) {
      setSessionGeminiApiKey(geminiKey.trim());
    }
    if (apiKey && projectId && appId && authDomain) {
      saveRuntimeFirebaseConfig({
        apiKey,
        authDomain,
        projectId,
        storageBucket: storageBucket || `${projectId}.firebasestorage.app`,
        messagingSenderId,
        appId,
      });
      await resetFirebaseInstance();
      notify('Configuration saved', 'Reloading to connect to your Firebase project...', 'success');
      window.setTimeout(() => window.location.reload(), 600);
      return;
    }
    if (geminiKey.trim()) {
      notify('Gemini API key saved', 'Stored in sessionStorage for this browser tab.', 'success');
      setSetupModalOpen(false);
    } else {
      notify('Missing fields', 'Provide Firebase apiKey, authDomain, projectId & appId.', 'warning');
    }
  };

  const copyEnvSnippet = () => {
    const txt = `VITE_FIREBASE_API_KEY=${apiKey}\nVITE_FIREBASE_AUTH_DOMAIN=${authDomain}\nVITE_FIREBASE_PROJECT_ID=${projectId}\nVITE_FIREBASE_STORAGE_BUCKET=${storageBucket || `${projectId}.firebasestorage.app`}\nVITE_FIREBASE_MESSAGING_SENDER_ID=${messagingSenderId}\nVITE_FIREBASE_APP_ID=${appId}\nVITE_GEMINI_API_KEY=${geminiKey}`;
    navigator.clipboard.writeText(txt);
    notify('Copied .env.local snippet', 'Paste into .env.local in your project root.', 'success');
  };

  const handleReset = async () => {
    clearRuntimeFirebaseConfig();
    setSessionGeminiApiKey('');
    await resetFirebaseInstance();
    notify('Cleared runtime config', 'Reloading app...', 'info');
    window.setTimeout(() => window.location.reload(), 400);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="panel-card max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-cobalt-400">
              <Database className="h-5 w-5" />
              <span className="text-xs font-semibold uppercase tracking-widest">Live Cloud Setup</span>
            </div>
            <h2 className="mt-1 text-xl font-bold">Connect Firebase & Gemini AI</h2>
            <p className="mt-1 text-sm text-slate-400">
              Paste your Firebase Web App config and Gemini API key to activate real-time Auth, Firestore, Storage & Vision AI.
            </p>
          </div>
          <button
            onClick={() => setSetupModalOpen(false)}
            className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="surface-card flex items-center gap-3 rounded-xl p-3">
            {firebaseConfigured ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            ) : (
              <ShieldAlert className="h-5 w-5 text-amber-400" />
            )}
            <div>
              <p className="text-xs text-slate-400">Firebase Status</p>
              <p className="text-sm font-semibold">
                {firebaseConfigured ? 'Connected' : 'Awaiting Config'}
              </p>
            </div>
          </div>
          <div className="surface-card flex items-center gap-3 rounded-xl p-3">
            {getGeminiApiKey() ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            ) : (
              <KeyRound className="h-5 w-5 text-amber-400" />
            )}
            <div>
              <p className="text-xs text-slate-400">Gemini API Key</p>
              <p className="text-sm font-semibold">
                {getGeminiApiKey() ? 'Active (gemini-helium)' : 'Not Set'}
              </p>
            </div>
          </div>
        </div>

        <div className="mb-4 surface-card rounded-xl p-3">
          <label className="text-xs font-medium text-slate-300">
            Quick Paste: paste the `firebaseConfig` object from Firebase Console
          </label>
          <div className="mt-2 flex gap-2">
            <textarea
              value={pasteRaw}
              onChange={(e) => setPasteRaw(e.target.value)}
              rows={2}
              placeholder='{ apiKey: "AIza...", authDomain: "...", projectId: "..." }'
              className="flex-1 rounded-lg border border-white/10 bg-obsidian-950/60 px-3 py-2 font-mono text-xs text-slate-200 focus:border-cobalt-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={parseSnippet}
              className="rounded-lg bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/15"
            >
              Auto-fill
            </button>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Firebase apiKey"
              className="rounded-xl border border-white/10 bg-obsidian-950/60 px-3.5 py-2.5 text-sm focus:border-cobalt-500 focus:outline-none"
            />
            <input
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              placeholder="Firebase projectId"
              className="rounded-xl border border-white/10 bg-obsidian-950/60 px-3.5 py-2.5 text-sm focus:border-cobalt-500 focus:outline-none"
            />
            <input
              value={authDomain}
              onChange={(e) => setAuthDomain(e.target.value)}
              placeholder="authDomain (project.firebaseapp.com)"
              className="rounded-xl border border-white/10 bg-obsidian-950/60 px-3.5 py-2.5 text-sm focus:border-cobalt-500 focus:outline-none"
            />
            <input
              value={storageBucket}
              onChange={(e) => setStorageBucket(e.target.value)}
              placeholder="storageBucket (project.firebasestorage.app)"
              className="rounded-xl border border-white/10 bg-obsidian-950/60 px-3.5 py-2.5 text-sm focus:border-cobalt-500 focus:outline-none"
            />
            <input
              value={messagingSenderId}
              onChange={(e) => setMessagingSenderId(e.target.value)}
              placeholder="messagingSenderId"
              className="rounded-xl border border-white/10 bg-obsidian-950/60 px-3.5 py-2.5 text-sm focus:border-cobalt-500 focus:outline-none"
            />
            <input
              value={appId}
              onChange={(e) => setAppId(e.target.value)}
              placeholder="Firebase appId"
              className="rounded-xl border border-white/10 bg-obsidian-950/60 px-3.5 py-2.5 text-sm focus:border-cobalt-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <KeyRound className="h-3.5 w-3.5 text-cobalt-400" />
              Gemini Developer API Key (stored in sessionStorage only — cleared when tab closes)
            </label>
            <input
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="AIzaSy... (from Google AI Studio)"
              className="w-full rounded-xl border border-white/10 bg-obsidian-950/60 px-3.5 py-2.5 text-sm focus:border-cobalt-500 focus:outline-none"
            />
            <p className="mt-1.5 text-[11px] text-amber-300/80">
              Security note: For public production hosting, proxy Gemini requests through Firebase Cloud Functions or Firebase AI Logic with App Check instead of putting a raw API key in browser env vars.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={copyEnvSnippet}
                className="flex items-center gap-1.5 rounded-xl border border-white/10 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/5"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy .env.local
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="rounded-xl border border-rose-500/30 px-3.5 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/10"
              >
                Clear
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSetupModalOpen(false)}
                className="rounded-xl px-4 py-2 text-sm font-medium text-slate-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="cobalt-gradient rounded-xl px-5 py-2 text-sm font-semibold text-white shadow-glow"
              >
                Save & Connect
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

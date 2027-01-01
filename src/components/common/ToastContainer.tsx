import React from 'react';
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (!toasts.length) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[70] flex w-80 flex-col gap-2">
      {toasts.map((t) => {
        const icon =
          t.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          ) : t.tone === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          ) : t.tone === 'error' ? (
            <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          ) : (
            <Info className="h-4 w-4 text-gold-600 dark:text-cobalt-400" />
          );
        return (
          <div
            key={t.id}
            className="glass-panel flex items-start gap-3 rounded-xl p-3.5 shadow-xl"
          >
            <div className="mt-0.5">{icon}</div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-onyx-900 dark:text-white">{t.title}</p>
              {t.message && <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{t.message}</p>}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

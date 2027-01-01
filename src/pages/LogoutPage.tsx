import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CarFront,
  CheckCircle2,
  FileCheck2,
  FolderOpen,
  LogIn,
  LogOut,
  ShieldCheck,
  ShoppingCart,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDateTime } from '../utils/format';

export const LogoutPage: React.FC = () => {
  const { authUser, profile, vehicles, claims, drafts, cartCount, performSignOut, notify } = useApp();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [signedOutAt, setSignedOutAt] = useState<string | null>(null);

  const handleConfirmLogout = async () => {
    setSigningOut(true);
    try {
      await performSignOut();
      setSignedOutAt(new Date().toISOString());
      notify('Signed out safely', 'Your session has been closed.', 'info');
    } finally {
      setSigningOut(false);
    }
  };

  if (signedOutAt || !authUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F3] p-6 text-onyx-900 dark:bg-obsidian-950 dark:text-slate-100">
        <div className="panel-card w-full max-w-md rounded-3xl p-8 text-center shadow-xl">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="font-display text-2xl font-bold text-onyx-900 dark:text-white">You’ve been signed out</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Your AutoScan AI session was securely closed and all saved claims remain safely stored.
          </p>
          {signedOutAt && (
            <p className="mt-3 rounded-xl border border-[#EAE1CC] bg-[#FCF9F2] py-2 font-mono text-xs text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400">
              Logged out at {formatDateTime(signedOutAt)}
            </p>
          )}
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              onClick={() => navigate('/login')}
              className="cobalt-gradient flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white shadow-md"
            >
              <LogIn className="h-4 w-4" />
              Sign Back In
            </button>
            <button
              onClick={() => navigate('/signup')}
              className="rounded-xl border border-[#DDD0B5] bg-white py-2.5 text-xs font-bold text-slate-700 hover:bg-[#FCF9F2] dark:border-white/10 dark:bg-transparent dark:text-slate-300"
            >
              Switch to another account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF8F3] p-6 text-onyx-900 dark:bg-obsidian-950 dark:text-slate-100">
      <div className="panel-card w-full max-w-lg rounded-3xl p-8 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
            <LogOut className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-onyx-900 dark:text-white">Ready to log out?</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Session summary for {profile?.displayName || authUser.email}
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          {[
            { icon: CarFront, val: vehicles.length, label: 'Registered vehicles', color: 'text-gold-600' },
            { icon: ShieldCheck, val: claims.length, label: 'Synced claims', color: 'text-emerald-600' },
            { icon: FolderOpen, val: drafts.length, label: 'Saved drafts', color: 'text-amber-600' },
            { icon: ShoppingCart, val: cartCount, label: 'Items in cart', color: 'text-indigo-600' },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="surface-card rounded-2xl p-4">
                <Icon className={`h-4 w-4 ${stat.color}`} />
                <p className="mt-2 font-mono font-display text-2xl font-bold text-onyx-900 dark:text-white">{stat.val}</p>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{stat.label}</p>
              </div>
            );
          })}
        </div>

        {(drafts.length > 0 || cartCount > 0) && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p>
              {cartCount > 0 && `Your ${cartCount} cart item(s) will clear on sign out. `}
              {drafts.length > 0 && `Your ${drafts.length} draft(s) are safely preserved.`}
            </p>
          </div>
        )}

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            onClick={() => navigate('/dashboard')}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#DDD0B5] bg-white py-3 text-sm font-bold text-slate-700 hover:bg-[#FCF9F2] dark:border-white/10 dark:bg-transparent dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Stay Signed In
          </button>
          <button
            onClick={handleConfirmLogout}
            disabled={signingOut}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 py-3 text-sm font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
          >
            <FileCheck2 className="h-4 w-4" />
            {signingOut ? 'Signing out...' : 'Confirm Log Out'}
          </button>
        </div>
      </div>
    </div>
  );
};

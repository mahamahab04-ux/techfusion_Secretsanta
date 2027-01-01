import React, { useMemo, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  CarFront,
  ChevronLeft,
  ChevronRight,
  Crown,
  FileText,
  FolderOpen,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { useApp } from '../../context/AppContext';
import { cn, formatINR } from '../../utils/format';

const SPARK_DATA = [
  { p: 1, v: 2.1 },
  { p: 2, v: 3.0 },
  { p: 3, v: 2.6 },
  { p: 4, v: 3.9 },
  { p: 5, v: 3.4 },
  { p: 6, v: 4.5 },
  { p: 7, v: 4.1 },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    profile,
    vehicles,
    activeVehicle,
    setActiveVehicleId,
    claims,
    drafts,
    cartCount,
    theme,
    toggleTheme,
    setChatOpen,
  } = useApp();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [infoPage, setInfoPage] = useState<'about' | 'privacy' | 'legal' | null>(null);

  const navItems = useMemo(
    () => [
      { to: '/dashboard', label: 'Damage & Safety Suite', icon: Sparkles, highlight: true },
      { to: '/claims', label: 'Policy & Claim Vault', icon: ShieldCheck, badge: claims.length || undefined },
      { to: '/parts', label: 'Atelier Parts Store', icon: ShoppingCart, badge: cartCount || undefined },
      { to: '/mechanics', label: 'Partner Garages', icon: MapPin },
      { to: '/documents', label: 'KYC Documents', icon: FileText },
      { to: '/vehicles', label: 'My Collection', icon: CarFront, badge: vehicles.length || undefined },
      { to: '/drafts', label: 'Saved Drafts', icon: FolderOpen, badge: drafts.length || undefined },
      { to: '/adjuster', label: 'Adjuster Desk', icon: UserCheck },
      { to: '/settings', label: 'Preferences', icon: Settings },
    ],
    [claims.length, cartCount, drafts.length, vehicles.length]
  );

  const recentAlerts = useMemo(() => claims.slice(0, 4), [claims]);
  const claimRatio =
    activeVehicle?.policy?.claimRatioPercent ??
    (claims.length ? Math.min(18.5, Number((claims.length * 2.2).toFixed(1))) : 0);

  const renderSidebar = (mobile = false) => (
    <aside
      className={cn(
        'flex h-full flex-col border-r border-[#EAE1CC] bg-[#FDFCF9] text-[#3B332A] transition-all duration-200 dark:border-gold-500/15 dark:bg-obsidian-900 dark:text-ivory-200',
        mobile ? 'w-72' : collapsed ? 'w-[78px]' : 'w-[268px]'
      )}
    >
      {/* Bespoke Brand Crest */}
      <div className="flex items-center justify-between px-4 py-5">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="gold-gradient flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gold-300/60">
            <Crown className="h-5 w-5 text-white" />
          </div>
          {(!collapsed || mobile) && (
            <div className="leading-tight">
              <div className="font-display text-lg font-bold tracking-wide text-onyx-900 dark:text-ivory-50">
                AutoScan <span className="gold-text-gradient">AI</span>
              </div>
              <div className="text-[9px] font-bold uppercase tracking-[0.22em] text-gold-600 dark:text-gold-300">
                Private Motor Suite
              </div>
            </div>
          )}
        </div>
        {mobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-[#7B6E5A] hover:bg-ivory-200"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden rounded-lg p-1.5 text-[#8C7E68] hover:bg-gold-100 hover:text-onyx-900 dark:hover:bg-white/5 dark:hover:text-gold-200 lg:block"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Member Concierge Card */}
      {(!collapsed || mobile) && (
        <div className="mx-3.5 mb-4 rounded-2xl border border-[#E6D9BD] bg-white p-3.5 shadow-sm dark:border-gold-500/20 dark:bg-white/[0.03]">
          <div className="flex items-center gap-3">
            {profile?.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                className="h-10 w-10 rounded-full object-cover ring-2 ring-gold-400/60"
              />
            ) : (
              <div className="gold-gradient flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-base font-bold text-white ring-2 ring-gold-200">
                {(profile?.displayName || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-onyx-900 dark:text-ivory-50">
                {profile?.displayName || 'Member Profile'}
              </p>
              <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-gold-700 dark:text-gold-300">
                {profile?.city ? `${profile.city}, ${profile.state}` : 'Signature Member'}
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-[#EFE7D5] pt-2.5 text-[11px] dark:border-gold-500/15">
            <span className="font-medium text-[#7B6E5A] dark:text-ivory-300/70">Insured Value</span>
            <span className="font-mono font-bold text-onyx-900 dark:text-gold-200">
              {activeVehicle ? formatINR(activeVehicle.policy.idv) : '₹0'}
            </span>
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold transition',
                  isActive
                    ? 'border border-gold-300/80 bg-gradient-to-r from-gold-100 to-ivory-50 text-onyx-900 shadow-sm dark:border-gold-500/35 dark:from-gold-500/15 dark:to-transparent dark:text-gold-200'
                    : 'border border-transparent text-[#5C5346] hover:bg-ivory-200/70 hover:text-onyx-900 dark:text-ivory-300/75 dark:hover:bg-white/[0.04] dark:hover:text-ivory-50',
                  collapsed && !mobile && 'justify-center px-0'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isActive
                        ? 'text-gold-600 dark:text-gold-300'
                        : item.highlight
                        ? 'text-onyx-800 dark:text-gold-200'
                        : 'text-[#9A8C74] group-hover:text-gold-600'
                    )}
                  />
                  {(!collapsed || mobile) && (
                    <>
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.badge !== undefined && (
                        <span className="rounded-full border border-gold-300/70 bg-gold-100 px-2 py-0.5 text-[10px] font-bold text-gold-700 dark:border-gold-500/30 dark:bg-gold-500/20 dark:text-gold-200">
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom Gold Sparkline + Black/Gold VIP Card + Logout */}
      <div className="space-y-2.5 p-3.5">
        {(!collapsed || mobile) && (
          <>
            <div className="rounded-2xl border border-[#EAE1CC] bg-white p-3 shadow-sm dark:border-gold-500/15 dark:bg-obsidian-850">
              <div className="h-11 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={SPARK_DATA}>
                    <defs>
                      <linearGradient id="goldSpark" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#B88A3B" stopOpacity={0.34} />
                        <stop offset="100%" stopColor="#B88A3B" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <Area
                      type="monotone"
                      dataKey="v"
                      stroke="#B88A3B"
                      strokeWidth={2}
                      fill="url(#goldSpark)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-1 flex items-end justify-between">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-lg font-extrabold text-onyx-900 dark:text-ivory-50">
                      {claimRatio.toFixed(1)}%
                    </span>
                    <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      NCB {activeVehicle?.policy.ncbPercent ?? 0}%
                    </span>
                  </div>
                  <p className="text-[11px] font-medium text-[#7B6E5A] dark:text-ivory-300/60">
                    Protection claim ratio
                  </p>
                </div>
              </div>
            </div>
          </>
        )}

        <button
          onClick={() => navigate('/logout')}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-xl border border-[#E6D9BD] bg-white px-3 py-2.5 text-xs font-bold text-[#5C5346] transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-gold-500/20 dark:bg-white/[0.02] dark:text-ivory-200 dark:hover:bg-rose-500/10',
            collapsed && !mobile && 'justify-center px-0'
          )}
        >
          <LogOut className="h-4 w-4" />
          {(!collapsed || mobile) && <span>Sign Out</span>}
        </button>
      </div>
    </aside>
  );

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#FAF8F3] text-[#171411] dark:bg-obsidian-950 dark:text-ivory-50">
      {/* Ornate thin champagne gold top rule */}
      <div className="gilded-top-rule w-full shrink-0" />

      <div className="flex flex-1 overflow-hidden">
        <div className="hidden lg:flex">{renderSidebar(false)}</div>

        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div className="fixed inset-0 bg-onyx-950/45 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
            <div className="relative z-10 h-full">{renderSidebar(true)}</div>
          </div>
        )}

        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Top White & Gold Header Bar */}
          <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#EAE1CC] bg-white/92 px-4 backdrop-blur-md dark:border-gold-500/15 dark:bg-obsidian-900/88 lg:px-7">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="rounded-lg p-1.5 text-[#5C5346] hover:bg-gold-100 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>

              {vehicles.length > 0 && (
                <div className="hidden items-center gap-2.5 sm:flex">
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold-700 dark:text-gold-300">
                    Active Vehicle
                  </span>
                  <select
                    value={activeVehicle?.id || ''}
                    onChange={(e) => setActiveVehicleId(e.target.value)}
                    className="app-input rounded-xl px-3 py-1.5 text-xs font-bold"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.make} {v.model} ({v.plateNumber})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="hidden items-center gap-3 pl-2 text-[11px] font-semibold text-[#7B6E5A] xl:flex">
                <button onClick={() => setInfoPage('about')} className="hover:text-onyx-900">About</button>
                <button onClick={() => setInfoPage('privacy')} className="hover:text-onyx-900">Privacy</button>
                <button onClick={() => setInfoPage('legal')} className="hover:text-onyx-900">Legal</button>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => setChatOpen(true)}
                className="hidden text-[11px] text-[#6B6152] hover:text-onyx-900 lg:inline-block"
              >
                Need help? <span className="font-bold text-gold-700 underline decoration-gold-300">Ask your question!</span>
              </button>
              <span className="hidden rounded-full border border-gold-300/70 bg-gold-100/70 px-3 py-1 text-[11px] font-bold text-gold-800 dark:border-gold-500/30 dark:bg-gold-500/10 dark:text-gold-200 sm:inline-block">
                ₹ INR · India
              </span>

              <button
                onClick={toggleTheme}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E6D9BD] bg-[#FCF9F2] text-gold-700 hover:bg-gold-100 dark:border-gold-500/25 dark:bg-white/[0.04] dark:text-gold-200"
                title="Toggle White-Gold / Onyx-Gold"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <div className="relative">
                <button
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#E6D9BD] bg-[#FCF9F2] text-gold-700 hover:bg-gold-100 dark:border-gold-500/25 dark:bg-white/[0.04] dark:text-gold-200"
                >
                  <Bell className="h-4 w-4" />
                  {claims.some((c) => c.status === 'flagged' || c.status === 'approved') && (
                    <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500" />
                  )}
                </button>
                {notifOpen && (
                  <div className="glass-panel absolute right-0 top-11 z-40 w-72 rounded-2xl p-3 shadow-2xl">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <span className="text-xs font-bold text-onyx-900 dark:text-ivory-50">Claim Dispatches</span>
                      <button onClick={() => setNotifOpen(false)} className="text-[11px] font-medium text-[#7B6E5A]">
                        Close
                      </button>
                    </div>
                    {recentAlerts.length ? (
                      <div className="space-y-1.5">
                        {recentAlerts.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => {
                              setNotifOpen(false);
                              navigate('/claims');
                            }}
                            className="w-full rounded-xl border border-[#EAE1CC] bg-white p-2.5 text-left hover:bg-gold-100/60 dark:border-gold-500/15 dark:bg-white/[0.03]"
                          >
                            <p className="text-xs font-bold text-onyx-900 dark:text-ivory-50">
                              {c.vehicleSummary.make} {c.vehicleSummary.model} · {c.status.replace(/_/g, ' ')}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#7B6E5A]">
                              Trust {c.authenticity.overallScore}% · {formatINR(c.costBreakdown.grossTotalInr)}
                            </p>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="py-4 text-center text-xs text-[#8C7E68]">No claim notifications yet.</p>
                    )}
                  </div>
                )}
              </div>

              <button
                onClick={() => setChatOpen(true)}
                className="gold-gradient flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold tracking-wide text-white transition hover:brightness-105 sm:px-4"
                title="Open Concierge AI"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Concierge AI</span>
              </button>
            </div>
          </header>

          {/* Main Workspace Canvas */}
          <main className="flex-1 overflow-x-hidden overflow-y-auto p-3.5 pb-24 sm:p-5 sm:pb-24 lg:p-7 lg:pb-7">{children}</main>

          {/* Thumb-Friendly Mobile Bottom Navigation Bar */}
          <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-[#E6D9BD] bg-white/95 px-2 py-2 backdrop-blur-md dark:border-gold-500/20 dark:bg-obsidian-900/95 lg:hidden">
            {[
              { to: '/dashboard', label: 'Scan', icon: Sparkles },
              { to: '/claims', label: 'Claims', icon: ShieldCheck },
              { to: '/parts', label: 'Parts', icon: ShoppingCart },
              { to: '/mechanics', label: 'Garages', icon: MapPin },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-bold transition',
                      isActive ? 'text-gold-700 dark:text-gold-300' : 'text-[#8C7E68]'
                    )
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-bold text-[#8C7E68]"
            >
              <Menu className="h-4 w-4" />
              <span>More</span>
            </button>
          </nav>
        </div>
      </div>

      {infoPage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-onyx-950/60 p-4 backdrop-blur-sm">
          <div className="panel-card w-full max-w-md rounded-2xl p-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold capitalize text-onyx-900">
                {infoPage === 'about' ? 'About AutoScan AI' : infoPage === 'privacy' ? 'Privacy Policy' : 'Legal & IRDAI Notice'}
              </h3>
              <button onClick={() => setInfoPage(null)} className="rounded-lg p-1 text-[#6B6152] hover:bg-ivory-200"><X className="h-4 w-4" /></button>
            </div>
            <p className="text-xs leading-relaxed text-[#4A4135]">
              {infoPage === 'about' &&
                'AutoScan AI runs zero-setup on any laptop with built-in browser CLIP Vision AI, deterministic Indian Motor Tariff ₹ cost estimates, 6-layer anti-spam checks, real OpenStreetMap workshops, and official IRDAI-style PDF reports.'}
              {infoPage === 'privacy' &&
                'By default, all profiles, photos, and claim records stay strictly inside this browser via local storage. Zero external API keys or cloud uploads are required unless you voluntarily configure Firebase.'}
              {infoPage === 'legal' &&
                'Repair estimates follow Indian Motor Tariff (IMT) depreciation slabs and serve as preliminary surveyor assessments subject to physical workshop tear-down and insurer policy terms.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

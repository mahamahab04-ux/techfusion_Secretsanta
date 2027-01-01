import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  ArrowRight,
  Award,
  CarFront,
  CheckCircle2,
  Crown,
  Gauge,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { getFirebaseServices } from '../services/firebase';
import { localGoogleSignIn, localSignIn, localSignUp } from '../services/localStore';
import { useApp } from '../context/AppContext';
import { cn } from '../utils/format';

export const AuthPage: React.FC<{ initialMode?: 'login' | 'signup' }> = ({ initialMode = 'login' }) => {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { refreshLocalAuth, notify } = useApp();
  const navigate = useNavigate();

  const friendlyError = (code: string, fallback: string) => {
    if (code.includes('invalid-credential') || code.includes('wrong-password')) {
      return 'Invalid email or password. Please try again.';
    }
    if (code.includes('email-already-in-use')) {
      return 'An account already exists with this email. Switch to Sign In.';
    }
    if (code.includes('weak-password')) return 'Password should be at least 6 characters.';
    if (code.includes('unauthorized-domain')) {
      return 'Add "localhost" to Firebase Console → Authentication → Settings → Authorized domains.';
    }
    return fallback;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const { auth, configured } = getFirebaseServices();
    setSubmitting(true);
    try {
      if (!configured || !auth) {
        if (mode === 'signup') {
          const user = localSignUp(email, password, name);
          await refreshLocalAuth(user);
          notify('Welcome to AutoScan AI', 'Complete your vehicle & policy onboarding.', 'success');
          navigate('/onboarding');
        } else {
          const user = localSignIn(email, password);
          await refreshLocalAuth(user);
          notify('Welcome back', 'Private Motor Suite unlocked.', 'success');
          navigate('/dashboard');
        }
        return;
      }

      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) await updateProfile(cred.user, { displayName: name.trim() });
        navigate('/onboarding');
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        navigate('/dashboard');
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setError(friendlyError(code, msg));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    const { auth, googleProvider, configured } = getFirebaseServices();
    setSubmitting(true);
    try {
      if (!configured || !auth || !googleProvider) {
        const user = localGoogleSignIn();
        await refreshLocalAuth(user);
        notify('Signed in', 'Welcome to AutoScan AI.', 'success');
        navigate('/dashboard');
        return;
      }
      await signInWithPopup(auth, googleProvider);
      navigate('/dashboard');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setError(friendlyError(code, msg));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F3] text-onyx-900 dark:bg-obsidian-950 dark:text-ivory-50">
      <div className="gilded-top-rule w-full shrink-0" />

      <div className="grid flex-1 grid-cols-1 lg:grid-cols-12">
        {/* LEFT FULL-BLEED LUXURY SHOWCASE WITH STUDIO AI CAR IMAGE */}
        <div className="relative hidden min-h-[calc(100vh-3px)] flex-col justify-between overflow-hidden border-r border-[#DFD1B4] lg:col-span-7 lg:flex xl:col-span-8">
          {/* Full-bleed Pearl-White & Champagne-Gold AI Car Scan Image */}
          <img
            src="/hero-autoscan.jpg"
            alt="AutoScan AI luxury vehicle studio scan"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />

          {/* Subtle warm ivory scrims so headline & footer read effortlessly without hiding the car */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(250,248,243,0.92) 0%, rgba(250,248,243,0.52) 26%, rgba(250,248,243,0.02) 48%, rgba(250,248,243,0.08) 72%, rgba(23,20,17,0.42) 100%)',
            }}
          />

          {/* Top Brand & Editorial Headline */}
          <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 p-8 xl:p-10">
            <div className="max-w-xl">
              <div className="flex items-center gap-3">
                <div className="gold-gradient flex h-11 w-11 items-center justify-center rounded-2xl border border-gold-200/80 shadow-md">
                  <Crown className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-wide text-onyx-900">
                    AutoScan <span className="gold-text-gradient">AI</span>
                  </h1>
                  <p className="text-[10px] font-bold uppercase tracking-[0.26em] text-gold-700">
                    Private Motor Intelligence · India
                  </p>
                </div>
              </div>

              <h2 className="mt-5 font-display text-3xl font-bold leading-[1.12] text-onyx-900 xl:text-[42px]">
                Precision damage inspection, crafted for absolute trust.
              </h2>
              <p className="mt-2.5 max-w-lg text-[13px] font-medium leading-relaxed text-[#463E33]">
                AI authenticity & plate verification, instant road safety verdicts, ₹ INR Zero-Dep payout calculations, and gold-sealed claim certificates.
              </p>
            </div>

            {/* Live AI Scan Status Pill floating top-right */}
            <div className="hidden flex-col gap-2.5 rounded-2xl border border-white/80 bg-white/75 p-3.5 shadow-lg backdrop-blur-md xl:flex">
              <div className="flex items-center gap-2 text-[11px] font-bold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                <span>Original Image Verified</span>
              </div>
              <div className="h-px bg-[#E5D8BC]" />
              <div className="flex items-center justify-between gap-5 text-[11px]">
                <span className="font-medium text-[#6B6152]">Plate Match</span>
                <span className="font-mono font-bold text-onyx-900">99.4%</span>
              </div>
              <div className="flex items-center justify-between gap-5 text-[11px]">
                <span className="font-medium text-[#6B6152]">Safety Score</span>
                <span className="flex items-center gap-1 font-mono font-bold text-emerald-700">
                  <Gauge className="h-3 w-3" /> 94/100
                </span>
              </div>
              <div className="flex items-center justify-between gap-5 text-[11px]">
                <span className="font-medium text-[#6B6152]">Est. Claim</span>
                <span className="font-mono font-bold text-gold-700">₹24,800</span>
              </div>
            </div>
          </div>

          {/* Bottom Full-Width Frosted Feature Strip Anchored Over Marble Floor */}
          <div className="relative z-10 p-6 xl:p-8">
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {[
                { icon: ShieldCheck, title: 'Anti-Spam & Plate Shield', desc: 'RTO format, dHash, ELA & EXIF check' },
                { icon: CarFront, title: '3D Studio Zone Scan', desc: 'Car, Bike, Lorry, EV & Auto models' },
                { icon: Award, title: 'Gold-Seal PDF Report', desc: 'Claim & fraud audit certificates' },
                { icon: Sparkles, title: 'Parts & Cashless Garages', desc: 'OEM store + live partner map' },
              ].map((f) => {
                const Icon = f.icon;
                return (
                  <div
                    key={f.title}
                    className="rounded-2xl border border-white/75 bg-white/82 p-3.5 shadow-lg backdrop-blur-md transition hover:bg-white/95"
                  >
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gold-100 text-gold-700">
                        <Icon className="h-4 w-4" />
                      </span>
                      <p className="text-xs font-extrabold text-onyx-900">{f.title}</p>
                    </div>
                    <p className="text-[11px] font-medium text-[#5C5346]">{f.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT LUXURY CONCIERGE ACCESS PANEL */}
        <div className="relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#FDFCF9] via-[#FAF5EA] to-[#F1E6CE] p-6 sm:p-10 lg:col-span-5 xl:col-span-4">
          {/* Subtle decorative gold arches / soft light */}
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border border-gold-400/25" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-gold-300/18 blur-[90px]" />

          <div className="relative z-10 w-full max-w-[430px]">
            {/* Mobile Hero Image Banner */}
            <div className="mb-5 overflow-hidden rounded-2xl border border-[#E6D9BD] shadow-md lg:hidden">
              <div className="relative h-40">
                <img
                  src="/hero-autoscan.jpg"
                  alt="AutoScan AI luxury vehicle"
                  className="h-full w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-onyx-950/65 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-3 flex items-center gap-2.5 text-white">
                  <div className="gold-gradient flex h-8 w-8 items-center justify-center rounded-xl">
                    <Crown className="h-4 w-4 text-white" />
                  </div>
                  <div>
                    <p className="font-display text-lg font-bold leading-none">AutoScan AI</p>
                    <p className="text-[9px] uppercase tracking-[0.2em] text-gold-200">Private Motor Suite</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Pure Silk White & Champagne Gold Auth Card */}
            <div className="overflow-hidden rounded-3xl border border-[#DFD1B4] bg-white shadow-[0_24px_60px_-24px_rgba(32,24,10,0.22)]">
              <div className="gilded-top-rule w-full" />
              <div className="p-7 sm:p-8">
                <div className="mb-6 flex rounded-xl border border-[#E6D9BD] bg-[#FAF6EC] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                    className={cn(
                      'flex-1 rounded-lg py-2.5 text-xs font-bold tracking-wide transition',
                      mode === 'login'
                        ? 'bg-white text-onyx-900 shadow-sm ring-1 ring-gold-300/80'
                        : 'text-[#7B6E5A] hover:text-onyx-900'
                    )}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setError(null);
                    }}
                    className={cn(
                      'flex-1 rounded-lg py-2.5 text-xs font-bold tracking-wide transition',
                      mode === 'signup'
                        ? 'bg-white text-onyx-900 shadow-sm ring-1 ring-gold-300/80'
                        : 'text-[#7B6E5A] hover:text-onyx-900'
                    )}
                  >
                    Create Account
                  </button>
                </div>

                <div className="mb-5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-gold-700">
                    {mode === 'login' ? 'Private Concierge' : 'New Registration'}
                  </p>
                  <h2 className="mt-1 font-display text-3xl font-bold text-onyx-900">
                    {mode === 'login' ? 'Member Access' : 'Join AutoScan AI'}
                  </h2>
                  <p className="mt-1 text-xs text-[#6B6152]">
                    {mode === 'login'
                      ? 'Sign in to scan vehicles, check safety & download claim reports.'
                      : 'Register once to link your vehicle, policy & Digital Twin.'}
                  </p>
                </div>

                {error && (
                  <div className="mb-4 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {mode === 'signup' && (
                    <div>
                      <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#6B6152]">
                        Full Name
                      </label>
                      <div className="relative">
                        <User className="absolute left-3.5 top-3 h-4 w-4 text-gold-600" />
                        <input
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          required
                          placeholder="e.g. Karthik Subramanian"
                          className="app-input w-full rounded-xl py-2.5 pl-10 pr-3.5 text-sm"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#6B6152]">
                      {mode === 'login' ? 'Email or Username' : 'Email Address'}
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-3 h-4 w-4 text-gold-600" />
                      <input
                        type={mode === 'login' ? 'text' : 'email'}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        placeholder={mode === 'login' ? 'you@example.com or your name' : 'you@example.com'}
                        className="app-input w-full rounded-xl py-2.5 pl-10 pr-3.5 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#6B6152]">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-3 h-4 w-4 text-gold-600" />
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        minLength={6}
                        placeholder="••••••••"
                        className="app-input w-full rounded-xl py-2.5 pl-10 pr-3.5 text-sm"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="gold-gradient mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold tracking-wide text-white transition hover:brightness-105 disabled:opacity-50"
                  >
                    {submitting
                      ? 'Authenticating...'
                      : mode === 'login'
                      ? 'Enter Private Suite'
                      : 'Create Account & Setup Vehicle'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                <div className="my-5 flex items-center gap-3 text-[10px] font-bold uppercase tracking-widest text-[#A09278]">
                  <div className="h-px flex-1 bg-[#E8DEC5]" />
                  <span>OR</span>
                  <div className="h-px flex-1 bg-[#E8DEC5]" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#DDD0B5] bg-[#FCF9F2] py-2.5 text-sm font-bold text-onyx-900 shadow-sm transition hover:bg-gold-100/70 disabled:opacity-50"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24">
                    <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.6l3-3C17.3 1.9 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.5 2.7C6 7.2 8.7 5 12 5z" />
                    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z" />
                    <path fill="#FBBC05" d="M5.1 14.9c-.2-.8-.4-1.8-.4-2.9s.1-2.1.4-2.9L1.6 6.4C.6 8.3 0 10.6 0 12s.6 3.7 1.6 5.6l3.5-2.7z" />
                    <path fill="#34A853" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.3 0-6-2.2-7-5.2L1.5 15.8C3.4 19.6 7.3 23 12 23z" />
                  </svg>
                  Continue with Google
                </button>
              </div>

              {/* Subtle Gilded Trust Footer */}
              <div className="flex items-center justify-between border-t border-[#EFE7D5] bg-[#FCF9F2] px-7 py-3 text-[10px] font-bold uppercase tracking-wider text-gold-700">
                <span>6-Layer Spam Shield</span>
                <span>·</span>
                <span>₹ INR Zero-Dep</span>
                <span>·</span>
                <span>Instant PDF</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

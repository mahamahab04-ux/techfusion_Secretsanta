import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut as fbSignOut } from 'firebase/auth';
import { getFirebaseServices } from '../services/firebase';
import {
  createUserProfile,
  getUserProfile,
  subscribeBookings,
  subscribeDocuments,
  subscribeDrafts,
  subscribeOrders,
  subscribeOwnerClaims,
  subscribeUserProfile,
  subscribeVehicles,
  updateUserProfile,
} from '../services/db';
import {
  getLocalSession,
  LOCAL_KEYS,
  localListBookings,
  localListClaims,
  localListDocuments,
  localListDrafts,
  localListOrders,
  localListVehicles,
  localSignOut,
  subscribeLocalKey,
  type LocalAuthUser,
} from '../services/localStore';
import type {
  AssessmentDraft,
  CartItem,
  ClaimRecord,
  MechanicBooking,
  MechanicShop,
  PartsOrder,
  PartTier,
  SparePartProduct,
  UserProfile,
  VaultDocument,
  Vehicle,
} from '../types';

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}

export interface AuthUserLike {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL?: string | null;
}

interface AppContextValue {
  firebaseConfigured: boolean;
  firebaseProjectId: string | null;
  authUser: AuthUserLike | null;
  authLoading: boolean;
  isAdjusterClaim: boolean;
  profile: UserProfile | null;
  vehicles: Vehicle[];
  activeVehicle: Vehicle | null;
  claims: ClaimRecord[];
  activeClaimForFlow: ClaimRecord | null;
  setActiveClaimForFlow: (claim: ClaimRecord | null) => void;
  drafts: AssessmentDraft[];
  orders: PartsOrder[];
  bookings: MechanicBooking[];
  documents: VaultDocument[];
  pendingDraftToLoad: AssessmentDraft | null;
  setPendingDraftToLoad: (draft: AssessmentDraft | null) => void;
  selectedMechanicForClaim: MechanicShop | null;
  setSelectedMechanicForClaim: (shop: MechanicShop | null) => void;
  setActiveVehicleId: (id: string) => Promise<void>;
  refreshLocalAuth: (user: LocalAuthUser | null) => Promise<void>;
  // Cart
  cart: CartItem[];
  addToCart: (product: SparePartProduct, tier: PartTier, linkedClaimPartId?: string) => void;
  removeFromCart: (productId: string, tier: PartTier) => void;
  updateCartQty: (productId: string, tier: PartTier, qty: number) => void;
  clearCart: () => void;
  cartCount: number;
  cartTotalInr: number;
  // Theme & UI overlays
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  chatOpen: boolean;
  setChatOpen: (open: boolean) => void;
  setupModalOpen: boolean;
  setSetupModalOpen: (open: boolean) => void;
  toasts: ToastItem[];
  notify: (title: string, message?: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
  performSignOut: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const fb = getFirebaseServices();
  const [authUser, setAuthUser] = useState<AuthUserLike | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [isAdjusterClaim, setIsAdjusterClaim] = useState<boolean>(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [activeClaimForFlow, setActiveClaimForFlow] = useState<ClaimRecord | null>(null);
  const [drafts, setDrafts] = useState<AssessmentDraft[]>([]);
  const [orders, setOrders] = useState<PartsOrder[]>([]);
  const [bookings, setBookings] = useState<MechanicBooking[]>([]);
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [pendingDraftToLoad, setPendingDraftToLoad] = useState<AssessmentDraft | null>(null);
  const [selectedMechanicForClaim, setSelectedMechanicForClaim] = useState<MechanicShop | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('autoscan_theme_v2');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [chatOpen, setChatOpen] = useState(false);
  const [setupModalOpen, setSetupModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('autoscan_theme_v2', theme);
  }, [theme]);

  const notify = useCallback(
    (title: string, message?: string, tone: ToastItem['tone'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const hydrateUserProfile = useCallback(async (user: AuthUserLike) => {
    try {
      const existing = await getUserProfile(user.uid);
      if (!existing) {
        const now = new Date().toISOString();
        const newProfile: UserProfile = {
          uid: user.uid,
          displayName: user.displayName || user.email?.split('@')[0] || 'Driver',
          email: user.email || '',
          phone: '',
          address: '',
          city: '',
          state: 'Tamil Nadu',
          licenseNumber: '',
          emergencyContact: '',
          role: 'owner',
          onboardingComplete: false,
          photoURL: user.photoURL || undefined,
          theme: 'dark',
          createdAt: now,
          updatedAt: now,
        };
        await createUserProfile(newProfile);
        setProfile(newProfile);
      } else {
        setProfile(existing);
      }
    } catch (err) {
      console.error('Failed to hydrate profile:', err);
    }
  }, []);

  const refreshLocalAuth = useCallback(
    async (user: LocalAuthUser | null) => {
      if (user) {
        const u: AuthUserLike = {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL || null,
        };
        // Hydrate profile AND all saved collections synchronously BEFORE navigating
        // so returning users go straight to /dashboard instead of flashing /onboarding!
        await hydrateUserProfile(u);
        setVehicles(localListVehicles(u.uid));
        setClaims(localListClaims(u.uid));
        setDrafts(localListDrafts(u.uid));
        setOrders(localListOrders(u.uid));
        setBookings(localListBookings(u.uid));
        setDocuments(localListDocuments(u.uid));
        setIsAdjusterClaim(true);
        setAuthUser(u);
      } else {
        setAuthUser(null);
        setProfile(null);
        setVehicles([]);
        setClaims([]);
        setDrafts([]);
        setOrders([]);
        setBookings([]);
        setDocuments([]);
        setIsAdjusterClaim(false);
      }
    },
    [hydrateUserProfile]
  );

  // Auth listener (Firebase when configured, Local session otherwise)
  useEffect(() => {
    const { auth, configured } = getFirebaseServices();
    if (!configured || !auth) {
      const session = getLocalSession();
      if (session) {
        refreshLocalAuth(session).finally(() => setAuthLoading(false));
      } else {
        setAuthLoading(false);
      }
      const unsubLocal = subscribeLocalKey(LOCAL_KEYS.session, () => {
        refreshLocalAuth(getLocalSession());
      });
      return () => unsubLocal();
    }

    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setAuthUser(user);
        try {
          const token = await user.getIdTokenResult();
          setIsAdjusterClaim(token.claims.role === 'adjuster' || token.claims.adjuster === true);
        } catch {
          setIsAdjusterClaim(false);
        }
        await hydrateUserProfile(user);
      } else {
        setAuthUser(null);
        setProfile(null);
        setVehicles([]);
        setClaims([]);
        setDrafts([]);
        setOrders([]);
        setBookings([]);
        setDocuments([]);
        setIsAdjusterClaim(false);
      }
      setAuthLoading(false);
    });

    return () => unsub();
  }, [hydrateUserProfile, refreshLocalAuth]);

  // Real-time data subscriptions (Firestore onSnapshot or local BroadcastChannel)
  useEffect(() => {
    if (!authUser) return;
    const unsubs = [
      subscribeUserProfile(authUser.uid, (p) => {
        if (p) setProfile(p);
      }),
      subscribeVehicles(authUser.uid, setVehicles),
      subscribeOwnerClaims(authUser.uid, (list) => {
        setClaims(list);
        setActiveClaimForFlow((curr) => {
          if (curr) {
            const updated = list.find((c) => c.id === curr.id);
            return updated || curr;
          }
          return list[0] ?? null;
        });
      }),
      subscribeDrafts(authUser.uid, setDrafts),
      subscribeOrders(authUser.uid, setOrders),
      subscribeBookings(authUser.uid, setBookings),
      subscribeDocuments(authUser.uid, setDocuments),
    ];
    return () => unsubs.forEach((u) => u());
  }, [authUser]);

  const activeVehicle = useMemo(() => {
    if (!vehicles.length) return null;
    if (profile?.activeVehicleId) {
      const match = vehicles.find((v) => v.id === profile.activeVehicleId);
      if (match) return match;
    }
    return vehicles[0];
  }, [vehicles, profile?.activeVehicleId]);

  const setActiveVehicleId = useCallback(
    async (id: string) => {
      if (!authUser) return;
      try {
        await updateUserProfile(authUser.uid, { activeVehicleId: id });
        notify('Active vehicle updated', 'Diagrams, parts, and mechanics refreshed.', 'success');
      } catch (err) {
        notify('Update failed', err instanceof Error ? err.message : 'Unable to switch vehicle', 'error');
      }
    },
    [authUser, notify]
  );

  const addToCart = useCallback(
    (product: SparePartProduct, tier: PartTier, linkedClaimPartId?: string) => {
      setCart((prev) => {
        const idx = prev.findIndex((i) => i.product.id === product.id && i.tier === tier);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
          return next;
        }
        return [...prev, { product, tier, quantity: 1, linkedClaimPartId }];
      });
      notify('Added to parts cart', `${product.name} (${tier.toUpperCase()})`, 'success');
    },
    [notify]
  );

  const removeFromCart = useCallback((productId: string, tier: PartTier) => {
    setCart((prev) => prev.filter((i) => !(i.product.id === productId && i.tier === tier)));
  }, []);

  const updateCartQty = useCallback((productId: string, tier: PartTier, qty: number) => {
    setCart((prev) =>
      qty <= 0
        ? prev.filter((i) => !(i.product.id === productId && i.tier === tier))
        : prev.map((i) => (i.product.id === productId && i.tier === tier ? { ...i, quantity: qty } : i))
    );
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const cartCount = useMemo(() => cart.reduce((s, i) => s + i.quantity, 0), [cart]);
  const cartTotalInr = useMemo(
    () => cart.reduce((s, i) => s + i.product.tiers[i.tier].priceInr * i.quantity, 0),
    [cart]
  );

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  const performSignOut = useCallback(async () => {
    const { auth, configured } = getFirebaseServices();
    if (configured && auth) {
      await fbSignOut(auth);
    } else {
      localSignOut();
    }
    setCart([]);
    setActiveClaimForFlow(null);
    setSelectedMechanicForClaim(null);
  }, []);

  const value: AppContextValue = {
    firebaseConfigured: fb.configured,
    firebaseProjectId: fb.projectId,
    authUser,
    authLoading,
    isAdjusterClaim,
    profile,
    vehicles,
    activeVehicle,
    claims,
    activeClaimForFlow,
    setActiveClaimForFlow,
    drafts,
    orders,
    bookings,
    documents,
    pendingDraftToLoad,
    setPendingDraftToLoad,
    selectedMechanicForClaim,
    setSelectedMechanicForClaim,
    setActiveVehicleId,
    refreshLocalAuth,
    cart,
    addToCart,
    removeFromCart,
    updateCartQty,
    clearCart,
    cartCount,
    cartTotalInr,
    theme,
    toggleTheme,
    chatOpen,
    setChatOpen,
    setupModalOpen,
    setSetupModalOpen,
    toasts,
    notify,
    dismissToast,
    performSignOut,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

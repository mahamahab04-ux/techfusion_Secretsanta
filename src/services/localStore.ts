import type {
  AssessmentDraft,
  ClaimRecord,
  MechanicBooking,
  PartsOrder,
  UserProfile,
  VaultDocument,
  Vehicle,
} from '../types';

export interface LocalAuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
}

interface LocalAccountRecord {
  uid: string;
  email: string;
  passwordHash: string;
  displayName: string;
  photoURL?: string;
}

const KEYS = {
  accounts: 'autoscan_local_accounts_v1',
  session: 'autoscan_local_session_v1',
  profiles: 'autoscan_local_profiles_v1',
  vehicles: 'autoscan_local_vehicles_v1',
  claims: 'autoscan_local_claims_v1',
  drafts: 'autoscan_local_drafts_v1',
  orders: 'autoscan_local_orders_v1',
  bookings: 'autoscan_local_bookings_v1',
  documents: 'autoscan_local_documents_v1',
  hashes: 'autoscan_local_hashes_v1',
};

const listeners = new Set<(key: string) => void>();
let bc: BroadcastChannel | null = null;
try {
  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel('autoscan_local_sync');
    bc.onmessage = (ev) => {
      if (ev.data?.key) listeners.forEach((fn) => fn(ev.data.key));
    };
  }
} catch {
  bc = null;
}

function emit(key: string) {
  listeners.forEach((fn) => fn(key));
  try {
    bc?.postMessage({ key });
  } catch {
    // ignore
  }
}

export function subscribeLocalKey(key: string, cb: () => void): () => void {
  const handler = (changed: string) => {
    if (changed === key || changed === '*') cb();
  };
  listeners.add(handler);
  return () => {
    listeners.delete(handler);
  };
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    emit(key);
  } catch (err) {
    console.warn(`[AutoScan LocalStore] Storage write skipped for ${key}:`, err);
    throw new Error('Browser storage is full. Delete old vehicles/drafts or connect Firebase Storage.');
  }
}

function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
  }
  return (h >>> 0).toString(16);
}

/* ==================== LOCAL AUTH ==================== */
export function getLocalSession(): LocalAuthUser | null {
  return readJson<LocalAuthUser | null>(KEYS.session, null);
}

export function localSignUp(email: string, password: string, displayName: string): LocalAuthUser {
  const norm = email.trim().toLowerCase();
  const accounts = readJson<Record<string, LocalAccountRecord>>(KEYS.accounts, {});
  if (accounts[norm]) {
    throw new Error('An account already exists with this email. Switch to Sign In.');
  }
  const uid = `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const rec: LocalAccountRecord = {
    uid,
    email: norm,
    passwordHash: simpleHash(`${norm}:${password}`),
    displayName: displayName.trim() || norm.split('@')[0],
  };
  accounts[norm] = rec;
  writeJson(KEYS.accounts, accounts);
  const user: LocalAuthUser = { uid, email: norm, displayName: rec.displayName };
  writeJson(KEYS.session, user);
  return user;
}

export function localSignIn(emailOrUsername: string, password: string): LocalAuthUser {
  const norm = emailOrUsername.trim().toLowerCase();
  const accounts = readJson<Record<string, LocalAccountRecord>>(KEYS.accounts, {});
  let rec = accounts[norm];
  // Also allow returning users to sign in with their saved username / display name
  if (!rec) {
    rec = Object.values(accounts).find(
      (acc) => acc.displayName.trim().toLowerCase() === norm
    ) as LocalAccountRecord;
  }
  if (!rec || rec.passwordHash !== simpleHash(`${rec.email}:${password}`)) {
    throw new Error('Invalid email/username or password. Please check your details or create an account first.');
  }
  const user: LocalAuthUser = {
    uid: rec.uid,
    email: rec.email,
    displayName: rec.displayName,
    photoURL: rec.photoURL,
  };
  writeJson(KEYS.session, user);
  return user;
}

export function localGoogleSignIn(): LocalAuthUser {
  const email = 'driver@autoscan.ai';
  const accounts = readJson<Record<string, LocalAccountRecord>>(KEYS.accounts, {});
  let rec = accounts[email];
  if (!rec) {
    rec = {
      uid: 'usr-google-demo',
      email,
      passwordHash: '',
      displayName: 'AutoScan Driver',
    };
    accounts[email] = rec;
    writeJson(KEYS.accounts, accounts);
  }
  const user: LocalAuthUser = { uid: rec.uid, email: rec.email, displayName: rec.displayName };
  writeJson(KEYS.session, user);
  return user;
}

export function localSignOut(): void {
  localStorage.removeItem(KEYS.session);
  emit(KEYS.session);
}

/* ==================== LOCAL PROFILE ==================== */
export function localGetProfile(uid: string): UserProfile | null {
  const all = readJson<Record<string, UserProfile>>(KEYS.profiles, {});
  return all[uid] ?? null;
}

export function localSaveProfile(profile: UserProfile): void {
  const all = readJson<Record<string, UserProfile>>(KEYS.profiles, {});
  all[profile.uid] = profile;
  writeJson(KEYS.profiles, all);
}

export function localUpdateProfile(uid: string, patch: Partial<UserProfile>): void {
  const all = readJson<Record<string, UserProfile>>(KEYS.profiles, {});
  if (!all[uid]) return;
  all[uid] = { ...all[uid], ...patch, updatedAt: new Date().toISOString() };
  writeJson(KEYS.profiles, all);
}

/* ==================== LOCAL VEHICLES ==================== */
export function localListVehicles(uid: string): Vehicle[] {
  const all = readJson<Vehicle[]>(KEYS.vehicles, []);
  return all.filter((v) => v.ownerId === uid).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function localSaveVehicle(vehicle: Vehicle): void {
  const all = readJson<Vehicle[]>(KEYS.vehicles, []);
  const next = all.filter((v) => v.id !== vehicle.id);
  next.unshift(vehicle);
  writeJson(KEYS.vehicles, next);
}

export function localDeleteVehicle(vehicleId: string): void {
  const all = readJson<Vehicle[]>(KEYS.vehicles, []);
  writeJson(KEYS.vehicles, all.filter((v) => v.id !== vehicleId));
}

/* ==================== LOCAL PHOTO HASHES ==================== */
export interface LocalHashEntry {
  dHash: string;
  ownerId: string;
  vehicleId: string;
  kind: 'baseline' | 'claim';
  claimId?: string;
}

export function localLookupHash(dHash: string): LocalHashEntry | null {
  const map = readJson<Record<string, LocalHashEntry>>(KEYS.hashes, {});
  return map[dHash] ?? null;
}

export function localRegisterHash(entry: LocalHashEntry): void {
  const map = readJson<Record<string, LocalHashEntry>>(KEYS.hashes, {});
  if (!map[entry.dHash]) {
    map[entry.dHash] = entry;
    writeJson(KEYS.hashes, map);
  }
}

/* ==================== LOCAL CLAIMS ==================== */
export function localListClaims(ownerId?: string): ClaimRecord[] {
  const all = readJson<ClaimRecord[]>(KEYS.claims, []);
  const filtered = ownerId ? all.filter((c) => c.ownerId === ownerId) : all;
  return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function localSaveClaim(claim: ClaimRecord): void {
  const all = readJson<ClaimRecord[]>(KEYS.claims, []);
  const next = all.filter((c) => c.id !== claim.id);
  next.unshift(claim);
  writeJson(KEYS.claims, next);
}

export function localUpdateClaim(claimId: string, updater: (c: ClaimRecord) => ClaimRecord): void {
  const all = readJson<ClaimRecord[]>(KEYS.claims, []);
  const next = all.map((c) => (c.id === claimId ? updater(c) : c));
  writeJson(KEYS.claims, next);
}

/* ==================== LOCAL DRAFTS ==================== */
export function localListDrafts(uid: string): AssessmentDraft[] {
  return readJson<AssessmentDraft[]>(KEYS.drafts, [])
    .filter((d) => d.ownerId === uid)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function localSaveDraft(draft: AssessmentDraft): void {
  const all = readJson<AssessmentDraft[]>(KEYS.drafts, []).filter((d) => d.id !== draft.id);
  all.unshift(draft);
  writeJson(KEYS.drafts, all);
}

export function localDeleteDraft(id: string): void {
  writeJson(KEYS.drafts, readJson<AssessmentDraft[]>(KEYS.drafts, []).filter((d) => d.id !== id));
}

/* ==================== LOCAL ORDERS ==================== */
export function localListOrders(uid: string): PartsOrder[] {
  return readJson<PartsOrder[]>(KEYS.orders, [])
    .filter((o) => o.ownerId === uid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function localSaveOrder(order: PartsOrder): void {
  const all = readJson<PartsOrder[]>(KEYS.orders, []).filter((o) => o.id !== order.id);
  all.unshift(order);
  writeJson(KEYS.orders, all);
}

/* ==================== LOCAL BOOKINGS ==================== */
export function localListBookings(uid: string): MechanicBooking[] {
  return readJson<MechanicBooking[]>(KEYS.bookings, [])
    .filter((b) => b.ownerId === uid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function localSaveBooking(booking: MechanicBooking): void {
  const all = readJson<MechanicBooking[]>(KEYS.bookings, []).filter((b) => b.id !== booking.id);
  all.unshift(booking);
  writeJson(KEYS.bookings, all);
}

export function localDeleteBooking(id: string): void {
  writeJson(KEYS.bookings, readJson<MechanicBooking[]>(KEYS.bookings, []).filter((b) => b.id !== id));
}

/* ==================== LOCAL DOCUMENTS ==================== */
export function localListDocuments(uid: string): VaultDocument[] {
  return readJson<VaultDocument[]>(KEYS.documents, [])
    .filter((d) => d.ownerId === uid)
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export function localSaveDocument(doc: VaultDocument): void {
  const all = readJson<VaultDocument[]>(KEYS.documents, []).filter((d) => d.id !== doc.id);
  all.unshift(doc);
  writeJson(KEYS.documents, all);
}

export function localDeleteDocument(id: string): void {
  writeJson(KEYS.documents, readJson<VaultDocument[]>(KEYS.documents, []).filter((d) => d.id !== id));
}

export const LOCAL_KEYS = KEYS;

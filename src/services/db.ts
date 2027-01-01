import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { getFirebaseServices } from './firebase';
import {
  LOCAL_KEYS,
  localDeleteBooking,
  localDeleteDocument,
  localDeleteDraft,
  localDeleteVehicle,
  localGetProfile,
  localListBookings,
  localListClaims,
  localListDocuments,
  localListDrafts,
  localListOrders,
  localListVehicles,
  localLookupHash,
  localRegisterHash,
  localSaveBooking,
  localSaveClaim,
  localSaveDocument,
  localSaveDraft,
  localSaveOrder,
  localSaveProfile,
  localSaveVehicle,
  localUpdateClaim,
  localUpdateProfile,
  subscribeLocalKey,
} from './localStore';
import { fileToDataUrl } from './forensics';
import type {
  AssessmentDraft,
  ClaimRecord,
  ClaimStatus,
  MechanicBooking,
  PartsOrder,
  UserProfile,
  VaultDocument,
  Vehicle,
} from '../types';

function useLocal() {
  return !getFirebaseServices().configured;
}

function requireDb() {
  const { db } = getFirebaseServices();
  if (!db) throw new Error('Firebase Firestore is not configured.');
  return db;
}

function requireStorage() {
  const { storage } = getFirebaseServices();
  if (!storage) throw new Error('Firebase Storage is not configured.');
  return storage;
}

function cleanUndefined<T>(input: T): T {
  if (input === null || typeof input !== 'object') return input;
  if (Array.isArray(input)) {
    return input.map((v) => cleanUndefined(v)) as unknown as T;
  }
  const proto = Object.getPrototypeOf(input);
  if (proto !== Object.prototype && proto !== null) {
    return input;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = cleanUndefined(v);
    }
  }
  return out as T;
}

export async function uploadFileToStorage(path: string, blob: Blob): Promise<string> {
  if (useLocal()) {
    // Store compressed data URL directly so photos render smoothly without cloud setup
    return fileToDataUrl(blob);
  }
  const storage = requireStorage();
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, blob, { contentType: blob.type || 'image/jpeg' });
  return getDownloadURL(storageRef);
}

/* ==================== USER PROFILE ==================== */
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (useLocal()) return localGetProfile(uid);
  const db = requireDb();
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? (snap.data() as UserProfile) : null;
}

export function subscribeUserProfile(
  uid: string,
  cb: (profile: UserProfile | null) => void
): Unsubscribe {
  if (useLocal()) {
    cb(localGetProfile(uid));
    return subscribeLocalKey(LOCAL_KEYS.profiles, () => cb(localGetProfile(uid)));
  }
  const db = requireDb();
  return onSnapshot(doc(db, 'users', uid), (snap) => {
    cb(snap.exists() ? (snap.data() as UserProfile) : null);
  });
}

export async function createUserProfile(profile: UserProfile): Promise<void> {
  if (useLocal()) {
    localSaveProfile({ ...profile, role: 'owner' });
    return;
  }
  const db = requireDb();
  await setDoc(
    doc(db, 'users', profile.uid),
    cleanUndefined({
      ...profile,
      role: 'owner',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<Omit<UserProfile, 'uid' | 'role'>>
): Promise<void> {
  if (useLocal()) {
    localUpdateProfile(uid, patch);
    return;
  }
  const db = requireDb();
  await updateDoc(
    doc(db, 'users', uid),
    cleanUndefined({
      ...patch,
      updatedAt: serverTimestamp(),
    })
  );
}

/* ==================== VEHICLES ==================== */
export function subscribeVehicles(
  uid: string,
  cb: (vehicles: Vehicle[]) => void
): Unsubscribe {
  if (useLocal()) {
    cb(localListVehicles(uid));
    return subscribeLocalKey(LOCAL_KEYS.vehicles, () => cb(localListVehicles(uid)));
  }
  const db = requireDb();
  const q = query(collection(db, 'users', uid, 'vehicles'), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => d.data() as Vehicle));
  });
}

export async function saveVehicle(uid: string, vehicle: Vehicle): Promise<void> {
  if (useLocal()) {
    const cleanVeh: Vehicle = {
      ...vehicle,
      baselinePhotos: vehicle.baselinePhotos.map(({ previewDataUrl: _p, elaDataUrl: _e, ...rest }) => rest),
    };
    localSaveVehicle(cleanVeh);
    return;
  }
  const db = requireDb();
  const sanitized = {
    ...vehicle,
    baselinePhotos: vehicle.baselinePhotos.map(({ previewDataUrl: _p, elaDataUrl: _e, ...rest }) => rest),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'users', uid, 'vehicles', vehicle.id), cleanUndefined(sanitized));
}

export async function deleteVehicle(uid: string, vehicleId: string): Promise<void> {
  if (useLocal()) {
    localDeleteVehicle(vehicleId);
    return;
  }
  const db = requireDb();
  await deleteDoc(doc(db, 'users', uid, 'vehicles', vehicleId));
}

/* ==================== ANTI-FRAUD HASH REGISTRY ==================== */
export async function lookupPhotoHash(dHash: string): Promise<{
  dHash: string;
  kind: 'baseline' | 'claim';
  claimId?: string;
  ownerId: string;
} | null> {
  if (useLocal()) return localLookupHash(dHash);
  try {
    const db = requireDb();
    const snap = await getDoc(doc(db, 'photoHashes', dHash));
    if (!snap.exists()) return null;
    return snap.data() as {
      dHash: string;
      kind: 'baseline' | 'claim';
      claimId?: string;
      ownerId: string;
    };
  } catch {
    return null;
  }
}

export async function registerPhotoHash(params: {
  dHash: string;
  ownerId: string;
  vehicleId: string;
  kind: 'baseline' | 'claim';
  claimId?: string;
}): Promise<void> {
  if (!params.dHash || params.dHash === '0000000000000000') return;
  if (useLocal()) {
    localRegisterHash(params);
    return;
  }
  try {
    const db = requireDb();
    await setDoc(doc(db, 'photoHashes', params.dHash), {
      dHash: params.dHash,
      ownerId: params.ownerId,
      vehicleId: params.vehicleId,
      kind: params.kind,
      claimId: params.claimId || '',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Immutable doc already exists (duplicate collision)
  }
}

/* ==================== CLAIMS (REAL-TIME) ==================== */
export function subscribeOwnerClaims(
  uid: string,
  cb: (claims: ClaimRecord[]) => void
): Unsubscribe {
  if (useLocal()) {
    cb(localListClaims(uid));
    return subscribeLocalKey(LOCAL_KEYS.claims, () => cb(localListClaims(uid)));
  }
  const db = requireDb();
  const q = query(
    collection(db, 'claims'),
    where('ownerId', '==', uid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => d.data() as ClaimRecord));
  });
}

export function subscribeAllClaimsForAdjuster(
  cb: (claims: ClaimRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (useLocal()) {
    cb(localListClaims());
    return subscribeLocalKey(LOCAL_KEYS.claims, () => cb(localListClaims()));
  }
  const db = requireDb();
  const q = query(collection(db, 'claims'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as ClaimRecord)),
    (err) => onError?.(err)
  );
}

export async function createClaim(claim: ClaimRecord): Promise<void> {
  if (useLocal()) {
    const cleanClaim: ClaimRecord = {
      ...claim,
      uploadedPhotos: claim.uploadedPhotos.map(({ previewDataUrl: _p, elaDataUrl: _e, ...rest }) => rest),
      // Avoid duplicating large base64 photo strings inside every damageItem in localStorage
      damageItems: claim.damageItems.map(({ photoUrl, ...rest }) => ({
        ...rest,
        ...(photoUrl && /^https?:\/\//i.test(photoUrl) ? { photoUrl } : {}),
      })),
    };
    localSaveClaim(cleanClaim);
    return;
  }
  const db = requireDb();
  const sanitized = {
    ...claim,
    uploadedPhotos: claim.uploadedPhotos.map(({ previewDataUrl: _p, elaDataUrl: _e, ...rest }) => rest),
    damageItems: claim.damageItems.map(({ photoUrl, ...rest }) => ({
      ...rest,
      ...(photoUrl && /^https?:\/\//i.test(photoUrl) ? { photoUrl } : {}),
    })),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'claims', claim.id), cleanUndefined(sanitized));
}

export async function updateClaimByAdjuster(
  claimId: string,
  patch: {
    status: ClaimStatus;
    adjusterDecision?: 'approved' | 'rejected' | 'rescan_requested';
    adjusterNotes?: string;
    reviewedBy: string;
    timelineEntryLabel: string;
    existingTimeline: ClaimRecord['timeline'];
  }
): Promise<void> {
  const nowIso = new Date().toISOString();
  if (useLocal()) {
    localUpdateClaim(claimId, (c) => ({
      ...c,
      status: patch.status,
      ...(patch.adjusterDecision ? { adjusterDecision: patch.adjusterDecision } : {}),
      ...(patch.adjusterNotes !== undefined ? { adjusterNotes: patch.adjusterNotes } : {}),
      reviewedBy: patch.reviewedBy,
      reviewedAt: nowIso,
      updatedAt: nowIso,
      timeline: [
        ...c.timeline,
        {
          status: patch.status,
          label: patch.timelineEntryLabel,
          timestamp: nowIso,
          actor: patch.reviewedBy,
          note: patch.adjusterNotes,
        },
      ],
    }));
    return;
  }
  const db = requireDb();
  await updateDoc(
    doc(db, 'claims', claimId),
    cleanUndefined({
      status: patch.status,
      ...(patch.adjusterDecision ? { adjusterDecision: patch.adjusterDecision } : {}),
      ...(patch.adjusterNotes !== undefined ? { adjusterNotes: patch.adjusterNotes } : {}),
      reviewedBy: patch.reviewedBy,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      timeline: [
        ...patch.existingTimeline,
        {
          status: patch.status,
          label: patch.timelineEntryLabel,
          timestamp: nowIso,
          actor: patch.reviewedBy,
          ...(patch.adjusterNotes ? { note: patch.adjusterNotes } : {}),
        },
      ],
    })
  );
}

export async function linkOrderToClaim(claimId: string, orderId: string): Promise<void> {
  if (useLocal()) {
    localUpdateClaim(claimId, (c) => ({
      ...c,
      linkedOrderId: orderId,
      updatedAt: new Date().toISOString(),
    }));
    return;
  }
  const db = requireDb();
  await updateDoc(doc(db, 'claims', claimId), {
    linkedOrderId: orderId,
    updatedAt: serverTimestamp(),
  });
}

/* ==================== DRAFTS ==================== */
export function subscribeDrafts(
  uid: string,
  cb: (drafts: AssessmentDraft[]) => void
): Unsubscribe {
  if (useLocal()) {
    cb(localListDrafts(uid));
    return subscribeLocalKey(LOCAL_KEYS.drafts, () => cb(localListDrafts(uid)));
  }
  const db = requireDb();
  const q = query(collection(db, 'users', uid, 'drafts'), orderBy('updatedAt', 'desc'));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => d.data() as AssessmentDraft)));
}

export async function saveDraft(uid: string, draft: AssessmentDraft): Promise<void> {
  if (useLocal()) {
    localSaveDraft({
      ...draft,
      uploadedPhotos: draft.uploadedPhotos.map(({ previewDataUrl: _p, elaDataUrl: _e, ...r }) => r),
      updatedAt: new Date().toISOString(),
    });
    return;
  }
  const db = requireDb();
  const clean = {
    ...draft,
    uploadedPhotos: draft.uploadedPhotos.map(({ previewDataUrl: _p, elaDataUrl: _e, ...r }) => r),
    damageItems: draft.damageItems.map(({ photoUrl, ...rest }) => ({
      ...rest,
      ...(photoUrl && /^https?:\/\//i.test(photoUrl) ? { photoUrl } : {}),
    })),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'users', uid, 'drafts', draft.id), cleanUndefined(clean));
}

export async function deleteDraft(uid: string, draftId: string): Promise<void> {
  if (useLocal()) {
    localDeleteDraft(draftId);
    return;
  }
  const db = requireDb();
  await deleteDoc(doc(db, 'users', uid, 'drafts', draftId));
}

/* ==================== PARTS ORDERS ==================== */
export function subscribeOrders(
  uid: string,
  cb: (orders: PartsOrder[]) => void
): Unsubscribe {
  if (useLocal()) {
    cb(localListOrders(uid));
    return subscribeLocalKey(LOCAL_KEYS.orders, () => cb(localListOrders(uid)));
  }
  const db = requireDb();
  const q = query(collection(db, 'users', uid, 'orders'), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => d.data() as PartsOrder)));
}

export async function createOrder(uid: string, order: PartsOrder): Promise<void> {
  if (useLocal()) {
    localSaveOrder({ ...order, status: 'placed' });
    return;
  }
  const db = requireDb();
  await setDoc(
    doc(db, 'users', uid, 'orders', order.id),
    cleanUndefined({
      ...order,
      status: 'placed',
      createdAt: serverTimestamp(),
    })
  );
}

/* ==================== MECHANIC BOOKINGS ==================== */
export function subscribeBookings(
  uid: string,
  cb: (bookings: MechanicBooking[]) => void
): Unsubscribe {
  if (useLocal()) {
    cb(localListBookings(uid));
    return subscribeLocalKey(LOCAL_KEYS.bookings, () => cb(localListBookings(uid)));
  }
  const db = requireDb();
  const q = query(collection(db, 'users', uid, 'bookings'), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => d.data() as MechanicBooking)));
}

export async function createBooking(uid: string, booking: MechanicBooking): Promise<void> {
  if (useLocal()) {
    localSaveBooking(booking);
    return;
  }
  const db = requireDb();
  await setDoc(
    doc(db, 'users', uid, 'bookings', booking.id),
    cleanUndefined({
      ...booking,
      createdAt: serverTimestamp(),
    })
  );
}

export async function deleteBooking(uid: string, bookingId: string): Promise<void> {
  if (useLocal()) {
    localDeleteBooking(bookingId);
    return;
  }
  const db = requireDb();
  await deleteDoc(doc(db, 'users', uid, 'bookings', bookingId));
}

/* ==================== DOCUMENT VAULT ==================== */
export function subscribeDocuments(
  uid: string,
  cb: (docs: VaultDocument[]) => void
): Unsubscribe {
  if (useLocal()) {
    cb(localListDocuments(uid));
    return subscribeLocalKey(LOCAL_KEYS.documents, () => cb(localListDocuments(uid)));
  }
  const db = requireDb();
  const q = query(collection(db, 'users', uid, 'documents'), orderBy('uploadedAt', 'desc'));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => d.data() as VaultDocument)));
}

export async function saveDocument(uid: string, vaultDoc: VaultDocument): Promise<void> {
  if (useLocal()) {
    localSaveDocument(vaultDoc);
    return;
  }
  const db = requireDb();
  await setDoc(
    doc(db, 'users', uid, 'documents', vaultDoc.id),
    cleanUndefined({
      ...vaultDoc,
      uploadedAt: serverTimestamp(),
    })
  );
}

export async function deleteDocument(uid: string, docId: string): Promise<void> {
  if (useLocal()) {
    localDeleteDocument(docId);
    return;
  }
  const db = requireDb();
  await deleteDoc(doc(db, 'users', uid, 'documents', docId));
}

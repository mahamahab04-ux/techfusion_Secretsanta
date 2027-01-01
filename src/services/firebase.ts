import { initializeApp, getApps, deleteApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

export interface FirebaseConfigValues {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
}

const RUNTIME_FB_STORAGE_KEY = 'autoscan_firebase_config_v1';

export function getEnvFirebaseConfig(): FirebaseConfigValues | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim();
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim();
  const storageBucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim();
  const messagingSenderId = import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim();
  const appId = import.meta.env.VITE_FIREBASE_APP_ID?.trim();
  const measurementId = import.meta.env.VITE_FIREBASE_MEASUREMENT_ID?.trim();

  if (!apiKey || !projectId || !appId || !authDomain) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: storageBucket || `${projectId}.firebasestorage.app`,
    messagingSenderId: messagingSenderId || '',
    appId,
    measurementId,
  };
}

export function getStoredFirebaseConfig(): FirebaseConfigValues | null {
  try {
    const raw = localStorage.getItem(RUNTIME_FB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseConfigValues>;
    if (!parsed.apiKey || !parsed.projectId || !parsed.appId || !parsed.authDomain) {
      return null;
    }
    return {
      apiKey: parsed.apiKey.trim(),
      authDomain: parsed.authDomain.trim(),
      projectId: parsed.projectId.trim(),
      storageBucket: parsed.storageBucket?.trim() || `${parsed.projectId.trim()}.firebasestorage.app`,
      messagingSenderId: parsed.messagingSenderId?.trim() || '',
      appId: parsed.appId.trim(),
      measurementId: parsed.measurementId?.trim(),
    };
  } catch {
    return null;
  }
}

export function saveRuntimeFirebaseConfig(config: FirebaseConfigValues): void {
  localStorage.setItem(RUNTIME_FB_STORAGE_KEY, JSON.stringify(config));
}

export function clearRuntimeFirebaseConfig(): void {
  localStorage.removeItem(RUNTIME_FB_STORAGE_KEY);
}

export function getActiveFirebaseConfig(): FirebaseConfigValues | null {
  return getEnvFirebaseConfig() ?? getStoredFirebaseConfig();
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let cachedStorage: FirebaseStorage | null = null;
let cachedProvider: GoogleAuthProvider | null = null;

export function getFirebaseServices(): {
  app: FirebaseApp | null;
  auth: Auth | null;
  db: Firestore | null;
  storage: FirebaseStorage | null;
  googleProvider: GoogleAuthProvider | null;
  configured: boolean;
  configSource: 'env' | 'runtime' | 'none';
  projectId: string | null;
} {
  const envCfg = getEnvFirebaseConfig();
  const cfg = envCfg ?? getStoredFirebaseConfig();
  const configSource = envCfg ? 'env' : cfg ? 'runtime' : 'none';

  if (!cfg) {
    return {
      app: null,
      auth: null,
      db: null,
      storage: null,
      googleProvider: null,
      configured: false,
      configSource: 'none',
      projectId: null,
    };
  }

  if (!cachedApp) {
    const existing = getApps();
    cachedApp = existing.length ? existing[0] : initializeApp(cfg);
    cachedAuth = getAuth(cachedApp);
    cachedDb = getFirestore(cachedApp);
    cachedStorage = getStorage(cachedApp);
    cachedProvider = new GoogleAuthProvider();
    cachedProvider.setCustomParameters({ prompt: 'select_account' });
  }

  return {
    app: cachedApp,
    auth: cachedAuth,
    db: cachedDb,
    storage: cachedStorage,
    googleProvider: cachedProvider,
    configured: true,
    configSource,
    projectId: cfg.projectId,
  };
}

export async function resetFirebaseInstance(): Promise<void> {
  if (cachedApp) {
    try {
      await deleteApp(cachedApp);
    } catch {
      // ignore teardown errors
    }
  }
  cachedApp = null;
  cachedAuth = null;
  cachedDb = null;
  cachedStorage = null;
  cachedProvider = null;
}

export const firebaseState = getFirebaseServices();
export const app = firebaseState.app;
export const auth = firebaseState.auth;
export const db = firebaseState.db;
export const storage = firebaseState.storage;
export const googleProvider = firebaseState.googleProvider;
export const isFirebaseConfigured = firebaseState.configured;

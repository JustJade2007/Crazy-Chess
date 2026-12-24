import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;

export async function initFirebaseClient(): Promise<{ configured: boolean; auth: Auth | null }> {
  if (auth) return { configured: true, auth };
  try {
    const res = await fetch('/api/config');
    const data = (await res.json()) as { firebase: FirebaseWebConfig | null };
    if (!data.firebase) {
      return { configured: false, auth: null };
    }
    app = getApps().length > 0 ? getApps()[0] : initializeApp(data.firebase);
    auth = getAuth(app);
    return { configured: true, auth };
  } catch {
    return { configured: false, auth: null };
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  if (!auth) return null;
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  if (!auth) return () => {};
  return onAuthStateChanged(auth, cb);
}

export async function getCurrentIdToken(): Promise<string | undefined> {
  if (!auth?.currentUser) return undefined;
  return auth.currentUser.getIdToken();
}

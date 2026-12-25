import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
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

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<User> {
  if (!auth) throw new Error('Authentication is not configured.');
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = displayName.trim().slice(0, 24);
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName });
  }
  await sendEmailVerification(cred.user);
  return cred.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  if (!auth) throw new Error('Authentication is not configured.');
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth?.currentUser) throw new Error('No signed-in user.');
  await sendEmailVerification(auth.currentUser);
}

export async function reloadCurrentUser(): Promise<{ user: User | null; idToken?: string }> {
  if (!auth?.currentUser) return { user: null };
  await auth.currentUser.reload();
  const user = auth.currentUser;
  const idToken = await user.getIdToken(true);
  return { user, idToken };
}

export async function sendPasswordReset(email: string): Promise<void> {
  if (!auth) throw new Error('Authentication is not configured.');
  await sendPasswordResetEmail(auth, email.trim());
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

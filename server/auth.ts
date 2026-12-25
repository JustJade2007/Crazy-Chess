import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export interface VerifiedUser {
  uid: string;
  displayName: string;
  email?: string;
  emailVerified: boolean;
  photoURL?: string;
}

let initialized = false;

function ensureFirebaseAdmin(): boolean {
  if (initialized) return true;
  if (getApps().length > 0) {
    initialized = true;
    return true;
  }
  try {
    const projectId =
      process.env.FIREBASE_PROJECT_ID ||
      process.env.GOOGLE_CLOUD_PROJECT ||
      process.env.GCLOUD_PROJECT ||
      'crazy-chess-web';
    initializeApp({ projectId });
    initialized = true;
    return true;
  } catch (err) {
    console.warn('[auth] Firebase Admin initialization skipped:', (err as Error).message);
    return false;
  }
}

export async function verifyIdToken(idToken: string | undefined): Promise<VerifiedUser | null> {
  if (!idToken || !ensureFirebaseAdmin()) {
    return null;
  }
  try {
    const decoded = await getAuth().verifyIdToken(idToken);
    return {
      uid: decoded.uid,
      displayName: decoded.name || decoded.email?.split('@')[0] || 'Player',
      email: decoded.email,
      emailVerified: Boolean(decoded.email_verified),
      photoURL: decoded.picture,
    };
  } catch {
    return null;
  }
}

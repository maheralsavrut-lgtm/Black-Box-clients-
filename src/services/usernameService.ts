import { doc, getDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { normalizeUsername, validateUsername } from './validation';

export type UsernameAvailabilityStatus = 'available' | 'reclaimable' | 'taken' | 'invalid';

export interface UsernameAvailabilityResponse {
  available: boolean;
  status: UsernameAvailabilityStatus;
  normalized: string;
  reason?: string;
}

export interface PublicProfileData {
  username: string;
  displayName: string;
  updatedAt: string;
}

export async function checkUsernameAvailability(
  rawUsername: string,
  _bearerToken?: string | null
): Promise<UsernameAvailabilityResponse> {
  const check = validateUsername(rawUsername);
  if (!check.valid) {
    return {
      available: false,
      status: 'invalid',
      normalized: check.normalized,
      reason: check.reason,
    };
  }

  const currentUid = auth.currentUser?.uid || null;
  const path = `reserved_usernames/${check.normalized}`;
  try {
    const snap = await getDoc(doc(db, 'reserved_usernames', check.normalized));
    if (!snap.exists()) {
      return {
        available: true,
        status: 'available',
        normalized: check.normalized,
      };
    }

    const data = snap.data();
    if (currentUid && data?.ownerUid === currentUid) {
      return {
        available: true,
        status: 'reclaimable',
        normalized: check.normalized,
      };
    }

    return {
      available: false,
      status: 'taken',
      normalized: check.normalized,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('permission')) {
      return {
        available: false,
        status: 'taken',
        normalized: check.normalized,
      };
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchPublicProfile(rawUsername: string): Promise<PublicProfileData | null> {
  const normalized = normalizeUsername(rawUsername);
  const check = validateUsername(normalized);
  if (!check.valid) {
    return null;
  }

  try {
    const snap = await getDoc(doc(db, 'public_profiles', check.normalized));
    if (!snap.exists()) {
      return null;
    }

    const data = snap.data();
    if (data?.status !== 'active') {
      return null;
    }

    const updatedRaw = data.updatedAt;
    const updatedAt =
      updatedRaw && typeof updatedRaw.toDate === 'function'
        ? updatedRaw.toDate().toISOString()
        : new Date().toISOString();

    return {
      username: String(data.username || check.normalized),
      displayName: String(data.displayName || check.normalized),
      updatedAt,
    };
  } catch {
    return null;
  }
}

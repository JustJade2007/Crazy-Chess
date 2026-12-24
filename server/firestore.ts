import { Firestore } from '@google-cloud/firestore';
import type { LeaderboardEntry, MatchRecord, RatingBucket, UserProfile } from '../shared/protocol.js';
import type { SeatId } from '../shared/engine/types.js';

export type RankedCategory = 'blitz' | 'rapid' | 'classical';

const DEFAULT_RATING = 1200;

function emptyBucket(): RatingBucket {
  return { rating: DEFAULT_RATING, games: 0, wins: 0, losses: 0, draws: 0 };
}

export function calculateElo(
  ratingA: number,
  ratingB: number,
  scoreA: number, // 1 = win, 0.5 = draw, 0 = loss
  gamesA: number
): number {
  const k = gamesA < 30 ? 32 : 16;
  const expectedA = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  return Math.max(100, Math.round(ratingA + k * (scoreA - expectedA)));
}

export interface DataStore {
  getOrCreateUser(uid: string, displayName: string, photoURL?: string): Promise<UserProfile>;
  getUser(uid: string): Promise<UserProfile | null>;
  recordRankedMatch(params: {
    category: RankedCategory;
    timeLabel: string;
    whiteUid: string;
    whiteName: string;
    blackUid: string;
    blackName: string;
    winnerSeat?: SeatId;
    reason: string;
  }): Promise<MatchRecord>;
  getLeaderboard(category: RankedCategory, limit?: number): Promise<LeaderboardEntry[]>;
  getUserMatches(uid: string, limit?: number): Promise<MatchRecord[]>;
}

class MemoryDataStore implements DataStore {
  private users = new Map<string, UserProfile>();
  private matches: MatchRecord[] = [];

  async getOrCreateUser(uid: string, displayName: string, photoURL?: string): Promise<UserProfile> {
    const existing = this.users.get(uid);
    const now = Date.now();
    if (existing) {
      existing.displayName = displayName || existing.displayName;
      if (photoURL !== undefined) existing.photoURL = photoURL;
      existing.updatedAt = now;
      return existing;
    }
    const profile: UserProfile = {
      uid,
      displayName: displayName || 'Player',
      photoURL,
      ratings: {
        blitz: emptyBucket(),
        rapid: emptyBucket(),
        classical: emptyBucket(),
      },
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(uid, profile);
    return profile;
  }

  async getUser(uid: string): Promise<UserProfile | null> {
    return this.users.get(uid) ?? null;
  }

  async recordRankedMatch(params: {
    category: RankedCategory;
    timeLabel: string;
    whiteUid: string;
    whiteName: string;
    blackUid: string;
    blackName: string;
    winnerSeat?: SeatId;
    reason: string;
  }): Promise<MatchRecord> {
    const white = await this.getOrCreateUser(params.whiteUid, params.whiteName);
    const black = await this.getOrCreateUser(params.blackUid, params.blackName);

    const wBucket = white.ratings[params.category];
    const bBucket = black.ratings[params.category];

    const whiteScore = params.winnerSeat === 'white' ? 1 : params.winnerSeat === 'black' ? 0 : 0.5;
    const blackScore = 1 - whiteScore;

    const whiteBefore = wBucket.rating;
    const blackBefore = bBucket.rating;
    const whiteAfter = calculateElo(whiteBefore, blackBefore, whiteScore, wBucket.games);
    const blackAfter = calculateElo(blackBefore, whiteBefore, blackScore, bBucket.games);

    wBucket.rating = whiteAfter;
    wBucket.games += 1;
    if (whiteScore === 1) wBucket.wins += 1;
    else if (whiteScore === 0) wBucket.losses += 1;
    else wBucket.draws += 1;

    bBucket.rating = blackAfter;
    bBucket.games += 1;
    if (blackScore === 1) bBucket.wins += 1;
    else if (blackScore === 0) bBucket.losses += 1;
    else bBucket.draws += 1;

    const record: MatchRecord = {
      id: `match-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      category: params.category,
      timeLabel: params.timeLabel,
      whiteUid: params.whiteUid,
      whiteName: params.whiteName,
      whiteRatingBefore: whiteBefore,
      whiteRatingAfter: whiteAfter,
      blackUid: params.blackUid,
      blackName: params.blackName,
      blackRatingBefore: blackBefore,
      blackRatingAfter: blackAfter,
      winnerSeat: params.winnerSeat,
      reason: params.reason,
      createdAt: Date.now(),
    };
    this.matches.unshift(record);
    return record;
  }

  async getLeaderboard(category: RankedCategory, limit = 50): Promise<LeaderboardEntry[]> {
    const entries = Array.from(this.users.values())
      .filter((u) => u.ratings[category].games > 0)
      .sort((a, b) => b.ratings[category].rating - a.ratings[category].rating)
      .slice(0, limit)
      .map((u, idx) => ({
        rank: idx + 1,
        uid: u.uid,
        displayName: u.displayName,
        photoURL: u.photoURL,
        ...u.ratings[category],
      }));
    return entries;
  }

  async getUserMatches(uid: string, limit = 20): Promise<MatchRecord[]> {
    return this.matches
      .filter((m) => m.whiteUid === uid || m.blackUid === uid)
      .slice(0, limit);
  }
}

class FirestoreDataStore implements DataStore {
  private db: Firestore;

  constructor(projectId?: string) {
    this.db = new Firestore({
      projectId: projectId || process.env.GOOGLE_CLOUD_PROJECT || 'crazy-chess-web',
      ignoreUndefinedProperties: true,
    });
  }

  async getOrCreateUser(uid: string, displayName: string, photoURL?: string): Promise<UserProfile> {
    const ref = this.db.collection('users').doc(uid);
    const snap = await ref.get();
    const now = Date.now();
    if (snap.exists) {
      const data = snap.data() as UserProfile;
      const updated: UserProfile = {
        ...data,
        displayName: displayName || data.displayName,
        photoURL: photoURL ?? data.photoURL,
        updatedAt: now,
      };
      await ref.set(
        {
          displayName: updated.displayName,
          photoURL: updated.photoURL,
          updatedAt: now,
        },
        { merge: true }
      );
      return updated;
    }
    const profile: UserProfile = {
      uid,
      displayName: displayName || 'Player',
      photoURL,
      ratings: {
        blitz: emptyBucket(),
        rapid: emptyBucket(),
        classical: emptyBucket(),
      },
      createdAt: now,
      updatedAt: now,
    };
    await ref.set(profile);
    return profile;
  }

  async getUser(uid: string): Promise<UserProfile | null> {
    const snap = await this.db.collection('users').doc(uid).get();
    if (!snap.exists) return null;
    return snap.data() as UserProfile;
  }

  async recordRankedMatch(params: {
    category: RankedCategory;
    timeLabel: string;
    whiteUid: string;
    whiteName: string;
    blackUid: string;
    blackName: string;
    winnerSeat?: SeatId;
    reason: string;
  }): Promise<MatchRecord> {
    const whiteRef = this.db.collection('users').doc(params.whiteUid);
    const blackRef = this.db.collection('users').doc(params.blackUid);
    const matchRef = this.db.collection('matches').doc();

    const record = await this.db.runTransaction(async (tx) => {
      const [whiteSnap, blackSnap] = await Promise.all([tx.get(whiteRef), tx.get(blackRef)]);
      const now = Date.now();

      const whiteProfile: UserProfile = whiteSnap.exists
        ? (whiteSnap.data() as UserProfile)
        : {
            uid: params.whiteUid,
            displayName: params.whiteName,
            ratings: { blitz: emptyBucket(), rapid: emptyBucket(), classical: emptyBucket() },
            createdAt: now,
            updatedAt: now,
          };

      const blackProfile: UserProfile = blackSnap.exists
        ? (blackSnap.data() as UserProfile)
        : {
            uid: params.blackUid,
            displayName: params.blackName,
            ratings: { blitz: emptyBucket(), rapid: emptyBucket(), classical: emptyBucket() },
            createdAt: now,
            updatedAt: now,
          };

      const wBucket = whiteProfile.ratings[params.category];
      const bBucket = blackProfile.ratings[params.category];

      const whiteScore = params.winnerSeat === 'white' ? 1 : params.winnerSeat === 'black' ? 0 : 0.5;
      const blackScore = 1 - whiteScore;

      const whiteBefore = wBucket.rating;
      const blackBefore = bBucket.rating;
      const whiteAfter = calculateElo(whiteBefore, blackBefore, whiteScore, wBucket.games);
      const blackAfter = calculateElo(blackBefore, whiteBefore, blackScore, bBucket.games);

      wBucket.rating = whiteAfter;
      wBucket.games += 1;
      if (whiteScore === 1) wBucket.wins += 1;
      else if (whiteScore === 0) wBucket.losses += 1;
      else wBucket.draws += 1;

      bBucket.rating = blackAfter;
      bBucket.games += 1;
      if (blackScore === 1) bBucket.wins += 1;
      else if (blackScore === 0) bBucket.losses += 1;
      else bBucket.draws += 1;

      whiteProfile.updatedAt = now;
      blackProfile.updatedAt = now;

      const matchRecord: MatchRecord = {
        id: matchRef.id,
        category: params.category,
        timeLabel: params.timeLabel,
        whiteUid: params.whiteUid,
        whiteName: params.whiteName,
        whiteRatingBefore: whiteBefore,
        whiteRatingAfter: whiteAfter,
        blackUid: params.blackUid,
        blackName: params.blackName,
        blackRatingBefore: blackBefore,
        blackRatingAfter: blackAfter,
        winnerSeat: params.winnerSeat,
        reason: params.reason,
        createdAt: now,
      };

      tx.set(whiteRef, whiteProfile);
      tx.set(blackRef, blackProfile);
      tx.set(matchRef, matchRecord);
      return matchRecord;
    });

    return record;
  }

  async getLeaderboard(category: RankedCategory, limit = 50): Promise<LeaderboardEntry[]> {
    const snap = await this.db
      .collection('users')
      .where(`ratings.${category}.games`, '>', 0)
      .orderBy(`ratings.${category}.games`, 'desc')
      .limit(200)
      .get();

    const entries = snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => b.ratings[category].rating - a.ratings[category].rating)
      .slice(0, limit)
      .map((u, idx) => ({
        rank: idx + 1,
        uid: u.uid,
        displayName: u.displayName,
        photoURL: u.photoURL,
        ...u.ratings[category],
      }));
    return entries;
  }

  async getUserMatches(uid: string, limit = 20): Promise<MatchRecord[]> {
    const [wSnap, bSnap] = await Promise.all([
      this.db.collection('matches').where('whiteUid', '==', uid).orderBy('createdAt', 'desc').limit(limit).get(),
      this.db.collection('matches').where('blackUid', '==', uid).orderBy('createdAt', 'desc').limit(limit).get(),
    ]);
    const combined = [...wSnap.docs, ...bSnap.docs].map((d) => d.data() as MatchRecord);
    const deduped = new Map<string, MatchRecord>();
    for (const m of combined) deduped.set(m.id, m);
    return Array.from(deduped.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  }
}

export function createDataStore(): DataStore {
  if (process.env.USE_MEMORY_STORE === 'true') {
    console.log('[store] Using in-memory store (USE_MEMORY_STORE=true)');
    return new MemoryDataStore();
  }
  return new FirestoreDataStore();
}

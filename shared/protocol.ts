import type { GameOutcome, GameStateSnapshot, SeatId } from './engine/types.js';

export type BuildChannel = 'release' | 'beta';

export interface BuildInfo {
  channel: BuildChannel;
  version: string;
  releaseUrl: string;
  betaUrl: string;
}

export type TimeCategory = 'blitz' | 'rapid' | 'classical' | 'custom' | 'untimed';

export interface TimeControl {
  category: TimeCategory;
  initialMs: number; // 0 if untimed
  incrementMs: number;
  label: string;
}

export type ColorPreference = 'white' | 'black' | 'random';

export interface RoomSettings {
  rulesetId: string;
  modifiers: string[];
  timeControl: TimeControl;
  colorPreference: ColorPreference;
  allowTakebacks: boolean;
  isPublic: boolean;
  isRanked: boolean;
}

export interface PlayerInfo {
  sessionId: string;
  uid?: string;
  displayName: string;
  photoURL?: string;
  rating?: number;
  isGuest: boolean;
  seat: SeatId;
  connected: boolean;
  disconnectedAt?: number;
  reconnectDeadline?: number;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  senderSeat?: SeatId;
  text: string;
  timestamp: number;
  system?: boolean;
}

export interface RoomStatePayload {
  roomId: string;
  code: string;
  status: 'waiting' | 'active' | 'finished';
  settings: RoomSettings;
  players: Record<SeatId, PlayerInfo | null>;
  clocksMs: Record<SeatId, number>;
  lastTickAt: number;
  snapshot: GameStateSnapshot;
  outcome: GameOutcome;
  drawOfferFrom?: SeatId | null;
  takebackOfferFrom?: SeatId | null;
  rematchVotes: SeatId[];
  chat: ChatMessage[];
}

export interface PublicLobbyRoom {
  code: string;
  hostName: string;
  rulesetId: string;
  timeControl: TimeControl;
  allowTakebacks: boolean;
  createdAt: number;
}

export interface RatingBucket {
  rating: number;
  games: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  ratings: {
    blitz: RatingBucket;
    rapid: RatingBucket;
    classical: RatingBucket;
  };
  createdAt: number;
  updatedAt: number;
}

export interface LeaderboardEntry {
  rank: number;
  uid: string;
  displayName: string;
  photoURL?: string;
  rating: number;
  games: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface MatchRecord {
  id: string;
  category: 'blitz' | 'rapid' | 'classical';
  timeLabel: string;
  whiteUid: string;
  whiteName: string;
  whiteRatingBefore: number;
  whiteRatingAfter: number;
  blackUid: string;
  blackName: string;
  blackRatingBefore: number;
  blackRatingAfter: number;
  winnerSeat?: SeatId;
  reason: string;
  createdAt: number;
}

export interface RankedQueuePreset {
  id: string;
  category: 'blitz' | 'rapid' | 'classical';
  initialMs: number;
  incrementMs: number;
  label: string;
}

export const RANKED_PRESETS: RankedQueuePreset[] = [
  { id: 'blitz-3-2', category: 'blitz', initialMs: 3 * 60_000, incrementMs: 2_000, label: '3+2 Blitz' },
  { id: 'blitz-5-0', category: 'blitz', initialMs: 5 * 60_000, incrementMs: 0, label: '5+0 Blitz' },
  { id: 'rapid-10-0', category: 'rapid', initialMs: 10 * 60_000, incrementMs: 0, label: '10+0 Rapid' },
  { id: 'rapid-15-10', category: 'rapid', initialMs: 15 * 60_000, incrementMs: 10_000, label: '15+10 Rapid' },
  { id: 'classical-30-0', category: 'classical', initialMs: 30 * 60_000, incrementMs: 0, label: '30+0 Classical' },
];

export type ClientMessage =
  | {
      type: 'auth_hello';
      sessionToken: string;
      displayName?: string;
      idToken?: string;
    }
  | {
      type: 'list_lobby';
    }
  | {
      type: 'create_room';
      settings: Omit<RoomSettings, 'isRanked'>;
    }
  | {
      type: 'join_room';
      code: string;
    }
  | {
      type: 'leave_room';
    }
  | {
      type: 'make_move';
      roomId: string;
      from: string;
      to: string;
      promotion?: string;
    }
  | {
      type: 'resign';
      roomId: string;
    }
  | {
      type: 'offer_draw';
      roomId: string;
    }
  | {
      type: 'respond_draw';
      roomId: string;
      accept: boolean;
    }
  | {
      type: 'request_takeback';
      roomId: string;
    }
  | {
      type: 'respond_takeback';
      roomId: string;
      accept: boolean;
    }
  | {
      type: 'vote_rematch';
      roomId: string;
    }
  | {
      type: 'send_chat';
      roomId: string;
      text: string;
    }
  | {
      type: 'join_ranked_queue';
      presetId: string;
    }
  | {
      type: 'leave_ranked_queue';
    };

export type ServerMessage =
  | {
      type: 'hello_ack';
      sessionId: string;
      displayName: string;
      uid?: string;
      activeRoomCode?: string;
    }
  | {
      type: 'lobby_list';
      rooms: PublicLobbyRoom[];
    }
  | {
      type: 'room_state';
      room: RoomStatePayload;
      yourSeat: SeatId | null;
    }
  | {
      type: 'clock_sync';
      roomId: string;
      clocksMs: Record<SeatId, number>;
      lastTickAt: number;
    }
  | {
      type: 'chat_message';
      roomId: string;
      message: ChatMessage;
    }
  | {
      type: 'ranked_queue_status';
      searching: boolean;
      presetId?: string;
      queuedAt?: number;
    }
  | {
      type: 'room_closed';
      roomId: string;
      reason: string;
    }
  | {
      type: 'error';
      message: string;
    };

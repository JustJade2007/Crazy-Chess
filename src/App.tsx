import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SeatId } from '../shared/engine/types.js';
import type {
  BuildInfo,
  PublicLobbyRoom,
  RoomSettings,
  RoomStatePayload,
  UserProfile,
} from '../shared/protocol.js';
import {
  getCurrentIdToken,
  initFirebaseClient,
  reloadCurrentUser,
  resendVerificationEmail,
  signOutUser,
  subscribeAuth,
} from './lib/firebase.js';
import { WsClient } from './lib/wsClient.js';
import { Navbar, type NavTab } from './components/Navbar.js';
import { LobbyView } from './components/LobbyView.js';
import { CreateRoomModal } from './components/CreateRoomModal.js';
import { GameView } from './components/GameView.js';
import { RankedView } from './components/RankedView.js';
import { LeaderboardView } from './components/LeaderboardView.js';
import { AuthModal } from './components/AuthModal.js';
import { BotView } from './components/BotView.js';

const GUEST_NAME_KEY = 'crazy_chess_guest_name';

export const App: React.FC = () => {
  const [tab, setTab] = useState<NavTab>('lobby');
  const [buildInfo, setBuildInfo] = useState<BuildInfo | null>(null);
  const [firebaseConfigured, setFirebaseConfigured] = useState(false);
  const [authUser, setAuthUser] = useState<{
    uid: string;
    displayName: string;
    emailVerified: boolean;
    photoURL?: string;
  } | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [guestName, setGuestName] = useState(
    () => localStorage.getItem(GUEST_NAME_KEY) || 'Guest'
  );
  const [wsConnected, setWsConnected] = useState(false);
  const [lobbyRooms, setLobbyRooms] = useState<PublicLobbyRoom[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [activeRoom, setActiveRoom] = useState<RoomStatePayload | null>(null);
  const [yourSeat, setYourSeat] = useState<SeatId | null>(null);
  const [searchingPresetId, setSearchingPresetId] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const wsRef = useRef<WsClient | null>(null);
  const pendingRoomCodeRef = useRef<string | null>(
    new URLSearchParams(window.location.search).get('room')
  );

  const showError = useCallback((msg: string) => {
    setErrorToast(msg);
    setTimeout(() => setErrorToast((curr) => (curr === msg ? null : curr)), 4500);
  }, []);

  const loadMyProfile = useCallback(async () => {
    const token = await getCurrentIdToken();
    if (!token) {
      setProfile(null);
      return;
    }
    try {
      const res = await fetch('/api/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { profile: UserProfile };
        setProfile(data.profile);
      }
    } catch {
      // Ignore transient errors
    }
  }, []);

  useEffect(() => {
    fetch('/api/build-info')
      .then((r) => r.json())
      .then((d: BuildInfo) => setBuildInfo(d))
      .catch(() => {});

    let unsubAuth = () => {};
    initFirebaseClient().then(({ configured }) => {
      setFirebaseConfigured(configured);
      if (configured) {
        unsubAuth = subscribeAuth(async (u) => {
          if (u) {
            setAuthUser({
              uid: u.uid,
              displayName: u.displayName || u.email?.split('@')[0] || 'Player',
              emailVerified: u.emailVerified,
              photoURL: u.photoURL ?? undefined,
            });
            const idToken = await u.getIdToken();
            wsRef.current?.updateAuth({ idToken });
            loadMyProfile();
          } else {
            setAuthUser(null);
            setProfile(null);
            wsRef.current?.updateAuth({ displayName: guestName });
          }
        });
      }
    });

    return () => unsubAuth();
  }, [guestName, loadMyProfile]);

  useEffect(() => {
    const client = new WsClient();
    wsRef.current = client;

    const unsubStatus = client.subscribeStatus(setWsConnected);
    const unsubMsg = client.subscribe((msg) => {
      switch (msg.type) {
        case 'hello_ack': {
          const inviteCode = pendingRoomCodeRef.current;
          if (inviteCode) {
            pendingRoomCodeRef.current = null;
            client.send({ type: 'join_room', code: inviteCode });
          } else if (msg.activeRoomCode) {
            client.send({ type: 'join_room', code: msg.activeRoomCode });
          }
          break;
        }
        case 'lobby_list':
          setLobbyRooms(msg.rooms);
          break;
        case 'room_state':
          setActiveRoom(msg.room);
          setYourSeat(msg.yourSeat);
          setSearchingPresetId(null);
          if (msg.room.status === 'finished' && msg.room.settings.isRanked) {
            loadMyProfile();
          }
          break;
        case 'clock_sync':
          setActiveRoom((prev) =>
            prev && prev.roomId === msg.roomId
              ? { ...prev, clocksMs: msg.clocksMs, lastTickAt: msg.lastTickAt }
              : prev
          );
          break;
        case 'chat_message':
          setActiveRoom((prev) =>
            prev && prev.roomId === msg.roomId
              ? { ...prev, chat: [...prev.chat, msg.message] }
              : prev
          );
          break;
        case 'ranked_queue_status':
          setSearchingPresetId(msg.searching ? msg.presetId ?? null : null);
          break;
        case 'room_closed':
          setActiveRoom(null);
          setYourSeat(null);
          break;
        case 'error':
          showError(msg.message);
          break;
      }
    });

    client.connect({ displayName: guestName });

    return () => {
      unsubStatus();
      unsubMsg();
      client.close();
    };
  }, [loadMyProfile, showError]);

  const handleGuestNameChange = (name: string) => {
    setGuestName(name);
    localStorage.setItem(GUEST_NAME_KEY, name);
    if (!authUser) {
      wsRef.current?.updateAuth({ displayName: name });
    }
  };

  const handleRefreshVerification = useCallback(async () => {
    const { user, idToken } = await reloadCurrentUser();
    if (user) {
      setAuthUser({
        uid: user.uid,
        displayName: user.displayName || user.email?.split('@')[0] || 'Player',
        emailVerified: user.emailVerified,
        photoURL: user.photoURL ?? undefined,
      });
      if (idToken) {
        wsRef.current?.updateAuth({ idToken });
      }
      loadMyProfile();
    }
  }, [loadMyProfile]);

  const handleRefreshLobby = useCallback(() => {
    wsRef.current?.send({ type: 'list_lobby' });
  }, []);

  const handleCreateRoom = (settings: Omit<RoomSettings, 'isRanked'>) => {
    setShowCreateModal(false);
    wsRef.current?.send({ type: 'create_room', settings });
  };

  const handleJoinCode = (code: string) => {
    wsRef.current?.send({ type: 'join_room', code });
  };

  const handleLeaveRoom = () => {
    wsRef.current?.send({ type: 'leave_room' });
    setActiveRoom(null);
    setYourSeat(null);
    window.history.replaceState({}, '', '/');
  };

  const mainView = useMemo(() => {
    if (activeRoom) {
      return (
        <GameView
          room={activeRoom}
          yourSeat={yourSeat}
          onMove={(from, to, promotion) =>
            wsRef.current?.send({
              type: 'make_move',
              roomId: activeRoom.roomId,
              from,
              to,
              promotion,
            })
          }
          onResign={() => wsRef.current?.send({ type: 'resign', roomId: activeRoom.roomId })}
          onOfferDraw={() => wsRef.current?.send({ type: 'offer_draw', roomId: activeRoom.roomId })}
          onRespondDraw={(accept) =>
            wsRef.current?.send({ type: 'respond_draw', roomId: activeRoom.roomId, accept })
          }
          onRequestTakeback={() =>
            wsRef.current?.send({ type: 'request_takeback', roomId: activeRoom.roomId })
          }
          onRespondTakeback={(accept) =>
            wsRef.current?.send({ type: 'respond_takeback', roomId: activeRoom.roomId, accept })
          }
          onVoteRematch={() =>
            wsRef.current?.send({ type: 'vote_rematch', roomId: activeRoom.roomId })
          }
          onSendChat={(text) =>
            wsRef.current?.send({ type: 'send_chat', roomId: activeRoom.roomId, text })
          }
          onLeave={handleLeaveRoom}
        />
      );
    }

    if (tab === 'bots') {
      return <BotView playerDisplayName={authUser?.displayName || guestName || 'You'} />;
    }

    if (tab === 'ranked') {
      return (
        <RankedView
          user={authUser}
          firebaseConfigured={firebaseConfigured}
          profile={profile}
          searchingPresetId={searchingPresetId}
          onOpenAuth={() => setShowAuthModal(true)}
          onResendVerification={resendVerificationEmail}
          onRefreshVerification={handleRefreshVerification}
          onJoinQueue={(presetId) => wsRef.current?.send({ type: 'join_ranked_queue', presetId })}
          onLeaveQueue={() => wsRef.current?.send({ type: 'leave_ranked_queue' })}
        />
      );
    }

    if (tab === 'leaderboard') {
      return <LeaderboardView />;
    }

    return (
      <LobbyView
        rooms={lobbyRooms}
        onRefresh={handleRefreshLobby}
        onOpenCreate={() => setShowCreateModal(true)}
        onJoinCode={handleJoinCode}
      />
    );
  }, [
    activeRoom,
    authUser,
    firebaseConfigured,
    handleRefreshLobby,
    handleRefreshVerification,
    lobbyRooms,
    profile,
    searchingPresetId,
    guestName,
    tab,
    yourSeat,
  ]);

  return (
    <div className="app-shell">
      <Navbar
        activeTab={tab}
        onSelectTab={(nextTab) => {
          setTab(nextTab);
          if (activeRoom) handleLeaveRoom();
        }}
        buildInfo={buildInfo}
        user={authUser}
        firebaseConfigured={firebaseConfigured}
        guestName={guestName}
        onGuestNameChange={handleGuestNameChange}
        onOpenAuthModal={() => setShowAuthModal(true)}
        onSignOut={() => signOutUser()}
        wsConnected={wsConnected}
      />

      <main className="main-content">{mainView}</main>

      {showCreateModal && (
        <CreateRoomModal
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateRoom}
        />
      )}

      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onSuccessMessage={(msg) => showError(msg)}
        />
      )}

      {errorToast && (
        <div className="toast-error">
          <span>{errorToast}</span>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setErrorToast(null)}
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
};

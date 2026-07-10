import { useEffect, useState } from 'react';
import { PUBLIC_ERROR_MESSAGE, type JoinRoomResponse, type RoomErrorCode, type RoomView } from '@ridemybus/protocol';
import { CreateRoomScreen } from '../screens/CreateRoomScreen';
import { JoinRoomScreen } from '../screens/JoinRoomScreen';
import { LobbyScreen } from '../screens/LobbyScreen';
import { OnlineGame } from './OnlineGame';
import { createOnlineApi, type OnlineApi } from './api';
import type { OnlineRoute } from './routes';
import { loadSession, removeSession, saveSession, type SavedRoomSession } from './sessionStore';
import { RoomErrorScreen } from '../screens/RoomErrorScreen';
import { acceptWaitingUpdate } from '../pwaUpdates';
import { useOnlineRoom, type OnlineRoomState } from './useOnlineRoom';
import styles from './OnlineApp.module.css';

export interface OnlineAppProps {
  initialRoute: OnlineRoute;
  onExit: () => void;
  api?: OnlineApi;
  onSafeUpdateChange?: (safe: boolean) => void;
}

export function isOnlineUpdateSafe(view: RoomView | null): boolean {
  return view?.status === 'lobby' || view?.game?.phase === 'gameOver';
}

export function canSendLobbyCommands(room: Pick<OnlineRoomState, 'status' | 'view'>): boolean {
  return room.status === 'connected' && room.view !== null;
}

function errorMessage(issue: unknown): string {
  const code = typeof issue === 'object' && issue !== null && 'code' in issue ? String(issue.code) as RoomErrorCode : 'SERVER_UNAVAILABLE';
  return PUBLIC_ERROR_MESSAGE[code] ?? PUBLIC_ERROR_MESSAGE.SERVER_UNAVAILABLE;
}

export function OnlineApp({ initialRoute, onExit, api = createOnlineApi(), onSafeUpdateChange = () => undefined }: OnlineAppProps) {
  const existing = initialRoute.kind === 'room' ? loadSession(initialRoute.roomCode) : null;
  const [session, setSession] = useState<SavedRoomSession | null>(existing);
  const [initialView, setInitialView] = useState<RoomView | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function completeJoin(result: JoinRoomResponse) {
    const saved = { roomCode: result.roomCode, seatId: result.seatId, reconnectToken: result.reconnectToken };
    saveSession(saved);
    window.history.replaceState(null, '', `${import.meta.env.BASE_URL}?room=${result.roomCode}`);
    setInitialView(result.view);
    setSession(saved);
  }

  async function create(name: string) {
    setPending(true); setError(null);
    try { await completeJoin(await api.createRoom(name)); }
    catch (issue) { setError(errorMessage(issue)); }
    finally { setPending(false); }
  }

  async function join(code: string, name: string) {
    setPending(true); setError(null);
    try { await completeJoin(await api.joinRoom(code, name)); }
    catch (issue) { setError(errorMessage(issue)); }
    finally { setPending(false); }
  }

  if (session) {
    return <ConnectedRoom session={session} initialView={initialView} api={api} onExit={onExit} onInvalid={() => setSession(null)} onSafeUpdateChange={onSafeUpdateChange} />;
  }
  if (initialRoute.kind === 'create') return <CreateRoomScreen pending={pending} error={error} onCreate={create} onBack={onExit} />;
  return <JoinRoomScreen fixedRoomCode={initialRoute.kind === 'room' ? initialRoute.roomCode : undefined} pending={pending} error={error} onJoin={join} onBack={onExit} />;
}

function ConnectedRoom({ session, initialView, api, onExit, onInvalid, onSafeUpdateChange }: { session: SavedRoomSession; initialView: RoomView | null; api: OnlineApi; onExit: () => void; onInvalid(): void; onSafeUpdateChange(safe: boolean): void }) {
  const room = useOnlineRoom(session.roomCode, { api });
  const view = room.view ?? initialView;
  const invalidSession = room.error === 'INVALID_CREDENTIAL' || room.error === 'ROOM_LOCKED' || room.error === 'ROOM_NOT_FOUND';
  useEffect(() => {
    if (room.error === 'ROOM_EXPIRED' || invalidSession) removeSession(session.roomCode);
    if (invalidSession) onInvalid();
  }, [invalidSession, onInvalid, room.error, session.roomCode]);
  useEffect(() => {
    onSafeUpdateChange(isOnlineUpdateSafe(view));
    return () => onSafeUpdateChange(false);
  }, [onSafeUpdateChange, view]);
  function leave() {
    room.close();
    window.history.replaceState(null, '', import.meta.env.BASE_URL);
    onExit();
  }

  if (room.error === 'ROOM_EXPIRED') {
    return <RoomErrorScreen code="ROOM_EXPIRED" onHome={leave} onUpdate={() => undefined} />;
  }
  if (room.error === 'CLIENT_UPDATE_REQUIRED') {
    return <RoomErrorScreen code="CLIENT_UPDATE_REQUIRED" onHome={leave} onUpdate={() => void acceptWaitingUpdate()} />;
  }
  if (invalidSession) return null;

  if (view?.status === 'lobby') return <LobbyScreen view={view} command={room.command} commandsEnabled={canSendLobbyCommands(room)} onLeave={leave} />;
  if (view?.game) return <OnlineGame view={view} command={room.command} pendingActions={room.pendingActions} connectionStatus={room.status} onLeave={leave} />;
  return <main className={styles.root}>
    <p className={styles.eyebrow}>Remote table</p>
    <h1 className={styles.title}>{room.status === 'connected' ? `Room ${session.roomCode}` : `Connecting to ${session.roomCode}`}</h1>
    <p className={styles.copy} aria-live="polite">
      {room.status === 'connected' ? 'Connected. The next round is loading…' : 'Reconnecting to the table…'}
    </p>
    {room.error && <p role="alert">{errorMessage({ code: room.error })}</p>}
    {(room.status === 'reconnecting' || room.error) && <button type="button" className={styles.backButton} onClick={room.retry}>Retry now</button>}
    <button type="button" className={styles.backButton} onClick={leave}>Leave room</button>
  </main>;
}

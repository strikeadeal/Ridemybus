import { useCallback, useEffect, useRef, useState } from 'react';
import { PROTOCOL_VERSION, type CommandAction, type RoomView } from '@ridemybus/protocol';
import { createOnlineApi, type OnlineApi } from './api';
import { RoomSocket, browserRoomSocketEnvironment, type RoomSocketEnvironment, type RoomSocketStatus } from './RoomSocket';
import { loadSession } from './sessionStore';

export interface UseOnlineRoomOptions { api?: OnlineApi; environment?: RoomSocketEnvironment; randomUUID?: () => string; }
export interface OnlineRoomState {
  status: RoomSocketStatus | 'missing-session'; view: RoomView | null; error: string | null;
  command(action: CommandAction): void; retry(): void;
}

export function useOnlineRoom(roomCode: string, options: UseOnlineRoomOptions = {}): OnlineRoomState {
  const apiRef = useRef(options.api ?? createOnlineApi());
  const envRef = useRef(options.environment ?? browserRoomSocketEnvironment);
  const uuidRef = useRef(options.randomUUID ?? (() => crypto.randomUUID()));
  const [status, setStatus] = useState<OnlineRoomState['status']>('connecting');
  const [view, setView] = useState<RoomView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<RoomSocket | null>(null);
  const viewRef = useRef<RoomView | null>(null);
  const pending = useRef(new Set<string>());
  const reconnectRef = useRef<(() => void) | null>(null);

  const start = useCallback((resetSession = false) => {
    if (resetSession) {
      setView(null); viewRef.current = null;
      pending.current.clear();
    }
    setError(null);
    setStatus('connecting');
    const session = loadSession(roomCode);
    if (!session) { setStatus('missing-session'); return; }
    socketRef.current?.close();
    const socket = new RoomSocket(apiRef.current, envRef.current); socketRef.current = socket;
    reconnectRef.current = () => start(false);
    void socket.connect(session, {
      onStatus: setStatus,
      onError: issue => setError(issue.code),
      onMessage: message => {
        if (message.type === 'snapshot') { viewRef.current = message.view; setView(message.view); setError(null); }
        else if (message.type === 'ack') pending.current.delete(message.clientCommandId);
        else {
          if (message.clientCommandId) pending.current.delete(message.clientCommandId);
          viewRef.current = message.view; setView(message.view); setError(message.code);
        }
      },
    }).catch(() => setError('SERVER_UNAVAILABLE'));
  }, [roomCode]);

  useEffect(() => { start(true); return () => { socketRef.current?.close(); socketRef.current = null; }; }, [start]);

  const command = useCallback((action: CommandAction) => {
    const current = viewRef.current;
    if (!current) { setError('SERVER_UNAVAILABLE'); return; }
    const clientCommandId = uuidRef.current();
    try {
      socketRef.current?.send({ type: 'command', protocolVersion: PROTOCOL_VERSION, clientCommandId, expectedRevision: current.revision, action });
      pending.current.add(clientCommandId);
    } catch { setError('SERVER_UNAVAILABLE'); }
  }, []);

  return { status, view, error, command, retry: () => reconnectRef.current?.() };
}

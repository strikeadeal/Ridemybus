import {
  CommandEnvelopeSchema, ServerMessageSchema, type CommandEnvelope, type ServerMessage,
} from '@ridemybus/protocol';
import type { RoomErrorCode } from '@ridemybus/protocol';
import { OnlineApiError, type OnlineApi } from './api';
import type { SavedRoomSession } from './sessionStore';

export type RoomSocketStatus = 'connecting' | 'connected' | 'reconnecting' | 'closed';
export class RoomSocketError extends Error {
  constructor(public readonly code: RoomErrorCode) { super(code); this.name = 'RoomSocketError'; }
}
export interface RoomSocketCallbacks {
  onStatus(status: RoomSocketStatus): void;
  onMessage(message: ServerMessage): void;
  onError(error: RoomSocketError): void;
}
export interface RoomSocketEnvironment {
  WebSocketImpl: typeof WebSocket;
  setTimeoutImpl: typeof setTimeout;
  clearTimeoutImpl: typeof clearTimeout;
  windowImpl: Pick<Window, 'addEventListener' | 'removeEventListener'> | EventTarget;
  documentImpl: Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'>;
}
const RETRY_DELAYS_MS = [0, 500, 1_000, 2_000, 5_000] as const;

export class RoomSocket {
  private socket: WebSocket | null = null;
  private session: SavedRoomSession | null = null;
  private callbacks: RoomSocketCallbacks | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private stopped = true;
  private generation = 0;
  private readonly wake = () => this.retryNow();
  private readonly visible = () => { if (this.environment.documentImpl.visibilityState === 'visible') this.retryNow(); };

  constructor(private readonly api: OnlineApi, private readonly environment: RoomSocketEnvironment) {}

  async connect(session: SavedRoomSession, callbacks: RoomSocketCallbacks): Promise<void> {
    this.close();
    this.stopped = false; this.session = session; this.callbacks = callbacks; this.attempt = 0;
    this.environment.windowImpl.addEventListener('online', this.wake);
    this.environment.documentImpl.addEventListener('visibilitychange', this.visible);
    callbacks.onStatus('connecting');
    await this.openSocket(this.generation);
  }

  private async openSocket(generation: number): Promise<void> {
    if (this.stopped || !this.session || generation !== this.generation) return;
    try {
      const ticket = await this.api.requestSocketTicket(this.session.roomCode, this.session.reconnectToken);
      if (this.stopped || generation !== this.generation) return;
      const url = this.api.socketUrl?.(this.session.roomCode, ticket.ticket)
        ?? `wss://rooms.test/rooms/${this.session.roomCode}/socket?ticket=${encodeURIComponent(ticket.ticket)}`;
      const socket = new this.environment.WebSocketImpl(url);
      this.socket = socket;
      socket.addEventListener('open', () => { if (socket !== this.socket || this.stopped) return; this.callbacks?.onStatus('connected'); });
      socket.addEventListener('message', event => this.handleFrame(socket, event.data));
      socket.addEventListener('close', () => { if (socket !== this.socket || this.stopped) return; this.socket = null; this.scheduleRetry(); });
      socket.addEventListener('error', () => { if (socket === this.socket) socket.close(); });
    } catch (error) {
      if (!this.stopped && generation === this.generation) {
        const code = error instanceof OnlineApiError ? error.code as RoomErrorCode : 'SERVER_UNAVAILABLE';
        this.callbacks?.onError(new RoomSocketError(code));
        if (code === 'ROOM_EXPIRED' || code === 'CLIENT_UPDATE_REQUIRED' || code === 'INVALID_CREDENTIAL' || code === 'ROOM_LOCKED' || code === 'ROOM_NOT_FOUND') {
          this.stopped = true;
          this.callbacks?.onStatus('closed');
          return;
        }
        this.scheduleRetry();
      }
    }
  }

  private handleFrame(socket: WebSocket, data: unknown): void {
    if (this.stopped || socket !== this.socket) return;
    try {
      if (typeof data !== 'string') throw new Error();
      const parsedJson: unknown = JSON.parse(data);
      const parsed = ServerMessageSchema.safeParse(parsedJson);
      if (!parsed.success) throw new Error();
      this.attempt = 0;
      this.callbacks?.onMessage(parsed.data);
    } catch {
      this.callbacks?.onError(new RoomSocketError('INVALID_MESSAGE'));
      socket.close(1002, 'Invalid server message');
    }
  }

  private scheduleRetry(): void {
    this.callbacks?.onStatus('reconnecting');
    const delay = RETRY_DELAYS_MS[Math.min(this.attempt++, RETRY_DELAYS_MS.length - 1)];
    const generation = this.generation;
    this.timer = this.environment.setTimeoutImpl(() => { this.timer = null; void this.openSocket(generation); }, delay);
  }

  private retryNow(): void {
    if (this.stopped || !this.timer) return;
    this.environment.clearTimeoutImpl(this.timer); this.timer = null;
    void this.openSocket(this.generation);
  }

  send(command: CommandEnvelope): void {
    if (!this.socket || this.socket.readyState !== this.environment.WebSocketImpl.OPEN) throw new RoomSocketError('SERVER_UNAVAILABLE');
    this.socket.send(JSON.stringify(CommandEnvelopeSchema.parse(command)));
  }

  close(): void {
    this.stopped = true; this.generation++;
    if (this.timer) this.environment.clearTimeoutImpl(this.timer);
    this.timer = null;
    this.environment.windowImpl.removeEventListener('online', this.wake);
    this.environment.documentImpl.removeEventListener('visibilitychange', this.visible);
    const socket = this.socket; this.socket = null;
    if (socket && socket.readyState < 2) socket.close(1000, 'Client closed');
    this.callbacks?.onStatus('closed');
  }
}

export const browserRoomSocketEnvironment: RoomSocketEnvironment = {
  WebSocketImpl: WebSocket, setTimeoutImpl: setTimeout, clearTimeoutImpl: clearTimeout,
  windowImpl: window, documentImpl: document,
};

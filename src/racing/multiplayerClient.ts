import { CarId, RacerState, RoomSnapshot, TimeOfDay, TrackId } from './types';

export interface RaceTickRacer {
  id: string;
  s: number;
  lap: number;
  t: number;
  lateral: number;
  speedKmh: number;
  heading: number;
  pitch: number;
  steer: number;
  drifting: boolean;
  nitroActive: boolean;
  finished: boolean;
  finishTimeMs: number | null;
  position: number;
  topSpeedKmh: number;
  driftTimeSec: number;
}

export interface MultiplayerCallbacks {
  onConnectionChange: (connected: boolean) => void;
  onWelcome: (id: string) => void;
  onRoomSnapshot: (room: RoomSnapshot) => void;
  onCountdown: (sec: number) => void;
  onTick: (raceElapsedMs: number, racers: RaceTickRacer[]) => void;
  onRacerFinished: (racerId: string, name: string, finishTimeMs: number) => void;
  onRaceFinished: (room: RoomSnapshot) => void;
  onRoomLeft: () => void;
  onError: (message: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private cb: MultiplayerCallbacks;
  private disposed = false;
  private reconnectTimer = 0;
  private retryMs = 1000;
  private pendingMessages: string[] = [];

  constructor(callbacks: MultiplayerCallbacks) {
    this.cb = callbacks;
    this.connect();
  }

  private connect(): void {
    if (this.disposed) return;
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.addEventListener('open', () => {
        if (this.disposed) {
          ws.close();
          return;
        }
        this.retryMs = 1000;
        this.cb.onConnectionChange(true);
        while (this.pendingMessages.length > 0 && ws.readyState === WebSocket.OPEN) {
          const next = this.pendingMessages.shift();
          if (next) ws.send(next);
        }
      });

      ws.addEventListener('message', (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        switch (msg.type) {
          case 'welcome':
            if (typeof msg.id === 'string') this.cb.onWelcome(msg.id);
            break;
          case 'room:snapshot':
            if (msg.room) this.cb.onRoomSnapshot(msg.room as RoomSnapshot);
            break;
          case 'race:countdown':
            if (typeof msg.countdownSec === 'number') this.cb.onCountdown(msg.countdownSec);
            break;
          case 'race:tick':
            if (typeof msg.raceElapsedMs === 'number' && Array.isArray(msg.racers)) {
              this.cb.onTick(msg.raceElapsedMs, msg.racers as RaceTickRacer[]);
            }
            break;
          case 'race:racerFinished':
            if (typeof msg.racerId === 'string' && typeof msg.finishTimeMs === 'number') {
              this.cb.onRacerFinished(msg.racerId, String(msg.name ?? ''), msg.finishTimeMs);
            }
            break;
          case 'race:finished':
            if (msg.room) this.cb.onRaceFinished(msg.room as RoomSnapshot);
            break;
          case 'room:left':
            this.cb.onRoomLeft();
            break;
          case 'error':
            if (typeof msg.message === 'string') this.cb.onError(msg.message);
            break;
        }
      });

      ws.addEventListener('close', () => {
        if (this.ws === ws) this.ws = null;
        this.cb.onConnectionChange(false);
        if (!this.disposed) {
          this.reconnectTimer = window.setTimeout(() => this.connect(), this.retryMs);
          this.retryMs = Math.min(8000, this.retryMs * 1.5);
        }
      });

      ws.addEventListener('error', () => {
        // Close event handles reconnect cleanly
      });
    } catch {
      this.cb.onConnectionChange(false);
    }
  }

  private send(payload: unknown): void {
    const encoded = JSON.stringify(payload);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(encoded);
    } else if (!this.disposed && (payload as { type?: string }).type !== 'race:state') {
      this.pendingMessages.push(encoded);
    }
  }

  public quickMatch(name: string, carId: CarId, paintHex: string, trackId: TrackId, timeOfDay: TimeOfDay): void {
    this.send({ type: 'room:quickMatch', name, carId, paintHex, trackId, timeOfDay });
  }

  public createRoom(name: string, carId: CarId, paintHex: string, trackId: TrackId, timeOfDay: TimeOfDay): void {
    this.send({ type: 'room:create', name, carId, paintHex, trackId, timeOfDay, isPrivate: true });
  }

  public joinRoom(code: string, name: string, carId: CarId, paintHex: string): void {
    this.send({ type: 'room:join', code, name, carId, paintHex });
  }

  public updateConfig(trackId: TrackId, timeOfDay: TimeOfDay): void {
    this.send({ type: 'room:updateConfig', trackId, timeOfDay });
  }

  public updatePlayer(name: string, carId: CarId, paintHex: string): void {
    this.send({ type: 'room:updatePlayer', name, carId, paintHex });
  }

  public startRace(): void {
    this.send({ type: 'room:start' });
  }

  public rematch(): void {
    this.send({ type: 'room:rematch' });
  }

  public leaveRoom(): void {
    this.send({ type: 'room:leave' });
  }

  public sendRaceState(state: {
    s: number;
    t: number;
    lap: number;
    lateral: number;
    speedKmh: number;
    heading: number;
    pitch: number;
    steer: number;
    drifting: boolean;
    nitroActive: boolean;
    topSpeedKmh: number;
    driftTimeSec: number;
  }): void {
    this.send({ type: 'race:state', ...state });
  }

  public dispose(): void {
    this.disposed = true;
    window.clearTimeout(this.reconnectTimer);
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
  }
}

export type { RacerState };

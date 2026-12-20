import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  type BuiltTrackData,
  getBuiltTrack,
  getTrackDef,
  sampleTrackAt,
} from './src/racing/tracks.ts';
import {
  CAR_SPECS,
  type CarId,
  type RacerState,
  type RoomSnapshot,
  type TimeOfDay,
  type TrackId,
  getCarSpec,
} from './src/racing/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_RACERS = 6;
const TICK_MS = 50; // 20 Hz server physics & broadcast tick
const VALID_CARS = new Set<CarId>(['valkyrie-gt', 'apex-stradale', 'summit-v12', 'kuro-rally']);
const VALID_TRACKS = new Set<TrackId>(['summit-pass', 'col-de-apex', 'kacha-rasta']);
const VALID_TOD = new Set<TimeOfDay>(['day', 'sunset', 'night']);
const AI_NAMES = ['K. Takahashi', 'M. Rossi', 'S. Lindqvist', 'A. Verma', 'J. Morales', 'L. Chen'];
const AI_PAINTS = ['#d92638', '#1d4ed8', '#0f766e', '#e8edf2', '#f59e0b', '#64748b'];

interface ClientMeta {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
  name: string;
  carId: CarId;
  paintHex: string;
  alive: boolean;
}

interface InternalRacer extends RacerState {
  aiLaneTarget: number;
  aiLaneTimer: number;
  aiSkill: number;
  aiSpeedMs: number;
  aiNitroTimer: number;
  aiLastS: number;
  lastClientT: number;
  lastClientUpdateMs: number;
}

interface RoomInternal {
  code: string;
  isPrivate: boolean;
  trackId: TrackId;
  timeOfDay: TimeOfDay;
  laps: number;
  status: 'lobby' | 'countdown' | 'racing' | 'finished';
  hostId: string;
  countdownEndsAt: number;
  raceStartedAt: number;
  raceFinishedAt: number;
  racers: Map<string, InternalRacer>;
  createdAt: number;
}

const clients = new Map<string, ClientMeta>();
const rooms = new Map<string, RoomInternal>();

function safeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Driver';
  const cleaned = raw.replace(/[^\w\s.-]/g, '').trim().slice(0, 18);
  return cleaned || 'Driver';
}

function safeCar(raw: unknown): CarId {
  return typeof raw === 'string' && VALID_CARS.has(raw as CarId) ? (raw as CarId) : 'apex-stradale';
}

function safeTrack(raw: unknown): TrackId {
  return typeof raw === 'string' && VALID_TRACKS.has(raw as TrackId) ? (raw as TrackId) : 'summit-pass';
}

function safeTod(raw: unknown): TimeOfDay {
  return typeof raw === 'string' && VALID_TOD.has(raw as TimeOfDay) ? (raw as TimeOfDay) : 'sunset';
}

function safePaint(raw: unknown): string {
  return typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#f59e0b';
}

function safeCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function finiteClamp(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function serializeRacer(r: InternalRacer): RacerState {
  return {
    id: r.id,
    name: r.name,
    isAI: r.isAI,
    carId: r.carId,
    paintHex: r.paintHex,
    ready: r.ready,
    s: r.s,
    lap: r.lap,
    t: r.t,
    lateral: r.lateral,
    speedKmh: r.speedKmh,
    heading: r.heading,
    pitch: r.pitch,
    steer: r.steer,
    drifting: r.drifting,
    nitroActive: r.nitroActive,
    finished: r.finished,
    finishTimeMs: r.finishTimeMs,
    topSpeedKmh: r.topSpeedKmh,
    driftTimeSec: r.driftTimeSec,
    position: r.position,
    connected: r.connected,
    gridSlot: r.gridSlot,
  };
}

function serializeRoom(room: RoomInternal): RoomSnapshot {
  const now = Date.now();
  const countdownSec =
    room.status === 'countdown' ? Math.max(0, Math.min(3, Math.ceil((room.countdownEndsAt - now) / 1000))) : 0;
  const raceElapsedMs =
    room.status === 'racing'
      ? Math.max(0, now - room.raceStartedAt)
      : room.status === 'finished'
      ? Math.max(0, room.raceFinishedAt - room.raceStartedAt)
      : 0;

  return {
    code: room.code,
    isPrivate: room.isPrivate,
    trackId: room.trackId,
    timeOfDay: room.timeOfDay,
    laps: room.laps,
    status: room.status,
    hostId: room.hostId,
    countdownSec,
    raceElapsedMs,
    racers: Array.from(room.racers.values())
      .sort((a, b) => a.position - b.position)
      .map(serializeRacer),
  };
}

function broadcastRoom(room: RoomInternal, msg: unknown): void {
  const encoded = JSON.stringify(msg);
  for (const r of room.racers.values()) {
    if (r.isAI) continue;
    const c = clients.get(r.id);
    if (c && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(encoded);
    }
  }
}

function recomputePositions(room: RoomInternal): void {
  const sorted = Array.from(room.racers.values()).sort((a, b) => {
    if (a.finished && b.finished) {
      return (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0);
    }
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.s - a.s;
  });
  sorted.forEach((r, idx) => {
    r.position = idx + 1;
  });
}

function gridSpawnForSlot(slot: number, track: BuiltTrackData): { t: number; lateral: number; heading: number; pitch: number } {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const lateral = side * 4.2;
  const backMeters = row * 7.5 + 2.5;
  const rawT = track.def.isLoop
    ? (1 - backMeters / track.totalLength) % 1
    : Math.max(0.004, 0.015 - backMeters / track.totalLength);
  const sp = sampleTrackAt(track, rawT);
  const heading = Math.atan2(sp.tangent.x, sp.tangent.z);
  return { t: rawT, lateral, heading, pitch: sp.pitch };
}

function createRacerFromClient(client: ClientMeta, slot: number, track: BuiltTrackData): InternalRacer {
  const sp = gridSpawnForSlot(slot, track);
  return {
    id: client.id,
    name: client.name,
    isAI: false,
    carId: client.carId,
    paintHex: client.paintHex,
    ready: true,
    s: 0,
    lap: 1,
    t: sp.t,
    lateral: sp.lateral,
    speedKmh: 0,
    heading: sp.heading,
    pitch: sp.pitch,
    steer: 0,
    drifting: false,
    nitroActive: false,
    finished: false,
    finishTimeMs: null,
    topSpeedKmh: 0,
    driftTimeSec: 0,
    position: slot + 1,
    connected: true,
    gridSlot: slot,
    aiLaneTarget: sp.lateral,
    aiLaneTimer: 1,
    aiSkill: 0.9,
    aiSpeedMs: 0,
    aiNitroTimer: 0,
    aiLastS: 0,
    lastClientT: sp.t,
    lastClientUpdateMs: Date.now(),
  };
}

function fillWithAI(room: RoomInternal): void {
  const track = getBuiltTrack(room.trackId);
  let slot = 0;
  for (const r of room.racers.values()) {
    r.gridSlot = slot;
    const sp = gridSpawnForSlot(slot, track);
    r.t = sp.t;
    r.lateral = sp.lateral;
    r.heading = sp.heading;
    r.pitch = sp.pitch;
    r.s = 0;
    r.lap = 1;
    r.speedKmh = 0;
    r.steer = 0;
    r.drifting = false;
    r.nitroActive = false;
    r.finished = false;
    r.finishTimeMs = null;
    r.topSpeedKmh = 0;
    r.driftTimeSec = 0;
    r.lastClientT = sp.t;
    r.lastClientUpdateMs = Date.now();
    slot++;
  }

  let aiIdx = 0;
  while (room.racers.size < MAX_RACERS) {
    const id = `ai-${room.code}-${aiIdx}`;
    const spec = CAR_SPECS[aiIdx % CAR_SPECS.length];
    const sp = gridSpawnForSlot(slot, track);
    const ai: InternalRacer = {
      id,
      name: AI_NAMES[aiIdx % AI_NAMES.length],
      isAI: true,
      carId: spec.id,
      paintHex: AI_PAINTS[(aiIdx + room.code.charCodeAt(0)) % AI_PAINTS.length],
      ready: true,
      s: 0,
      lap: 1,
      t: sp.t,
      lateral: sp.lateral,
      speedKmh: 0,
      heading: sp.heading,
      pitch: sp.pitch,
      steer: 0,
      drifting: false,
      nitroActive: false,
      finished: false,
      finishTimeMs: null,
      topSpeedKmh: 0,
      driftTimeSec: 0,
      position: slot + 1,
      connected: true,
      gridSlot: slot,
      aiLaneTarget: sp.lateral * 0.7,
      aiLaneTimer: 1.5 + Math.random() * 2,
      aiSkill: 0.79 + (aiIdx % 4) * 0.045,
      aiSpeedMs: 0,
      aiNitroTimer: 0,
      aiLastS: 0,
      lastClientT: sp.t,
      lastClientUpdateMs: Date.now(),
    };
    room.racers.set(id, ai);
    slot++;
    aiIdx++;
  }
  recomputePositions(room);
}

function removeClientFromRoom(client: ClientMeta): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.racers.delete(client.id);
  const humanCount = Array.from(room.racers.values()).filter((r) => !r.isAI).length;
  if (humanCount === 0) {
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === client.id) {
    const nextHost = Array.from(room.racers.values()).find((r) => !r.isAI);
    if (nextHost) room.hostId = nextHost.id;
  }
  recomputePositions(room);
  broadcastRoom(room, { type: 'room:snapshot', room: serializeRoom(room) });
}

function startRoomCountdown(room: RoomInternal): void {
  if (room.status !== 'lobby') return;
  // Remove any leftover AI before fresh fill
  for (const [id, r] of room.racers.entries()) {
    if (r.isAI) room.racers.delete(id);
  }
  fillWithAI(room);
  room.status = 'countdown';
  room.countdownEndsAt = Date.now() + 3000;
  room.raceStartedAt = 0;
  broadcastRoom(room, { type: 'room:snapshot', room: serializeRoom(room) });
}

function stepAIRacers(room: RoomInternal, dt: number, now: number): void {
  const track = getBuiltTrack(room.trackId);
  const half = track.def.halfWidth - 2.0;

  for (const r of room.racers.values()) {
    if (!r.isAI || r.finished) continue;
    const spec = getCarSpec(r.carId);
    const sp = sampleTrackAt(track, r.t);
    const aheadSp = sampleTrackAt(track, r.t + 0.032);
    const farSp = sampleTrackAt(track, r.t + 0.068);
    const turnSeverity = Math.max(Math.abs(sp.curvature), Math.abs(aheadSp.curvature), Math.abs(farSp.curvature) * 0.7);

    // Slight rubber-banding relative to lead human so races stay exciting & fair
    const humanRacers = Array.from(room.racers.values()).filter((x) => !x.isAI);
    let rubber = 1.0;
    if (humanRacers.length > 0) {
      const leadHumanS = Math.max(...humanRacers.map((h) => h.s));
      const delta = leadHumanS - r.s;
      rubber = Math.max(0.92, Math.min(1.07, 1 + delta * 0.25));
    }

    const baseMaxMs = (spec.topSpeedKmh / 3.6) * r.aiSkill * rubber;
    const cornerLimitMs = Math.max(24, baseMaxMs * (1 - Math.min(0.46, turnSeverity * 22)));
    const useNitro = turnSeverity < 0.008 && r.aiSpeedMs > baseMaxMs * 0.65 && Math.random() < 0.03;
    if (useNitro && r.aiNitroTimer <= 0) r.aiNitroTimer = 1.6 + Math.random() * 1.4;
    if (r.aiNitroTimer > 0) r.aiNitroTimer = Math.max(0, r.aiNitroTimer - dt);

    const targetMs = Math.min(baseMaxMs * (r.aiNitroTimer > 0 ? 1.18 : 1.0), cornerLimitMs);
    const accelRate = targetMs > r.aiSpeedMs ? spec.accel * 0.74 : 26;
    r.aiSpeedMs += Math.sign(targetMs - r.aiSpeedMs) * Math.min(Math.abs(targetMs - r.aiSpeedMs), accelRate * dt);
    r.speedKmh = Math.round(r.aiSpeedMs * 3.6);
    if (r.speedKmh > r.topSpeedKmh) r.topSpeedKmh = r.speedKmh;
    r.nitroActive = r.aiNitroTimer > 0;
    r.drifting = turnSeverity > 0.011 && r.aiSpeedMs > 30;
    if (r.drifting) r.driftTimeSec += dt;

    // Gentle lane switching for natural overtaking
    r.aiLaneTimer -= dt;
    if (r.aiLaneTimer <= 0) {
      r.aiLaneTimer = 1.8 + Math.random() * 2.5;
      const apexBias = aheadSp.curvature > 0.004 ? -2.8 : aheadSp.curvature < -0.004 ? 2.8 : 0;
      r.aiLaneTarget = Math.max(-half, Math.min(half, apexBias + (Math.random() - 0.5) * 4.5));
    }
    r.lateral += (r.aiLaneTarget - r.lateral) * Math.min(1, dt * 1.8);

    const ds = (r.aiSpeedMs * dt) / track.totalLength;
    r.s += ds;
    if (track.def.isLoop) {
      r.t = (r.t + ds) % 1;
      r.lap = Math.min(room.laps, Math.floor(r.s) + 1);
    } else {
      r.t = Math.min(1, r.s);
      r.lap = 1;
    }

    const updatedSp = sampleTrackAt(track, r.t);
    r.heading = Math.atan2(updatedSp.tangent.x, updatedSp.tangent.z);
    r.pitch = updatedSp.pitch;
    r.steer = Math.max(-1, Math.min(1, aheadSp.curvature * 58));

    if (r.s >= room.laps && !r.finished) {
      r.finished = true;
      r.s = room.laps;
      r.finishTimeMs = Math.max(1000, now - room.raceStartedAt);
      broadcastRoom(room, {
        type: 'race:racerFinished',
        racerId: r.id,
        name: r.name,
        finishTimeMs: r.finishTimeMs,
      });
    }
  }
}

setInterval(() => {
  const now = Date.now();
  const dt = TICK_MS / 1000;

  for (const room of rooms.values()) {
    if (room.status === 'countdown') {
      if (now >= room.countdownEndsAt) {
        room.status = 'racing';
        room.raceStartedAt = now;
        broadcastRoom(room, { type: 'room:snapshot', room: serializeRoom(room) });
      } else {
        broadcastRoom(room, {
          type: 'race:countdown',
          countdownSec: Math.max(1, Math.min(3, Math.ceil((room.countdownEndsAt - now) / 1000))),
        });
      }
      continue;
    }

    if (room.status === 'racing') {
      stepAIRacers(room, dt, now);
      recomputePositions(room);

      const humans = Array.from(room.racers.values()).filter((r) => !r.isAI);
      const allHumansFinished = humans.length > 0 && humans.every((h) => h.finished);
      const allFinished = Array.from(room.racers.values()).every((r) => r.finished);

      if (allFinished || allHumansFinished) {
        // Assign realistic projected times for any unfinished AI racers
        const elapsed = now - room.raceStartedAt;
        for (const r of room.racers.values()) {
          if (!r.finished) {
            r.finished = true;
            const remFrac = Math.max(0.01, (room.laps - r.s) / Math.max(0.1, room.laps));
            r.finishTimeMs = Math.round(elapsed + remFrac * 35000);
          }
        }
        recomputePositions(room);
        room.status = 'finished';
        room.raceFinishedAt = now;
        broadcastRoom(room, { type: 'race:finished', room: serializeRoom(room) });
      } else {
        broadcastRoom(room, {
          type: 'race:tick',
          raceElapsedMs: now - room.raceStartedAt,
          racers: Array.from(room.racers.values()).map((r) => ({
            id: r.id,
            s: r.s,
            lap: r.lap,
            t: r.t,
            lateral: r.lateral,
            speedKmh: r.speedKmh,
            heading: r.heading,
            pitch: r.pitch,
            steer: r.steer,
            drifting: r.drifting,
            nitroActive: r.nitroActive,
            finished: r.finished,
            finishTimeMs: r.finishTimeMs,
            position: r.position,
            topSpeedKmh: r.topSpeedKmh,
            driftTimeSec: r.driftTimeSec,
          })),
        });
      }
    }
  }
}, TICK_MS);

async function bootstrap() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, players: clients.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const publicRooms = Array.from(rooms.values())
      .filter((r) => !r.isPrivate && r.status === 'lobby')
      .map((r) => ({
        code: r.code,
        trackId: r.trackId,
        timeOfDay: r.timeOfDay,
        players: Array.from(r.racers.values()).filter((x) => !x.isAI).length,
        maxPlayers: MAX_RACERS,
      }));
    res.json({ rooms: publicRooms });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  // Keepalive ping to evict dropped connections cleanly
  setInterval(() => {
    for (const c of clients.values()) {
      if (!c.alive) {
        c.ws.terminate();
        continue;
      }
      c.alive = false;
      if (c.ws.readyState === WebSocket.OPEN) {
        c.ws.ping();
      }
    }
  }, 25000);

  wss.on('connection', (ws) => {
    const id = crypto.randomUUID().slice(0, 12);
    const client: ClientMeta = {
      id,
      ws,
      roomCode: null,
      name: 'Driver',
      carId: 'apex-stradale',
      paintHex: '#f59e0b',
      alive: true,
    };
    clients.set(id, client);
    sendJson(ws, { type: 'welcome', id });

    ws.on('pong', () => {
      client.alive = true;
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      switch (msg.type) {
        case 'room:quickMatch': {
          removeClientFromRoom(client);
          client.name = safeName(msg.name);
          client.carId = safeCar(msg.carId);
          client.paintHex = safePaint(msg.paintHex);
          const wantedTrack = safeTrack(msg.trackId);
          const wantedTod = safeTod(msg.timeOfDay);

          let target = Array.from(rooms.values()).find(
            (r) =>
              !r.isPrivate &&
              r.status === 'lobby' &&
              Array.from(r.racers.values()).filter((x) => !x.isAI).length < MAX_RACERS,
          );
          if (!target) {
            const code = generateRoomCode();
            const def = getTrackDef(wantedTrack);
            target = {
              code,
              isPrivate: false,
              trackId: wantedTrack,
              timeOfDay: wantedTod,
              laps: def.defaultLaps,
              status: 'lobby',
              hostId: client.id,
              countdownEndsAt: 0,
              raceStartedAt: 0,
              raceFinishedAt: 0,
              racers: new Map(),
              createdAt: Date.now(),
            };
            rooms.set(code, target);
          }
          const track = getBuiltTrack(target.trackId);
          const slot = target.racers.size;
          target.racers.set(client.id, createRacerFromClient(client, slot, track));
          client.roomCode = target.code;
          recomputePositions(target);
          broadcastRoom(target, { type: 'room:snapshot', room: serializeRoom(target) });
          break;
        }

        case 'room:create': {
          removeClientFromRoom(client);
          client.name = safeName(msg.name);
          client.carId = safeCar(msg.carId);
          client.paintHex = safePaint(msg.paintHex);
          const trackId = safeTrack(msg.trackId);
          const timeOfDay = safeTod(msg.timeOfDay);
          const isPrivate = msg.isPrivate !== false;
          const code = generateRoomCode();
          const def = getTrackDef(trackId);
          const room: RoomInternal = {
            code,
            isPrivate,
            trackId,
            timeOfDay,
            laps: def.defaultLaps,
            status: 'lobby',
            hostId: client.id,
            countdownEndsAt: 0,
            raceStartedAt: 0,
            raceFinishedAt: 0,
            racers: new Map(),
            createdAt: Date.now(),
          };
          const track = getBuiltTrack(trackId);
          room.racers.set(client.id, createRacerFromClient(client, 0, track));
          rooms.set(code, room);
          client.roomCode = code;
          broadcastRoom(room, { type: 'room:snapshot', room: serializeRoom(room) });
          break;
        }

        case 'room:join': {
          const code = safeCode(msg.code);
          const room = rooms.get(code);
          if (!room) {
            sendJson(ws, { type: 'error', message: `Room ${code || '?'} not found.` });
            return;
          }
          if (room.status !== 'lobby') {
            sendJson(ws, { type: 'error', message: 'Race already in progress. Try Quick Match.' });
            return;
          }
          if (Array.from(room.racers.values()).filter((x) => !x.isAI).length >= MAX_RACERS) {
            sendJson(ws, { type: 'error', message: 'Room is full (6/6 racers).' });
            return;
          }
          removeClientFromRoom(client);
          client.name = safeName(msg.name);
          client.carId = safeCar(msg.carId);
          client.paintHex = safePaint(msg.paintHex);
          const track = getBuiltTrack(room.trackId);
          room.racers.set(client.id, createRacerFromClient(client, room.racers.size, track));
          client.roomCode = code;
          recomputePositions(room);
          broadcastRoom(room, { type: 'room:snapshot', room: serializeRoom(room) });
          break;
        }

        case 'room:updateConfig': {
          if (!client.roomCode) return;
          const room = rooms.get(client.roomCode);
          if (!room || room.hostId !== client.id || room.status !== 'lobby') return;
          if (msg.trackId !== undefined) {
            room.trackId = safeTrack(msg.trackId);
            room.laps = getTrackDef(room.trackId).defaultLaps;
          }
          if (msg.timeOfDay !== undefined) room.timeOfDay = safeTod(msg.timeOfDay);
          broadcastRoom(room, { type: 'room:snapshot', room: serializeRoom(room) });
          break;
        }

        case 'room:updatePlayer': {
          if (!client.roomCode) return;
          const room = rooms.get(client.roomCode);
          if (!room || room.status !== 'lobby') return;
          const racer = room.racers.get(client.id);
          if (!racer) return;
          client.name = safeName(msg.name ?? client.name);
          client.carId = safeCar(msg.carId ?? client.carId);
          client.paintHex = safePaint(msg.paintHex ?? client.paintHex);
          racer.name = client.name;
          racer.carId = client.carId;
          racer.paintHex = client.paintHex;
          broadcastRoom(room, { type: 'room:snapshot', room: serializeRoom(room) });
          break;
        }

        case 'room:start': {
          if (!client.roomCode) return;
          const room = rooms.get(client.roomCode);
          if (!room || room.hostId !== client.id || room.status !== 'lobby') return;
          startRoomCountdown(room);
          break;
        }

        case 'room:rematch': {
          if (!client.roomCode) return;
          const room = rooms.get(client.roomCode);
          if (!room) return;
          // Strip AI bots and reset back to lobby with same humans
          for (const [id, r] of room.racers.entries()) {
            if (r.isAI) room.racers.delete(id);
          }
          room.status = 'lobby';
          room.countdownEndsAt = 0;
          room.raceStartedAt = 0;
          room.raceFinishedAt = 0;
          const track = getBuiltTrack(room.trackId);
          let slot = 0;
          for (const r of room.racers.values()) {
            r.gridSlot = slot;
            const sp = gridSpawnForSlot(slot, track);
            r.t = sp.t;
            r.lateral = sp.lateral;
            r.s = 0;
            r.lap = 1;
            r.finished = false;
            r.finishTimeMs = null;
            r.speedKmh = 0;
            r.topSpeedKmh = 0;
            r.driftTimeSec = 0;
            slot++;
          }
          recomputePositions(room);
          broadcastRoom(room, { type: 'room:snapshot', room: serializeRoom(room) });
          break;
        }

        case 'room:leave': {
          removeClientFromRoom(client);
          sendJson(ws, { type: 'room:left' });
          break;
        }

        case 'race:state': {
          if (!client.roomCode) return;
          const room = rooms.get(client.roomCode);
          if (!room || room.status !== 'racing') return;
          const r = room.racers.get(client.id);
          if (!r || r.finished) return;

          const now = Date.now();
          const dtSec = Math.max(0.02, Math.min(1.5, (now - r.lastClientUpdateMs) / 1000));
          r.lastClientUpdateMs = now;

          const track = getBuiltTrack(room.trackId);
          const nextS = finiteClamp(msg.s, r.s - 0.15, room.laps + 0.05, r.s);
          // Anti-teleport guard: cap progress advance per elapsed time based on max car speed (~140 m/s with nitro)
          const maxDeltaS = (165 * dtSec) / track.totalLength;
          if (nextS - r.s <= maxDeltaS + 0.06) {
            r.s = Math.max(r.s - 0.04, Math.max(0, nextS));
          }
          r.t = finiteClamp(msg.t, 0, 1, r.t);
          r.lap = Math.max(1, Math.min(room.laps, Math.floor(r.s) + 1));
          r.lateral = finiteClamp(msg.lateral, -track.def.halfWidth, track.def.halfWidth, r.lateral);
          r.speedKmh = Math.round(finiteClamp(msg.speedKmh, 0, 480, r.speedKmh));
          r.heading = finiteClamp(msg.heading, -Math.PI * 4, Math.PI * 4, r.heading);
          r.pitch = finiteClamp(msg.pitch, -1.2, 1.2, r.pitch);
          r.steer = finiteClamp(msg.steer, -1, 1, r.steer);
          r.drifting = Boolean(msg.drifting);
          r.nitroActive = Boolean(msg.nitroActive);
          r.topSpeedKmh = Math.max(r.topSpeedKmh, r.speedKmh);
          r.driftTimeSec = finiteClamp(msg.driftTimeSec, 0, 3600, r.driftTimeSec);

          if (r.s >= room.laps && !r.finished) {
            r.finished = true;
            r.s = room.laps;
            r.finishTimeMs = Math.max(1000, now - room.raceStartedAt);
            broadcastRoom(room, {
              type: 'race:racerFinished',
              racerId: r.id,
              name: r.name,
              finishTimeMs: r.finishTimeMs,
            });
          }
          break;
        }
      }
    });

    ws.on('close', () => {
      removeClientFromRoom(client);
      clients.delete(id);
    });
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Apex Pass server listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start Apex Pass server:', err);
  process.exit(1);
});

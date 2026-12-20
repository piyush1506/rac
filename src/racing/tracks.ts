import type { TrackId } from './types.ts';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TrackSegmentFeature {
  startT: number;
  endT: number;
  kind: 'tunnel' | 'bridge';
}

export interface TrackDefinition {
  id: TrackId;
  name: string;
  formatLabel: string;
  tagline: string;
  isLoop: boolean;
  defaultLaps: number;
  roadWidth: number; // full paved width in meters
  halfWidth: number;
  controlPoints: Vec3[];
  features: TrackSegmentFeature[];
  sampleCount: number;
  surface?: 'asphalt' | 'dirt';
}

export const TRACK_DEFS: TrackDefinition[] = [
  {
    id: 'summit-pass',
    name: 'Redline Summit Pass',
    formatLabel: 'Point-to-Point',
    tagline: 'Switchbacks, tunnel & summit finish',
    isLoop: false,
    defaultLaps: 1,
    roadWidth: 24.0,
    halfWidth: 12.0,
    sampleCount: 720,
    features: [
      { startT: 0.21, endT: 0.30, kind: 'bridge' },
      { startT: 0.42, endT: 0.51, kind: 'tunnel' },
    ],
    // Giant dramatic ascending/sweeping mountain pass (~1.95 km) with wide exhilarating hairpins
    controlPoints: [
      { x: 0, y: 8, z: 0 },
      { x: 0, y: 10, z: -95 },
      { x: 26, y: 15, z: -195 },
      { x: 112, y: 24, z: -265 },
      { x: 176, y: 34, z: -200 },
      { x: 142, y: 42, z: -98 },
      { x: 205, y: 50, z: -25 },
      { x: 325, y: 58, z: -60 },
      { x: 392, y: 66, z: -165 },
      { x: 332, y: 74, z: -275 },
      { x: 235, y: 80, z: -365 },
      { x: 270, y: 86, z: -475 },
      { x: 395, y: 90, z: -530 },
      { x: 515, y: 88, z: -465 },
      { x: 560, y: 80, z: -340 },
      { x: 645, y: 76, z: -245 },
      { x: 760, y: 82, z: -270 },
      { x: 830, y: 94, z: -375 },
      { x: 795, y: 106, z: -495 },
      { x: 855, y: 114, z: -600 },
      { x: 960, y: 118, z: -640 },
    ],
  },
  {
    id: 'col-de-apex',
    name: 'Col de Apex Loop',
    formatLabel: '2-Lap Circuit',
    tagline: 'Fast banked alpine circuit & viaduct',
    isLoop: true,
    defaultLaps: 2,
    roadWidth: 24.8,
    halfWidth: 12.4,
    sampleCount: 640,
    features: [
      { startT: 0.19, endT: 0.29, kind: 'bridge' },
      { startT: 0.68, endT: 0.76, kind: 'tunnel' },
    ],
    // Smooth closed grand mountain loop (~1.38 km per lap)
    controlPoints: [
      { x: 0, y: 18, z: 0 },
      { x: 0, y: 20, z: -130 },
      { x: 68, y: 30, z: -248 },
      { x: 188, y: 44, z: -282 },
      { x: 300, y: 56, z: -210 },
      { x: 332, y: 52, z: -85 },
      { x: 405, y: 42, z: 18 },
      { x: 392, y: 32, z: 145 },
      { x: 282, y: 24, z: 228 },
      { x: 148, y: 20, z: 208 },
      { x: 48, y: 18, z: 122 },
    ],
  },
  {
    id: 'kacha-rasta',
    name: 'Kacha Rasta Trail',
    formatLabel: 'Dirt Trail',
    tagline: 'River bridge, sharp hairpins, snowdrifts & mud',
    isLoop: false,
    defaultLaps: 1,
    roadWidth: 23.2,
    halfWidth: 11.6,
    sampleCount: 720,
    surface: 'dirt',
    // Bridge placed right in early sightline (~14-24%) across a bright turquoise river gorge!
    features: [
      { startT: 0.13, endT: 0.23, kind: 'bridge' },
    ],
    // Challenging mountain dirt track with river plunge + tight hairpin switchbacks & steep climbs
    controlPoints: [
      { x: 0, y: 20, z: 0 },
      { x: 0, y: 18, z: -115 },
      { x: -18, y: 16, z: -245 },
      { x: -58, y: 16, z: -380 },
      { x: -158, y: 22, z: -445 },
      { x: -248, y: 32, z: -365 },
      { x: -195, y: 42, z: -255 },
      { x: -245, y: 50, z: -145 },
      { x: -355, y: 58, z: -105 },
      { x: -455, y: 66, z: -195 },
      { x: -405, y: 74, z: -315 },
      { x: -445, y: 80, z: -445 },
      { x: -575, y: 84, z: -515 },
      { x: -690, y: 76, z: -435 },
      { x: -665, y: 68, z: -305 },
      { x: -755, y: 72, z: -195 },
      { x: -875, y: 84, z: -245 },
      { x: -915, y: 98, z: -380 },
      { x: -865, y: 112, z: -505 },
      { x: -965, y: 122, z: -615 },
    ],
  },
];

export function getTrackDef(id: TrackId): TrackDefinition {
  return TRACK_DEFS.find((t) => t.id === id) ?? TRACK_DEFS[0];
}

export interface TrackSample {
  t: number; // 0..1 normalized index fraction
  sMeters: number; // arc length in meters from start
  pos: Vec3;
  tangent: Vec3; // unit forward vector
  right: Vec3; // unit screen-right vector (tangent x up)
  up: Vec3; // unit up vector
  curvature: number; // signed turn curvature for banking/AI braking
  pitch: number; // elevation slope radians
}

export interface BuiltTrackData {
  def: TrackDefinition;
  samples: TrackSample[];
  totalLength: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number; minY: number; maxY: number };
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleRawCurve(pts: Vec3[], isLoop: boolean, u: number): Vec3 {
  const n = pts.length;
  const segs = isLoop ? n : n - 1;
  const scaled = Math.max(0, Math.min(segs, u * segs));
  const i = Math.min(segs - 1, Math.floor(scaled));
  const localT = scaled - i;

  const get = (idx: number): Vec3 => {
    if (isLoop) {
      return pts[((idx % n) + n) % n];
    }
    return pts[Math.max(0, Math.min(n - 1, idx))];
  };

  const p0 = get(i - 1);
  const p1 = get(i);
  const p2 = get(i + 1);
  const p3 = get(i + 2);

  return {
    x: catmullRom(p0.x, p1.x, p2.x, p3.x, localT),
    y: catmullRom(p0.y, p1.y, p2.y, p3.y, localT),
    z: catmullRom(p0.z, p1.z, p2.z, p3.z, localT),
  };
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

const trackCache = new Map<TrackId, BuiltTrackData>();

export function getBuiltTrack(id: TrackId): BuiltTrackData {
  const cached = trackCache.get(id);
  if (cached) return cached;

  const def = getTrackDef(id);
  const denseCount = 2400;
  const rawPts: Vec3[] = [];
  const cumLen: number[] = [0];

  for (let i = 0; i <= denseCount; i++) {
    const p = sampleRawCurve(def.controlPoints, def.isLoop, i / denseCount);
    rawPts.push(p);
    if (i > 0) {
      const prev = rawPts[i - 1];
      cumLen.push(cumLen[i - 1] + Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z));
    }
  }
  const totalLength = cumLen[cumLen.length - 1];

  // Re-sample uniformly by arc length so speeds, curves, and lap progress are exact!
  const samples: TrackSample[] = [];
  const N = def.sampleCount;
  let denseIdx = 0;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const positions: Vec3[] = [];
  for (let i = 0; i < N; i++) {
    const targetLen = def.isLoop ? (i / N) * totalLength : (i / (N - 1)) * totalLength;
    while (denseIdx < denseCount - 1 && cumLen[denseIdx + 1] < targetLen) {
      denseIdx++;
    }
    const segStart = cumLen[denseIdx];
    const segEnd = cumLen[denseIdx + 1];
    const alpha = segEnd > segStart ? (targetLen - segStart) / (segEnd - segStart) : 0;
    const a = rawPts[denseIdx];
    const b = rawPts[denseIdx + 1];
    const p = {
      x: a.x + (b.x - a.x) * alpha,
      y: a.y + (b.y - a.y) * alpha,
      z: a.z + (b.z - a.z) * alpha,
    };
    positions.push(p);
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  for (let i = 0; i < N; i++) {
    const prevIdx = def.isLoop ? (i - 1 + N) % N : Math.max(0, i - 1);
    const nextIdx = def.isLoop ? (i + 1) % N : Math.min(N - 1, i + 1);
    const prev = positions[prevIdx];
    const curr = positions[i];
    const next = positions[nextIdx];

    const tangent = normalize({ x: next.x - prev.x, y: next.y - prev.y, z: next.z - prev.z });
    const horizLen = Math.hypot(tangent.x, tangent.z) || 1;
    const pitch = Math.atan2(tangent.y, horizLen);
    // Screen right when looking along tangent in right-handed Y-up = tangent x (0,1,0)
    const right = normalize(cross(tangent, { x: 0, y: 1, z: 0 }));
    const up = normalize(cross(right, tangent));

    // Estimate curvature via heading delta
    const hPrev = Math.atan2(curr.x - prev.x, curr.z - prev.z);
    const hNext = Math.atan2(next.x - curr.x, next.z - curr.z);
    let dh = hNext - hPrev;
    if (dh > Math.PI) dh -= Math.PI * 2;
    if (dh < -Math.PI) dh += Math.PI * 2;
    const ds = Math.max(0.5, totalLength / N);
    const curvature = dh / ds;

    const t = def.isLoop ? i / N : i / (N - 1);
    samples.push({
      t,
      sMeters: t * totalLength,
      pos: curr,
      tangent,
      right,
      up,
      curvature,
      pitch,
    });
  }

  const built: BuiltTrackData = {
    def,
    samples,
    totalLength,
    bounds: { minX, maxX, minZ, maxZ, minY, maxY },
  };
  trackCache.set(id, built);
  return built;
}

export function sampleTrackAt(track: BuiltTrackData, tRaw: number): TrackSample {
  const { samples, def } = track;
  const N = samples.length;
  let t = tRaw;
  if (def.isLoop) {
    t = ((t % 1) + 1) % 1;
  } else {
    t = Math.max(0, Math.min(1, t));
  }
  const fIdx = def.isLoop ? t * N : t * (N - 1);
  const i0 = Math.floor(fIdx) % N;
  const i1 = def.isLoop ? (i0 + 1) % N : Math.min(N - 1, i0 + 1);
  const alpha = fIdx - Math.floor(fIdx);
  const a = samples[i0];
  const b = samples[i1];

  return {
    t,
    sMeters: t * track.totalLength,
    pos: {
      x: a.pos.x + (b.pos.x - a.pos.x) * alpha,
      y: a.pos.y + (b.pos.y - a.pos.y) * alpha,
      z: a.pos.z + (b.pos.z - a.pos.z) * alpha,
    },
    tangent: normalize({
      x: a.tangent.x + (b.tangent.x - a.tangent.x) * alpha,
      y: a.tangent.y + (b.tangent.y - a.tangent.y) * alpha,
      z: a.tangent.z + (b.tangent.z - a.tangent.z) * alpha,
    }),
    right: normalize({
      x: a.right.x + (b.right.x - a.right.x) * alpha,
      y: a.right.y + (b.right.y - a.right.y) * alpha,
      z: a.right.z + (b.right.z - a.right.z) * alpha,
    }),
    up: normalize({
      x: a.up.x + (b.up.x - a.up.x) * alpha,
      y: a.up.y + (b.up.y - a.up.y) * alpha,
      z: a.up.z + (b.up.z - a.up.z) * alpha,
    }),
    curvature: a.curvature + (b.curvature - a.curvature) * alpha,
    pitch: a.pitch + (b.pitch - a.pitch) * alpha,
  };
}

/**
 * Project a world XZ position onto the track near a hint parameter `hintT`.
 * Returns road centerline sample, lateral signed offset (+ right, - left), and exact `t`.
 */
export function projectOntoTrack(
  track: BuiltTrackData,
  wx: number,
  wz: number,
  hintT: number,
  windowSteps = 26,
): { sample: TrackSample; t: number; lateral: number; distSq: number } {
  const { samples, def } = track;
  const N = samples.length;
  const centerIdx = Math.floor((def.isLoop ? ((hintT % 1) + 1) % 1 : Math.max(0, Math.min(1, hintT))) * (def.isLoop ? N : N - 1));

  let bestIdx = centerIdx;
  let bestDistSq = Infinity;

  for (let d = -windowSteps; d <= windowSteps; d++) {
    let idx = centerIdx + d;
    if (def.isLoop) idx = ((idx % N) + N) % N;
    else if (idx < 0 || idx >= N) continue;
    const sp = samples[idx].pos;
    const dx = wx - sp.x;
    const dz = wz - sp.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = idx;
    }
  }

  // Refine continuously between bestIdx and its closer neighbor
  const curr = samples[bestIdx];
  const nextIdx = def.isLoop ? (bestIdx + 1) % N : Math.min(N - 1, bestIdx + 1);
  const prevIdx = def.isLoop ? (bestIdx - 1 + N) % N : Math.max(0, bestIdx - 1);
  const dNext = Math.hypot(wx - samples[nextIdx].pos.x, wz - samples[nextIdx].pos.z);
  const dPrev = Math.hypot(wx - samples[prevIdx].pos.x, wz - samples[prevIdx].pos.z);

  let refinedT = curr.t;
  const segT = def.isLoop ? 1 / N : 1 / (N - 1);
  if (dNext < dPrev && nextIdx !== bestIdx) {
    const a = curr.pos;
    const b = samples[nextIdx].pos;
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const abLenSq = abx * abx + abz * abz || 1;
    const frac = Math.max(0, Math.min(1, ((wx - a.x) * abx + (wz - a.z) * abz) / abLenSq));
    refinedT = def.isLoop ? (curr.t + frac * segT) % 1 : Math.min(1, curr.t + frac * segT);
  } else if (prevIdx !== bestIdx) {
    const a = samples[prevIdx].pos;
    const b = curr.pos;
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const abLenSq = abx * abx + abz * abz || 1;
    const frac = Math.max(0, Math.min(1, ((wx - a.x) * abx + (wz - a.z) * abz) / abLenSq));
    refinedT = def.isLoop
      ? (samples[prevIdx].t + frac * segT + 1) % 1
      : Math.max(0, samples[prevIdx].t + frac * segT);
  }

  const sample = sampleTrackAt(track, refinedT);
  const dx = wx - sample.pos.x;
  const dz = wz - sample.pos.z;
  const lateral = dx * sample.right.x + dz * sample.right.z;

  return { sample, t: refinedT, lateral, distSq: bestDistSq };
}

export function isFeatureAt(track: TrackDefinition, t: number, kind: 'tunnel' | 'bridge'): boolean {
  return track.features.some((f) => f.kind === kind && t >= f.startT && t <= f.endT);
}

export function getRiverSurfaceY(track: BuiltTrackData): number {
  const bridge = track.def.features.find((f) => f.kind === 'bridge');
  if (bridge) {
    const mid = sampleTrackAt(track, (bridge.startT + bridge.endT) * 0.5);
    // Raised closer to bridge deck so rushing river water is unmistakably visible when driving across
    return mid.pos.y - 13.5;
  }
  return track.bounds.minY - 12;
}

export type HazardKind = 'snowdrift' | 'mud' | 'rock' | 'washboard';

export interface TrackHazard {
  id: number;
  kind: HazardKind;
  t: number;
  lateral: number; // centerline offset in meters
  radius: number; // contact radius in meters
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  height: number;
}

const hazardCache = new Map<TrackId, TrackHazard[]>();

/**
 * Deterministic road hazards placed across each mountain pass:
 * - Snowdrifts (prime targets for the customizable Snow Plow!)
 * - Mud pits on dirt tracks
 * - Loose rockslide boulders on sharp corners
 * - Rough washboard rut strips approaching hairpins
 */
export function getTrackHazards(track: BuiltTrackData): TrackHazard[] {
  const cached = hazardCache.get(track.def.id);
  if (cached) return cached;

  const hazards: TrackHazard[] = [];
  const hw = track.def.halfWidth;
  const isDirt = track.def.surface === 'dirt';
  let id = 1;

  const push = (kind: HazardKind, t: number, lateral: number, width: number, depth: number, height: number, radius: number) => {
    const s = sampleTrackAt(track, t);
    const clampedLat = Math.max(-hw + 2.2, Math.min(hw - 2.2, lateral));
    hazards.push({
      id: id++,
      kind,
      t,
      lateral: clampedLat,
      radius,
      x: s.pos.x + s.right.x * clampedLat,
      y: s.pos.y,
      z: s.pos.z + s.right.z * clampedLat,
      width,
      depth,
      height,
    });
  };

  // Prominent plowable snowdrifts spanning lanes (including right ahead of start so players test their plow quickly!)
  const snowSpots: Array<[number, number, number]> = isDirt
    ? [
        [0.065, -2.5, 11.5],
        [0.095, 3.0, 10.5],
        [0.29, 0.0, 16.5],
        [0.44, -2.8, 13.0],
        [0.58, 2.2, 14.5],
        [0.72, -1.5, 16.0],
        [0.83, 1.8, 14.0],
        [0.92, -0.5, 15.0],
      ]
    : [
        [0.08, -2.2, 12.0],
        [0.34, 2.5, 12.5],
        [0.56, 0.0, 17.0],
        [0.75, -2.0, 14.5],
        [0.87, 1.5, 15.5],
      ];
  for (const [t, lat, w] of snowSpots) {
    if (isFeatureAt(track.def, t, 'tunnel') || isFeatureAt(track.def, t, 'bridge')) continue;
    push('snowdrift', t, lat, w, 5.2, 0.95, Math.max(3.4, w * 0.44));
  }

  // Slippery mud pits on Kacha Rasta (especially near the river approaches and bends)
  if (isDirt) {
    const mudSpots: Array<[number, number, number]> = [
      [0.105, -1.8, 7.6],
      [0.255, 2.2, 8.2],
      [0.36, -3.2, 7.4],
      [0.51, 1.5, 8.5],
      [0.64, -2.4, 8.0],
      [0.78, 2.6, 7.8],
      [0.89, -1.6, 8.2],
    ];
    for (const [t, lat, w] of mudSpots) {
      if (isFeatureAt(track.def, t, 'bridge')) continue;
      push('mud', t, lat, w, 8.4, 0.1, w * 0.46);
    }
  }

  // Rough washboard gravel strips ahead of sharp curves
  if (isDirt) {
    for (let i = 0; i < track.samples.length; i += 28) {
      const s = track.samples[i];
      if (s.t < 0.04 || s.t > 0.96 || isFeatureAt(track.def, s.t, 'bridge')) continue;
      if (Math.abs(s.curvature) > 0.011) {
        push('washboard', s.t, 0, hw * 1.65, 9.0, 0.15, 5.6);
      }
    }
  }

  // Loose rockslide boulders along outer/inner edges of sharp bends (must steer around!)
  const rockSpots: Array<[number, number, number]> = isDirt
    ? [
        [0.082, 6.2, 1.65],
        [0.315, -6.5, 1.8],
        [0.395, 5.8, 1.7],
        [0.485, -6.2, 1.9],
        [0.615, 6.4, 1.75],
        [0.695, -5.9, 1.85],
        [0.805, 6.0, 1.8],
        [0.865, -6.4, 1.7],
      ]
    : [
        [0.14, 6.8, 1.6],
        [0.62, -7.0, 1.7],
        [0.81, 6.9, 1.65],
      ];
  for (const [t, lat, sz] of rockSpots) {
    if (isFeatureAt(track.def, t, 'tunnel') || isFeatureAt(track.def, t, 'bridge')) continue;
    push('rock', t, lat, sz * 1.9, sz * 1.6, sz * 1.25, sz * 1.15);
  }

  hazardCache.set(track.def.id, hazards);
  return hazards;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

/**
 * Smooth multi-octave alpine terrain heightfield with continuous valley/peak transitions
 * (no sheer vertical step cliffs), smooth bridge river-gorge carving, and natural mountain tunnels.
 */
export function getMountainTerrainHeight(track: BuiltTrackData, wx: number, wz: number): { height: number; nearDist: number } {
  let bestDistSq = Infinity;
  let bestRoadY = track.bounds.minY;
  let bestT = 0;
  const samples = track.samples;
  // Dense sampling (stride 2) prevents tight bends from letting hillside terrain poke through the road
  for (let i = 0; i < samples.length; i += 2) {
    const p = samples[i].pos;
    const dx = wx - p.x;
    const dz = wz - p.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestRoadY = p.y;
      bestT = samples[i].t;
    }
  }
  const nearDist = Math.sqrt(bestDistSq);

  // Continuous multi-octave ridge + rolling alpine meadow noise
  const n1 = Math.sin(wx * 0.0046 + 1.2) * Math.cos(wz * 0.0042 - 0.5);
  const n2 = Math.sin(wx * 0.011 - wz * 0.009 + 2.4) * 0.55;
  const n3 = Math.cos(wx * 0.022 + wz * 0.018 - 1.1) * 0.28;
  const n4 = Math.sin(wx * 0.044 - wz * 0.039 + 0.7) * 0.14;
  const ridge =
    (1 - Math.abs(n1)) * 96 +
    (1 - Math.abs(n2)) * 42 +
    n3 * 16 +
    n4 * 7;

  // Smooth continuous valley-to-peak bias (NO discontinuous jump!)
  const biasWave = Math.sin(wx * 0.0031 + wz * 0.0027 + n1 * 0.8);
  const mountainBias = -0.32 + 1.32 * smoothstep(-0.65, 0.55, biasWave);

  const riverY = getRiverSurfaceY(track);

  // Subtle meandering river channel passing through the gorge and valley floor
  const bridge = track.def.features.find((f) => f.kind === 'bridge');
  let riverCenterX = (track.bounds.minX + track.bounds.maxX) * 0.5;
  let riverCenterZ = (track.bounds.minZ + track.bounds.maxZ) * 0.5;
  if (bridge) {
    const mid = sampleTrackAt(track, (bridge.startT + bridge.endT) * 0.5);
    riverCenterX = mid.pos.x;
    riverCenterZ = mid.pos.z;
  }
  const rx = wx - riverCenterX;
  const rz = wz - riverCenterZ;
  const meander = Math.sin(rz * 0.0075 + 0.4) * 85 + Math.cos(rz * 0.0032) * 55;
  const distToRiver = Math.abs(rx - meander);

  const isBridge = isFeatureAt(track.def, bestT, 'bridge');
  const tunnelFeat = track.def.features.find(
    (f) => f.kind === 'tunnel' && bestT >= f.startT - 0.006 && bestT <= f.endT + 0.006,
  );

  // Compute smooth interior mask along tunnel length so portals never get sealed by rock triangles
  let tunnelInteriorMask = 0;
  if (tunnelFeat) {
    const enterFade = smoothstep(tunnelFeat.startT + 0.004, tunnelFeat.startT + 0.022, bestT);
    const exitFade = 1 - smoothstep(tunnelFeat.endT - 0.022, tunnelFeat.endT - 0.004, bestT);
    tunnelInteriorMask = enterFade * exitFade;
  }

  // Wide flat road corridor accounts for terrain grid spacing so hillside triangles never cut through the road
  const clearW = track.def.halfWidth + 12.0;
  const slopeBlend = smoothstep(clearW, clearW + 185, nearDist);
  const farPeakBoost = smoothstep(105, 340, nearDist) * 76;
  const targetH = bestRoadY + mountainBias * (ridge * 0.85 + 16) + farPeakBoost - 6;
  let h = (bestRoadY - 1.35) * (1 - slopeBlend) + targetH * slopeBlend;

  // Smooth river basin carve beneath the bridge & along the lower valley
  if (isBridge && nearDist < 88) {
    const gBlend = 1 - smoothstep(0, 88, nearDist);
    const bedY = riverY - 6.5 + (1 - gBlend) * 9;
    h = h * (1 - gBlend * 0.95) + bedY * (gBlend * 0.95);
  } else if (nearDist > clearW + 8 && distToRiver < 130 && biasWave < 0.2) {
    const bankBlend = (1 - smoothstep(26, 130, distToRiver)) * smoothstep(clearW + 8, clearW + 52, nearDist);
    const valleyMask = 1 - smoothstep(-0.25, 0.25, biasWave);
    const channelBlend = bankBlend * valleyMask * 0.88;
    const riverbedY = riverY - 5.5 + smoothstep(0, 42, distToRiver) * 5.2 + n4 * 1.4;
    h = h * (1 - channelBlend) + riverbedY * channelBlend;
  }

  // Smooth rock hill rising cleanly OVER tunnel interior (while keeping portals open above the road!)
  if (tunnelInteriorMask > 0.01 && nearDist < 72) {
    const radialBlend = 1 - smoothstep(0, 72, nearDist);
    const tBlend = radialBlend * tunnelInteriorMask;
    const archTopY = bestRoadY + track.def.halfWidth + 4.8;
    const domeY = Math.max(archTopY, bestRoadY + 18 + 26 * radialBlend + n3 * 4.5);
    h = Math.max(h, (bestRoadY - 1.2) * (1 - tBlend) + domeY * tBlend);
  }

  // Guarantee non-tunnel road & shoulder corridor ALWAYS stays strictly below road deck
  if (nearDist < clearW && tunnelInteriorMask < 0.5) {
    h = Math.min(h, bestRoadY - 1.15);
  }

  return { height: h, nearDist };
}

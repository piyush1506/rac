import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TRACK_DEFS,
  getBuiltTrack,
  getMountainTerrainHeight,
  getRiverSurfaceY,
  getTrackHazards,
  sampleTrackAt,
} from './tracks.ts';

test('all three tracks build cleanly and kacha-rasta is a dirt trail', () => {
  assert.equal(TRACK_DEFS.length, 3);
  const dirt = TRACK_DEFS.find((t) => t.id === 'kacha-rasta');
  assert.ok(dirt, 'kacha-rasta track should exist');
  assert.equal(dirt.surface, 'dirt');

  for (const def of TRACK_DEFS) {
    const built = getBuiltTrack(def.id);
    assert.ok(built.totalLength > 1000, `${def.id} should be > 1km`);
    assert.equal(built.samples.length, def.sampleCount);
  }
});

test('terrain never pokes into non-tunnel road deck or seals tunnel portals', () => {
  for (const def of TRACK_DEFS) {
    const track = getBuiltTrack(def.id);
    const hw = def.halfWidth;
    for (let i = 0; i < track.samples.length; i++) {
      const s = track.samples[i];
      const inTunnelInterior = def.features.some(
        (f) => f.kind === 'tunnel' && s.t > f.startT + 0.004 && s.t < f.endT - 0.004,
      );
      if (inTunnelInterior) continue;

      for (const lat of [-hw, -hw * 0.5, 0, hw * 0.5, hw]) {
        const wx = s.pos.x + s.right.x * lat;
        const wz = s.pos.z + s.right.z * lat;
        const { height } = getMountainTerrainHeight(track, wx, wz);
        assert.ok(
          height <= s.pos.y - 0.85,
          `${def.id} t=${s.t.toFixed(3)} lat=${lat.toFixed(1)}: terrain ${height.toFixed(2)} >= road ${(s.pos.y - 0.85).toFixed(2)}`,
        );
      }
    }

    // Tunnel interiors should rise above the tunnel arch ceiling
    for (const f of def.features.filter((x) => x.kind === 'tunnel')) {
      const mid = sampleTrackAt(track, (f.startT + f.endT) * 0.5);
      const { height } = getMountainTerrainHeight(track, mid.pos.x, mid.pos.z);
      assert.ok(
        height >= mid.pos.y + hw + 2.0,
        `${def.id} tunnel midpoint should cover arch ceiling`,
      );
    }
  }
});

test('no track switchback passes overlap dangerously close', () => {
  for (const def of TRACK_DEFS) {
    const track = getBuiltTrack(def.id);
    const N = track.samples.length;
    const minIndexGap = Math.ceil(N * 0.06);
    const minClear = def.roadWidth + 14;
    for (let i = 0; i < N; i += 4) {
      const a = track.samples[i].pos;
      for (let j = i + minIndexGap; j < N; j += 4) {
        if (def.isLoop && N - (j - i) < minIndexGap) continue;
        const b = track.samples[j].pos;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        assert.ok(
          d > minClear,
          `${def.id} segments ${i} and ${j} too close: ${d.toFixed(1)}m <= ${minClear}m`,
        );
      }
    }
  }
});

test('kacha-rasta bridge is in early sightline above visible river with sharp hairpins', () => {
  const dirt = getBuiltTrack('kacha-rasta');
  const bridge = dirt.def.features.find((f) => f.kind === 'bridge');
  assert.ok(bridge, 'kacha-rasta must have a river bridge');
  assert.ok(bridge.startT <= 0.25, `bridge should start early, got ${bridge.startT}`);

  const mid = sampleTrackAt(dirt, (bridge.startT + bridge.endT) * 0.5);
  const riverY = getRiverSurfaceY(dirt);
  const drop = mid.pos.y - riverY;
  assert.ok(drop >= 6 && drop <= 20, `river drop beneath bridge should be 6..20m, got ${drop.toFixed(1)}m`);

  const maxCurvature = Math.max(...dirt.samples.map((s) => Math.abs(s.curvature)));
  assert.ok(
    maxCurvature >= 0.012,
    `kacha-rasta should have sharp hairpin turns (>= 0.012), got ${maxCurvature.toFixed(4)}`,
  );
});

test('track hazards are deterministic, within road bounds, and include early snowdrifts', () => {
  for (const def of TRACK_DEFS) {
    const track = getBuiltTrack(def.id);
    const hazards = getTrackHazards(track);
    assert.ok(hazards.length >= 5, `${def.id} should have multiple hazards`);
    assert.ok(
      hazards.some((h) => h.kind === 'snowdrift' && h.t < 0.12),
      `${def.id} should include an early snowdrift for immediate plow testing`,
    );
    for (const h of hazards) {
      assert.ok(
        Math.abs(h.lateral) <= def.halfWidth,
        `${def.id} hazard ${h.kind} lateral ${h.lateral} exceeds halfWidth ${def.halfWidth}`,
      );
    }
  }

  const dirtHazards = getTrackHazards(getBuiltTrack('kacha-rasta'));
  for (const kind of ['snowdrift', 'mud', 'washboard', 'rock'] as const) {
    assert.ok(
      dirtHazards.some((h) => h.kind === kind),
      `kacha-rasta must contain hazard kind: ${kind}`,
    );
  }
});

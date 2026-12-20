import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAR_SPECS,
  PAINT_SWATCHES,
  formatOrdinal,
  formatRaceTime,
  getCarSpec,
} from './types';

test('formatRaceTime renders minutes, seconds, and hundredths cleanly', () => {
  assert.equal(formatRaceTime(null), '--:--.--');
  assert.equal(formatRaceTime(-5), '--:--.--');
  assert.equal(formatRaceTime(45580), '0:45.58');
  assert.equal(formatRaceTime(123450), '2:03.45');
});

test('formatOrdinal formats podium and field ranks', () => {
  assert.equal(formatOrdinal(1), '1st');
  assert.equal(formatOrdinal(2), '2nd');
  assert.equal(formatOrdinal(3), '3rd');
  assert.equal(formatOrdinal(4), '4th');
  assert.equal(formatOrdinal(6), '6th');
});

test('getCarSpec returns matching vehicle spec and falls back safely', () => {
  const v12 = getCarSpec('summit-v12');
  assert.equal(v12.name, 'Summit V12');
  assert.equal(v12.topSpeedKmh, 312);
  assert.equal(getCarSpec('non-existent' as never).id, CAR_SPECS[0].id);
});

test('all car specs have bounded 0..100 display stats and valid hex paints', () => {
  assert.equal(CAR_SPECS.length, 4);
  for (const car of CAR_SPECS) {
    assert.match(car.defaultPaint, /^#[0-9a-fA-F]{6}$/);
    for (const val of Object.values(car.stats)) {
      assert.ok(val >= 0 && val <= 100);
    }
  }
  for (const sw of PAINT_SWATCHES) {
    assert.match(sw.hex, /^#[0-9a-fA-F]{6}$/);
  }
});

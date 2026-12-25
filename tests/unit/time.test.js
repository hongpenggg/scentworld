import { test } from 'node:test';
import assert from 'node:assert/strict';
import { instantFor, localHour, strengthAt, subsolarPoint } from '../../assets/js/atlas/time.js';

const close = (actual, expected, tolerance, what = '') =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what} expected ${expected} ± ${tolerance}, got ${actual}`);

test('strength is exact at the four anchors and wraps', () => {
  const day = [1, 3, 0, 2]; // dawn 6, midday 12, dusk 18, night 24
  for (const [hour, value] of [[6, 1], [12, 3], [18, 0], [24, 2], [0, 2], [30, 1], [-6, 0]]) {
    assert.equal(strengthAt(day, hour), value, `hour ${hour}`);
  }
});

test('strength stays between the neighbouring anchors', () => {
  const day = [0, 3, 1, 2];
  for (let hour = 0; hour <= 24; hour += 0.25) {
    const value = strengthAt(day, hour);
    assert.ok(value >= 0 && value <= 3, `hour ${hour}: ${value}`);
  }
  for (const [from, a, b] of [[6, 0, 3], [12, 3, 1], [18, 1, 2], [0, 2, 0]]) {
    const value = strengthAt(day, from + 3);
    assert.ok(value >= Math.min(a, b) && value <= Math.max(a, b), `between ${from} and ${from + 6}`);
  }
  close(strengthAt(day, 23.999), strengthAt(day, 0), 0.01, 'continuous at midnight');
});

test('local hour follows the zone, including half hour offsets', () => {
  const noonUtc = new Date('2026-01-15T12:00:00Z');
  assert.equal(localHour(noonUtc, 'UTC'), 12);
  assert.equal(localHour(noonUtc, 'Asia/Kolkata'), 17.5);
  assert.equal(localHour(noonUtc, 'America/New_York'), 7);
  assert.equal(localHour(new Date('2026-07-15T12:00:00Z'), 'America/New_York'), 8);
});

test('instantFor gives the moment the local clock reads that hour, on the same local day', () => {
  const base = new Date('2026-03-10T23:00:00Z'); // already 11 March in Tokyo
  assert.equal(instantFor('Asia/Tokyo', 6, base).toISOString(), '2026-03-10T21:00:00.000Z');
  for (const tz of ['Europe/London', 'Asia/Kathmandu', 'Pacific/Auckland', 'America/Los_Angeles']) {
    for (const hour of [0, 6, 12.5, 18, 23]) close(localHour(instantFor(tz, hour, base), tz), hour, 0.001, `${tz} ${hour}`);
  }
});

test('instantFor copes with the day the clocks change', () => {
  const springForward = new Date('2026-03-29T12:00:00Z');
  assert.equal(instantFor('Europe/London', 12, springForward).toISOString(), '2026-03-29T11:00:00.000Z');
});

test('the sun is over the tropics at the solstices and the equator at the equinox', () => {
  close(subsolarPoint(new Date('2026-06-21T08:25:00Z')).lat, 23.44, 0.05, 'June');
  close(subsolarPoint(new Date('2026-12-21T20:50:00Z')).lat, -23.44, 0.05, 'December');
  close(subsolarPoint(new Date('2026-03-20T14:46:00Z')).lat, 0, 0.05, 'March');
});

test('the sun is near the Greenwich meridian at noon UTC and moves west', () => {
  const noon = subsolarPoint(new Date('2026-04-15T12:00:00Z'));
  close(noon.lng, 0, 1, 'noon'); // the equation of time is close to zero in mid April
  close(subsolarPoint(new Date('2026-04-15T18:00:00Z')).lng, -90, 1, 'six hours later');
  const midnight = subsolarPoint(new Date('2026-04-15T00:00:00Z')).lng;
  close(Math.abs(midnight), 180, 1, 'midnight');
  assert.ok(midnight >= -180 && midnight <= 180);
});

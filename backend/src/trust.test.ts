import test from 'node:test';
import assert from 'node:assert/strict';
import { checkInOpen, distanceMeters, evaluate, evaluationTime, makeQr, reputationEffect, verifyQr } from './trust';

test('location distance and check-in opening and closure boundaries', () => {
  const venue = { spotLat: 25.5956683, spotLng: 85.0867724 };
  assert.equal(distanceMeters(venue.spotLat, venue.spotLng, venue), 0);
  assert.ok(distanceMeters(venue.spotLat + 0.001, venue.spotLng, venue) < 150);
  assert.ok(distanceMeters(venue.spotLat + 0.002, venue.spotLng, venue) > 150);
  const meetup = Date.parse('2026-12-20T12:00:00.000Z');
  const meetupTime = new Date(meetup).toISOString();
  const evaluateAt = evaluationTime(meetupTime, false, meetup);
  assert.equal(evaluateAt, '2026-12-20T12:30:00.000Z');
  const lock = { meetupTime, evaluateAt, demoMode: false };
  assert.equal(checkInOpen(lock, meetup - 15 * 60_000 - 1), false);
  assert.equal(checkInOpen(lock, meetup - 15 * 60_000), true);
  assert.equal(checkInOpen(lock, Date.parse(evaluateAt)), false);
  assert.equal(Date.parse(evaluationTime(meetupTime, true, meetup)), meetup + 15_000);
});

test('QR accepts the current and previous bucket and binds the lock and presenter', () => {
  const secret = '42'.repeat(32);
  const time = 120_000;
  const { payload, expiresInSec } = makeQr(secret, 'lock-A', 'alice', time);
  assert.equal(expiresInSec, 60);
  assert.equal(verifyQr(secret, 'lock-A', 'alice', payload.token, time), true);
  assert.equal(verifyQr(secret, 'lock-A', 'alice', payload.token, time + 60_000), true);
  assert.equal(verifyQr(secret, 'lock-A', 'alice', payload.token, time + 120_000), false);
  assert.equal(verifyQr(secret, 'lock-B', 'alice', payload.token, time), false);
  assert.equal(verifyQr(secret, 'lock-A', 'bob', payload.token, time), false);
  assert.equal(verifyQr(secret, 'lock-A', 'alice', 'a', time), false);
});

test('four resolution outcomes and reputation changes match the trust matrix', () => {
  assert.equal(evaluate({ qrVerified: true, userACheckedIn: false, userBCheckedIn: false }), 'VERIFIED_SWAP');
  assert.equal(evaluate({ qrVerified: false, userACheckedIn: true, userBCheckedIn: true }), 'BOTH_PRESENT_NO_QR');
  assert.equal(evaluate({ qrVerified: false, userACheckedIn: false, userBCheckedIn: true }), 'ONE_SIDED_GHOST');
  assert.equal(evaluate({ qrVerified: false, userACheckedIn: false, userBCheckedIn: false }), 'MUTUAL_FLAKE');
  assert.deepEqual(reputationEffect('VERIFIED_SWAP', false), { delta: 10, verified: 1, boost: false });
  assert.deepEqual(reputationEffect('ONE_SIDED_GHOST', false), { delta: -25, verified: 0, boost: false });
  assert.deepEqual(reputationEffect('ONE_SIDED_GHOST', true), { delta: 5, verified: 0, boost: true });
  assert.equal(reputationEffect('MUTUAL_FLAKE', false).delta, -5);
  assert.equal(reputationEffect('BOTH_PRESENT_NO_QR', true).delta, 0);
});

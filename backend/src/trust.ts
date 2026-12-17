import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Outcome, Spot } from './contracts';

const minutes = 60_000;
export const trustSettings = {
  checkInOpensBeforeMin: Number(process.env.CHECKIN_OPENS_BEFORE_MIN ?? 15),
  radiusMeters: Number(process.env.CHECKIN_RADIUS_DEFAULT_M ?? 150),
  graceMin: Number(process.env.EVAL_GRACE_MIN ?? 30),
  demoSeconds: Number(process.env.DEMO_EVAL_DELAY_SEC ?? 15),
  qrBucketSeconds: Number(process.env.QR_BUCKET_SEC ?? 60),
  bothDirections: process.env.QR_REQUIRES_BOTH_DIRECTIONS === 'true',
  repFloor: 0,
};

export function checkInOpen(lock: { meetupTime: string; evaluateAt: string; demoMode: boolean }, now = Date.now()) {
  return now < Date.parse(lock.evaluateAt) &&
    (lock.demoMode || now >= Date.parse(lock.meetupTime) - trustSettings.checkInOpensBeforeMin * minutes);
}

export function evaluationTime(meetupTime: string, demoMode: boolean, now = Date.now()) {
  const instant = demoMode ? now + trustSettings.demoSeconds * 1000 : Date.parse(meetupTime) + trustSettings.graceMin * minutes;
  return new Date(Math.ceil(instant / 1000) * 1000).toISOString();
}

export function distanceMeters(lat: number, lng: number, venue: Pick<Spot, 'spotLat' | 'spotLng'>) {
  const toRadians = Math.PI / 180;
  const latTerm = Math.sin((venue.spotLat - lat) * toRadians / 2) ** 2;
  const lngTerm = Math.sin((venue.spotLng - lng) * toRadians / 2) ** 2;
  const value = latTerm + Math.cos(lat * toRadians) * Math.cos(venue.spotLat * toRadians) * lngTerm;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(Math.min(1, value)));
}

export function makeQr(secret: string, lockId: string, presenterId: string, now = Date.now()) {
  const seconds = Math.floor(now / 1000);
  const bucket = Math.floor(seconds / trustSettings.qrBucketSeconds);
  return {
    payload: { lockId, presenterId, token: tokenFor(secret, lockId, presenterId, bucket) },
    bucket,
    expiresInSec: trustSettings.qrBucketSeconds - seconds % trustSettings.qrBucketSeconds,
  };
}

function tokenFor(secret: string, lockId: string, presenterId: string, bucket: number) {
  return createHmac('sha256', Buffer.from(secret, 'hex')).update(`${lockId}.${presenterId}.${bucket}`).digest('hex');
}

export function verifyQr(secret: string, lockId: string, presenterId: string, token: string, now = Date.now()) {
  if (!/^[a-f0-9]{64}$/.test(token)) return false;
  const received = Buffer.from(token, 'hex');
  const { bucket } = makeQr(secret, lockId, presenterId, now);
  return [bucket, bucket - 1].some(value => {
    const expected = Buffer.from(tokenFor(secret, lockId, presenterId, value), 'hex');
    return received.length === expected.length && timingSafeEqual(received, expected);
  });
}

export function evaluate(lock: { qrVerified: boolean; userACheckedIn: boolean; userBCheckedIn: boolean }): Outcome {
  if (lock.qrVerified) return 'VERIFIED_SWAP';
  if (lock.userACheckedIn && lock.userBCheckedIn) return 'BOTH_PRESENT_NO_QR';
  if (lock.userACheckedIn || lock.userBCheckedIn) return 'ONE_SIDED_GHOST';
  return 'MUTUAL_FLAKE';
}

export function reputationEffect(outcome: Outcome, checkedIn: boolean) {
  switch (outcome) {
    case 'VERIFIED_SWAP': return { delta: 10, verified: 1, boost: false };
    case 'ONE_SIDED_GHOST': return { delta: checkedIn ? 5 : -25, verified: 0, boost: checkedIn };
    case 'MUTUAL_FLAKE': return { delta: -5, verified: 0, boost: false };
    case 'BOTH_PRESENT_NO_QR': return { delta: 0, verified: 0, boost: false };
  }
}

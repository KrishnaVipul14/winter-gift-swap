import assert from 'node:assert/strict';
import test from 'node:test';
import type { WishlistRequest, WishlistRequests } from './contracts';
import { mergeNotices, parseSeenRequests, requestNotices } from '../../frontend/src/request-notification-state';

function request(userId: string, extra: Partial<WishlistRequest> = {}): WishlistRequest {
  return { userId, createdAt: '2026-12-20', status: 'PENDING', peer: { userId,
    wishlist: [{ name: 'Book', category: 'BOOKS' }], vibeTags: ['bookish'], repScore: 100,
    verifiedSwapper: false, sharedInterests: [] }, ...extra };
}

test('request popups deduplicate polls and app reopen while detecting accepted sent requests', () => {
  const initial: WishlistRequests = { incoming: [request('sender')], outgoing: [request('recipient')] };
  const first = requestNotices(initial, parseSeenRequests(null));
  assert.deepEqual(first.notices.map(row => row.type), ['incoming']);
  assert.equal(requestNotices(initial, first.seen).notices.length, 0);
  const accepted: WishlistRequests = { ...initial, outgoing: [request('recipient', { status: 'ACCEPTED', matchId: 'pair', initiatedByYou: true })] };
  const next = requestNotices(accepted, first.seen);
  assert.equal(next.notices[0].type, 'accepted');
  assert.equal(next.notices[0].href, '/chat/pair');
  assert.equal(requestNotices(accepted, parseSeenRequests(JSON.stringify(next.seen))).notices.length, 0);
  // A different signed-in account starts with a separate cache.
  assert.equal(requestNotices(initial, parseSeenRequests(null)).notices.length, 1);
});

test('demo activity, rejected requests and accepting someone else never generate acceptance popups', () => {
  const demo = request('demo');
  demo.peer.isDemo = true;
  const snapshot: WishlistRequests = { incoming: [demo], outgoing: [
    { ...demo, status: 'ACCEPTED', matchId: 'demo-pair' },
    request('rejected', { status: 'DECLINED' }),
    request('own-action', { status: 'ACCEPTED', matchId: 'pair', initiatedByYou: false }),
    request('unfinished', { status: 'ACCEPTED' }),
  ] };
  assert.equal(requestNotices(snapshot, parseSeenRequests(null)).notices.length, 0);
});

test('bursts combine into two compact popups with list links and preserve the latest counts', () => {
  const first = requestNotices({ incoming: [request('one'), request('two')], outgoing: [
    request('three', { status: 'ACCEPTED', matchId: 'pair-one' }),
    request('four', { status: 'ACCEPTED', matchId: 'pair-two' }),
  ] }, parseSeenRequests(null));
  assert.deepEqual(first.notices.map(row => [row.count, row.href]), [[2, '/wishlist/requests'], [2, '/matches']]);
  const second = requestNotices({ incoming: [request('five')], outgoing: [] }, first.seen);
  const merged = mergeNotices(first.notices, second.notices);
  assert.equal(merged.length, 2);
  assert.equal(merged.find(row => row.type === 'incoming')?.count, 3);
  assert.deepEqual(parseSeenRequests('bad json'), { incoming: [], accepted: [] });
  assert.deepEqual(parseSeenRequests('{"incoming":[null,"sender"],"accepted":[42]}'), { incoming: ['sender'], accepted: [] });
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { handler } from './api';
import { summarizeReviews } from './review-summary';
import type { APIGatewayProxyEventV2WithJWTAuthorizer, Context } from 'aws-lambda';

test('community reviews count each partner once using their latest feedback', () => {
  const base = { punctuality: 0, communication: 0, respect: 0, energy: 2, rating: 5 };
  const summary = summarizeReviews([
    { ...base, reviewerId: 'a', createdAt: '2026-01-01' },
    { ...base, rating: 3, reviewerId: 'a', createdAt: '2026-02-01' },
    { ...base, reviewerId: 'b', createdAt: '2026-01-01' },
  ]);
  assert.equal(summary.count, 2);
  assert.equal(summary.averageRating, 4);
  assert.deepEqual(summary.vibeTags, ['Lively']);
});

test('meetup feedback enforces participation, completion, validation, and single submission', async t => {
  const a = '11111111-1111-4111-8111-111111111111';
  const b = '22222222-2222-4222-8222-222222222222';
  const outsider = '33333333-3333-4333-8333-333333333333';
  const lock = { lockId: 'one', matchId: 'pair', userA: a, userB: b, status: 'LOCKED', qrVerified: false, outcome: undefined as string | undefined };
  const match = { matchId: 'pair', userA: a, userB: b, activeLockId: 'one', status: 'LOCKED' };
  let saved: Record<string, unknown> | undefined;
  let repeatWrites = 0;
  t.mock.method(DynamoDBDocumentClient.prototype, 'send', async (command: { constructor: { name: string }; input: any }) => {
    const input = command.input;
    if (command.constructor.name === 'GetCommand') {
      if (input.Key.SK === 'FACE_VERIFICATION') return { Item: { email: input.Key.PK.slice(5) + '@bit.ac.in', verifiedAt: '2026-01-01' } };
      if (input.Key.PK === 'LOCK#one') return { Item: lock };
      if (input.Key.PK === 'MATCH#pair') return { Item: match };
      if (input.Key.SK.startsWith('REVIEW#')) return { Item: saved };
      return { Item: { userId: a, campus: 'bit.ac.in' } };
    }
    if (command.constructor.name === 'QueryCommand') return { Items: saved ? [saved] : [] };
    if (command.constructor.name === 'TransactWriteCommand') {
      const review = input.TransactItems.find((item: any) => item.Put?.Item?.SK?.startsWith('REVIEW#'))?.Put?.Item;
      if (review) {
        if (saved) throw Object.assign(new Error(), { name: 'TransactionCanceledException' });
        saved = review;
      } else {
        repeatWrites++;
        const update = input.TransactItems.find((item: any) => item.Update).Update;
        assert.equal(update.ConditionExpression, '#status = :completed AND activeLockId = :lock');
        assert.equal(update.ExpressionAttributeValues[':draft'].userAConfirmed, false);
        assert.equal(update.ExpressionAttributeValues[':draft'].meetupTime, null);
        match.activeLockId = '';
        match.status = 'CHATTING';
      }
      return {};
    }
    throw new Error('Unexpected command');
  });
  async function call(actor: string, action: string, body?: unknown) {
    const result = await handler({
      routeKey: 'POST /locks/{id}/' + action, pathParameters: { id: 'one' },
      body: body === undefined ? undefined : JSON.stringify(body),
      requestContext: { authorizer: { jwt: { claims: { sub: actor, email: actor + '@bit.ac.in', email_verified: true } } } },
    } as unknown as APIGatewayProxyEventV2WithJWTAuthorizer, {} as Context, () => {});
    assert.ok(result && typeof result === 'object');
    return result;
  }
  const review = { punctuality: 0, communication: 1, respect: 0, energy: 2, rating: 4 };
  assert.equal((await call(outsider, 'review', review)).statusCode, 403);
  assert.equal((await call(a, 'review', review)).statusCode, 409);
  lock.qrVerified = true;
  assert.equal((await call(a, 'review', { ...review, rating: 6 })).statusCode, 400);
  assert.equal((await call(a, 'review', review)).statusCode, 200);
  assert.equal((await call(a, 'review', review)).statusCode, 200);
  assert.equal((await call(a, 'repeat')).statusCode, 409);
  lock.outcome = 'VERIFIED_SWAP';
  lock.status = 'COMPLETED';
  match.status = 'COMPLETED';
  assert.equal((await call(a, 'repeat')).statusCode, 200);
  assert.equal((await call(b, 'repeat')).statusCode, 200);
  assert.equal(repeatWrites, 1);
  match.status = 'BLOCKED';
  assert.equal((await call(a, 'review', review)).statusCode, 403);
});

test('pending feedback retains old meetups after repeat planning and skips submitted, closed and unrelated exchanges', async t => {
  const { pendingMeetupReviews } = await import('./store');
  const actor = 'a';
  const peer = 'b';
  const lock = (lockId: string, patch = {}) => ({
    lockId, matchId: 'pair-' + lockId, userA: actor, userB: peer, status: 'COMPLETED',
    qrVerified: true, spotName: 'Campus Café', meetupTime: '2026-01-01T10:00:00Z', ...patch,
  });
  const locks: Record<string, any> = {
    old: lock('old'), submitted: lock('submitted'), blocked: lock('blocked'),
    unrelated: lock('unrelated', { userA: 'c' }), legacy: lock('legacy', { meetupTime: '2026-02-01T10:00:00Z' }),
  };
  t.mock.method(DynamoDBDocumentClient.prototype, 'send', async (command: any) => {
    if (command.constructor.name === 'QueryCommand') {
      return { Items: command.input.ExpressionAttributeValues[':prefix'] === 'REVIEW_PENDING#'
        ? ['old', 'submitted', 'blocked', 'unrelated'].map(lockId => ({ lockId }))
        : [{ matchId: 'pair-legacy' }] };
    }
    const key = command.input.Key;
    if (key.PK.startsWith('LOCK#')) return { Item: locks[key.PK.slice(5)] };
    if (key.PK.startsWith('MATCH#')) {
      const id = key.PK.slice('MATCH#pair-'.length);
      return { Item: { status: id === 'blocked' ? 'BLOCKED' : 'CHATTING', activeLockId: id === 'legacy' ? 'legacy' : undefined } };
    }
    if (key.SK === 'REVIEW#submitted#a') return { Item: { rating: 5 } };
    return {};
  });
  assert.deepEqual((await pendingMeetupReviews(actor)).map(row => row.lockId), ['old', 'legacy']);
});

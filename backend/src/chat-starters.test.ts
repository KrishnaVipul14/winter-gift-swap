import assert from 'node:assert/strict';
import test from 'node:test';
import { chatStarters } from './ai';
import type { Profile } from './contracts';

test('chat starters use matching context while omitting partner raw answers and identity', async () => {
  const base: Profile = { userId: 'one', wishlist: [{ name: 'Sketchbook', category: 'STATIONERY' }],
    vibeTags: ['creative'], budgetTier: '300_700', surpriseIdeas: [], repScore: 100, verifiedSwaps: 0, aiFallback: false };
  const owner = { ...base, vibe: { version: 1 as const, answers: [1, 2, 3, 4, 5], hobbies: ['Drawing'] } };
  const peer = { ...base, userId: 'two', email: 'private@campus.edu', age: 22,
    vibe: { version: 1 as const, answers: [5, 4, 3, 2, 1], hobbies: ['Private hobby'] },
    features: { hobbyCategories: ['art'], wishlistCategories: ['stationery'], generatedAt: '', source: 'test' } };
  const suggestions = ['What do you enjoy drawing?', 'What do you like about sketchbooks?', 'Any favorite campus spots to draw?'];
  const result = await chatStarters(owner, peer, async (_prompt, text) => {
    const data = JSON.parse(text);
    assert.deepEqual(data.you.hobbies, ['Drawing']);
    assert.deepEqual(data.partner.hobbyCategories, ['art']);
    for (const key of ['email', 'age', 'vibe', 'answers', 'hobbies']) assert.equal(key in data.partner, false);
    assert.deepEqual(data.sharedVibeTags, ['creative']);
    return JSON.stringify({ suggestions });
  });
  assert.deepEqual(result, { suggestions, source: 'ai' });
  for (const invoke of [async () => { throw new Error('offline'); }, async () => '{"suggestions":["same","same","same"]}']) {
    const fallback = await chatStarters(owner, peer, invoke);
    assert.equal(fallback.source, 'fallback');
    assert.equal(fallback.suggestions.length, 3);
    assert.ok(fallback.suggestions.some(text => text.includes('Sketchbook')));
  }
});

test('cached starters are available only to participants while the exchange is open', async t => {
  const { DynamoDBDocumentClient } = await import('@aws-sdk/lib-dynamodb');
  const { handler } = await import('./api');
  const a = '11111111-1111-4111-8111-111111111111';
  const b = '22222222-2222-4222-8222-222222222222';
  let closed = false;
  const suggestions = ['Tell me about your sketchbook.', 'Do you have a favorite gift?', 'What do you like doing on campus?'];
  t.mock.method(DynamoDBDocumentClient.prototype, 'send', async (command: any) => {
    const key = command.input.Key;
    if (key.SK === 'FACE_VERIFICATION') return { Item: { email: key.PK.slice(5) + '@campus.edu', verifiedAt: 'now' } };
    if (key.SK === 'PROFILE') return { Item: { userId: key.PK.slice(5), campus: 'campus.edu', updatedAt: 'v1' } };
    if (key.PK === 'MATCH#pair' && key.SK === 'META') return { Item: { userA: a, userB: b, status: closed ? 'BLOCKED' : 'CHATTING', matchId: 'pair' } };
    if (key.SK === 'STARTERS#' + a) return { Item: { suggestions, source: 'ai', ownerVersion: 'v1', peerVersion: 'v1' } };
    throw new Error('Unexpected write or cache lookup');
  });
  async function invoke(actor: string) {
    const result = await handler({
      routeKey: 'GET /matches/{id}/starters', pathParameters: { id: 'pair' },
      requestContext: { authorizer: { jwt: { claims: { sub: actor, email: actor + '@campus.edu', email_verified: true } } } },
    } as never, {} as never, () => {});
    assert.ok(result && typeof result === 'object' && result.body);
    return { status: result.statusCode, body: JSON.parse(result.body) };
  }
  assert.equal((await invoke('33333333-3333-4333-8333-333333333333')).status, 403);
  assert.deepEqual((await invoke(a)).body, { suggestions, source: 'ai' });
  closed = true;
  assert.equal((await invoke(a)).status, 403);
});

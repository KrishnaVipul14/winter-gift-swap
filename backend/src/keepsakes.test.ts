import assert from 'node:assert/strict';
import test from 'node:test';
import { S3Client } from '@aws-sdk/client-s3';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2WithJWTAuthorizer, Context } from 'aws-lambda';
import { handler } from './api';
import { keepsakeObject } from './keepsakes';

test('keepsakes enforce membership, verification and caller ownership across completed meetups', async t => {
  process.env.SELFIE_BUCKET = 'test-private-photos';
  process.env.TABLE_NAME = 'test-table';
  process.env.AWS_REGION = 'us-east-1';
  process.env.AWS_ACCESS_KEY_ID = 'test';
  process.env.AWS_SECRET_ACCESS_KEY = 'test';
  const a = '11111111-1111-4111-8111-111111111111';
  const b = '22222222-2222-4222-8222-222222222222';
  const outsider = '33333333-3333-4333-8333-333333333333';
  const lock = { lockId: 'meetup-one', userA: a, userB: b, status: 'LOCKED', qrVerified: false };
  t.mock.method(DynamoDBDocumentClient.prototype, 'send', async (command: { input: { Key: { PK: string; SK: string } } }) => {
    const pk = command.input.Key.PK;
    if (command.input.Key.SK === 'FACE_VERIFICATION') return { Item: { email: pk.slice(5) + '@bit.ac.in', verifiedAt: '2026-01-01' } };
    return { Item: pk.startsWith('USER#') ? { userId: pk.slice(5), campus: 'bit.ac.in' } : lock };
  });
  const objects = new Set<string>();
  const touched: string[] = [];
  t.mock.method(S3Client.prototype, 'send', async (command: { constructor: { name: string }; input: { Key: string } }) => {
    const key = command.input.Key;
    touched.push(key);
    if (command.constructor.name === 'HeadObjectCommand' && !objects.has(key)) throw Object.assign(new Error(), { name: 'NotFound' });
    if (command.constructor.name === 'DeleteObjectCommand') objects.delete(key);
    return {};
  });
  async function call(actor: string, method: string, body?: unknown) {
    const result = await handler({ routeKey: method + ' /locks/{id}/keepsakes', pathParameters: { id: lock.lockId },
      body: body ? JSON.stringify(body) : undefined,
      requestContext: { authorizer: { jwt: { claims: { sub: actor, email: actor + '@bit.ac.in', email_verified: true } } } },
    } as unknown as APIGatewayProxyEventV2WithJWTAuthorizer, {} as Context, () => {});
    assert.ok(result && typeof result === 'object' && result.body);
    return { status: result.statusCode, body: JSON.parse(result.body) };
  }
  for (const method of ['GET', 'POST', 'DELETE']) assert.equal((await call(outsider, method)).status, 403);
  assert.equal(touched.length, 0);
  assert.equal((await call(a, 'POST')).status, 409);
  assert.deepEqual((await call(b, 'GET')).body.photos, []);
  lock.qrVerified = true;
  for (const actor of [a, b]) {
    const grant = await call(actor, 'POST', { uploaderId: outsider });
    assert.equal(grant.status, 200);
    assert.equal(grant.body.fields.key, keepsakeObject(lock.lockId, actor).Key);
    objects.add(grant.body.fields.key);
  }
  // Replacing a photo grants the same caller-owned key.
  assert.equal((await call(a, 'POST', { uploaderId: b })).body.fields.key, keepsakeObject(lock.lockId, a).Key);
  lock.status = 'COMPLETED';
  for (const actor of [a, b]) {
    const result = await call(actor, 'GET');
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.photos.map((photo: { uploaderId: string }) => photo.uploaderId), [a, b]);
    assert.equal(result.body.expiresInSec, 120);
    assert.match(result.body.photos[0].url, /X-Amz-Expires=120/);
  }
  assert.equal((await call(a, 'DELETE', { uploaderId: b })).status, 200);
  assert.deepEqual((await call(a, 'GET')).body.photos.map((photo: { uploaderId: string }) => photo.uploaderId), [b]);
  lock.lockId = 'meetup-two';
  assert.deepEqual((await call(b, 'GET')).body.photos, []);
  lock.lockId = 'meetup-one';
  assert.deepEqual((await call(b, 'GET')).body.photos.map((photo: { uploaderId: string }) => photo.uploaderId), [b]);
  t.mock.method(S3Client.prototype, 'send', async () => { throw new Error('Storage unavailable'); });
  assert.equal((await call(a, 'GET')).status, 500);
});

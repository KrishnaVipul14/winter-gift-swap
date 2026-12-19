import assert from 'node:assert/strict';
import test from 'node:test';
import { DynamoDBDocumentClient, GetCommand, PutCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2WithJWTAuthorizer, Context } from 'aws-lambda';
import { handler } from './api';

test('legacy users must complete an email-bound proof before access, including before profile creation', async t => {
  const id = '11111111-1111-4111-8111-111111111111';
  const email = 'student@campus.edu';
  let record: any;
  let validProof = false;
  let signup: any;
  let seenProof: any;
  t.mock.method(DynamoDBDocumentClient.prototype, 'send', async (command: any) => {
    if (command instanceof GetCommand) {
      if (command.input.Key?.SK === 'FACE_VERIFICATION') return { Item: record };
      if (String(command.input.Key?.PK).startsWith('FACE_SIGNUP#')) return { Item: signup };
      return {};
    }
    if (command instanceof PutCommand) { record = command.input.Item; return {}; }
    if (command instanceof TransactWriteCommand) {
      seenProof = command.input.TransactItems?.[0]?.Delete;
      if (!validProof) throw Object.assign(new Error(), { name: 'TransactionCanceledException' });
      record = command.input.TransactItems?.[1]?.Put?.Item;
      validProof = false;
      return {};
    }
    throw new Error('unexpected command');
  });
  async function call(routeKey: string, body?: unknown) {
    const result = await handler({
      routeKey, body: body ? JSON.stringify(body) : undefined,
      requestContext: { authorizer: { jwt: { claims: { sub: id, email, email_verified: true, 'cognito:username': 'cognito-user' } } } },
    } as unknown as APIGatewayProxyEventV2WithJWTAuthorizer, {} as Context, () => {});
    assert.ok(result && typeof result === 'object' && result.body);
    return { status: result.statusCode, body: JSON.parse(result.body) };
  }
  for (const route of ['GET /profile', 'GET /deck', 'GET /matches', 'POST /swipes', 'PATCH /profile/details']) {
    assert.equal((await call(route)).body.error.code, 'FACE_CHECK_REQUIRED');
  }
  assert.equal((await call('GET /account/face-check')).body.verified, false);
  const proof = { token: '12345678-1234-4234-8234-123456789abc' };
  assert.equal((await call('POST /account/face-check', proof)).status, 400);
  validProof = true;
  assert.equal((await call('POST /account/face-check', proof)).body.verified, true);
  assert.equal(seenProof.ExpressionAttributeValues[':email'], email);
  assert.match(seenProof.ConditionExpression, /expiresAt > :now/);
  assert.equal(record.PK, 'USER#' + id);
  assert.equal((await call('GET /account/face-check')).body.verified, true);
  assert.equal((await call('GET /profile')).body.error.code, 'PROFILE_REQUIRED');
  assert.equal((await call('POST /account/face-check', proof)).status, 200);
  record = undefined;
  signup = { email: 'other@campus.edu', verifiedAt: '2026-01-01' };
  assert.equal((await call('GET /account/face-check')).body.verified, false);
  signup.email = email;
  assert.equal((await call('GET /account/face-check')).body.verified, true);
  assert.equal(record.email, email);
});

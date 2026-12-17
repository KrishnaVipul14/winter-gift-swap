import assert from 'node:assert/strict';
import test from 'node:test';
import type { AppSyncResolverEvent, PreSignUpTriggerEvent } from 'aws-lambda';
import { handler as preSignUp } from '../auth/pre-sign-up';
import { handler } from './handler';

const domain = 'students.example.edu';
process.env.CAMPUS_DOMAIN = domain;
type ResolverEvent = AppSyncResolverEvent<{ operation?: string; input?: string }>;
const identity = {
  sub: 'example-student',
  claims: { email: `student@${domain}`, email_verified: true },
};

function command(caller: unknown): ResolverEvent {
  return {
    identity: caller,
    info: { fieldName: 'swapCommand' },
    arguments: { operation: 'unsupported', input: '{}' },
  } as ResolverEvent;
}

test('Cognito signup only permits campus mail and keeps email confirmation enabled', async () => {
  const event = (email: string): PreSignUpTriggerEvent => ({
    version: '1',
    region: 'us-east-1',
    userPoolId: 'local-fixture',
    triggerSource: 'PreSignUp_SignUp',
    userName: email,
    callerContext: { awsSdkVersion: 'local-fixture', clientId: 'local-fixture' },
    request: { userAttributes: { email } },
    response: { autoConfirmUser: false, autoVerifyEmail: false, autoVerifyPhone: false },
  });

  const allowed = await preSignUp(event(`student@${domain}`), {} as never, () => {});
  assert.equal(allowed?.response.autoConfirmUser, false);
  assert.equal(allowed?.response.autoVerifyEmail, false);
  await assert.rejects(async () => preSignUp(event('student@example.net'), {} as never, () => {}), /configured campus domain/);
});

test('AppSync Lambda requires verified campus claims before dispatch', async () => {
  for (const caller of [null, { ...identity, claims: { ...identity.claims, email_verified: false } },
    { ...identity, claims: { ...identity.claims, email: 'student@example.net' } }]) {
    await assert.rejects(async () => handler(command(caller), {} as never, () => {}), /verified campus email/);
  }
  assert.deepEqual(JSON.parse(await handler(command(identity), {} as never, () => {}) as string), { error: 'Unknown swap action.' });
});

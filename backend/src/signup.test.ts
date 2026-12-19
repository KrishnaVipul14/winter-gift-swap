import assert from 'node:assert/strict';
import test from 'node:test';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import type { PreSignUpTriggerEvent } from 'aws-lambda';
import { handler } from './signup';

test('signup rejects missing and expired face proof while preserving email confirmation', async () => {
  const original = DynamoDBClient.prototype.send;
  const event = (proof?: string) => ({
    version: '1', region: 'ap-south-1', userPoolId: 'test', userName: 'student',
    callerContext: { awsSdkVersion: 'test', clientId: 'test' },
    triggerSource: 'PreSignUp_SignUp',
    request: { userAttributes: { email: 'student@campus.edu' }, validationData: proof ? { faceProof: proof } : {} },
    response: { autoConfirmUser: false, autoVerifyEmail: false, autoVerifyPhone: false },
  }) as PreSignUpTriggerEvent;
  const run = (proof?: string) => handler(event(proof), {} as never, () => {});
  try {
    await assert.rejects(async () => run(), /camera face check/);
    DynamoDBClient.prototype.send = (async () => { throw new Error('ConditionalCheckFailedException'); }) as never;
    await assert.rejects(async () => run('12345678-1234-1234-1234-123456789abc'), /expired or could not be verified/);
    DynamoDBClient.prototype.send = (async (command: any) => {
      const [proof, saved] = command.input.TransactItems;
      assert.equal(proof.Delete.ExpressionAttributeValues[':email'].S, 'student@campus.edu');
      assert.equal(saved.Put.Item.PK.S, 'FACE_SIGNUP#student');
      assert.equal(saved.Put.Item.email.S, 'student@campus.edu');
      return {};
    }) as never;
    const verified = await run('12345678-1234-1234-1234-123456789abc');
    assert.equal(verified?.response.autoVerifyEmail, false);
    assert.equal(verified?.response.autoConfirmUser, false);
  } finally { DynamoDBClient.prototype.send = original; }
});

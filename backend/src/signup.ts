import { DynamoDBClient, TransactWriteItemsCommand } from '@aws-sdk/client-dynamodb';

import type { PreSignUpTriggerHandler } from 'aws-lambda';

export function emailDomain(value: unknown) {
  if (typeof value !== 'string') return undefined;
  const email = value.trim().toLowerCase();
  const match = /^[^\s@]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/.exec(email);
  return match ? { email, domain: match[1] } : undefined;
}

export function campusIdentity(email: unknown) {
  const identity = emailDomain(email);
  if (!identity) return undefined;
  const allowed = (process.env.ALLOWED_EMAIL_SUFFIXES ?? '.ac.in,.edu').split(',').map(value => value.trim().toLowerCase());
  const whitelist = (process.env.DEMO_EMAIL_WHITELIST ?? '').split(',').map(value => value.trim().toLowerCase());
  const demo = whitelist.includes(identity.email) || whitelist.includes(identity.domain);
  return demo || allowed.some(suffix => suffix.startsWith('.') && identity.domain.endsWith(suffix))
    ? { ...identity, demo } : undefined;
}

export const handler: PreSignUpTriggerHandler = async event => {
  const identity = campusIdentity(event.request.userAttributes.email);
  if (!identity) throw new Error('Sign up with your .ac.in or .edu campus email.');
  if (event.triggerSource === 'PreSignUp_SignUp') {
    const proof = event.request.validationData?.faceProof;
    if (!proof || !/^[0-9a-f-]{36}$/i.test(proof)) throw new Error('Complete the camera face check before signing up.');
    try {
      await new DynamoDBClient({}).send(new TransactWriteItemsCommand({ TransactItems: [{ Delete: {
        TableName: process.env.TABLE_NAME,
        Key: { PK: { S: 'FACE_PROOF#' + proof }, SK: { S: 'PROOF' } },
        ConditionExpression: 'email = :email AND expiresAt > :now',
        ExpressionAttributeValues: { ':email': { S: identity.email }, ':now': { N: String(Math.floor(Date.now() / 1000)) } },
      } }, { Put: {
        TableName: process.env.TABLE_NAME,
        Item: { PK: { S: 'FACE_SIGNUP#' + event.userName }, SK: { S: 'VERIFIED' },
          email: { S: identity.email }, verifiedAt: { S: new Date().toISOString() } },
      } }] }));
    } catch { throw new Error('Face check expired or could not be verified. Check your face again.'); }
  }
  if (identity.demo) {
    event.response.autoConfirmUser = true;
    event.response.autoVerifyEmail = true;
  }
  return event;
};

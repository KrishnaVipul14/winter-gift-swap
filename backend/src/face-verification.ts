import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({ endpoint: process.env.DYNAMODB_ENDPOINT }));
const table = () => process.env.TABLE_NAME ?? 'FrostSwapTable';
const accountKey = (actor: string) => ({ PK: 'USER#' + actor, SK: 'FACE_VERIFICATION' });

export async function faceVerified(actor: string, email: string, username?: string) {
  const account = (await db.send(new GetCommand({ TableName: table(), Key: accountKey(actor), ConsistentRead: true }))).Item;
  if (account?.email === email && account.verifiedAt) return true;
  if (!username) return false;
  const signup = (await db.send(new GetCommand({
    TableName: table(), Key: { PK: 'FACE_SIGNUP#' + username, SK: 'VERIFIED' }, ConsistentRead: true,
  }))).Item;
  if (signup?.email !== email || !signup.verifiedAt) return false;
  await db.send(new PutCommand({ TableName: table(), Item: { ...accountKey(actor), email, verifiedAt: signup.verifiedAt, method: 'face-detection' } }));
  return true;
}

export async function verifyAccountFace(actor: string, email: string, token: string) {
  await db.send(new TransactWriteCommand({ TransactItems: [
    { Delete: {
      TableName: table(), Key: { PK: 'FACE_PROOF#' + token, SK: 'PROOF' },
      ConditionExpression: 'email = :email AND expiresAt > :now',
      ExpressionAttributeValues: { ':email': email, ':now': Math.floor(Date.now() / 1000) },
    } },
    { Put: { TableName: table(), Item: { ...accountKey(actor), email, verifiedAt: new Date().toISOString(), method: 'face-detection' } } },
  ] }));
}

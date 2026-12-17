import { randomBytes, randomUUID } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand, type QueryCommandInput } from '@aws-sdk/lib-dynamodb';
import type { BudgetTier, Card, ChatMessage, LockView, Match, Profile, ProposalMessage, ThreadMessage } from './contracts';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const table = () => process.env.TABLE_NAME ?? 'FrostSwapTable';
const user = (id: string) => 'USER#' + id;
const matchKey = (id: string) => 'MATCH#' + id;
const profileKey = (id: string) => ({ PK: user(id), SK: 'PROFILE' });
const tierKey = (campus: string, tier: BudgetTier) => `CAMPUS#${campus}#TIER#${tier}`;
const repKey = (rep: number, id: string) => `REP#${String(rep).padStart(4, '0')}#${id}`;

export type StoredProfile = Profile & { email: string; campus: string; age: number; createdAt: string; updatedAt: string; priorityBoost: boolean };
export function publicProfile(profile: StoredProfile): Profile {
  const { userId, wishlist, vibeTags, budgetTier, surpriseIdeas, repScore, verifiedSwaps, aiFallback } = profile;
  return { userId, wishlist, vibeTags, budgetTier, surpriseIdeas, repScore, verifiedSwaps, aiFallback };
}
export function card(profile: StoredProfile): Card {
  const { userId, wishlist, vibeTags, repScore, verifiedSwaps } = profile;
  return { userId, wishlist, vibeTags, repScore, verifiedSwapper: verifiedSwaps > 0 };
}

async function get(PK: string, SK: string) {
  return (await db.send(new GetCommand({ TableName: table(), Key: { PK, SK }, ConsistentRead: true }))).Item;
}
async function query(input: Omit<QueryCommandInput, 'TableName'>) {
  const items: Record<string, unknown>[] = [];
  let cursor: QueryCommandInput['ExclusiveStartKey'];
  do {
    const page = await db.send(new QueryCommand({ TableName: table(), ...input, ExclusiveStartKey: cursor }));
    items.push(...(page.Items ?? []));
    cursor = page.LastEvaluatedKey;
  } while (cursor);
  return items;
}
async function userItems(id: string, prefix: string) {
  return query({ KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)', ExpressionAttributeValues: {
    ':pk': user(id), ':prefix': prefix,
  }, ConsistentRead: true });
}

export async function getProfile(id: string): Promise<StoredProfile | undefined> {
  return await get(user(id), 'PROFILE') as StoredProfile | undefined;
}

export async function saveProfile(profile: StoredProfile, previous?: StoredProfile) {
  await db.send(new PutCommand({
    TableName: table(), Item: { ...profileKey(profile.userId), ...profile, onboardingComplete: true,
      GSI1PK: tierKey(profile.campus, profile.budgetTier), GSI1SK: repKey(profile.repScore, profile.userId) },
    ConditionExpression: previous ? 'updatedAt = :previous' : 'attribute_not_exists(PK)',
    ...(previous && { ExpressionAttributeValues: { ':previous': previous.updatedAt } }),
  }));
}

export async function setBudget(profile: StoredProfile, tier: BudgetTier) {
  await db.send(new UpdateCommand({
    TableName: table(), Key: profileKey(profile.userId),
    UpdateExpression: 'SET budgetTier = :tier, GSI1PK = :index, updatedAt = :updated',
    ConditionExpression: 'attribute_exists(PK) AND updatedAt = :previous',
    ExpressionAttributeValues: {
      ':tier': tier, ':index': tierKey(profile.campus, tier), ':updated': new Date().toISOString(), ':previous': profile.updatedAt,
    },
  }));
}

export async function deck(profile: StoredProfile, limit: number) {
  const [candidates, items] = await Promise.all([
    query({ IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :partition',
      ExpressionAttributeValues: { ':partition': tierKey(profile.campus, profile.budgetTier) }, ScanIndexForward: false }),
    query({ KeyConditionExpression: 'PK = :pk', ExpressionAttributeValues: { ':pk': user(profile.userId) }, ConsistentRead: true }),
  ]);
  const excluded = new Set<unknown>([profile.userId]);
  for (const item of items) {
    if (item.otherUserId) excluded.add(item.otherUserId);
    if (typeof item.SK === 'string' && /^(SWIPE|BLOCK|BLOCKEDBY)#/.test(item.SK)) excluded.add(item.SK.split('#')[1]);
  }
  return (candidates as StoredProfile[])
    .filter(candidate => !excluded.has(candidate.userId))
    .sort((a, b) => Number(b.priorityBoost) - Number(a.priorityBoost) || b.repScore - a.repScore)
    .slice(0, limit)
    .map(card);
}

export async function saveSwipe(actor: string, target: string, direction: 'LEFT' | 'RIGHT') {
  try {
    await db.send(new PutCommand({
      TableName: table(), Item: { PK: user(actor), SK: 'SWIPE#' + target, direction, createdAt: new Date().toISOString() },
      ConditionExpression: 'attribute_not_exists(PK) OR direction = :direction',
      ExpressionAttributeValues: { ':direction': direction },
    }));
  } catch (error) {
    if (!isConditional(error)) throw error;
    return false;
  }
  return true;
}

export async function reciprocal(actor: string, target: string) {
  return (await get(user(target), 'SWIPE#' + actor))?.direction === 'RIGHT';
}

export async function blocked(actor: string, target: string) {
  const [first, second] = await Promise.all([get(user(actor), 'BLOCK#' + target), get(user(target), 'BLOCK#' + actor)]);
  return Boolean(first || second);
}

export async function getMatch(id: string): Promise<Match | undefined> {
  return await get(matchKey(id), 'META') as Match | undefined;
}
export async function createMatch(match: Match, profiles: StoredProfile[]) {
  const { matchId, userA, userB, status, createdAt } = match;
  try {
    await db.send(new TransactWriteCommand({ TransactItems: [
      ...profiles.map(profile => ({ ConditionCheck: { TableName: table(), Key: profileKey(profile.userId),
        ConditionExpression: 'campus = :campus AND budgetTier = :tier',
        ExpressionAttributeValues: { ':campus': profile.campus, ':tier': profile.budgetTier } } })),
      { Put: { TableName: table(), Item: { PK: matchKey(matchId), SK: 'META', ...match }, ConditionExpression: 'attribute_not_exists(PK)' } },
      ...[[userA, userB], [userB, userA]].map(([id, otherUserId]) => ({ Put: {
        TableName: table(), Item: { PK: user(id), SK: matchKey(matchId), matchId, otherUserId, status, createdAt },
      } })),
    ] }));
    return true;
  } catch (error) {
    if (error instanceof Error && error.name === 'TransactionCanceledException') {
      if (await getMatch(matchId)) return false;
    }
    throw error;
  }
}
export async function setIcebreaker(id: string, text: string) {
  await db.send(new UpdateCommand({ TableName: table(), Key: { PK: matchKey(id), SK: 'META' },
    UpdateExpression: 'SET icebreaker = :text', ConditionExpression: 'attribute_exists(PK)', ExpressionAttributeValues: { ':text': text } }));
}
export async function matches(id: string) {
  const pointers = await userItems(id, 'MATCH#');
  const rows = await Promise.all(pointers.map(async pointer => {
    if (typeof pointer.matchId !== 'string' || typeof pointer.otherUserId !== 'string') return null;
    const [match, peer] = await Promise.all([getMatch(pointer.matchId), getProfile(pointer.otherUserId)]);
    if (!match || !peer) return null;
    const { matchId, userA, userB, status, createdAt, icebreaker, activeLockId } = match;
    return { matchId, userA, userB, status, createdAt, icebreaker, activeLockId, peer: card(peer) };
  }));
  return rows.filter(row => row !== null).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function messages(id: string, after?: string) {
  const page = await db.send(new QueryCommand({
    TableName: table(), KeyConditionExpression: 'PK = :match AND begins_with(SK, :prefix)',
    ExpressionAttributeValues: { ':match': matchKey(id), ':prefix': 'MSG#' }, ConsistentRead: true, Limit: 100,
    ...(after && { ExclusiveStartKey: { PK: matchKey(id), SK: 'MSG#' + after } }),
  }));
  return (page.Items ?? []).map(({ id, senderId, body, createdAt, type, proposalPayload }) => type === 'SWAP_PROPOSAL'
    ? { id, senderId, createdAt, type, proposalPayload }
    : { id, senderId, body, createdAt }) as ThreadMessage[];
}
export async function addMessage(id: string, message: ChatMessage) {
  await db.send(new PutCommand({ TableName: table(), Item: { PK: matchKey(id), SK: 'MSG#' + message.id,
    type: 'TEXT', ...message } }));
}

export function isConditional(error: unknown) {
  return error instanceof Error && error.name === 'ConditionalCheckFailedException';
}

export async function saveProposal(match: Match, message: ProposalMessage) {
  const pk = matchKey(match.matchId);
  const previous = match.activeProposalMessageId;
  await db.send(new TransactWriteCommand({ TransactItems: [
    { Update: { TableName: table(), Key: { PK: pk, SK: 'META' }, UpdateExpression: 'SET activeProposalMessageId = :next',
      ConditionExpression: previous ? '#status = :chat AND activeProposalMessageId = :previous' : '#status = :chat AND attribute_not_exists(activeProposalMessageId)',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: { ':chat': 'CHATTING', ':next': message.id, ...(previous && { ':previous': previous }) },
    } },
    { Put: { TableName: table(), Item: { PK: pk, SK: 'MSG#' + message.id, ...message } } },
    ...(previous ? [{ Update: { TableName: table(), Key: { PK: pk, SK: 'MSG#' + previous },
      UpdateExpression: 'SET proposalPayload.#status = :superseded', ConditionExpression: 'proposalPayload.#status = :proposed',
      ExpressionAttributeNames: { '#status': 'status' }, ExpressionAttributeValues: { ':superseded': 'SUPERSEDED', ':proposed': 'PROPOSED' },
    } }] : []),
  ] }));
}

type LockRecord = LockView & {
  matchId: string;
  userA: string;
  userB: string;
  proposalId: string;
  hmacSecret: string;
  evaluateAt: string;
  demoMode: boolean;
  checkInRadiusMeters: number;
  qrVerified: boolean;
};

async function getLock(id: string) {
  return await get('LOCK#' + id, 'META') as LockRecord | undefined;
}

export function lockView(lock: LockRecord): LockView {
  const { lockId, status, spotName, spotAddress, spotLat, spotLng, meetupTime, userACheckedIn, userBCheckedIn } = lock;
  return { lockId, status, spotName, spotAddress, spotLat, spotLng, meetupTime, userACheckedIn, userBCheckedIn };
}

export async function lockForParticipant(id: string, actor: string) {
  const lock = await getLock(id);
  return lock && (lock.userA === actor || lock.userB === actor) ? lockView(lock) : undefined;
}

export async function acceptProposal(match: Match, actor: string, proposalId: string, demoMode: boolean) {
  const pk = matchKey(match.matchId);
  if (!match.activeProposalMessageId) return undefined;
  const proposalKey = { PK: pk, SK: 'MSG#' + match.activeProposalMessageId };
  const message = await get(proposalKey.PK, proposalKey.SK) as ProposalMessage | undefined;
  if (!message || message.senderId === actor || message.proposalPayload.proposalId !== proposalId) return undefined;
  if (match.activeLockId) {
    const existing = await getLock(match.activeLockId);
    return existing?.proposalId === proposalId ? lockView(existing) : undefined;
  }

  const { meetupTime, spotName, spotAddress, spotLat, spotLng, status } = message.proposalPayload;
  if (status !== 'PROPOSED' || Date.parse(meetupTime) <= Date.now()) return undefined;
  const lockId = randomUUID();
  const { userA, userB, matchId } = match;
  const evaluateAt = new Date(demoMode ? Date.now() + 15_000 : Date.parse(meetupTime) + 30 * 60_000).toISOString();
  const lock: LockRecord = {
    lockId, matchId, userA, userB, proposalId, spotName, spotAddress, spotLat, spotLng, meetupTime, evaluateAt, demoMode,
    status: 'LOCKED', userACheckedIn: false, userBCheckedIn: false, qrVerified: false, checkInRadiusMeters: 150,
    hmacSecret: randomBytes(32).toString('hex'),
  };
  try {
    await db.send(new TransactWriteCommand({ TransactItems: [
      { Put: { TableName: table(), Item: { PK: 'LOCK#' + lockId, SK: 'META', ...lock }, ConditionExpression: 'attribute_not_exists(PK)' } },
      { Update: { TableName: table(), Key: { PK: pk, SK: 'META' },
        UpdateExpression: 'SET #status = :locked, activeLockId = :lockId',
        ConditionExpression: '#status = :chat AND activeProposalMessageId = :proposal',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':locked': 'LOCKED', ':chat': 'CHATTING', ':lockId': lockId, ':proposal': match.activeProposalMessageId },
      } },
      { Update: { TableName: table(), Key: proposalKey, UpdateExpression: 'SET proposalPayload.#status = :accepted',
        ConditionExpression: 'proposalPayload.#status = :proposed', ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':accepted': 'ACCEPTED', ':proposed': 'PROPOSED' },
      } },
      ...[userA, userB].map(id => ({ Update: { TableName: table(), Key: { PK: user(id), SK: pk },
        UpdateExpression: 'SET #status = :locked', ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':locked': 'LOCKED' },
      } })),
    ] }));
    return lockView(lock);
  } catch (error) {
    if (!(error instanceof Error) || error.name !== 'TransactionCanceledException') throw error;
    const current = await getMatch(matchId);
    if (current?.activeLockId) {
      const existing = await getLock(current.activeLockId);
      if (existing?.proposalId === proposalId) return lockView(existing);
    }
    return undefined;
  }
}

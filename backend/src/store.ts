import { randomBytes, randomUUID } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand, type QueryCommandInput } from '@aws-sdk/lib-dynamodb';
import type { BudgetTier, Card, ChatMessage, LockView, Match, Outcome, Profile, ProposalMessage, ThreadMessage } from './contracts';

import { evaluate, evaluationTime, reputationEffect, trustSettings } from './trust';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({ endpoint: process.env.DYNAMODB_ENDPOINT }));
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
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await db.send(new TransactWriteCommand({ TransactItems: [
        ...profiles.map(profile => ({ Update: { TableName: table(), Key: profileKey(profile.userId),
          ConditionExpression: 'campus = :campus AND budgetTier = :tier',
          UpdateExpression: 'SET priorityBoost = :clear, updatedAt = :now',
          ExpressionAttributeValues: { ':campus': profile.campus, ':tier': profile.budgetTier, ':clear': false, ':now': createdAt } } })),
        ...[[userA, userB], [userB, userA]].map(([actor, peer]) => ({ ConditionCheck: {
          TableName: table(), Key: { PK: user(actor), SK: 'BLOCK#' + peer }, ConditionExpression: 'attribute_not_exists(PK)',
        } })),
        { Put: { TableName: table(), Item: { PK: matchKey(matchId), SK: 'META', ...match }, ConditionExpression: 'attribute_not_exists(PK)' } },
        ...[[userA, userB], [userB, userA]].map(([id, otherUserId]) => ({ Put: {
          TableName: table(), Item: { PK: user(id), SK: matchKey(matchId), matchId, otherUserId, status, createdAt },
        } })),
      ] }));
      return true;
    } catch (error) {
      if (error instanceof Error && error.name === 'TransactionCanceledException') {
        if (await getMatch(matchId)) return false;
        if ('CancellationReasons' in error && Array.isArray(error.CancellationReasons) &&
            error.CancellationReasons.some(reason => reason?.Code === 'TransactionConflict') && attempt < 4) {
          await new Promise(resolve => setTimeout(resolve, 25 * (attempt + 1)));
          continue;
        }
      }
      throw error;
    }
  }
  throw new Error('Concurrent match updates prevented creation.');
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
    if (!match || match.status === 'BLOCKED' || !peer) return null;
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
  await db.send(new TransactWriteCommand({ TransactItems: [
    { ConditionCheck: { TableName: table(), Key: { PK: matchKey(id), SK: 'META' },
      ConditionExpression: 'attribute_exists(PK) AND #status <> :blocked',
      ExpressionAttributeNames: { '#status': 'status' }, ExpressionAttributeValues: { ':blocked': 'BLOCKED' },
    } },
    { Put: { TableName: table(), Item: { PK: matchKey(id), SK: 'MSG#' + message.id, type: 'TEXT', ...message } } },
  ] }));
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

export type LockRecord = LockView & {
  matchId: string;
  userA: string;
  userB: string;
  proposalId: string;
  hmacSecret: string;
  evaluateAt: string;
  demoMode: boolean;
  checkInRadiusMeters: number;
  userAScannedB?: boolean;
  userBScannedA?: boolean;
  executionArn?: string;
  userACheckedInAt?: string;
  userBCheckedInAt?: string;
};

export async function getLock(id: string) {
  return await get('LOCK#' + id, 'META') as LockRecord | undefined;
}

export function lockView(lock: LockRecord): LockView {
  const { lockId, status, spotName, spotAddress, spotLat, spotLng, meetupTime, userACheckedIn, userBCheckedIn,
    userA, userB, outcome, evaluateAt, demoMode, qrVerified } = lock;
  return { lockId, status, spotName, spotAddress, spotLat, spotLng, meetupTime, userACheckedIn, userBCheckedIn,
    userA, userB, outcome, evaluateAt, demoMode, qrVerified };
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
  const evaluateAt = evaluationTime(meetupTime, demoMode);
  const lock: LockRecord = {
    lockId, matchId, userA, userB, proposalId, spotName, spotAddress, spotLat, spotLng, meetupTime, evaluateAt, demoMode,
    status: 'LOCKED', userACheckedIn: false, userBCheckedIn: false, qrVerified: false, checkInRadiusMeters: trustSettings.radiusMeters,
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

export async function saveExecution(lock: LockRecord, executionArn: string) {
  await db.send(new UpdateCommand({
    TableName: table(), Key: { PK: 'LOCK#' + lock.lockId, SK: 'META' },
    UpdateExpression: 'SET executionArn = :arn', ConditionExpression: '#status = :locked',
    ExpressionAttributeNames: { '#status': 'status' }, ExpressionAttributeValues: { ':arn': executionArn, ':locked': 'LOCKED' },
  }));
}

export async function recordCheckIn(lock: LockRecord, actor: string) {
  const key = actor === lock.userA ? 'userACheckedIn' : 'userBCheckedIn';
  const at = actor === lock.userA ? 'userACheckedInAt' : 'userBCheckedInAt';
  if (lock[key]) return lock;
  const now = new Date().toISOString();
  const result = await db.send(new UpdateCommand({
    TableName: table(), Key: { PK: 'LOCK#' + lock.lockId, SK: 'META' },
    UpdateExpression: 'SET #checked = :yes, #at = if_not_exists(#at, :now)',
    ConditionExpression: '#status = :locked AND evaluateAt > :now',
    ExpressionAttributeNames: { '#checked': key, '#at': at, '#status': 'status' },
    ExpressionAttributeValues: { ':locked': 'LOCKED', ':yes': true, ':now': now }, ReturnValues: 'ALL_NEW',
  }));
  return result.Attributes as LockRecord;
}

export async function recordScan(lock: LockRecord, actor: string) {
  const key = actor === lock.userA ? 'userAScannedB' : 'userBScannedA';
  const result = await db.send(new UpdateCommand({
    TableName: table(), Key: { PK: 'LOCK#' + lock.lockId, SK: 'META' },
    UpdateExpression: 'SET #scan = :yes' + (trustSettings.bothDirections ? '' : ', qrVerified = :yes'),
    ConditionExpression: '#status = :locked AND evaluateAt > :now',
    ExpressionAttributeNames: { '#scan': key, '#status': 'status' },
    ExpressionAttributeValues: { ':locked': 'LOCKED', ':yes': true, ':now': new Date().toISOString() }, ReturnValues: 'ALL_NEW',
  }));
  const updated = result.Attributes as LockRecord;
  if (trustSettings.bothDirections && updated.userAScannedB && updated.userBScannedA && !updated.qrVerified) {
    const both = await db.send(new UpdateCommand({
      TableName: table(), Key: { PK: 'LOCK#' + lock.lockId, SK: 'META' },
      UpdateExpression: 'SET qrVerified = :yes',
      ConditionExpression: '#status = :locked AND userAScannedB = :yes AND userBScannedA = :yes',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: { ':locked': 'LOCKED', ':yes': true }, ReturnValues: 'ALL_NEW',
    }));
    return both.Attributes as LockRecord;
  }
  return updated;
}

export function lockOutcome(lock: LockRecord): Outcome {
  return evaluate({ ...lock, qrVerified: lock.qrVerified || Boolean(lock.userAScannedB && lock.userBScannedA) });
}

export async function resolveLock(lockId: string) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const lock = await getLock(lockId);
    if (!lock || lock.status !== 'LOCKED') return lock;
    if (Date.now() < Date.parse(lock.evaluateAt)) throw new Error('The evaluation window is still open.');

    const outcome = lockOutcome(lock);
    const status = outcome === 'VERIFIED_SWAP' ? 'COMPLETED' : outcome;
    const matchStatus = outcome === 'VERIFIED_SWAP' || outcome === 'BOTH_PRESENT_NO_QR' ? 'COMPLETED' : 'GHOSTED';
    const profiles = await Promise.all([getProfile(lock.userA), getProfile(lock.userB)]);
    if (profiles.some(profile => !profile)) throw new Error('A participant profile was unavailable.');
    const profileUpdates = profiles.map((entry, index) => {
      const profile = entry!;
      const effect = reputationEffect(outcome, index === 0 ? lock.userACheckedIn : lock.userBCheckedIn);
      const score = Math.max(trustSettings.repFloor, profile.repScore + effect.delta);
      return { Update: {
        TableName: table(), Key: profileKey(profile.userId),
        UpdateExpression: 'SET repScore = :score, verifiedSwaps = :verified, priorityBoost = :boost, GSI1SK = :index, updatedAt = :now',
        ConditionExpression: 'repScore = :oldScore AND updatedAt = :previous',
        ExpressionAttributeValues: { ':score': score, ':verified': profile.verifiedSwaps + effect.verified,
          ':boost': profile.priorityBoost || effect.boost, ':index': repKey(score, profile.userId),
          ':oldScore': profile.repScore, ':previous': profile.updatedAt, ':now': new Date().toISOString() },
      } };
    });
    const pk = matchKey(lock.matchId);
    try {
      await db.send(new TransactWriteCommand({ TransactItems: [
        { Update: { TableName: table(), Key: { PK: 'LOCK#' + lockId, SK: 'META' },
          UpdateExpression: 'SET #status = :status, outcome = :outcome',
          ConditionExpression: '#status = :locked AND userACheckedIn = :a AND userBCheckedIn = :b AND qrVerified = :qr AND ' +
            (lock.userAScannedB ? 'userAScannedB = :yes' : 'attribute_not_exists(userAScannedB)') + ' AND ' +
            (lock.userBScannedA ? 'userBScannedA = :yes' : 'attribute_not_exists(userBScannedA)'),
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: { ':status': status, ':outcome': outcome, ':locked': 'LOCKED', ':a': lock.userACheckedIn,
            ':b': lock.userBCheckedIn, ':qr': lock.qrVerified, ...((lock.userAScannedB || lock.userBScannedA) && { ':yes': true }) },
        } },
        ...profileUpdates,
        ...[{ PK: pk, SK: 'META' }, ...[lock.userA, lock.userB].map(id => ({ PK: user(id), SK: pk }))].map(Key => ({
          Update: { TableName: table(), Key, UpdateExpression: 'SET #status = :status',
            ConditionExpression: '#status = :locked', ExpressionAttributeNames: { '#status': 'status' },
            ExpressionAttributeValues: { ':status': matchStatus, ':locked': 'LOCKED' },
          },
        })),
      ] }));
      return { ...lock, status, outcome } as LockRecord;
    } catch (error) {
      if (!(error instanceof Error) || error.name !== 'TransactionCanceledException') throw error;
      await new Promise(resolve => setTimeout(resolve, 20 * (attempt + 1)));
    }
  }
  throw new Error('Concurrent swap updates prevented resolution.');
}

export async function blockUser(actor: string, target: string, match?: Match, lock?: LockRecord) {
  const createdAt = new Date().toISOString();
  const pk = match ? matchKey(match.matchId) : undefined;
  await db.send(new TransactWriteCommand({ TransactItems: [
    { Put: { TableName: table(), Item: { PK: user(actor), SK: 'BLOCK#' + target, createdAt } } },
    { Put: { TableName: table(), Item: { PK: user(target), SK: 'BLOCKEDBY#' + actor, createdAt } } },
    ...(!match ? [{ ConditionCheck: { TableName: table(), Key: { PK: matchKey([actor, target].sort().join('_')), SK: 'META' },
      ConditionExpression: 'attribute_not_exists(PK)',
    } }] : []),
    ...(pk && match ? [{ PK: pk, SK: 'META' }, ...[actor, target].map(id => ({ PK: user(id), SK: pk }))].map(Key => ({
      Update: { TableName: table(), Key, UpdateExpression: 'SET #status = :blocked',
        ConditionExpression: '#status = :previous', ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':blocked': 'BLOCKED', ':previous': match.status },
      },
    })) : []),
    ...(lock?.status === 'LOCKED' ? [{ Update: { TableName: table(), Key: { PK: 'LOCK#' + lock.lockId, SK: 'META' },
      UpdateExpression: 'SET #status = :cancelled', ConditionExpression: '#status = :locked',
      ExpressionAttributeNames: { '#status': 'status' }, ExpressionAttributeValues: { ':cancelled': 'CANCELLED', ':locked': 'LOCKED' },
    } }] : []),
  ] }));
}

export async function reportUser(reporterId: string, report: { reportedUserId: string; matchId?: string; reason: string; details?: string }) {
  const reportId = randomUUID();
  await db.send(new PutCommand({ TableName: table(), Item: {
    PK: 'REPORT#' + reportId, SK: 'META', reporterId, ...Object.fromEntries(Object.entries(report).filter(([, value]) => value !== undefined)),
    createdAt: new Date().toISOString(), status: 'OPEN',
  } }));
  return reportId;
}

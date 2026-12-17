import { randomUUID } from 'node:crypto';
import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from 'aws-lambda';
import { ZodError } from 'zod';
import { icebreaker, tagWishlist } from './ai';
import { blockInput, budgetSchema, lockInput, messageInput, presenceInput, profileInput, proposalInput, reportInput, spotSchema, swipeInput, userId, verifyQrInput } from './validation';
import { campusIdentity } from './signup';
import * as store from './store';
import { checkInOpen, distanceMeters, makeQr, verifyQr } from './trust';
import { startWorkflow, stopWorkflow } from './workflow';
import { removeSelfie, selfiePreview, selfieUpload } from './selfie';
import venueConfig from './spots.json';

const spots = spotSchema.array().parse(venueConfig);

function json(statusCode: number, body: unknown) {
  return { statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(body) };
}

function failure(statusCode: number, code: string, message: string) {
  return json(statusCode, { error: { code, message } });
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async event => {
  if (event.routeKey === 'GET /health') return json(200, { status: 'ok' });
  const claims = event.requestContext.authorizer?.jwt.claims;
  const actor = userId.safeParse(claims?.sub);
  const identity = campusIdentity(claims?.email);
  if (!actor.success || !identity || (claims?.email_verified !== true && claims?.email_verified !== 'true')) {
    return failure(401, 'UNAUTHORIZED', 'Sign in with a verified campus email.');
  }
  const id = actor.data;
  try {
    if (event.body && (event.isBase64Encoded || Buffer.byteLength(event.body) > 8192)) {
      return failure(400, 'INVALID_BODY', 'Send a JSON body of at most 8 KB.');
    }
    const body: unknown = event.body ? JSON.parse(event.body) : undefined;
    if (event.routeKey === 'PUT /profile') {
      const input = profileInput.parse(body);
      if (input.age < 18) return failure(403, 'UNDER_AGE', 'You must be at least 18 to join Giftfold.');
      const profile = await store.getProfile(id);
      const now = new Date().toISOString();
      const updated = {
        userId: id, email: identity.email, campus: identity.domain, age: input.age, wishlist: input.wishlist,
        ...await tagWishlist(input.wishlist), repScore: profile?.repScore ?? 100, verifiedSwaps: profile?.verifiedSwaps ?? 0,
        priorityBoost: profile?.priorityBoost ?? false, createdAt: profile?.createdAt ?? now, updatedAt: now,
      };
      await store.saveProfile(updated, profile);
      return json(200, store.publicProfile(updated));
    }
    const profile = await store.getProfile(id);
    if (!profile || profile.campus !== identity.domain) {
      return failure(404, 'PROFILE_REQUIRED', 'Create your campus wishlist first.');
    }
    switch (event.routeKey) {
      case 'GET /profile':
        return json(200, store.publicProfile(profile));
      case 'GET /profile/selfie':
        return json(200, await selfiePreview(id));
      case 'POST /profile/selfie':
        return json(200, await selfieUpload(id));
      case 'DELETE /profile/selfie':
        await removeSelfie(id);
        return json(200, { removed: true });
      case 'PATCH /profile/budget': {
        const { budgetTier } = budgetSchema.parse(body);
        await store.setBudget(profile, budgetTier);
        return json(200, store.publicProfile({ ...profile, budgetTier }));
      }
      case 'GET /deck': {
        const limit = Number(event.queryStringParameters?.limit ?? 10);
        if (!Number.isInteger(limit) || limit < 1 || limit > 10) return failure(400, 'INVALID_LIMIT', 'Choose a limit from 1 to 10.');
        return json(200, await store.deck(profile, limit));
      }
      case 'POST /swipes': {
        const { targetId, direction } = swipeInput.parse(body);
        const target = await store.getProfile(targetId);
        if (id === targetId || !target || target.campus !== profile.campus || target.budgetTier !== profile.budgetTier
            || await store.blocked(id, targetId)) return failure(403, 'CARD_UNAVAILABLE', 'This card is no longer available.');
        if (!await store.saveSwipe(id, targetId, direction)) return failure(409, 'ALREADY_SWIPED', 'You already swiped on this wishlist.');
        if (direction === 'LEFT' || !await store.reciprocal(id, targetId)) return json(200, { matched: false });
        const [userA, userB] = [id, targetId].sort();
        const matchId = userA + '_' + userB;
        if (!await store.getMatch(matchId)) {
          const created = await store.createMatch({
            matchId, userA, userB, status: 'CHATTING', createdAt: new Date().toISOString(),
            icebreaker: 'What small gift would make a cold day on campus a little warmer?',
          }, [profile, target]);
          if (created) await store.setIcebreaker(matchId, await icebreaker([profile, target]));
        }
        return json(200, { matched: true, matchId });
      }
      case 'GET /locks/{id}': {
        const lock = await store.lockForParticipant(event.pathParameters?.id ?? '', id);
        return lock ? json(200, lock) : failure(403, 'FORBIDDEN', 'This lock is available to its participants.');
      }
      case 'POST /matches/{id}/lock': {
        const match = await store.getMatch(event.pathParameters?.id ?? '');
        if (!match || match.status === 'BLOCKED' || (match.userA !== id && match.userB !== id)) return failure(403, 'FORBIDDEN', 'This match is available to its participants.');
        const request = lockInput.parse(body);
        if (request.demoMode && process.env.DEMO_MODE_ENABLED !== 'true') return failure(400, 'DEMO_DISABLED', 'Demo mode is disabled.');
        const lock = await store.acceptProposal(match, id, request.proposalId, Boolean(request.demoMode));
        if (lock) await startWorkflow(lock.lockId);
        return lock ? json(200, lock) : failure(409, 'PROPOSAL_UNAVAILABLE', 'Only the recipient can accept an active, future proposal.');
      }
      case 'POST /locks/{id}/checkin':
      case 'GET /locks/{id}/qr':
      case 'POST /locks/{id}/verify-qr': {
        const lock = await store.getLock(event.pathParameters?.id ?? '');
        if (!lock || (lock.userA !== id && lock.userB !== id)) return failure(403, 'FORBIDDEN', 'This lock is available to its participants.');
        if (lock.status !== 'LOCKED') return failure(409, 'LOCK_INACTIVE', 'This meetup is no longer active.');
        if (event.routeKey === 'GET /locks/{id}/qr') {
          return json(200, makeQr(lock.hmacSecret, lock.lockId, id));
        }
        if (!checkInOpen(lock)) return failure(409, 'CHECKIN_CLOSED', 'Check-in opens 15 minutes before the meetup.');
        if (event.routeKey === 'POST /locks/{id}/checkin') {
          const { lat, lng, demoBypassLocation } = presenceInput.parse(body);
          if (demoBypassLocation && (!lock.demoMode || process.env.ALLOW_DEMO_BYPASS !== 'true')) {
            return failure(400, 'DEMO_DISABLED', 'Demo location bypass is disabled.');
          }
          const distance = demoBypassLocation ? 0 : distanceMeters(lat, lng, lock);
          if (distance > lock.checkInRadiusMeters) {
            return json(403, { error: { code: 'OUT_OF_RANGE', message: 'Move closer to the agreed venue.' },
              distanceMeters: Math.round(distance), spotName: lock.spotName });
          }
          return json(200, store.lockView(await store.recordCheckIn(lock, id)));
        }
        const { presenterId, token } = verifyQrInput.parse(body);
        const peer = lock.userA === id ? lock.userB : lock.userA;
        if (presenterId !== peer || !verifyQr(lock.hmacSecret, lock.lockId, presenterId, token)) {
          return failure(403, 'INVALID_QR', 'Scan your partner’s current QR code for this meetup.');
        }
        return json(200, store.lockView(await store.recordScan(lock, id)));
      }
      case 'POST /blocks': {
        const { blockedUserId } = blockInput.parse(body);
        const target = await store.getProfile(blockedUserId);
        if (blockedUserId === id || target?.campus !== profile.campus) return failure(403, 'FORBIDDEN', 'This campus participant is unavailable.');
        const match = await store.getMatch([id, blockedUserId].sort().join('_'));
        const lock = match?.activeLockId ? await store.getLock(match.activeLockId) : undefined;
        await store.blockUser(id, blockedUserId, match, lock);
        if (lock?.status === 'LOCKED' || lock?.status === 'CANCELLED') await stopWorkflow(lock.executionArn);
        return json(200, { blocked: true });
      }
      case 'POST /reports': {
        const report = reportInput.parse(body);
        const target = await store.getProfile(report.reportedUserId);
        if (report.reportedUserId === id || target?.campus !== profile.campus) return failure(403, 'FORBIDDEN', 'This campus participant is unavailable.');
        if (report.matchId && report.matchId !== [id, report.reportedUserId].sort().join('_')) {
          return failure(403, 'FORBIDDEN', 'This match is unavailable.');
        }
        if (report.matchId && !await store.getMatch(report.matchId)) return failure(403, 'FORBIDDEN', 'This match is unavailable.');
        return json(201, { reportId: await store.reportUser(id, report) });
      }
      case 'GET /matches':
        return json(200, await store.matches(id));
      case 'GET /matches/{id}/messages':
      case 'POST /matches/{id}/messages': {
        const match = await store.getMatch(event.pathParameters?.id ?? '');
        if (!match || match.status === 'BLOCKED' || (match.userA !== id && match.userB !== id)) {
          return failure(403, 'FORBIDDEN', 'This chat is available to its participants.');
        }
        if (event.routeKey.startsWith('GET')) {
          const cursor = event.queryStringParameters?.after;
          if (cursor && !/^[\dTZ:.\-]{24}#[\da-f-]{36}$/i.test(cursor)) return failure(400, 'INVALID_CURSOR', 'Invalid message cursor.');
          return json(200, await store.messages(match.matchId, cursor));
        }
        const createdAt = new Date().toISOString();
        const proposal = proposalInput.safeParse(body);
        if (proposal.success) {
          if (match.status !== 'CHATTING') return failure(409, 'MATCH_LOCKED', 'This meetup is already locked.');
          const { spotName, spotAddress, spotLat, spotLng, meetupTime } = proposal.data.proposal;
          const spot = spots.find(item => item.spotName === spotName && item.spotAddress === spotAddress
            && item.spotLat === spotLat && item.spotLng === spotLng);
          if (!spot || Date.parse(meetupTime) <= Date.now()) return failure(400, 'INVALID_MEETUP', 'Choose a listed public venue and a future time.');
          const message = { id: `${createdAt}#${randomUUID()}`, senderId: id, createdAt, type: 'SWAP_PROPOSAL' as const,
            proposalPayload: { ...spot, proposalId: randomUUID(), meetupTime, status: 'PROPOSED' as const } };
          await store.saveProposal(match, message);
          return json(201, message);
        }
        const input = messageInput.parse(body);
        const message = { id: `${createdAt}#${randomUUID()}`, senderId: id, body: input.body, createdAt };
        await store.addMessage(match.matchId, message);
        return json(201, message);
      }
      default:
        return failure(404, 'NOT_FOUND', 'This route does not exist.');
    }
  } catch (error) {
    if (error instanceof ZodError) return failure(400, 'INVALID_INPUT', error.issues[0]?.message ?? 'Invalid request.');
    if (error instanceof SyntaxError) return failure(400, 'INVALID_BODY', 'Send a valid JSON body.');
    if (store.isConditional(error) || (error instanceof Error && error.name === 'TransactionCanceledException')) return failure(409, 'PROFILE_CHANGED', 'Your profile changed. Reload and try again.');
    return failure(500, 'INTERNAL', 'The swap service is temporarily unavailable.');
  }
};

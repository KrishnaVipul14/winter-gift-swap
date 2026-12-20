import assert from 'node:assert/strict';
import test from 'node:test';
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from './api';
import type { ProfileDetails } from './contracts';
import { indianStates, suggestedCollege } from './locations';
import { hasCompleteProfileDetails, profileDetailsInput } from './validation';
import { publicProfile, type StoredProfile } from './store';
import cities from '../../frontend/src/data/india-cities.json';

const location = { state: 'Bihar', city: 'Patna', college: 'Birla Institute of Technology, Patna' };
const details = { displayName: 'Student', age: 21, interests: 'Reading' };

test('campus location supports all states and territories, searchable cities and custom cities', () => {
  assert.equal(indianStates.length, 36);
  assert.deepEqual(Object.keys(cities).sort(), [...indianStates].sort());
  for (const suggestions of Object.values(cities)) {
    assert.ok(suggestions.length > 0);
    assert.equal(new Set(suggestions).size, suggestions.length);
    assert.ok(suggestions.every(city => city.trim().length > 0));
  }
  assert.ok(cities.Bihar.includes('Patna'));
  assert.ok(cities.Rajasthan.includes('Jaipur'));
  assert.ok(cities.Jharkhand.includes('Deoghar'));
  assert.equal(profileDetailsInput.safeParse(details).success, true);
  assert.equal(profileDetailsInput.safeParse({ ...details, location }).success, true);
  assert.equal(profileDetailsInput.safeParse({ ...details, location: { ...location, city: 'A newly added city' } }).success, true);
  for (const invalid of [
    { ...location, state: 'Invalid state' }, { ...location, city: '  ' },
    { ...location, college: '' }, { ...location, city: 'x'.repeat(101) },
    { ...location, college: 'x'.repeat(161) }, { ...location, latitude: 25 },
  ]) assert.equal(profileDetailsInput.safeParse({ ...details, location: invalid }).success, false);
});

test('shared BIT email domain suggests an institution without guessing a branch', () => {
  assert.equal(suggestedCollege('BITMESRA.AC.IN'), 'Birla Institute of Technology');
  assert.equal(suggestedCollege('unknown.ac.in'), undefined);
  assert.equal(suggestedCollege('bitmesra.ac.in.example.com'), undefined);
});

test('profile completion prompts legacy accounts until both personal and campus details are saved', () => {
  assert.equal(hasCompleteProfileDetails(undefined), false);
  assert.equal(hasCompleteProfileDetails(null), false);
  assert.equal(hasCompleteProfileDetails(details), false);
  assert.equal(hasCompleteProfileDetails({ ...details, location, displayName: ' ' }), false);
  assert.equal(hasCompleteProfileDetails({ ...details, location: { ...location, college: '' } }), false);
  assert.equal(hasCompleteProfileDetails({ ...details, location, suggestedCollege: 'Birla Institute of Technology' }), true);
});

test('new account profile setup stores personal and campus details in the initial profile write', async t => {
  const previousKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = '';
  t.after(() => {
    if (previousKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = previousKey;
  });
  const actor = '11111111-1111-4111-8111-111111111111';
  let saved: Record<string, any> | undefined;
  t.mock.method(DynamoDBDocumentClient.prototype, 'send', async (command: any) => {
    if (command instanceof GetCommand) return command.input.Key?.SK === 'FACE_VERIFICATION'
      ? { Item: { email: 'student@bitmesra.ac.in', verifiedAt: 'now' } } : {};
    if (command instanceof PutCommand) { saved = command.input.Item; return {}; }
    throw new Error('Unexpected profile operation');
  });
  const result = await handler({ routeKey: 'PUT /profile', body: JSON.stringify({ age: details.age,
    details: { ...details, location },
    wishlist: [{ name: 'Book', category: 'BOOKS' }, { name: 'Pens', category: 'STATIONERY' }, { name: 'Tea', category: 'SNACKS' }],
    vibe: { version: 1, answers: [1, 2, 3, 4, 5], hobbies: ['Reading'] },
  }), requestContext: { authorizer: { jwt: { claims: { sub: actor, email: 'student@bitmesra.ac.in', email_verified: true } } } },
  } as never, {} as never, () => {});
  assert.ok(result && typeof result === 'object' && result.body);
  assert.equal(result.statusCode, 200);
  assert.ok(saved);
  assert.equal(saved.PK, 'USER#' + actor);
  assert.equal(saved.displayName, details.displayName);
  assert.equal(saved.age, details.age);
  assert.deepEqual(saved.location, location);
  assert.equal(hasCompleteProfileDetails(saved as ProfileDetails), true);
  assert.equal('location' in JSON.parse(result.body), false);
});

test('private location is persisted, editable, scoped to the signed-in user and preserved by legacy edits', async t => {
  const actor = '11111111-1111-4111-8111-111111111111';
  const profile = { userId: actor, email: 'student@bitmesra.ac.in', campus: 'bitmesra.ac.in',
    ...details, wishlist: [], vibeTags: [], budgetTier: '300_700', surpriseIdeas: [], repScore: 100,
    verifiedSwaps: 0, aiFallback: false, updatedAt: 'previous', createdAt: '', priorityBoost: false } as StoredProfile;
  t.mock.method(DynamoDBDocumentClient.prototype, 'send', async (command: any) => {
    assert.equal(command.input.Key.PK, 'USER#' + actor);
    if (command instanceof GetCommand) return { Item: command.input.Key?.SK === 'FACE_VERIFICATION'
      ? { email: profile.email, verifiedAt: 'now' } : profile };
    if (command instanceof UpdateCommand) {
      assert.match(command.input.ConditionExpression!, /updatedAt = :previous/);
      const values = command.input.ExpressionAttributeValues!;
      assert.equal(values[':previous'], profile.updatedAt);
      if (values[':location']) profile.location = values[':location'];
      Object.assign(profile, { displayName: values[':name'], age: values[':age'], interests: values[':interests'], updatedAt: values[':updated'] });
      return {};
    }
    throw new Error('Unexpected profile operation');
  });
  const invoke = async (method: 'GET' | 'PATCH', body?: object) => {
    const result = await handler({ routeKey: method + ' /profile/details', body: body && JSON.stringify(body),
      requestContext: { authorizer: { jwt: { claims: { sub: actor, email: profile.email, email_verified: true } } } },
    } as never, {} as never, () => {});
    assert.ok(result && typeof result === 'object' && result.body);
    assert.equal(result.statusCode, 200);
    return JSON.parse(result.body);
  };
  assert.equal((await invoke('GET')).location, undefined);
  assert.equal((await invoke('GET')).suggestedCollege, 'Birla Institute of Technology');
  await invoke('PATCH', { ...details, location });
  assert.deepEqual((await invoke('GET')).location, location);
  const edited = { state: 'Rajasthan', city: 'Jaipur', college: 'Birla Institute of Technology, Jaipur' };
  await invoke('PATCH', { ...details, location: edited });
  assert.deepEqual((await invoke('GET')).location, edited);
  await invoke('PATCH', { ...details, displayName: 'Updated name' });
  assert.deepEqual((await invoke('GET')).location, edited);
  assert.equal('location' in publicProfile(profile), false);
  assert.equal(profile.campus, 'bitmesra.ac.in');
});

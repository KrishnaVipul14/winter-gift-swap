import { AdminCreateUserCommand, AdminGetUserCommand, AdminSetUserPasswordCommand, CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { categories, tiers, type Wishlist } from '../src/contracts';
import { createMatch, getMatch, getProfile, saveProfile, type StoredProfile } from '../src/store';

const userPoolId = process.env.DEMO_USER_POOL_ID;
const campus = process.env.DEMO_EMAIL_DOMAIN;
const password = process.env.DEMO_ACCOUNT_PASSWORD;
if (process.env.FROSTSWAP_SEED_DEMO !== 'true' || !userPoolId || !campus || !password) {
  throw new Error('Configure the demo pool, whitelisted demo email domain, and password before enabling FROSTSWAP_SEED_DEMO.');
}
if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(campus)) throw new Error('Use a lowercase email domain for the demo campus.');

const client = new CognitoIdentityProviderClient({ region: userPoolId.split('_')[0] });
const sets = [
  ['Winter bookmarks', 'Cocoa sachets', 'Pocket notebook'],
  ['Mystery paperback', 'Spiced tea', 'Drawing pad'],
  ['Art pencils', 'Fruit candy', 'Postcard set'],
  ['Board game', 'Loose-leaf chai', 'Sketchbook'],
  ['Winter anthology', 'Chocolate mix', 'Watercolour journal'],
  ['Puzzle collection', 'Specialty cocoa', 'Hardcover sketchbook'],
];

async function account(email: string) {
  try {
    return await client.send(new AdminGetUserCommand({ UserPoolId: userPoolId, Username: email }));
  } catch (error) {
    if (!(error instanceof Error) || error.name !== 'UserNotFoundException') throw error;
    await client.send(new AdminCreateUserCommand({
      UserPoolId: userPoolId, Username: email, MessageAction: 'SUPPRESS',
      UserAttributes: [{ Name: 'email', Value: email }, { Name: 'email_verified', Value: 'true' }],
    }));
    return client.send(new AdminGetUserCommand({ UserPoolId: userPoolId, Username: email }));
  }
}

const profiles: StoredProfile[] = [];
for (const [index, gifts] of sets.entries()) {
  const email = `frostswap-demo-${index + 1}@${campus}`;
  const user = await account(email);
  if (user.UserStatus === 'FORCE_CHANGE_PASSWORD') {
    await client.send(new AdminSetUserPasswordCommand({ UserPoolId: userPoolId, Username: email, Password: password, Permanent: true }));
  }
  const userId = user.UserAttributes?.find(attribute => attribute.Name === 'sub')?.Value;
  if (!userId) throw new Error('Cognito did not return a subject for a demo account.');
  const existing = await getProfile(userId);
  if (existing) {
    profiles.push(existing);
    continue;
  }
  const wishlist: Wishlist = gifts.map((name, position) => ({ name, category: categories[position === 1 ? 2 : position] }));
  const now = new Date().toISOString();
  const profile: StoredProfile = {
    userId, email, campus, age: 21, wishlist, budgetTier: tiers[Math.floor(index / 2)], vibeTags: ['cozy', 'bookish', 'creative'],
    surpriseIdeas: [], aiFallback: false, repScore: 100 + index * 5, verifiedSwaps: index > 2 ? 1 : 0,
    priorityBoost: false, createdAt: now, updatedAt: now,
  };
  await saveProfile(profile);
  profiles.push(profile);
}

for (const [first, second] of [[2, 3], [4, 5]]) {
  const participants = [profiles[first], profiles[second]];
  const [userA, userB] = participants.map(profile => profile.userId).sort();
  const matchId = userA + '_' + userB;
  if (!await getMatch(matchId)) await createMatch({
    matchId, userA, userB, status: 'CHATTING', createdAt: new Date().toISOString(),
    icebreaker: 'What do you like to do on a cold afternoon on campus?',
  }, participants);
}
console.log('Six demo accounts and two demo matches are ready.');

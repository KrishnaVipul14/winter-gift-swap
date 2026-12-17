import assert from 'node:assert/strict';
import test from 'node:test';
import { campusEmail, configuredCampusDomain, SwapService, type Report, type Wishlist } from './index';
import { MemoryStore } from './memory';

const campus = 'students.example.edu';
const wishlist: Wishlist = {
  alias: 'Example student', budget: 500, tags: ['Books', 'books', 'tea'],
  items: [
    { title: 'Novel', description: 'A paperback detective story.' },
    { title: 'Tea', description: 'A blend with ginger.' },
    { title: 'Notebook', description: 'Something with plain pages.' },
  ],
};

async function setup() {
  const store = new MemoryStore();
  const users = ['ari', 'mira', 'dev'].map(id => new SwapService(store, campus, id));
  await Promise.all(users.map(user => user.execute('saveWishlist', wishlist)));
  return { store, ari: users[0], mira: users[1], dev: users[2] };
}

test('campus signup matches an exact verified domain and rejects a subdomain', () => {
  assert.equal(configuredCampusDomain(' STUDENTS.EXAMPLE.EDU '), campus);
  assert.equal(campusEmail('person@Students.Example.edu', campus), true);
  assert.equal(campusEmail('person@sub.students.example.edu', campus), false);
  assert.equal(campusEmail('person@students.example.edu.evil.test', campus), false);
  assert.throws(() => configuredCampusDomain());
});

test('discovery ranks shared interests and exposes only campus wishlist card fields', async () => {
  const { store, ari, dev } = await setup();
  const otherCampus = new SwapService(store, 'another.example.edu', 'outsider');
  await otherCampus.execute('saveWishlist', wishlist);
  await assert.rejects(ari.execute('saveWishlist', { ...wishlist, items: wishlist.items.slice(0, 2) }), /3 or 4/);
  await assert.rejects(ari.execute('saveWishlist', { ...wishlist, items: [...wishlist.items, wishlist.items[0]] }), /different name/);
  await dev.execute('saveWishlist', { ...wishlist, tags: ['sports'] });
  const ranked = await ari.execute('dashboard', undefined);
  assert.deepEqual(ranked.cards.map(card => card.id), ['mira', 'dev']);
  await dev.execute('saveWishlist', { ...wishlist, budget: 1000 });
  const dashboard = await ari.execute('dashboard', undefined);
  assert.deepEqual(dashboard.profile?.tags, ['books', 'tea']);
  assert.deepEqual(dashboard.cards.map(card => card.id), ['mira']);
  assert.deepEqual(dashboard.cards[0].items, wishlist.items);
  assert.deepEqual(Object.keys(dashboard.cards[0]).sort(), ['alias', 'budget', 'confirmed', 'id', 'items', 'tags']);
  await ari.execute('swipe', { peer: 'mira', direction: 'pass' });
  assert.deepEqual((await ari.execute('dashboard', undefined)).cards, []);
  await assert.rejects(ari.execute('swipe', { peer: 'mira', direction: 'like' }), /already swiped/);
});

test('concurrent likes and locks produce one match and one commitment', async () => {
  const { store, ari, mira, dev } = await setup();
  const pair = 'ari:mira';
  await assert.rejects(ari.execute('sendMessage', { pair, text: 'Hi!' }), /unavailable/);
  const matches = await Promise.all([
    ari.execute('swipe', { peer: 'mira', direction: 'like' }),
    mira.execute('swipe', { peer: 'ari', direction: 'like' }),
  ]);
  assert.equal(matches.filter(Boolean).length, 1);
  assert.equal((await ari.execute('dashboard', undefined)).swaps.length, 1);
  assert.equal((await mira.execute('dashboard', undefined)).swaps.length, 1);
  await assert.rejects(dev.execute('thread', { pair }), /unavailable/);
  await assert.rejects(dev.execute('lock', { pair, choice: { mode: 'surprise' } }), /unavailable/);
  await assert.rejects(dev.execute('checkIn', { pair, report: 'met' }), /unavailable/);
  const message = await ari.execute('sendMessage', { pair, text: ' Meet by the library? ' });
  assert.equal((await mira.execute('thread', { pair })).messages[0].text, 'Meet by the library?');
  assert.equal(message.from, 'ari');
  await mira.execute('saveWishlist', { ...wishlist, budget: 1500, alias: 'New nickname' });
  assert.equal((await ari.execute('thread', { pair })).swap.budget, 500);
  assert.equal((await ari.execute('thread', { pair })).swap.peer.alias, wishlist.alias);
  await assert.rejects(ari.execute('checkIn', { pair, report: 'met' }), /Both participants/);
  await assert.rejects(ari.execute('lock', { pair, choice: { mode: 'wishlist', itemIndex: 5 } }), /pinned wishlist/);
  const locks = await Promise.all([
    ari.execute('lock', { pair, choice: { mode: 'wishlist', itemIndex: 0 } }),
    mira.execute('lock', { pair, choice: { mode: 'surprise' } }),
  ]);
  assert.equal(locks.filter(lock => lock.committedAt).length, 1);
  const committed = (await store.getPair(campus, pair))?.committedAt;
  assert.ok(committed);
  assert.equal((await ari.execute('lock', { pair, choice: { mode: 'wishlist', itemIndex: 0 } })).committedAt, committed);
  await assert.rejects(ari.execute('lock', { pair, choice: { mode: 'discussed' } }), /already locked/);
});

async function finish(report: Report) {
  const { ari, mira, dev } = await setup();
  await ari.execute('swipe', { peer: 'mira', direction: 'like' });
  await mira.execute('swipe', { peer: 'ari', direction: 'like' });
  const pair = 'ari:mira';
  await ari.execute('lock', { pair, choice: { mode: 'discussed' } });
  await mira.execute('lock', { pair, choice: { mode: 'surprise' } });
  await Promise.all([
    ari.execute('checkIn', { pair, report: 'met' }),
    mira.execute('checkIn', { pair, report }),
  ]);
  const retry = await mira.execute('checkIn', { pair, report });
  const ariView = (await ari.execute('thread', { pair })).swap;
  const card = (await dev.execute('dashboard', undefined)).cards.find(candidate => candidate.id === 'ari');
  return { retry, ariView, card, mira };
}

test('two private confirmations increment each count exactly once', async () => {
  const { retry, ariView, card } = await finish('met');
  assert.equal(retry.result, 'confirmed');
  assert.equal(ariView.result, 'confirmed');
  assert.equal(card?.confirmed, 1);
  assert.equal('reports' in ariView, false);
  assert.equal('locks' in ariView, false);
});

test('disputes stay unresolved and award no reliability', async () => {
  const { retry, ariView, card, mira } = await finish('issue');
  assert.equal(retry.result, 'disputed');
  assert.equal(ariView.myReport, 'met');
  assert.equal(ariView.result, 'disputed');
  assert.equal(card?.confirmed, 0);
  await assert.rejects(mira.execute('checkIn', { pair: 'ari:mira', report: 'met' }), /already recorded/);
});

test('a budget edit racing the mutual like prevents a stale match', async () => {
  class EditingStore extends MemoryStore {
    override async putPair(domain: string, pair: Parameters<MemoryStore['putPair']>[1], previous?: Parameters<MemoryStore['putPair']>[2]) {
      if (pair.match && !previous?.match) {
        await this.saveProfile(domain, { ...wishlist, id: 'ari', budget: 1000 });
      }
      return super.putPair(domain, pair, previous);
    }
  }

  const store = new EditingStore();
  const ari = new SwapService(store, campus, 'ari');
  const mira = new SwapService(store, campus, 'mira');
  await ari.execute('saveWishlist', wishlist);
  await mira.execute('saveWishlist', wishlist);
  await ari.execute('swipe', { peer: 'mira', direction: 'like' });
  await assert.rejects(mira.execute('swipe', { peer: 'ari', direction: 'like' }), /no longer available/);
  assert.equal((await ari.execute('dashboard', undefined)).swaps.length, 0);
});

test('only participants who still owe a check-in see a reminder after 24 hours', async () => {
  const { store, ari, mira } = await setup();
  const pair = 'ari:mira';
  await ari.execute('swipe', { peer: 'mira', direction: 'like' });
  await mira.execute('swipe', { peer: 'ari', direction: 'like' });
  await ari.execute('lock', { pair, choice: { mode: 'surprise' } });
  const locked = await mira.execute('lock', { pair, choice: { mode: 'surprise' } });
  assert.equal(locked.checkInDue, false);
  const previous = await store.getPair(campus, pair);
  assert.ok(previous);
  const yesterday = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
  assert.equal(await store.putPair(campus, { ...previous, version: previous.version + 1, committedAt: yesterday }, previous), true);
  assert.equal((await ari.execute('dashboard', undefined)).swaps[0].checkInDue, true);
  const reported = await ari.execute('checkIn', { pair, report: 'no-show' });
  assert.equal(reported.checkInDue, false);
  assert.equal(reported.result, undefined);
  const peerView = (await mira.execute('thread', { pair })).swap;
  assert.equal(peerView.checkInDue, true);
  assert.equal(peerView.myReport, undefined);
  const outcome = await mira.execute('checkIn', { pair, report: 'met' });
  assert.equal(outcome.result, 'disputed');
  assert.equal(outcome.checkInDue, false);
});

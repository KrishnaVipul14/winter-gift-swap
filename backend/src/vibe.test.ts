import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateVibe, converse } from './ai';
import { compare, deterministicFeatures, explanations, similarity } from './vibe';
import { vibeEditInput } from './validation';
import { publicProfile, card, type StoredProfile } from './store';
const vibe = { version: 1 as const, answers: [1, 2, 3, 4, 5], hobbies: ['Reading'] };
const wishlist = [{ name: 'Book', category: 'BOOKS' as const }];
const a = { userId: 'a', wishlist, vibe, vibeTags: ['books', 'cozy', 'curious'], repScore: 100, features: deterministicFeatures(wishlist, vibe) };
test('weighted similarity, stable tie order, public evidence', () => {
    assert.equal(similarity(a, a), 1);
    const b = { ...a, userId: 'b', vibe: { ...vibe, answers: [5, 4, 3, 2, 1] } };
    assert.ok(similarity(a, b) < 1);
    assert.ok(compare(a, { ...a, userId: 'b' }, a) < 0);
    assert.deepEqual(explanations(a, { ...a, vibeTags: [], wishlist: [] }), []);
    assert.ok(explanations(a, a).length <= 2);
});
test('validates complete answers, unique bounded hobbies and tags', () => {
    assert.equal(vibeEditInput.safeParse(vibe).success, true);
    for (const patch of [{ answers: [1] }, { answers: [0, 2, 3, 4, 5] }, { hobbies: ['a', 'A'] }, { hobbies: [] }, { vibeTags: ['a', 'b'] }])
        assert.equal(vibeEditInput.safeParse({ ...vibe, ...patch }).success, false);
});
test('fallback survives provider errors and invalid output', async () => {
    for (const invoke of [async () => 'bad', async () => { throw new Error('429'); }, async () => { throw new Error('timeout'); }, async () => { throw new Error('401'); }]) {
        const result = await generateVibe(wishlist, vibe, invoke);
        assert.equal(result.aiFallback, true);
        assert.ok(result.vibeTags.length >= 3);
        assert.deepEqual(result.features.hobbyCategories, ['books']);
    }
});
test('owner profile and cards omit private fields', () => {
    const stored = { ...a, email: 'private', campus: 'campus', age: 20, budgetTier: '300_700', surpriseIdeas: [], verifiedSwaps: 0, aiFallback: true, createdAt: 'now', updatedAt: 'now', priorityBoost: false } as StoredProfile;
    for (const output of [publicProfile(stored), card(stored)])
        for (const key of ['vibe', 'features', 'hobbies', 'answers', 'email'])
            assert.equal(key in output, false);
});
test('OpenRouter sends server authorization, JSON mode and handles failures', async () => {
    const previous = globalThis.fetch;
    const key = process.env.OPENROUTER_API_KEY;
    process.env.OPENROUTER_API_KEY = 'test-secret';
    try {
        for (const status of [401, 429, 503]) {
            globalThis.fetch = async (_url, init) => { assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer test-secret'); assert.equal(JSON.parse(String(init?.body)).response_format.type, 'json_object'); return new Response('', { status }); };
            await assert.rejects(converse('JSON', 'data', 10));
        }
    }
    finally {
        globalThis.fetch = previous;
        if (key === undefined)
            delete process.env.OPENROUTER_API_KEY;
        else
            process.env.OPENROUTER_API_KEY = key;
    }
});

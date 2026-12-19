import type { VibeInput, VibeFeatures, Wishlist } from './contracts';
export const taxonomy = ['books', 'art', 'music', 'gaming', 'technology', 'sports', 'outdoors', 'food', 'fashion', 'beauty', 'home', 'stationery', 'wellness', 'travel', 'crafts', 'other'] as const;
const words: Record<string, string> = { book: 'books', read: 'books', paint: 'art', draw: 'art', music: 'music', guitar: 'music', game: 'gaming', gaming: 'gaming', tech: 'technology', coding: 'technology', sport: 'sports', football: 'sports', hiking: 'outdoors', outdoor: 'outdoors', snack: 'food', cook: 'food', food: 'food', winterwear: 'fashion', fashion: 'fashion', beauty: 'beauty', decor: 'home', home: 'home', stationery: 'stationery', yoga: 'wellness', travel: 'travel', craft: 'crafts' };
export function classify(text: string) { return [...new Set(Object.entries(words).filter(([w]) => text.toLowerCase().includes(w)).map(([, c]) => c))].sort(); }
export function deterministicFeatures(wishlist: Wishlist, vibe: VibeInput): VibeFeatures {
    return { hobbyCategories: [...new Set(vibe.hobbies.flatMap(h => classify(h).length ? classify(h) : ['other']))].sort(), wishlistCategories: [...new Set(wishlist.flatMap(w => classify(w.category + ' ' + w.name).length ? classify(w.category + ' ' + w.name) : ['other']))].sort(), generatedAt: new Date().toISOString(), source: 'deterministic' };
}
export function complete(p: {
    vibe?: VibeInput;
}) { return p.vibe?.version === 1 && p.vibe.answers.length === 5 && p.vibe.hobbies.length > 0; }
const overlap = (a: string[], b: string[]) => { const union = new Set([...a, ...b]); return union.size ? [...new Set(a)].filter(x => b.includes(x)).length / union.size : 0; };
type Ranked = {
    userId: string;
    vibe?: VibeInput;
    features?: VibeFeatures;
    vibeTags: string[];
    wishlist: Wishlist;
    priorityBoost?: boolean;
    repScore: number;
};
export function similarity(a: Ranked, b: Ranked) { if (!a.vibe || !b.vibe || !a.features || !b.features)
    return 0; return .4 * (1 - a.vibe.answers.reduce((sum, x, i) => sum + Math.abs(x - b.vibe!.answers[i]), 0) / 20) + .35 * overlap(a.features.hobbyCategories, b.features.hobbyCategories) + .25 * overlap(a.features.wishlistCategories, b.features.wishlistCategories); }
export function compare(a: Ranked, b: Ranked, owner: Ranked) { return similarity(owner, b) - similarity(owner, a) || Number(!!b.priorityBoost) - Number(!!a.priorityBoost) || b.repScore - a.repScore || (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0); }
export function explanations(a: Pick<Ranked, 'vibeTags' | 'wishlist'>, b: Pick<Ranked, 'vibeTags' | 'wishlist'>) { return [...new Set([...b.vibeTags.filter(t => a.vibeTags.some(x => x.toLowerCase() === t.toLowerCase())).map(t => 'Shared vibe: ' + t), ...b.wishlist.filter(w => a.wishlist.some(x => x.category === w.category) && w.category !== 'OTHER').map(w => 'Both wish for ' + w.category.toLowerCase())])].slice(0, 2); }

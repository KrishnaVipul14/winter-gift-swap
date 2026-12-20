import type { Profile, VibeInput, Wishlist } from './contracts';
import { deterministicFeatures } from './vibe';

const catalog: { key: string; tags: string[]; hobbies: string[]; answers: number[]; gifts: Wishlist }[] = [
  { key: 'books', tags: ['bookish', 'cozy', 'curious'], hobbies: ['Reading', 'Writing'], answers: [1, 2, 3, 2, 1],
    gifts: [{ name: 'A paperback mystery', category: 'BOOKS' }, { name: 'A pocket notebook', category: 'STATIONERY' }, { name: 'Masala chai', category: 'SNACKS' }] },
  { key: 'art', tags: ['creative', 'thoughtful', 'colorful'], hobbies: ['Drawing', 'Crafts'], answers: [2, 4, 4, 4, 2],
    gifts: [{ name: 'Brush pens', category: 'STATIONERY' }, { name: 'A sketchbook', category: 'STATIONERY' }, { name: 'A handmade bookmark', category: 'DECOR' }] },
  { key: 'games', tags: ['playful', 'social', 'curious'], hobbies: ['Board games', 'Gaming'], answers: [5, 4, 4, 5, 4],
    gifts: [{ name: 'A small card game', category: 'GAMES' }, { name: 'Hot chocolate', category: 'SNACKS' }, { name: 'Fun desk stickers', category: 'STATIONERY' }] },
  { key: 'outdoors', tags: ['adventurous', 'relaxed', 'outdoorsy'], hobbies: ['Hiking', 'Sports'], answers: [4, 4, 5, 3, 5],
    gifts: [{ name: 'A travel journal', category: 'STATIONERY' }, { name: 'Trail mix', category: 'SNACKS' }, { name: 'Warm winter socks', category: 'WINTERWEAR' }] },
  { key: 'music', tags: ['musical', 'calm', 'creative'], hobbies: ['Music', 'Guitar'], answers: [3, 2, 4, 4, 3],
    gifts: [{ name: 'A music-themed bookmark', category: 'DECOR' }, { name: 'A small notebook', category: 'STATIONERY' }, { name: 'Chocolate cookies', category: 'SNACKS' }] },
  { key: 'tech', tags: ['techy', 'practical', 'curious'], hobbies: ['Coding', 'Technology'], answers: [2, 1, 5, 1, 2],
    gifts: [{ name: 'A cable organizer', category: 'TECH' }, { name: 'A desk plant pot', category: 'DECOR' }, { name: 'A puzzle cube', category: 'GAMES' }] },
];
export const demoProfileIds = catalog.map(profile => 'demo-campus-' + profile.key);
export function demoProfiles(owner: Profile) {
  return catalog.map(entry => {
    const vibe: VibeInput = { version: 1, answers: entry.answers, hobbies: entry.hobbies };
    return {
      userId: 'demo-campus-' + entry.key, wishlist: entry.gifts, vibeTags: entry.tags,
      budgetTier: owner.budgetTier, repScore: 0, verifiedSwaps: 0, surpriseIdeas: [], aiFallback: true,
      vibe, features: deterministicFeatures(entry.gifts, vibe), isDemo: true as const,
    };
  });
}

// Fictional names stay stable as a sample card moves through the deck.
const names = ['Aarav', 'Ananya', 'Kabir', 'Ishita', 'Rohan', 'Meera'];
const knownIds = ['demo-campus-books', 'demo-campus-art', 'demo-campus-games', 'demo-campus-outdoors', 'demo-campus-music', 'demo-campus-tech'];
export function demoName(userId: string) {
  const known = knownIds.indexOf(userId);
  if (known >= 0) return names[known];
  const sample = /^sample-(\d+)$/.exec(userId);
  if (sample) return names[(Number(sample[1]) - 1) % names.length];
  let hash = 0;
  for (const character of userId) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return names[hash % names.length];
}

import type { MeetupReview, ReviewSummary } from './contracts';

export type StoredReview = MeetupReview & { reviewerId: string; createdAt: string };
const energyLabels = ['Calm', 'Easygoing', 'Lively', 'Energetic'];

export function summarizeReviews(rows: StoredReview[]): ReviewSummary {
  const latest = new Map<string, StoredReview>();
  for (const row of rows) {
    const previous = latest.get(row.reviewerId);
    if (!previous || row.createdAt > previous.createdAt) latest.set(row.reviewerId, row);
  }
  const reviews = [...latest.values()];
  if (!reviews.length) return { count: 0, averageRating: 0, vibeTags: [] };
  const energy = [0, 0, 0, 0];
  reviews.forEach(review => energy[review.energy]++);
  const dominant = energy.indexOf(Math.max(...energy));
  return {
    count: reviews.length,
    averageRating: Math.round(reviews.reduce((sum, row) => sum + row.rating, 0) / reviews.length * 10) / 10,
    vibeTags: [energyLabels[dominant]],
  };
}

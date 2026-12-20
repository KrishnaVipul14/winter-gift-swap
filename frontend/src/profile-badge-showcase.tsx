import { BadgeArtwork } from './badge-artwork';
import { Trophy } from 'lucide-react';

type BadgeRarity =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'legendary';

type ShowcaseBadge = {
  id: string;
  name: string;
  rarity: BadgeRarity;
  status: 'locked' | 'unlocked';
  earnedDate?: string;
};

export function ProfileBadgeShowcase({ badges }: { badges: ShowcaseBadge[] }) {
  const featuredBadges = badges.filter(b => b.status === 'unlocked').slice(0, 5);

  return (
    <div className="profile-badge-showcase">
      <h3>MY ACHIEVEMENTS</h3>
      <div className="showcase-grid">
        {featuredBadges.map((badge) => (
          <div
            key={badge.id}
            className="showcase-badge"
            style={{
              background: badge.status === 'unlocked' ? '#FFFFFF' : '#FFF0DF',
              borderColor: badge.rarity === 'legendary' ? '#FF6B00' : '#DED3C0',
            }}
          >
            <BadgeArtwork
              concept="first-connection"
              size={48}
              rarity={badge.rarity}
              status={badge.status}
            />
            <span className="showcase-badge-name" style={{ color: badge.rarity === 'legendary' ? '#FF6B00' : '#21160F' }}>
              {badge.name}
            </span>
          </div>
        ))}
      </div>
      <button className="button secondary compact-btn" style={{ marginTop: '.5rem' }}>
        View All
      </button>
    </div>
  );
}
import { BadgeArtwork } from './badge-artwork';
import { Trophy } from 'lucide-react';

type RecentlyUnlockedBadge = {
  id: string;
  name: string;
  rarity: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legendary';
  unlockedDate: string;
  concept: string;
};

export function RecentlyUnlocked({ badges }: { badges?: RecentlyUnlockedBadge[] }) {
  const unlockedBges = badges ?? [];

  return (
    <div className="recently-unlocked-section">
      <h3>FRESHLY UNLOCKED</h3>
      <div className="recently-unlocked-grid">
        {unlockedBges.map((badge) => (
          <div
            key={badge.id}
            className="recently-unlocked-card"
            style={{
              background: rarityBgColor(badge.rarity),
              borderColor: rarityBorderColor(badge.rarity),
            }}
          >
            <BadgeArtwork
              concept={badge.concept}
              size={44}
              rarity={badge.rarity}
              status="unlocked"
            />
            <div className="recently-unlocked-info">
              <span className="recently-unlocked-name" style={{ color: rarityTextColor(badge.rarity) }}>
                {badge.name}
              </span>
              <span className="recently-unlocked-rarity">
                {badge.rarity.toUpperCase()}
              </span>
            </div>
            <span className="recently-unlocked-date">{badge.unlockedDate}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function rarityBgColor(rarity: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legendary') {
  const colors: Record<string, string> = {
    bronze: '#FFF0DF',
    silver: '#F0E0FF',
    gold: '#FFF0DF',
    platinum: '#E0F7FA',
    diamond: '#CFEFFF',
    legendary: '#FFE5D2',
  };
  return colors[rarity] || '#FFFFFF';
}

function rarityBorderColor(rarity: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legendary') {
  const colors: Record<string, string> = {
    bronze: '#FF7900',
    silver: '#7B2FBE',
    gold: '#FFD31F',
    platinum: '#A2D2FF',
    diamond: '#81D4FA',
    legendary: '#FF6B00',
  };
  return colors[rarity] || '#DED3C0';
}

function rarityTextColor(rarity: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legendary') {
  const colors: Record<string, string> = {
    bronze: '#FF7900',
    silver: '#7B2FBE',
    gold: '#FFD31F',
    platinum: '#1A0A00',
    diamond: '#0288D1',
    legendary: '#FF6B00',
  };
  return colors[rarity] || '#21160F';
}
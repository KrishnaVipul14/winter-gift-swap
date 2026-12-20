import { BadgeArtwork } from './badge-artwork';
import { Trophy } from 'lucide-react';

type BadgeRarity =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'legendary';

type BadgeStatus = 'locked' | 'unlocked';

type BadgeCardProps = {
  badge: {
    id: string;
    name: string;
    description: string;
    rarity: BadgeRarity;
    status: BadgeStatus;
    progress: number;
    total: number;
    concept: string;
    secret?: boolean;
  };
  onDetailOpen?: (badgeId: string) => void;
  onEarned?: () => void;
};

function getRarityBorderColor(rarity: BadgeRarity) {
  const colors: Record<BadgeRarity, string> = {
    bronze: '#FF7900',
    silver: '#7B2FBE',
    gold: '#FFD31F',
    platinum: '#A2D2FF',
    diamond: '#81D4FA',
    legendary: '#FF6B00',
  };
  return colors[rarity] || '#21160F';
}

function getRarityBgColor(rarity: BadgeRarity) {
  const colors: Record<BadgeRarity, string> = {
    bronze: '#FFF0DF',
    silver: '#F0E0FF',
    gold: '#FFF0DF',
    platinum: '#E0F7FA',
    diamond: '#CFEFFF',
    legendary: '#FFE5D2',
  };
  return colors[rarity] || '#FFFFFF';
}

function getRarityTextColor(rarity: BadgeRarity) {
  const colors: Record<BadgeRarity, string> = {
    bronze: '#FF7900',
    silver: '#7B2FBE',
    gold: '#FFD31F',
    platinum: '#1A0A00',
    diamond: '#0288D1',
    legendary: '#FF6B00',
  };
  return colors[rarity] || '#21160F';
}

export function BadgeCard({ badge, onDetailOpen }: BadgeCardProps) {
  const { id, name, description, rarity, status, progress, total, concept } = badge;
  const borderColor = getRarityBorderColor(rarity);
  const bgColor = getRarityBgColor(rarity);
  const textColor = getRarityTextColor(rarity);
  const progressPercent = Math.min(100, (progress / total) * 100);

  return (
    <div className="badge-card" tabindex="0" role="button" onClick={() => onDetailOpen?.(id)} onKeyDown={e => e.key === 'Enter' && onDetailOpen?.(id)}>
      <div className="badge-card-inner">
        <BadgeArtwork concept={concept} size={80} rarity={rarity} status={status} secret={badge.secret} />

        <div className="badge-card-info">
          <h3 className="badge-name" style={{ color: textColor }}>{name}</h3>
          <p className="badge-desc">{description}</p>
        </div>

        <div className="badge-rarity-label">
          <span className="rarity-badge" style={{ background: bgColor, borderColor: borderColor }}>{rarity.toUpperCase()}</span>
        </div>

        {status === 'locked' && (
          <div className="badge-locked-state">
            <div className="lock-progress">
              <div className="lock-progress-filled" style={{ width: `${progressPercent}%` }} />
              <span className="lock-progress-text">
                {progress}/{total} connections
              </span>
            </div>
            <svg className="lock-symbol" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
        )}

        <div className="badge-progress-container">
          <div className="progress-track">
            <div className="progress-filled" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
}
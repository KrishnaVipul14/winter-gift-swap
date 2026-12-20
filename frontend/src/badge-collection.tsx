import { useMemo } from 'react';
import { BadgeCard } from './badge-card';

type BadgeRarity =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'legendary';

type Badge = {
  id: string;
  name: string;
  description: string;
  rarity: BadgeRarity;
  status: 'locked' | 'unlocked';
  progress: number;
  total: number;
  concept: string;
  secret?: boolean;
};

export function BadgeCollection({ badges, onStatusFilter, onBadgeEarned }: { badges: Badge[]; onStatusFilter: (filter: 'all' | 'locked' | 'unlocked') => void; onBadgeEarned?: ((badgeId: string) => void) }) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const getColumns = useMemo(() => {
    const width = typeof window !== 'undefined' ? window.innerWidth : 1024;
    if (width >= 1024) return 4;
    if (width >= 640) return 3;
    return 2;
  }, []);

  const filteredBadges = useMemo(() => {
    // This is handled by the parent, but we keep the badge cards self-contained
    return badges;
  }, [badges]);

  return (
    <div className="badge-collection-grid">
      {filteredBadges.map((badge) => (
        <BadgeCard
          key={badge.id}
          badge={badge}
          onDetailOpen={(badgeId: string) => onBadgeEarned?.(badgeId)}
        />
      ))}
    </div>
  );
}
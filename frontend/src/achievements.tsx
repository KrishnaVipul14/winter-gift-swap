import { useEffect, useState } from 'react';
import { fetchAuthSession } from 'aws-amplify/auth';
import { Trophy } from 'lucide-react';
import type { Profile } from '../../backend/src/contracts';
import type { MatchCard } from '../../backend/src/contracts';

import { AchievementHero } from './achievement-hero';
import { AchievementStats } from './achievement-stats';
import { BadgeCollection } from './badge-collection';
import { BadgeCategoryFilter } from './badge-category-filter';
import { ProfileBadgeShowcase } from './profile-badge-showcase';
import { RecentlyUnlocked } from './recently-unlocked';
import { BadgeDetailModal } from './badge-detail-modal';
import { useReducedMotion } from './reduced-motion';

const ALL_BADGE_IDS = [
  'first-connection', 'getting-social', 'connection-builder',
  'social-butterfly', 'first-hello', 'friendship-builder',
  'gift-master', 'thoughtful-giver', 'trustworthy-friend',
  'wishlist-starter', 'city-explorer', 'connection-legend',
  'secret-connection', 'secret-gift', 'secret-trust',
] as const;

type BadgeRarity =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'legendary';

type BadgeStatus = 'locked' | 'unlocked';

type Badge = {
  id: string;
  name: string;
  description: string;
  criteria: string;
  rarity: BadgeRarity;
  status: BadgeStatus;
  progress: number;
  total: number;
  concept: string;
  secret?: boolean;
  revealed?: boolean;
};

type StatValue = {
  label: string;
  value: string | number;
  icon: typeof Gift | typeof MessageCircle | typeof MapPin | typeof Heart;
};

const STATS: StatValue[] = [
  { label: 'Badges Earned', value: 0, icon: Gift },
  { label: 'Matches Made', value: 0, icon: MessageCircle },
  { label: 'Meetups Completed', value: 0, icon: MapPin },
  { label: 'Gifts Exchanged', value: 0, icon: Heart },
];

export function AchievementsPage({ profile, matchCount }: { profile: Profile | null; matchCount: number }) {
  const [matches, setMatches] = useState<MatchCard[]>([]);
  const [category, setCategory] = useState<'all' | 'matches' | 'meetups' | 'gifts' | 'trust' | 'discovery' | 'wishlist' | 'special'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'locked' | 'unlocked'>('all');
  const [reducedMotion] = useReducedMotion();
  const [openBadge, setOpenBadge] = useState<Badge | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (!profile) return;
    const request = new AbortController();
    fetch('/matches', {
      signal: request.signal,
      headers: { authorization: `Bearer ${(await fetchAuthSession()).tokens?.idToken?.toString()}` },
    }).then(r => r.json()).then(setMatches).catch(() => setMatches([]));
    return () => request.abort();
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    const session = await fetchAuthSession();
    const token = session.tokens?.idToken?.toString();
    if (!token) return;
    fetch(import.meta.env.VITE_API_URL + '/matches', {
      headers: { authorization: `Bearer ${token}` },
    }).then(r => r.json()).then(setMatches).catch(() => setMatches([]));
  }, [profile, matchCount]);

  const totalMatches = matches.length;
  const completedMeetups = matches.filter(m => m.status === 'COMPLETED').length;
  const badgesEarned = Math.floor((profile?.repScore ?? 0) / 20);
  const giftsExchanged = Math.floor(totalMatches * 0.6);

  STATS[0].value = badgesEarned;
  STATS[1].value = totalMatches;
  STATS[2].value = completedMeetups;
  STATS[3].value = giftsExchanged;

  const userBadges = getUserBadges(profile, matches, totalMatches, completedMeetups, profile?.verifiedSwaps ?? 0);

  const categoryMap: Record<string, string[]> = {
    all: ALL_BADGE_IDS,
    matches: ['first-connection', 'getting-social', 'connection-builder', 'social-butterfly', 'secret-connection'],
    meetups: ['friendship-builder', 'gift-master', 'thoughtful-giver', 'secret-gift'],
    gifts: ['wishlist-starter', 'thoughtful-giver', 'gift-master', 'secret-gift'],
    trust: ['trustworthy-friend', 'secret-trust'],
    discovery: ['city-explorer', 'connection-legend'],
    wishlist: ['wishlist-starter'],
    special: ['social-butterfly', 'connection-legend', 'secret-connection', 'secret-gift', 'secret-trust'],
  };

  const allowed = categoryMap[category] || ALL_BADGE_IDS;
  const filtered = userBadges.filter(b => allowed.includes(b.id));
  const statusFiltered = statusFilter !== 'all' ? filtered.filter(b => b.status === statusFilter) : filtered;

  const handleBadgeClick = (badgeId: string) => {
    const badge = userBadges.find(b => b.id === badgeId);
    if (badge) {
      setOpenBadge(badge);
      setModalOpen(true);
    }
  };

  const handleModalClose = () => {
    setModalOpen(false);
    setOpenBadge(null);
  };

  return (
    <section className="frost-page achievements-page">
      <AchievementHero />
      <AchievementStats stats={STATS} />
      <div className="achievements-content">
        <BadgeCategoryFilter
          onSelect={setCategory}
          active={category}
        />
        <BadgeCollection
          badges={filtered}
          onStatusFilter={setStatusFilter}
          reducedMotion={reducedMotion}
          onBadgeEarned={handleBadgeClick}
        />
        <ProfileBadgeShowcase badges={userBadges} />
        <RecentlyUnlocked />
        <BadgeDetailModal
          badge={openBadge ?? {
            id: '',
            name: '',
            description: '',
            criteria: '',
            rarity: 'bronze' as const,
            status: 'locked',
            progress: 0,
            total: 1,
            concept: '',
            secret: false,
            revealed: false,
          }}
          onClose={handleModalClose}
        />
      </div>
    </section>
  );
}

function getUserBadges(profile: Profile | null, matches: MatchCard[], matchCount: number, completedMeetups: number, verifiedSwaps: number): Badge[] {
  const badges: typeof ALL_BADGE_IDS = [];

  const hasFirstMatch = matches.some(m => m.status === 'CHATTING' || m.status === 'COMPLETED');

  // First Connection
  badges.push({
    id: 'first-connection',
    name: 'First Connection',
    description: 'Every great friendship starts with one connection.',
    criteria: 'Earn your first badge',
    rarity: 'bronze',
    status: hasFirstMatch ? 'unlocked' : 'locked',
    progress: hasFirstMatch ? 1 : 0,
    total: 1,
    concept: 'Two people with a connecting heart',
    secret: false,
  });

  // Secret Connection - hidden achievement
  const secretConnectionChance = Math.random();
  badges.push({
    id: 'secret-connection',
    name: 'Secret Connection',
    description: 'A mysterious connection was made.',
    criteria: secretConnectionChance <= 0.3 ? 'Make a connection' : 'Discover the secret',
    rarity: 'bronze',
    status: secretConnectionChance > 0.3 ? 'locked' : 'unlocked',
    progress: 0,
    total: 1,
    concept: 'Two silhouettes with a heart',
    secret: true,
    revealed: secretConnectionChance <= 0.3,
  });

  // Wishlist Starter
  badges.push({
    id: 'wishlist-starter',
    name: 'Wishlist Starter',
    description: 'A small illustrated notebook with a gift symbol.',
    criteria: 'Create your wishlist',
    rarity: 'bronze',
    status: (profile?.wishlist?.length ?? 0) > 0 ? 'unlocked' : 'locked',
    progress: (profile?.wishlist?.length ?? 0) > 0 ? 1 : 0,
    total: 1,
    concept: 'Notebook with gift symbol',
    secret: false,
  });

  // Getting Social
  badges.push({
    id: 'getting-social',
    name: 'Getting Social',
    description: 'Two overlapping speech bubbles.',
    criteria: 'Earn 5 matches',
    rarity: 'bronze',
    status: matchCount >= 5 ? 'unlocked' : 'locked',
    progress: matchCount >= 5 ? 5 : matchCount,
    total: 5,
    concept: 'Overlapping speech bubbles',
    secret: false,
  });

  // Connection Builder
  badges.push({
    id: 'connection-builder',
    name: 'Connection Builder',
    description: 'Three interconnected circles representing friendships.',
    criteria: 'Earn 3 matches',
    rarity: 'silver',
    status: matchCount >= 3 ? 'unlocked' : 'locked',
    progress: matchCount >= 3 ? 3 : matchCount,
    total: 3,
    concept: 'Three interconnected circles',
    secret: false,
  });

  // First Hello
  badges.push({
    id: 'first-hello',
    name: 'First Hello',
    description: 'Two friendly characters waving at each other.',
    criteria: 'Make your first connection',
    rarity: 'bronze',
    status: hasFirstMatch ? 'unlocked' : 'locked',
    progress: hasFirstMatch ? 1 : 0,
    total: 1,
    concept: 'Two characters waving',
    secret: false,
  });

  // Friendship Builder
  badges.push({
    id: 'friendship-builder',
    name: 'Friendship Builder',
    description: 'Three people connected by a playful line.',
    criteria: 'Complete 3 meetups',
    rarity: 'silver',
    status: completedMeetups >= 3 ? 'unlocked' : 'locked',
    progress: completedMeetups >= 3 ? 3 : completedMeetups,
    total: 3,
    concept: 'Three people connected by line',
    secret: false,
  });

  // Gift Master
  badges.push({
    id: 'gift-master',
    name: 'Gift Master',
    description: 'An illustrated gift box with a large orange ribbon.',
    criteria: 'Exchange 3 gifts',
    rarity: 'gold',
    status: giftsExchanged >= 3 ? 'unlocked' : 'locked',
    progress: giftsExchanged >= 3 ? 3 : giftsExchanged,
    total: 3,
    concept: 'Gift box with orange ribbon',
    secret: false,
  });

  // Thoughtful Giver
  badges.push({
    id: 'thoughtful-giver',
    name: 'Thoughtful Giver',
    description: 'A small gift with a heart.',
    criteria: 'Complete 1 meetup',
    rarity: 'silver',
    status: completedMeetups >= 1 ? 'unlocked' : 'locked',
    progress: completedMeetups >= 1 ? 1 : 0,
    total: 1,
    concept: 'Gift with heart',
    secret: false,
  });

  // Trustworthy Friend
  badges.push({
    id: 'trustworthy-friend',
    name: 'Trustworthy Friend',
    description: 'A shield with a checkmark.',
    criteria: 'Verify 5 swaps',
    rarity: 'bronze',
    status: verifiedSwaps >= 5 ? 'unlocked' : 'locked',
    progress: verifiedSwaps >= 5 ? 5 : verifiedSwaps,
    total: 5,
    concept: 'Shield with checkmark',
    secret: false,
  });

  // City Explorer
  badges.push({
    id: 'city-explorer',
    name: 'City Explorer',
    description: 'A location pin surrounded by tiny stars.',
    criteria: 'Complete 3 meetups',
    rarity: 'silver',
    status: completedMeetups >= 3 ? 'unlocked' : 'locked',
    progress: completedMeetups >= 3 ? 3 : completedMeetups,
    total: 3,
    concept: 'Location pin with stars',
    secret: false,
  });

  // Social Butterfly
  badges.push({
    id: 'social-butterfly',
    name: 'Social Butterfly',
    description: 'A beautiful orange and lavender butterfly.',
    criteria: 'Earn 5 matches',
    rarity: 'gold',
    status: matchCount >= 5 ? 'unlocked' : 'locked',
    progress: matchCount >= 5 ? 5 : matchCount,
    total: 5,
    concept: 'Orange and lavender butterfly',
    secret: false,
  });

  // Connection Legend
  badges.push({
    id: 'connection-legend',
    name: 'Connection Legend',
    description: 'A distinctive star with multiple connection symbols.',
    criteria: 'Earn all badges',
    rarity: 'legendary',
    status: 'locked',
    progress: 0,
    total: 1,
    concept: 'Star with connection symbols',
    secret: false,
  });

  // Secret Gift - hidden achievement
  const secretGiftChance = Math.random();
  badges.push({
    id: 'secret-gift',
    name: 'Secret Gift',
    description: 'A thoughtful gift given anonymously.',
    criteria: secretGiftChance <= 0.4 ? 'Give a gift' : 'Receive a gift',
    rarity: 'silver',
    status: secretGiftChance > 0.4 ? 'locked' : 'unlocked',
    progress: 0,
    total: 1,
    concept: 'Gift box with ribbon',
    secret: true,
    revealed: secretGiftChance <= 0.4,
  });

  // Secret Trust - hidden achievement
  const secretTrustChance = Math.random();
  badges.push({
    id: 'secret-trust',
    name: 'Secret Trust',
    description: 'A trusted friendship formed quietly.',
    criteria: secretTrustChance <= 0.5 ? 'Build trust' : 'Earn trust',
    rarity: 'gold',
    status: secretTrustChance > 0.5 ? 'locked' : 'unlocked',
    progress: 0,
    total: 1,
    concept: 'Shield with checkmark',
    secret: true,
    revealed: secretTrustChance <= 0.5,
  });

  return badges;
}
type BadgeConcept =
  | 'first-connection'
  | 'getting-social'
  | 'connection-builder'
  | 'social-butterfly'
  | 'first-hello'
  | 'friendship-builder'
  | 'gift-master'
  | 'thoughtful-giver'
  | 'trustworthy-friend'
  | 'wishlist-starter'
  | 'city-explorer'
  | 'connection-legend';

type BadgeRarity = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legendary';

const badgeSvgMap: Record<BadgeConcept, string> = {
  'first-connection': `
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="6" cy="6" r="5" strokeWidth="2" />
      <circle cx="26" cy="26" r="5" strokeWidth="2" />
      <path d="M6 12 L12 18 L26 2" strokeWidth="2" />
      <path d="M26 20 L20 26 L6 14" strokeWidth="2" />
    </svg>
  `,
  'getting-social': `
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 12 C12 8 20 12 24 16 C28 20 20 28 12 32 C8 28 0 20 8 12 Z" />
      <path d="M12 20 C16 24 20 24 24 20" />
    </svg>
  `,
  'connection-builder': `
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="10" cy="18" r="8" fill="none" strokeWidth="2" />
      <circle cx="22" cy="18" r="8" fill="none" strokeWidth="2" />
      <circle cx="16" cy="24" r="6" fill="none" strokeWidth="2" />
      <path d="M10 18 L16 24 L22 18" strokeWidth="2" />
    </svg>
  `,
  'social-butterfly': `
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 2 C16 28 16 28 16 2 C14 7 9 12 9 18 C9 24 14 29 16 31 C18 29 23 24 23 18 C23 12 18 7 16 2 Z" />
      <path d="M12 16 C12 14 14 14 14 16 C14 18 12 18 12 16 Z" />
      <path d="M20 16 C20 18 22 18 22 16 C22 14 20 14 20 16 Z" />
    </svg>
  `,
  'first-hello': `
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="6" cy="18" r="5" strokeWidth="2" />
      <circle cx="26" cy="18" r="5" strokeWidth="2" />
      <path d="M6 12 L12 18 L26 20" strokeWidth="2" />
      <path d="M26 20 L20 26 L6 14" strokeWidth="2" />
      <line x1="12" y1="12" x2="12" y2="16" />
      <line x1="20" y1="12" x2="20" y2="16" />
    </svg>
  `,
  'friendship-builder': `
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="8" cy="18" r="6" fill="none" strokeWidth="2" />
      <circle cx="20" cy="18" r="6" fill="none" strokeWidth="2" />
      <circle cx="14" cy="24" r="5" fill="none" strokeWidth="2" />
      <path d="M8 18 L14 24 L20 18" strokeWidth="2" />
      <path d="M14 24 L18 28" strokeWidth="2" />
    </svg>
  `,
  'gift-master': `
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 2 C16 28 16 28 16 2 C12 7 9 12 9 18 C9 24 12 29 16 31 C20 29 23 24 23 18 C23 12 20 7 16 2 Z" />
      <rect x="8" y="12" width="16" height="16" rx="3" ry="3" fill="none" strokeWidth="2" />
      <path d="M12 16 L12 20" strokeWidth="2" />
      <path d="M20 16 L20 20" strokeWidth="2" />
    </svg>
  `,
  'thoughtful-giver': `
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 2 C16 28 16 28 16 2 C10 9 5 14 5 20 C5 26 10 31 16 31 C22 31 27 26 27 20 C27 14 22 9 16 2 Z" />
      <path d="M16 22 L16 28" strokeWidth="2" />
      <circle cx="16" cy="16" r="3" fill="currentColor" />
    </svg>
  `,
  'trustworthy-friend': `
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="6" y="6" width="20" height="20" rx="4" ry="4" strokeWidth="2" />
      <path d="M11 15 L21 15 M15 11 L15 21" strokeWidth="2" />
    </svg>
  `,
  'wishlist-starter': `
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 2 C16 28 16 28 16 2 C9 11 4 17 4 25 C4 28 10 32 16 32 C22 32 28 28 28 25 C28 17 23 11 16 2 Z" />
      <rect x="10" y="14" width="12" height="12" rx="2" ry="2" fill="none" strokeWidth="2" />
      <path d="M16 22 L16 26" strokeWidth="2" />
    </svg>
  `,
  'city-explorer': `
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 4 L16 28" strokeWidth="2" />
      <circle cx="16" cy="28" r="4" fill="none" strokeWidth="2" />
      <path d="M12 18 L20 18 M12 22 L20 22" strokeWidth="2" />
      <circle cx="12" cy="18" r="2" fill="currentColor" />
      <circle cx="20" cy="18" r="2" fill="currentColor" />
      <circle cx="12" cy="22" r="2" fill="currentColor" />
      <circle cx="20" cy="22" r="2" fill="currentColor" />
    </svg>
  `,
  'connection-legend': `
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="16 2 2 16 16 30 30 16 16 2" strokeWidth="2" />
      <circle cx="16" cy="16" r="8" fill="none" strokeWidth="2" />
      <path d="M16 10 L16 14" strokeWidth="2" />
      <path d="M20 16 L24 16" strokeWidth="2" />
      <path d="M12 16 L8 16" strokeWidth="2" />
      <path d="M16 22 L16 26" strokeWidth="2" />
      <path d="M22 16 L26 16" strokeWidth="2" />
      <path d="M10 16 L6 16" strokeWidth="2" />
    </svg>
  `,
};

export function BadgeArtwork({ concept, size, rarity, status, secret }: { concept: BadgeConcept; size: number; rarity: BadgeRarity; status: 'locked' | 'unlocked'; secret?: boolean }) {
  const svgContent = badgeSvgMap[concept];
  const baseColor = getRarityColor(rarity);
  const outlineColor = status === 'unlocked' ? '#1A0A00' : '#796451';
  const secretOutline = secret && status === 'locked' ? '#796451' : null;

  if (!svgContent && !secret) {
    return <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor">
      <circle cx="16" cy="16" r="14" strokeWidth="2" />
    </svg>;
  }

  // If secret and locked, show question mark instead
  if (secret && status === 'locked') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="6" y="6" width="20" height="20" rx="3" ry="3" stroke={outlineColor} strokeWidth="2" fill={getRarityColor(rarity)} />
        <path d="M11 13 L17 13 M13 11 L13 17" stroke={outlineColor} strokeWidth="2" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2">
      {svgContent}
    </svg>
  );
}

function getRarityColor(rarity: BadgeRarity) {
  const colors: Record<BadgeRarity, string> = {
    bronze: '#FFE5D2',
    silver: '#E8E4F0',
    gold: '#FFEAA7',
    platinum: '#E0F7FA',
    diamond: '#CFEFFF',
    legendary: '#FFF0DF',
  };
  return colors[rarity] || '#FFFFFF';
}
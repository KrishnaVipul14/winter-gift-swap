export function BadgeProgress({ progress, total, rarity, status }: { progress: number; total: number; rarity: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legendary'; status: 'locked' | 'unlocked' }) {
  const progressPercent = Math.min(100, (progress / total) * 100);
  const trackColor = status === 'locked' ? '#DED3C0' : '#FFF8ED';
  const fillColor = {
    bronze: '#FF7900',
    silver: '#7B2FBE',
    gold: '#FFD31F',
    platinum: '#A2D2FF',
    diamond: '#81D4FA',
    legendary: '#FF6B00',
  }[rarity] || '#FF7900';

  return (
    <div className="badge-progress">
      <div className="progress-track" style={{ background: trackColor }}>
        <div
          className="progress-filled"
          style={{ width: `${progressPercent}%`, background: fillColor }}
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={total}
        />
      </div>
      <span className="progress-text">
        {progress}/{total}
      </span>
    </div>
  );
}
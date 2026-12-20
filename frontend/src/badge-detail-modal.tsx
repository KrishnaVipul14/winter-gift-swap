import { useState, useEffect } from 'react';
import { Trophy } from 'lucide-react';

type BadgeRarity =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'legendary';

type BadgeDetail = {
  id: string;
  name: string;
  description: string;
  rarity: BadgeRarity;
  status: 'locked' | 'unlocked';
  progress: number;
  total: number;
  criteria: string;
  earnedDate?: string;
  concept: string;
};

export function BadgeDetailModal({ badge, onClose }: { badge: BadgeDetail; onClose: () => void }) {
  const [isOpen, setIsOpen] = useState(true);
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setIsOpen(true);
      return;
    }
    const handleKeydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (modalRef.current && modalRef.current.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener('keydown', handleKeydown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeydown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const { name, description, rarity, status, progress, total, criteria, earnedDate } = badge;
  const borderColor = rarity === 'legendary' ? '#FF6B00' : '#21160F';
  const bgColor = rarity === 'legendary' ? '#FFF0DF' : '#FFFFFF';
  const textColor = rarity === 'legendary' ? '#FF6B00' : '#21160F';
  const progressPercent = Math.min(100, (progress / total) * 100);

  return (
    <div className="badge-detail-modal" ref={modalRef}>
      <div className="badge-detail-modal-overlay" onClick={onClose} />
      <div className="badge-detail-modal-content" onClick={e => e.stopPropagation()}>
        <div className="badge-detail-header">
          <BadgeArtwork
            concept={badge.concept}
            size={128}
            rarity={rarity}
            status={status}
          />
          <button className="badge-detail-close" onClick={onClose} aria-label="Close modal">
            <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="badge-detail-body">
          <h2 className="badge-detail-name" style={{ color: textColor }}>{name}</h2>
          <p className="badge-detail-desc">{description}</p>

          <div className="badge-detail-rarity">
            <span className="rarity-badge" style={{ background: '#FFF0DF', color: '#FF6B00', borderColor: '#21160F' }}>
              {rarity.toUpperCase()}
            </span>
          </div>

          <div className="badge-detail-criteria">
            <strong>Criteria:</strong> {criteria}
          </div>

          {status === 'unlocked' && earnedDate && (
            <div className="badge-detail-earned">
              <span>Earned: {earnedDate}</span>
            </div>
          )}

          <div className="badge-detail-progress">
            <div className="progress-track">
              <div
                className="progress-filled"
                style={{ width: `${progressPercent}%` }}
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={total}
              />
            </div>
            <span className="progress-text">
              {progress}/{total}
            </span>
          </div>
        </div>

        <div className="badge-detail-actions">
          <button className="button primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
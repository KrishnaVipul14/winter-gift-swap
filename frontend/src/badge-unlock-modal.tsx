import { useState, useRef, useEffect, useTransition } from 'react';
import { Trophy, Star, Gift, Sparkles, Confetti } from 'lucide-react';

type BadgeUnlockData = {
  id: string;
  name: string;
  description: string;
  rarity: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legendary';
  concept: string;
};

export function BadgeUnlockModal({ badge, onComplete }: { badge: BadgeUnlockData; onComplete: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [entered, setEntered] = useState(false);
  const [confetti, setConfetti] = useState(false);
  const motionRef = useRef<number | null>(null);

  useEffect(() => {
    if (showModal) {
      setEntered(true);
      setTimeout(() => {
        setConfetti(true);
      }, 350);
      motionRef.current = window.setTimeout(() => {
        setShowModal(false);
        onComplete();
      }, 2200);
    }
    return () => {
      if (motionRef.current) clearTimeout(motionRef.current);
    };
  }, [showModal]);

  useEffect(() => {
    if (confetti) {
      // Create confetti effect
      const duration = 2000;
      const start = performance.now();
      const particles = [];

      function createParticle(color: string, shape: 'square' | 'circle') {
        const el = document.createElement('div');
        el.style.position = 'fixed';
        el.style.width = shape === 'square' ? '8px' : '8px';
        el.style.height = shape === 'square' ? '8px' : '8px';
        el.style.background = color;
        el.style.borderRadius = shape === 'square' ? '2px' : '50%';
        el.style.left = Math.random() * 100 + '%';
        el.style.top = Math.random() * 100 + '%';
        el.style.pointerEvents = 'none';
        el.style.zIndex = '100';
        document.body.appendChild(el);
        particles.push(el);
      }

      for (let i = 0; i < 20; i++) {
        setTimeout(() => {
          createParticle('#FF6B00', 'square');
          createParticle('#FFD31F', 'square');
          createParticle('#A2D2FF', 'circle');
        }, i * 50);
      }

      const animate = () => {
        const now = performance.now();
        const progress = (now - start) / duration;
        if (progress >= 1) {
          particles.forEach(p => p.remove());
          setConfetti(false);
          return;
        }
        particles.forEach(p => {
          const opacity = 1 - progress;
          p.style.opacity = String(opacity);
          const y = parseFloat(p.style.top) || 0;
          p.style.top = String(y + (20 * (1 - progress)) + 'px');
        });
        requestAnimationFrame(animate);
      };
      requestAnimationFrame(animate);
    }
    return () => {};
  }, [confetti]);

  const handleClick = () => {
    setShowModal(false);
    onComplete();
  };

  if (!entered) return null;

  if (!showModal) return null;

  const rarityColors: Record<'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legendary', string> = {
    bronze: '#FF7900',
    silver: '#7B2FBE',
    gold: '#FFD31F',
    platinum: '#A2D2FF',
    diamond: '#81D4FA',
    legendary: '#FF6B00',
  };

  const rarityBg: Record<'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legendary', string> = {
    bronze: '#FFF0DF',
    silver: '#F0E0FF',
    gold: '#FFF0DF',
    platinum: '#E0F7FA',
    diamond: '#CFEFFF',
    legendary: '#FFE5D2',
  };

  return (
    <div className="badge-unlock-modal" onClick={handleClick} role="dialog" aria-modal="true">
      <div className="badge-unlock-overlay" onClick={e => e.stopPropagation()} />
      <div className="badge-unlock-wrapper" onClick={e => e.stopPropagation()}>
        {showModal && !entered && (
          <div className="badge-unlock-intro">
            <span className="badge-unlock-text">ACHIEVEMENT UNLOCKED!</span>
          </div>
        )}
        {showModal && entered && (
          <div className="badge-unlock-content">
            <BadgeArtwork
              concept={badge.concept}
              size={100}
              rarity={badge.rarity}
              status="unlocked"
            />
            <h3 className="badge-unlock-name" style={{ color: rarityColors[badge.rarity] }}>
              {badge.name}
            </h3>
            <p className="badge-unlock-desc">{badge.description}</p>
            <span className="badge-unlock-rarity" style={{ background: rarityBg[badge.rarity], color: rarityColors[badge.rarity] }}>
              {badge.rarity.toUpperCase()}
            </span>
            {confetti && <Sparkles size={32} className="unlock-sparkles" />}
          </div>
        )}
      </div>
    </div>
  );
}
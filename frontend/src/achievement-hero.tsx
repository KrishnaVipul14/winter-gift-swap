import { Gift, Star, Trophy } from 'lucide-react';

export function AchievementHero() {
  return (
    <div className="achievement-hero">
      <div className="hero-content">
        <h1>"Your Little Collection"</h1>
        <p>"Every connection, every meetup, every thoughtful gift deserves a little celebration."</p>
      </div>
      <div className="hero-decorations">
        <Trophy size={48} className="hero-trophy" aria-hidden="true" />
        <Star size={32} className="hero-star" aria-hidden="true" />
        <Gift size={32} className="hero-gift" aria-hidden="true" />
        <div className="floating-badges">
          <BadgeArtwork concept="first-connection" size={40} />
          <BadgeArtwork concept="gift-master" size={36} />
          <BadgeArtwork concept="social-butterfly" size={34} />
        </div>
      </div>
    </div>
  );
}
import { Gift, MessageCircle, MapPin, Heart } from 'lucide-react';

interface StatValue {
  label: string;
  value: string | number;
  icon: typeof Gift | typeof MessageCircle | typeof MapPin | typeof Heart;
}

export interface AchievementStatsProps {
  badgesEarned: number;
  totalMatches: number;
  completedMeetups: number;
  giftsExchanged: number;
}

export function AchievementStats({ badgesEarned, totalMatches, completedMeetups, giftsExchanged }: AchievementStatsProps) {
  const stats: StatValue[] = [
    { label: 'Badges Earned', value: badgesEarned, icon: Gift },
    { label: 'Matches Made', value: totalMatches, icon: MessageCircle },
    { label: 'Meetups Completed', value: completedMeetups, icon: MapPin },
    { label: 'Gifts Exchanged', value: giftsExchanged, icon: Heart },
  ];

  return (
    <div className="achievement-stats">
      {stats.map((stat, index) => (
        <div key={stat.label} className="stat-card">
          <div className="stat-icon">
            {stat.icon && (
              <svg
                className="stat-svg"
                width={32}
                height={32}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {stat.icon === Gift && (
                  <>
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                    <path d="M6 12v6a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-6" />
                    <path d="M18 12v6a2 2 0 0 0-2 2h-4a2 2 0 0 0-2-2v-6" />
                    <ellipse cx="6" cy="12" rx="3" ry="2" fill="currentColor" />
                    <ellipse cx="18" cy="12" rx="3" ry="2" fill="currentColor" />
                  </>
                )}
                {stat.icon === MessageCircle && (
                  <>
                    <circle cx="12" cy="12" r="10" />
                    <path d="M8 14s1.69-2 2-2 1 4-1 4" />
                    <line x1="9" y1="9" x2="9.01" y2="9" />
                    <line x1="15" y1="9" x2="15.01" y2="9" />
                    <line x1="10" y1="15" x2="10.01" y2="15" />
                    <line x1="6" y1="2" x2="6.01" y2="2" />
                  </>
                )}
                {stat.icon === MapPin && (
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                )}
                {stat.icon === Heart && (
                  <>
                    <path d="M16 11.37A4 4 0 0 1 12.86 8l3.03-3.03A4 4 0 1 1 14 16.41h1.59a2 2 0 0 0 2-1.41l2-2a2 2 0 0 0-1.41-2.03A4 4 0 0 1 16 11.37z" />
                    <line x1="21" y1="16" x2="11" y2="16" />
                    <path d="M12 20V10M18 7h1m-18 7h1" />
                  </>
                )}
              </svg>
            )}
          </div>
          <div className="stat-value">{stat.value}</div>
          <div className="stat-label">{stat.label}</div>
        </div>
      ))}
    </div>
  );
}
import { useState, useRef, useEffect } from 'react';
import { Gift, MapPin, MessageCircle, Trophy, Heart, Cactus, Map, } from 'lucide-react';

type Category = 'all' | 'matches' | 'meetups' | 'gifts' | 'trust' | 'discovery' | 'wishlist' | 'special';

const CATEGORIES: Category[] = ['all', 'matches', 'meetups', 'gifts', 'trust', 'discovery', 'wishlist', 'special'];

export function BadgeCategoryFilter({ onSelect, active }: { onSelect: (cat: Category) => void; active: Category }) {
  const scrollContainer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (scrollContainer.current) {
        scrollContainer.current.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    };
    const handleTouchMove = (e: TouchEvent) => {
      if (scrollContainer.current) {
        scrollContainer.current.scrollLeft += e.deltaX;
        e.preventDefault();
      }
    };
    window.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    return () => {
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('touchmove', handleTouchMove);
    };
  }, []);

  return (
    <div className="badge-category-filter">
      <div className="filter-scroll-wrapper">
        <div className="filter-scroll-content">
          {CATEGORIES.map((category) => {
            const isActive = category === active;
            const isScrollable = category === 'all' || category === 'special';
            return (
              <button
                key={category}
                className="filter-pill"
                onClick={() => onSelect(category)}
                style={{
                  background: isActive ? '#FF7900' : '#FFF8ED',
                  color: isActive ? '#FFFFFF' : '#21160F',
                  border: isActive ? '2px solid #21160F' : '2px solid #DED3C0',
                }}
                aria-disabled={isScrollable ? 'false' : 'true'}
              >
                {category === 'all' ? 'All Badges' : category.charAt(0).toUpperCase() + category.slice(1)}
                {isScrollable && (
                  <svg
                    width={12}
                    height={12}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    style={{ marginLeft: '.4rem', opacity: '.6' }}
                  >
                    <path d="M9 5l7 7 7-7" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
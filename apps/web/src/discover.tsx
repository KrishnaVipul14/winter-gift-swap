import { BadgeCheck, Gift, Heart, X } from 'lucide-react';
import { useRef } from 'react';
import type { Card } from '@winter/core';
import { rupees } from './wishlist';

export function Discover({ cards, onSwipe, busy }: {
  cards: Card[]; onSwipe: (id: string, direction: 'pass' | 'like') => void; busy: boolean;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const card = cards[0];
  if (!card) return <section className="content-card empty">
    <Gift size={32} /><h2>You’re all caught up</h2>
    <p>New cards appear when more campus members in your budget tier add a wishlist.</p>
  </section>;

  function choose(direction: 'pass' | 'like') {
    if (card && !busy) onSwipe(card.id, direction);
  }

  return <section className="discover" aria-label="Campus cards">
    <article className="swipe-card" key={card.id}
      onPointerDown={event => { start.current = { x: event.clientX, y: event.clientY }; event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerCancel={() => { start.current = null; }}
      onPointerUp={event => {
        if (!start.current) return;
        const x = event.clientX - start.current.x;
        const y = event.clientY - start.current.y;
        start.current = null;
        if (Math.abs(x) >= 65 && Math.abs(x) > Math.abs(y)) choose(x > 0 ? 'like' : 'pass');
      }}>
      <div className="card-top"><span><BadgeCheck size={17} /> Campus verified</span><span>{rupees(card.budget)} per gift</span></div>
      <div className="card-name">
        <span className="initial" aria-hidden="true">{Array.from(card.alias)[0]}</span>
        <h2>{card.alias}</h2>
      </div>
      <div className="card-wishlist">
        <h3>Wishlist</h3>
        <ul>{card.items.map(item => <li key={item.title}>
          <strong>{item.title}</strong>
          <p>{item.description}</p>
        </li>)}</ul>
      </div>
      <div className="tag-list">{card.tags.map(tag => <span key={tag}>{tag}</span>)}</div>
      {card.confirmed > 0 && <p className="confirmed"><BadgeCheck size={16} /> {card.confirmed} confirmed {card.confirmed === 1 ? 'swap' : 'swaps'}</p>}
    </article>
    <div className="swipe-actions">
      <button className="button secondary" disabled={busy} onClick={() => choose('pass')}><X size={19} /> Pass <small>←</small></button>
      <button className="button primary" disabled={busy} onClick={() => choose('like')}><Heart size={19} /> Like <small>→</small></button>
    </div>
    <p className="gesture-hint">{cards.length} {cards.length === 1 ? 'card' : 'cards'} available. Swipe or use the buttons.</p>
  </section>;
}

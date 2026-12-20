import { useEffect, useState } from 'react';
import type { Card, ChatStarterState } from '../../backend/src/contracts';
import { api, configured } from './api';

export function ChatStarters({ matchId, peer, disabled, onSelect }: {
  matchId: string;
  peer: Card;
  disabled: boolean;
  onSelect: (text: string) => void;
}) {
  const [state, setState] = useState<ChatStarterState>();
  const [loading, setLoading] = useState(configured);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!configured) return;
    const request = new AbortController();
    setLoading(true);
    setError(false);
    void api<ChatStarterState>('/matches/' + matchId + '/starters', 'GET', undefined, request.signal)
      .then(result => { if (!request.signal.aborted) setState(result); })
      .catch(() => { if (!request.signal.aborted) setError(true); })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, [matchId, attempt]);
  const suggestions = state?.suggestions ?? [
    peer.wishlist[0] ? 'What drew you to ' + peer.wishlist[0].name + ' on your wishlist?' : 'Which gift are you most excited about?',
    'What do you enjoy doing after classes?',
    'Would you like a relaxed chat while we exchange gifts?',
  ];
  return <section className="form-stack chat-starters" aria-label="Conversation starters">
    <p className="muted">{loading ? 'Finding conversation starters…' : state?.source === 'ai' ? 'AI ideas based on your wishlists and vibes' : 'Ideas for your first message'}</p>
    <div className="quick-chips">
      {suggestions.map(text => <button className="quick-chip" type="button" key={text} disabled={disabled} onClick={() => onSelect(text)}>{text}</button>)}
    </div>
    <p className="muted">Choose an idea to edit before sending.</p>
    {error && <button className="text-button" type="button" onClick={() => setAttempt(value => value + 1)}>Retry personalized ideas</button>}
  </section>;
}

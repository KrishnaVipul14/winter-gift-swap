import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, X } from 'lucide-react';
import type { WishlistRequests } from '../../backend/src/contracts';
import { api } from './api';
import { mergeNotices, parseSeenRequests, requestNotices, type RequestNotice } from './request-notification-state';

export function RequestNotifications({ actor }: { actor: string }) {
  const [notices, setNotices] = useState<RequestNotice[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const key = 'giftfold:request-notifications:v1:' + actor;
    let seen = parseSeenRequests(null);
    let checking = false;
    async function check() {
      if (document.hidden || checking) return;
      checking = true;
      try {
        const requests = await api<WishlistRequests>('/wishlist/requests', 'GET', undefined, controller.signal);
        if (controller.signal.aborted || document.hidden) return;
        try {
          const cached = parseSeenRequests(localStorage.getItem(key));
          seen = { incoming: [...new Set([...seen.incoming, ...cached.incoming])], accepted: [...new Set([...seen.accepted, ...cached.accepted])] };
        } catch { /* Keep in-memory deduplication when browser storage is unavailable. */ }
        const update = requestNotices(requests, seen);
        seen = update.seen;
        if (update.notices.length) {
          try { localStorage.setItem(key, JSON.stringify(seen)); } catch { /* Retry within this session without repeated alerts. */ }
          setNotices(current => mergeNotices(current, update.notices));
        }
      } catch { /* Notification polling is best-effort. The Requests page exposes retries. */ }
      finally { checking = false; }
    }
    void check();
    const timer = setInterval(() => void check(), 15_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      controller.abort(); clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [actor]);

  return <aside className="request-notifications" aria-label="Exchange notifications" aria-live="polite" aria-atomic="false">
    {notices.map(notice => <article className="comic-card request-notice form-stack" key={notice.type}>
      <div className="notice-heading"><Bell size={18} aria-hidden="true" /><h2>{notice.title}</h2>
        <button className="icon-button" type="button" aria-label={'Dismiss ' + (notice.type === 'incoming' ? 'request notification' : 'acceptance notification')}
          onClick={() => setNotices(current => current.filter(item => item.type !== notice.type))}><X size={18} aria-hidden="true" /></button></div>
      <p>{notice.description}</p>
      <Link className="button secondary compact-btn" to={notice.href} onClick={() => setNotices(current => current.filter(item => item.type !== notice.type))}>{notice.action}</Link>
    </article>)}
  </aside>;
}

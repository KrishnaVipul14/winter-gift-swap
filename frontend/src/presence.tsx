import { useEffect, useRef, useState } from 'react';
import { Bot } from 'lucide-react';
import { api, configured } from './api';

export function PresenceHeartbeat() {
  const sessionId = useRef(crypto.randomUUID());
  useEffect(() => {
    const request = new AbortController();
    async function report(active: boolean) {
      try { await api('/account/presence', 'POST', { sessionId: sessionId.current, active }, request.signal); }
      catch { /* Presence is best-effort and expires on the server. */ }
    }
    const visible = () => void report(!document.hidden);
    const leaving = () => void report(false);
    visible();
    const timer = setInterval(() => { if (!document.hidden) void report(true); }, 30000);
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('pagehide', leaving);
    return () => {
      request.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('pagehide', leaving);
    };
  }, []);
  return null;
}

export function UserBadge({ userId, isDemo = false }: { userId: string; isDemo?: boolean }) {
  const [online, setOnline] = useState<boolean | null>(null);
  useEffect(() => {
    if (isDemo || !configured) return;
    const request = new AbortController();
    let fetching = false;
    async function refresh() {
      if (document.hidden || fetching) return;
      fetching = true;
      try {
        const status = await api<{ online: boolean }>('/users/' + userId + '/presence', 'GET', undefined, request.signal);
        if (!request.signal.aborted) setOnline(status.online);
      } catch { if (!request.signal.aborted) setOnline(null); }
      finally { fetching = false; }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      request.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [userId, isDemo]);
  return isDemo
    ? <span className="user-presence ai-badge"><Bot size={15} aria-hidden="true" /> AI demo</span>
    : <span className="user-presence"><span className={'presence-dot' + (online ? ' online' : '')} aria-hidden="true" />
      {online === null ? 'Status unavailable' : online ? 'Online' : 'Offline'}</span>;
}

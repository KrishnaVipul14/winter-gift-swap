import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, NavLink, useLocation } from 'react-router-dom';
import { ArrowLeft, CalendarClock, ChevronDown, Gift } from 'lucide-react';
import type { PastMeetup, WishlistRequest, WishlistRequests } from '../../backend/src/contracts';
import { api, configured } from './api';
import { getLocalMatches } from './local-store';
import { MeetupKeepsakes } from './keepsakes';
import { RepeatMeetup } from './repeat-meetup';
import { UserBadge } from './presence';
import { displayMeetupTime } from './meetup-time';
import { demoName } from './demo-names';

function useActivity<T>(path: string, preview: T) {
  const [data, setData] = useState<T | undefined>(configured ? undefined : preview);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!configured) return;
    const request = new AbortController();
    async function refresh() {
      if (document.visibilityState === 'hidden') return;
      try {
        const result = await api<T>(path, 'GET', undefined, request.signal);
        if (!request.signal.aborted) { setData(result); setError(''); }
      } catch (cause) {
        if (!request.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load this page.');
      }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 30_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { request.abort(); clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [path, attempt]);
  return { data, error, reload: () => setAttempt(value => value + 1) };
}

export function WishlistActivity({ actor }: { actor: string }) {
  const { pathname } = useLocation();
  if (pathname === '/wishlist') return <Navigate replace to="/wishlist/requests" />;
  return <section className="wishlist-activity form-stack">
    <Link className="text-button page-back" to="/deck"><ArrowLeft size={17} aria-hidden="true" /> Back to Discover</Link>
    <header className="activity-heading"><div><h1>Wishlist</h1><p className="muted">Your exchange requests and memories.</p></div>
      <Link className="button secondary compact-btn" to="/profile/wishlist">Edit my wishlist</Link></header>
    <nav className="activity-tabs" aria-label="Wishlist sections">
      <NavLink to="/wishlist/requests"><Gift size={18} aria-hidden="true" /> Requests</NavLink>
      <NavLink to="/wishlist/meetups"><CalendarClock size={18} aria-hidden="true" /> Past meetups</NavLink>
    </nav>
    {pathname === '/wishlist/meetups' ? <PastMeetups actor={actor} /> : <Requests />}
  </section>;
}

function Requests() {
  const preview: WishlistRequests = { incoming: [], outgoing: configured ? [] : getLocalMatches().map(match => ({
    userId: match.peer.userId, peer: match.peer, createdAt: match.createdAt, status: 'ACCEPTED', matchId: match.matchId,
  })) };
  const { data, error, reload } = useActivity('/wishlist/requests', preview);
  const [busy, setBusy] = useState<string>();
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [dm, setDm] = useState<string>();
  async function reply(request: WishlistRequest, decision: 'ACCEPT' | 'REJECT') {
    if (busy) return;
    setBusy(request.userId); setActionError(''); setNotice(''); setDm(undefined);
    try {
      const result = await api<{ matchId?: string }>('/wishlist/requests/' + encodeURIComponent(request.userId), 'POST', { decision });
      setNotice(decision === 'ACCEPT' ? 'Request accepted. Your private DM is ready.' : 'Request rejected.');
      setDm(result.matchId);
      reload();
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Could not update this request.'); }
    finally { setBusy(undefined); }
  }
  return <>
    {notice && <p role="status">{notice} {dm && <Link to={'/chat/' + dm}>Open DM</Link>}</p>}
    {(error || actionError) && <p className="error" role="alert">{actionError || error}</p>}
    <button type="button" className="text-button" onClick={reload}>Refresh requests</button>
    {!data ? !error && <p role="status">Loading requests…</p> : <div className="request-columns">
      <section className="form-stack"><h2>Received requests <span className="muted">({data.incoming.length})</span></h2>
        {!data.incoming.length && <p className="comic-card activity-empty">No requests waiting. When someone requests your wishlist, you can accept or reject it here.</p>}
        {data.incoming.map(request => <RequestCard key={request.userId} request={request}>
          <button className="button primary compact-btn" disabled={Boolean(busy)} onClick={() => void reply(request, 'ACCEPT')}>{busy === request.userId ? 'Updating…' : 'Accept'}</button>
          <button className="button secondary compact-btn" disabled={Boolean(busy)} onClick={() => void reply(request, 'REJECT')}>Reject</button>
        </RequestCard>)}
      </section>
      <section className="form-stack"><h2>Sent requests <span className="muted">({data.outgoing.length})</span></h2>
        {!data.outgoing.length && <p className="comic-card activity-empty">No sent requests yet. Swipe right on a wishlist in Discover to send one.</p>}
        {data.outgoing.map(request => <RequestCard key={request.userId} request={request}>
          <span className="request-status">{request.status === 'PENDING' ? 'Waiting for a reply' : request.status === 'DECLINED' ? 'Not accepted' : 'Accepted'}</span>
          {request.matchId && <Link className="button secondary compact-btn" to={'/chat/' + request.matchId}>Open DM</Link>}
        </RequestCard>)}
      </section>
    </div>}
  </>;
}

function RequestCard({ request, children }: { request: WishlistRequest; children: ReactNode }) {
  return <article className="comic-card request-card form-stack">
    <details className="request-expand">
      <summary>
        <span className="request-summary-copy"><strong>{request.peer.isDemo ? demoName(request.userId) + '’s wishlist' : request.peer.wishlist[0]?.name ?? 'Campus wishlist'}</strong>
          <span className="muted">{request.peer.wishlist.length} gifts</span>
          <UserBadge userId={request.userId} isDemo={request.peer.isDemo} />
        </span>
        <span className="request-expand-label"><span className="when-closed">Expand</span><span className="when-open">Collapse</span><ChevronDown size={17} aria-hidden="true" /></span>
      </summary>
      <div className="request-details form-stack">
        <ul className="request-gifts">{request.peer.wishlist.map((gift, index) => <li key={index}>{gift.name}</li>)}</ul>
        <p className="muted">{request.peer.vibeTags.join(' · ')}</p>
      </div>
    </details>
    <div className="actions request-card-actions">{children}</div>
  </article>;
}

function PastMeetups({ actor }: { actor: string }) {
  const { data, error, reload } = useActivity<PastMeetup[]>('/meetups/history', []);
  return <>
    <p className="muted">Starting another meetup keeps earlier plans and photos here. Photos are visible only to that meetup’s participants.</p>
    {error && <p className="error" role="alert">{error}</p>}
    <button type="button" className="text-button" onClick={reload}>Refresh meetups</button>
    {!data ? !error && <p role="status">Loading past meetups…</p> : !data.length
      ? <p className="comic-card activity-empty">No past meetups yet. Your completed meetups will appear here.</p>
      : <div className="meetup-history-grid">{data.map(item => <PastMeetupCard key={item.lock.lockId} item={item} actor={actor} />)}</div>}
  </>;
}

function PastMeetupCard({ item, actor }: { item: PastMeetup; actor: string }) {
  const { lock } = item;
  const [showPhotos, setShowPhotos] = useState(false);
  const verified = lock.qrVerified || lock.outcome === 'VERIFIED_SWAP';
  return <article className="comic-card form-stack history-card">
    <h2>{lock.spotName}</h2><p>{displayMeetupTime(lock.meetupTime)}</p><p className="muted">{lock.spotAddress}</p>
    <p>{verified ? 'Verified exchange' : lock.outcome === 'BOTH_PRESENT_NO_QR' ? 'Both checked in' : 'Meetup ended without an exchange'}</p>
    <div className="actions"><Link className="button secondary compact-btn" to={'/lock/' + lock.lockId} state={{ fromHistory: true }}>View meetup</Link>
      {item.canMeetAgain && <RepeatMeetup lockId={lock.lockId} />}</div>
    <details onToggle={event => setShowPhotos(event.currentTarget.open)}>
      <summary>Private meetup photos</summary>
      {showPhotos && <MeetupKeepsakes lockId={lock.lockId} actor={actor} allowUpload={verified} />}
    </details>
  </article>;
}

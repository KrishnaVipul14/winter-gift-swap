import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { fetchAuthSession, signOut } from 'aws-amplify/auth';
import { Gift, Heart, X } from 'lucide-react';
import { categories, tiers, type Card, type ChatMessage, type LockView, type Match, type Profile, type Spot, type ThreadMessage, type Wishlist } from '../../backend/src/contracts';
import venueConfig from '../../backend/src/spots.json';
import { api, ApiError, configured } from './api';
import { AuthForm } from './auth';
import { LockedMeetup } from './meetup';
import { SafetyActions } from './safety';
import './style.css';

const budgetLabels = { UNDER_300: 'Under ₹300', '300_700': '₹300–₹700', '700_PLUS': 'Above ₹700' };
const newGift = (): Wishlist[number] => ({ name: '', category: 'OTHER' });
const readError = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Try again.';
type MatchCard = Match & { peer: Card };

function Onboarding({ profile, onSave }: { profile: Profile | null; onSave: (profile: Profile) => void }) {
  const [wishlist, setWishlist] = useState<Wishlist>(profile?.wishlist ?? [newGift(), newGift(), newGift()]);
  const [age, setAge] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [saved, setSaved] = useState<Profile | null>(null);
  const [budget, setBudget] = useState<Profile['budgetTier']>('300_700');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (saved) {
        onSave(budget === saved.budgetTier ? saved : await api<Profile>('/profile/budget', 'PATCH', { budgetTier: budget }));
      } else {
        const result = await api<Profile>('/profile', 'PUT', { age: Number(age), wishlist });
        setSaved(result);
        setBudget(result.budgetTier);
      }
    } catch (cause) { setError(readError(cause)); }
    finally { setBusy(false); }
  }

  return <form className="content-card form-stack frost-form" onSubmit={save}>
    <h1>{saved ? 'Your gift budget' : 'Create your wishlist'}</h1>
    {saved ? <>
      {saved.aiFallback && <p>Gift suggestions are unavailable right now. Choose the budget that fits you.</p>}
      {saved.vibeTags.length > 0 && <p>Vibes · {saved.vibeTags.join(', ')}</p>}
      {saved.surpriseIdeas.length > 0 && <section><h2>Surprise ideas</h2><ul>{saved.surpriseIdeas.map((idea, index) => <li key={index}>{idea}</li>)}</ul></section>}
      <label>Budget per gift<select value={budget} onChange={event => setBudget(event.target.value as Profile['budgetTier'])}>
        {tiers.map(tier => <option key={tier} value={tier}>{budgetLabels[tier]}</option>)}
      </select></label>
    </> : <>
      <p>Campus members see your gifts and vibe tags in the deck. Your age stays private.</p>
      <label>Age<input required type="number" min={18} max={100} value={age} onChange={event => setAge(event.target.value)} /></label>
      <label className="adult-check"><input required type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /> I confirm I am 18 or older</label>
      {wishlist.map((gift, index) => <fieldset key={index} className="form-stack">
        <legend>Gift {index + 1}</legend>
        <label>Gift name<input required value={gift.name} maxLength={60}
          onChange={event => setWishlist(items => items.map((item, position) => position === index ? { ...item, name: event.target.value } : item))} /></label>
        <label>Category<select value={gift.category}
          onChange={event => setWishlist(items => items.map((item, position) => position === index ? { ...item, category: event.target.value as Wishlist[number]['category'] } : item))}>
          {categories.map(category => <option key={category} value={category}>{category.toLowerCase()}</option>)}
        </select></label>
      </fieldset>)}
      <button type="button" className="button secondary" onClick={() => setWishlist(items => items.length === 3 ? [...items, newGift()] : items.slice(0, 3))}>
        {wishlist.length === 3 ? 'Add a fourth gift' : 'Remove fourth gift'}
      </button>
    </>}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="button primary" disabled={busy}>{busy ? 'Saving…' : saved ? 'Confirm budget' : 'Save wishlist'}</button>
  </form>;
}

function Deck() {
  const [cards, setCards] = useState<Card[]>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const origin = useRef<{ x: number; y: number }>();
  const navigate = useNavigate();
  useEffect(() => {
    const request = new AbortController();
    void api<Card[]>('/deck', 'GET', undefined, request.signal).then(setCards).catch(cause => {
      if (!request.signal.aborted) setError(readError(cause));
    });
    return () => request.abort();
  }, []);
  const card = cards?.[0];

  async function swipe(direction: 'LEFT' | 'RIGHT') {
    if (!card || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await api<{ matched: boolean; matchId?: string }>('/swipes', 'POST', { targetId: card.userId, direction });
      if (result.matched && result.matchId) navigate('/chat/' + result.matchId);
      else {
        setCards(current => current?.slice(1));
        setNotice(direction === 'RIGHT' ? 'Like sent.' : 'Wishlist passed.');
      }
    } catch (cause) { setError(readError(cause)); }
    finally { setBusy(false); }
  }

  return <section className="frost-form">
    <h1>BIT Patna wishlists</h1>
    {card ? <>
      <article className="swipe-card" key={card.userId} onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        origin.current = { x: event.clientX, y: event.clientY };
      }} onPointerCancel={() => { origin.current = undefined; }} onPointerUp={event => {
        if (!origin.current) return;
        const x = event.clientX - origin.current.x;
        const y = event.clientY - origin.current.y;
        origin.current = undefined;
        if (Math.abs(x) >= 60 && Math.abs(x) > Math.abs(y)) void swipe(x > 0 ? 'RIGHT' : 'LEFT');
      }}>
        <div className="card-top"><span>Campus verified</span><span>{card.repScore} reputation</span></div>
        {card.verifiedSwapper && <p className="confirmed">Verified Swapper</p>}
        <div className="card-wishlist"><h2>Wishlist</h2><ul>
          {card.wishlist.map((gift, index) => <li key={index}>{gift.name}</li>)}
        </ul></div>
        <div className="tag-list">{card.vibeTags.map((tag, index) => <span key={index}>{tag}</span>)}</div>
      </article>
      <div className="swipe-actions">
        <button className="button secondary" disabled={busy} onClick={() => void swipe('LEFT')}><X size={18} /> Pass</button>
        <button className="button primary" disabled={busy} onClick={() => void swipe('RIGHT')}><Heart size={18} /> Like</button>
      </div>
    </> : <p>{cards ? 'You’ve seen the available wishlists in your budget tier.' : error ? '' : 'Loading wishlists…'}</p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="error">{error}</p>}
  </section>;
}

function Matches() {
  const [matches, setMatches] = useState<MatchCard[]>();
  const [error, setError] = useState('');
  useEffect(() => {
    const request = new AbortController();
    void api<MatchCard[]>('/matches', 'GET', undefined, request.signal).then(setMatches).catch(cause => {
      if (!request.signal.aborted) setError(readError(cause));
    });
    return () => request.abort();
  }, []);
  return <section className="content-card frost-form">
    <h1>Matches</h1>
    {matches?.map(match => <section key={match.matchId} className="frost-proposal">
      <p><Link to={'/chat/' + match.matchId}>Open chat · {match.peer.wishlist.map(item => item.name).join(', ')}</Link></p>
      <p>{match.status === 'CHATTING' ? 'Matched' : match.status === 'LOCKED' ? 'Meetup locked'
        : match.status === 'COMPLETED' ? 'Completed' : 'Meetup missed'}</p>
      {match.activeLockId && <p><Link to={'/lock/' + match.activeLockId}>View meetup</Link></p>}
      <SafetyActions peer={match.peer.userId} matchId={match.matchId}
        onBlock={() => setMatches(current => current?.filter(entry => entry.matchId !== match.matchId))} />
    </section>)}
    {!matches?.length && !error && <p>{matches ? 'A mutual like opens a private chat.' : 'Loading matches…'}</p>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}

function Chat({ actor }: { actor: string }) {
  const { matchId } = useParams();
  const [match, setMatch] = useState<MatchCard>();
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const spots: Spot[] = venueConfig;
  const [spotIndex, setSpotIndex] = useState(0);
  const [meetupTime, setMeetupTime] = useState('');
  const [demoMode, setDemoMode] = useState(false);
  const navigate = useNavigate();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const request = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let cursor: string | undefined;
    async function poll() {
      try {
        if (!document.hidden) {
          const path = `/matches/${matchId}/messages${cursor ? '?after=' + encodeURIComponent(cursor) : ''}`;
          const [page, matches] = await Promise.all([
            api<ThreadMessage[]>(path, 'GET', undefined, request.signal),
            api<MatchCard[]>('/matches', 'GET', undefined, request.signal),
          ]);
          if (request.signal.aborted) return;
          setMatch(matches.find(item => item.matchId === matchId));
          if (page.length) {
            cursor = page.at(-1)?.id;
            setMessages(current => [...new Map([...current, ...page].map(item => [item.id, item])).values()]);
          }
        }
      } catch (cause) {
        if (!request.signal.aborted) setError(readError(cause));
      } finally {
        if (!request.signal.aborted) timer = setTimeout(poll, 3000);
      }
    }
    void poll();
    return () => { request.abort(); clearTimeout(timer); };
  }, [matchId]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const message = await api<ChatMessage>(`/matches/${matchId}/messages`, 'POST', { type: 'TEXT', body: draft });
      setMessages(current => current.some(item => item.id === message.id) ? current : [...current, message]);
      setDraft('');
    } catch (cause) { setError(readError(cause)); }
    finally { setBusy(false); }
  }

  async function propose(event: FormEvent) {
    event.preventDefault();
    const spot = spots?.[spotIndex];
    if (!spot || !meetupTime || busy) return;
    setBusy(true);
    setError('');
    try {
      const message = await api<ThreadMessage>(`/matches/${matchId}/messages`, 'POST', {
        type: 'SWAP_PROPOSAL', proposal: { ...spot, meetupTime: new Date(meetupTime).toISOString() },
      });
      setMessages(current => current.some(item => item.id === message.id) ? current : [...current, message]);
      setMeetupTime('');
    } catch (cause) { setError(readError(cause)); }
    finally { setBusy(false); }
  }

  async function accept(proposalId: string) {
    setBusy(true);
    setError('');
    try {
      const lock = await api<LockView>(`/matches/${matchId}/lock`, 'POST', { proposalId, ...(demoMode && { demoMode: true }) });
      navigate('/lock/' + lock.lockId);
    } catch (cause) { setError(readError(cause)); }
    finally { setBusy(false); }
  }

  const latestProposal = messages.filter(message => 'proposalPayload' in message)
    .sort((a, b) => b.id.localeCompare(a.id))[0];

  return <section className="content-card frost-form">
    <Link to="/matches">All matches</Link>
    <h1>Private chat</h1>
    {match && <SafetyActions peer={match.peer.userId} matchId={match.matchId} onBlock={() => navigate('/matches')} />}
    {match?.status === 'CHATTING' && import.meta.env.VITE_DEMO_MODE_ENABLED === 'true' && <label className="adult-check">
      <input type="checkbox" checked={demoMode} onChange={event => setDemoMode(event.target.checked)} /> Demo mode for the next lock
    </label>}
    {match && <><p className="notice">{match.icebreaker}</p>
      <details><summary>Partner’s wishlist</summary><ul>{match.peer.wishlist.map((item, index) => <li key={index}>{item.name}</li>)}</ul></details></>}
    <div className="chat-log" role="log" aria-label="Messages">
      {[...messages].sort((a, b) => a.id.localeCompare(b.id)).map(message => <div className={message.senderId === actor ? 'bubble own' : 'bubble'} key={message.id}>
        <strong>{message.senderId === actor ? 'You' : 'Swap partner'}</strong>
        {'proposalPayload' in message ? <>
          <p>{message.proposalPayload.spotName} · {new Date(message.proposalPayload.meetupTime).toLocaleString()}</p>
          {message.id === latestProposal?.id
            ? match?.status !== 'CHATTING' ? <p>Meetup locked</p>
              : message.senderId !== actor && <button className="button secondary" disabled={busy}
                onClick={() => void accept(message.proposalPayload.proposalId)}>Accept &amp; lock</button>
            : <p>Superseded proposal</p>}
        </> : <p>{message.body}</p>}
      </div>)}
    </div>
    <form className="composer" onSubmit={send}>
      <input aria-label="Message" maxLength={1000} value={draft} onChange={event => setDraft(event.target.value)} />
      <button className="button primary" disabled={!draft.trim() || busy}>Send</button>
    </form>
    {match?.activeLockId
      ? <p><Link to={'/lock/' + match.activeLockId}>View locked meetup</Link></p>
      : match?.status === 'CHATTING' && <form className="form-stack frost-proposal" onSubmit={propose}>
        <h2>{latestProposal ? 'Counter-propose a meetup' : 'Propose a meetup'}</h2>
        <p>Meet safely. Pick a well-lit public spot like a cafe, bookstore, mall, or campus canteen. Your personal GPS is never stored.</p>
        {spots?.length ? <>
          <label>Public venue<select value={spotIndex} onChange={event => setSpotIndex(Number(event.target.value))}>
            {spots.map((spot, index) => <option key={index} value={index}>{spot.spotName} · {spot.spotAddress}</option>)}
          </select></label>
          <label>Meetup time<input type="datetime-local" required value={meetupTime} onChange={event => setMeetupTime(event.target.value)} /></label>
          <button className="button secondary" disabled={busy}>Send proposal</button>
        </> : spots && <p className="muted">Your campus does not have any configured public venues yet.</p>}
      </form>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}

function App() {
  const [actor, setActor] = useState<string>();
  const [profile, setProfile] = useState<Profile | null>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(configured);
  const navigate = useNavigate();

  async function load() {
    try {
      setError('');
      const session = await fetchAuthSession();
      const subject = session.tokens?.idToken?.payload.sub;
      if (!subject) return;
      setActor(subject);
      try { setProfile(await api<Profile>('/profile')); }
      catch (cause) {
        if (cause instanceof ApiError && cause.status === 404) setProfile(null);
        else throw cause;
      }
    } catch (cause) { setError(readError(cause)); }
    finally { setLoading(false); }
  }

  useEffect(() => { if (configured) void load(); }, []);
  return <>
    <header className="topbar"><div className="topbar-inner">
      <div className="brand"><span><Gift size={18} /></span> FrostSwap</div>
      {actor && <button className="text-button logout" onClick={async () => {
        try { await signOut(); setActor(undefined); setProfile(undefined); navigate('/login'); }
        catch (cause) { setError(readError(cause)); }
      }}>Sign out</button>}
    </div></header>
    <main className="frost-page">
      {error && <p className="error" role="alert">{error}</p>}
      {!configured ? <section className="content-card frost-form"><h1>BIT Patna winter gift exchange</h1><p>Connect the FrostSwap API and Cognito user pool to enable sign-in.</p></section>
        : loading ? <p role="status">Checking your session…</p>
        : !actor ? <AuthForm onReady={async () => { await load(); navigate('/deck'); }} />
        : profile !== undefined && <>
          {profile && <nav className="actions frost-nav" aria-label="FrostSwap"><Link to="/deck">Deck</Link><Link to="/matches">Matches</Link><Link to="/onboarding">Wishlist</Link></nav>}
          <Routes>
            <Route path="/onboarding" element={<Onboarding profile={profile} onSave={value => { setProfile(value); navigate('/deck'); }} />} />
            <Route path="/deck" element={profile ? <Deck /> : <Navigate replace to="/onboarding" />} />
            <Route path="/matches" element={profile ? <Matches /> : <Navigate replace to="/onboarding" />} />
            <Route path="/chat/:matchId" element={profile ? <Chat actor={actor} /> : <Navigate replace to="/onboarding" />} />
            <Route path="/lock/:lockId" element={profile ? <LockedMeetup actor={actor} /> : <Navigate replace to="/onboarding" />} />
            <Route path="*" element={<Navigate replace to={profile ? '/deck' : '/onboarding'} />} />
          </Routes>
        </>}
    </main>
    <footer className="frost-page"><p className="muted">18+ campus exchange. Meet in public. Device location is checked only when you tap I’m Here and is never stored.</p></footer>
  </>;
}

createRoot(document.getElementById('root')!).render(<BrowserRouter><App /></BrowserRouter>);

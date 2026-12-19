import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { fetchAuthSession, signOut } from 'aws-amplify/auth';
import { ArrowLeft, ArrowRight, BookOpen, CalendarClock, ChevronRight, Compass, Gift, ListChecks, LockKeyhole, MapPin, MessageCircle, Send } from 'lucide-react';
import { categories, tiers, type Card, type ChatMessage, type Match, type MeetupState, type Profile, type ThreadMessage, type Wishlist } from '../../backend/src/contracts';
import { api, ApiError, configured } from './api';
import { AuthForm } from './auth';
import { LockedMeetup } from './meetup';
import { SafetyActions } from './safety';
import { SwipeCard, type Direction } from './deck';
import { GiftfoldGuide } from './guide';
import { PrivateSelfie } from './selfie';
import { displayMeetupTime } from './meetup-time';
import { SharedMeetup } from './shared-meetup';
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
    <p className="step-label">Step {saved ? 2 : 1} of 2</p>
    <h1>{saved ? 'Your gift budget' : 'Create your wishlist'}</h1>
    {saved ? <>
      {saved.aiFallback && <p>Gift suggestions are unavailable right now. Choose the budget that fits you.</p>}
      {saved.vibeTags.length > 0 && <p>Vibes · {saved.vibeTags.join(', ')}</p>}
      {saved.surpriseIdeas.length > 0 && <section><h2>Surprise ideas</h2><ul>{saved.surpriseIdeas.map((idea, index) => <li key={index}>{idea}</li>)}</ul></section>}
      <fieldset className="budget-options">
        <legend>Budget per gift</legend>
        {tiers.map(tier => <label key={tier}><input type="radio" name="budget" checked={budget === tier}
          onChange={() => setBudget(tier)} /> {budgetLabels[tier]}</label>)}
      </fieldset>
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
    {profile && <Link className="text-button" to="/selfie">Manage private selfie</Link>}
  </form>;
}

const sampleCards: Card[] = [
  { userId: 'sample-1', repScore: 110, verifiedSwapper: true, vibeTags: ['bookish', 'cozy', 'crafty'], wishlist: [
    { name: 'A paperback mystery', category: 'BOOKS' }, { name: 'Spiced hot chocolate', category: 'SNACKS' },
    { name: 'A pocket sketchbook', category: 'STATIONERY' },
  ] },
  { userId: 'sample-2', repScore: 100, verifiedSwapper: false, vibeTags: ['playful', 'retro'], wishlist: [
    { name: 'A small card game', category: 'GAMES' }, { name: 'Patterned winter socks', category: 'WINTERWEAR' },
    { name: 'A desk plant pot', category: 'DECOR' },
  ] },
  { userId: 'sample-3', repScore: 100, verifiedSwapper: false, vibeTags: ['creative', 'slow mornings'], wishlist: [
    { name: 'A set of brush pens', category: 'STATIONERY' }, { name: 'Loose-leaf masala chai', category: 'SNACKS' },
    { name: 'A poetry collection', category: 'BOOKS' },
  ] },
];

function Landing() {
  return <section className="landing">
    <div className="landing-copy">
      <span className="campus-mark"><MapPin size={16} aria-hidden="true" /> BIT Patna campus exchange</span>
      <h1>Find your next gift swap.</h1>
      <p>A platonic, photo-free campus exchange. Share a wishlist, find someone in your budget, and meet on campus to swap gifts.</p>
    </div>
    <div className="landing-art" aria-hidden="true">
      <div className="gift-box"><span className="gift-seal"><Gift size={24} /></span></div>
    </div>
    <div className="actions landing-actions">
      <Link className="button primary" to={configured ? '/signup' : '/preview'}>
        {configured ? 'Create an account' : 'Try the sample exchange'} <ArrowRight size={17} aria-hidden="true" />
      </Link>
      <Link className="button secondary" to={configured ? '/login' : '/preview/deck'}>
        {configured ? 'Sign in' : 'Browse sample wishlists'}
      </Link>
    </div>
  </section>;
}

function Deck({ budget, preview = false }: { budget: string; preview?: boolean }) {
  const [cards, setCards] = useState<Card[] | undefined>(preview ? sampleCards : undefined);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [attempt, setAttempt] = useState(0);
  const focusAfterChoice = useRef<string>();
  const feed = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (preview) return;
    const request = new AbortController();
    void api<Card[]>('/deck', 'GET', undefined, request.signal).then(setCards).catch(cause => {
      if (!request.signal.aborted) setError(readError(cause));
    });
    return () => request.abort();
  }, [preview, attempt]);
  useEffect(() => {
    if (!focusAfterChoice.current) return;
    const next = Array.from(feed.current?.querySelectorAll<HTMLElement>('[data-wishlist]') ?? [])
      .find(item => item.dataset.wishlist === focusAfterChoice.current);
    (next?.querySelector<HTMLElement>('article') ?? feed.current)?.focus();
    focusAfterChoice.current = undefined;
  }, [cards]);

  async function choose(card: Card, direction: Direction, keyboard: boolean) {
    if (!preview) {
      const result = await api<{ matched: boolean; matchId?: string }>('/swipes', 'POST', { targetId: card.userId, direction });
      if (result.matched && result.matchId) { navigate('/chat/' + result.matchId); return; }
    }
    if (keyboard) {
      const position = cards?.findIndex(item => item.userId === card.userId) ?? -1;
      focusAfterChoice.current = cards?.[position + 1]?.userId ?? cards?.[position - 1]?.userId ?? 'end';
    }
    setCards(current => current?.filter(item => item.userId !== card.userId));
    setNotice(direction === 'RIGHT' ? (preview ? 'Sample exchange requested.' : 'Exchange request sent.') : 'Wishlist passed.');
  }

  return <section className="deck-view">
    <header className="feed-header">
      <div><h1>Discover</h1><p>{preview ? 'Sample wishlists' : 'Wishlists from BIT Patna'}</p></div>
      <span className="budget-chip">{budget}</span>
    </header>
    <div className="deck-interactions feed" ref={feed} tabIndex={-1}>
      {cards?.map(card => <div key={card.userId} data-wishlist={card.userId}>
        <SwipeCard card={card} budget={budget} onChoose={(direction, keyboard) => choose(card, direction, keyboard)} />
      </div>)}
      {cards?.length === 0 && <div className="content-card deck-empty">
        <Gift size={28} aria-hidden="true" /><h2>You’re caught up</h2><p>You’ve seen the available wishlists.</p>
        {preview && <button className="button primary" onClick={() => { setCards(sampleCards); setNotice(''); }}>Restart preview</button>}
      </div>}
      {!cards && !error && <p className="content-card" role="status">Loading wishlists…</p>}
      {error && <div className="content-card"><p role="alert" className="error">{error}</p><button className="button secondary" onClick={() => { setError(''); setAttempt(value => value + 1); }}>Retry wishlists</button></div>}
    </div>
    <p className="feed-status sr-only" role="status">{notice}</p>
  </section>;
}

function Matches() {
  const [matches, setMatches] = useState<MatchCard[]>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    void api<MatchCard[]>('/matches', 'GET', undefined, request.signal).then(setMatches).catch(cause => {
      if (!request.signal.aborted) setError(readError(cause));
    });
    return () => request.abort();
  }, [attempt]);
  return <section className="frost-form form-stack matches-view">
    <h1>Matches</h1>
    {matches?.map(match => <article key={match.matchId} className="match-row">
      <Link className="match-link" to={'/chat/' + match.matchId}>
        <span className="exchange-avatar"><Gift size={20} aria-hidden="true" /></span>
        <div>
          <h2>{match.peer.wishlist[0]?.name ?? 'Swap partner'}</h2>
          <p className="muted">{match.status === 'CHATTING' ? 'Matched' : match.status === 'LOCKED' ? 'Meetup confirmed'
            : match.status === 'COMPLETED' ? 'Exchange complete' : 'Meetup missed'}</p>
        </div>
        <span className="sr-only">Open chat</span><ChevronRight size={18} aria-hidden="true" />
      </Link>
      {match.activeLockId && <Link className="match-meetup text-button" to={'/lock/' + match.activeLockId}>View meetup</Link>}
      <details className="match-options"><summary>Match options</summary>
        <SafetyActions peer={match.peer.userId} matchId={match.matchId}
          onBlock={() => setMatches(current => current?.filter(entry => entry.matchId !== match.matchId))} />
      </details>
    </article>)}
    {!matches && !error && <p className="content-card" role="status">Loading matches…</p>}
    {matches?.length === 0 && <div className="content-card deck-empty"><Gift size={26} aria-hidden="true" />
      <h2>No matches yet</h2><p>A mutual exchange request opens a private chat.</p>
      <Link className="button primary" to="/deck">Discover wishlists</Link>
    </div>}
    {error && <div className="content-card"><p className="error" role="alert">{error}</p>
      <button className="button secondary" onClick={() => { setError(''); setAttempt(value => value + 1); }}>Retry matches</button>
    </div>}
  </section>;
}

function Chat({ actor }: { actor: string }) {
  const { matchId } = useParams();
  return <ChatThread key={matchId} actor={actor} matchId={matchId!} />;
}

function ChatThread({ actor, matchId }: { actor: string; matchId: string }) {
  const [match, setMatch] = useState<MatchCard>();
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [messageStatus, setMessageStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [detailsError, setDetailsError] = useState('');
  const [planning, setPlanning] = useState(false);
  const [meetup, setMeetup] = useState<MeetupState>();
  function applyMeetup(next: MeetupState) {
    setMeetup(current => {
      if (!current || next.lockId || next.draft.revision > current.draft.revision) return next;
      if (current.lockId || next.draft.revision < current.draft.revision) return current;
      return { draft: { ...next.draft,
        userAConfirmed: current.draft.userAConfirmed || next.draft.userAConfirmed,
        userBConfirmed: current.draft.userBConfirmed || next.draft.userBConfirmed,
      } };
    });
  }
  const navigate = useNavigate();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const chatLog = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const request = new AbortController();
    let messageTimer: ReturnType<typeof setTimeout>;
    let detailsTimer: ReturnType<typeof setTimeout>;
    let cursor: string | undefined;
    async function pollMessages() {
      try {
        if (!document.hidden) {
          const path = `/matches/${matchId}/messages${cursor ? '?after=' + encodeURIComponent(cursor) : ''}`;
          const page = await api<ThreadMessage[]>(path, 'GET', undefined, request.signal);
          if (request.signal.aborted) return;
          setMessageStatus('ready');
          if (!page.length) return;
          cursor = page.at(-1)?.id;
          setMessages(current => [...new Map([...current, ...page].map(item => [item.id, item])).values()]);
        }
      } catch (cause) {
        if (!request.signal.aborted) setMessageStatus('error');
      } finally {
        if (!request.signal.aborted) messageTimer = setTimeout(pollMessages, 2000);
      }
    }
    async function pollDetails() {
      try {
        if (!document.hidden) {
          const [matches, meetupState] = await Promise.allSettled([
            api<MatchCard[]>('/matches', 'GET', undefined, request.signal),
            api<MeetupState>(`/matches/${matchId}/meetup`, 'GET', undefined, request.signal),
          ]);
          if (request.signal.aborted) return;
          if (meetupState.status === 'fulfilled') applyMeetup(meetupState.value);
          if (matches.status === 'fulfilled') setMatch(matches.value.find(item => item.matchId === matchId));
          if (meetupState.status === 'rejected') setDetailsError(readError(meetupState.reason));
          else if (matches.status === 'rejected') setDetailsError(readError(matches.reason));
          else setDetailsError('');
        }
      } catch (cause) {
        if (!request.signal.aborted) setDetailsError(readError(cause));
      } finally {
        if (!request.signal.aborted) detailsTimer = setTimeout(pollDetails, 5000);
      }
    }
    void pollMessages();
    void pollDetails();
    return () => {
      request.abort();
      clearTimeout(messageTimer);
      clearTimeout(detailsTimer);
    };
  }, [matchId]);

  useEffect(() => {
    const log = chatLog.current;
    if (log && (busy || log.scrollHeight - log.clientHeight - log.scrollTop < 160)) log.scrollTop = log.scrollHeight;
  }, [busy, messages.length]);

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
    finally {
      setBusy(false);
      composer.current?.focus();
    }
  }

  const lockId = meetup?.lockId ?? match?.activeLockId;
  return <section className="frost-form form-stack thread-view">
    <header className="thread-header">
      <Link className="icon-button" to="/matches" aria-label="Back to matches"><ArrowLeft size={21} aria-hidden="true" /></Link>
      <span className="exchange-avatar"><Gift size={21} aria-hidden="true" /></span>
      <div><h1>Swap partner</h1><p className="privacy-label"><LockKeyhole size={13} aria-hidden="true" /> Private chat</p></div>
    </header>
    {detailsError && <p className="error" role="status">{detailsError} Retrying meetup details…</p>}
    {match && meetup && <div className="meetup-banner">
      <CalendarClock size={24} aria-hidden="true" />
      <div><strong>{lockId ? 'Meetup confirmed' : meetup.draft.meetupTime ? 'Meetup proposal' : 'Plan your exchange'}</strong>
        {meetup.draft.meetupTime && <p>{displayMeetupTime(meetup.draft.meetupTime)}</p>}</div>
      {lockId ? <Link className="button secondary" to={'/lock/' + lockId}>View meetup</Link>
        : <button className="button secondary" aria-expanded={planning} onClick={() => setPlanning(value => !value)}>{planning ? 'Back to chat' : meetup.draft.meetupTime ? 'Review proposal' : 'Plan meetup'}</button>}
    </div>}
    {match && meetup && planning && !lockId && <SharedMeetup actor={actor} match={match} state={meetup} apply={applyMeetup} onLater={() => setPlanning(false)} />}

    {match && <details className="match-options"><summary>Chat options</summary>
      <SafetyActions peer={match.peer.userId} matchId={match.matchId} onBlock={() => navigate('/matches')} />
    </details>}
    {match && <><p className="notice">{match.icebreaker}</p>
      <details><summary>Partner’s wishlist</summary><ul>{match.peer.wishlist.map((item, index) => <li key={index}>{item.name}</li>)}</ul></details></>}
    <div className="chat-log" ref={chatLog} role="log" aria-label="Messages">
      {messageStatus === 'loading' && <p className="muted" role="status">Loading messages…</p>}
      {messageStatus === 'error' && <p className="error" role="status">Messages couldn’t refresh. Retrying…</p>}
      {messageStatus === 'ready' && !messages.length && !busy && <p className="muted">Say hello and talk about your gift exchange.</p>}
      {[...messages].sort((a, b) => a.id.localeCompare(b.id)).map(message => <div className={message.senderId === actor ? 'bubble own' : 'bubble'} key={message.id}>
        <strong>{message.senderId === actor ? 'You' : 'Swap partner'}</strong>
        {'proposalPayload' in message ? <>
          <p>{message.proposalPayload.spotName} · {displayMeetupTime(message.proposalPayload.meetupTime)}</p>
        </> : <p>{message.body}</p>}
      </div>)}
      {busy && <div className="bubble own"><strong>You</strong><p>{draft}</p><small>Sending…</small></div>}
    </div>
    <form className="composer" onSubmit={send}>
      <input ref={composer} aria-label="Message" placeholder="Write a message" maxLength={1000} readOnly={busy} value={draft} onChange={event => setDraft(event.target.value)} />
      <button className="button primary" disabled={!draft.trim() || busy} aria-label={error ? 'Retry send' : 'Send message'}><Send size={18} aria-hidden="true" /></button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}

function App() {
  const [actor, setActor] = useState<string>();
  const [profile, setProfile] = useState<Profile | null>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(configured);
  const navigate = useNavigate();
  const { pathname, state: routeState } = useLocation();
  const inThread = /^\/chat\//.test(pathname);
  const selfieReturn = typeof routeState?.from === 'string' && /^\/lock\/[^/]+$/.test(routeState.from) ? routeState.from : undefined;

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
      <Link className="brand" to={actor ? '/deck' : '/'}><span><Gift size={18} aria-hidden="true" /></span> Giftfold</Link>
      {actor && <button className="text-button logout" onClick={async () => {
        try { await signOut(); setActor(undefined); setProfile(undefined); navigate('/login'); }
        catch (cause) { setError(readError(cause)); }
      }}>Sign out</button>}
    </div></header>
    <main className={profile ? 'frost-page signed-in-page' + (inThread ? ' thread-page' : '') : 'frost-page'}>
      {error && <p className="error" role="alert">{error}</p>}
      {!configured ? <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/preview" element={<GiftfoldGuide onComplete={() => navigate('/preview/deck')} finishLabel="Try sample wishlists" />} />
          <Route path="/preview/deck" element={<><Link className="text-button" to="/preview">How it works</Link><Deck budget="₹300–₹700" preview /></>} />
          <Route path="*" element={<Navigate replace to="/" />} />
        </Routes>
        : loading ? <p role="status">Checking your session…</p>
        : !actor ? pathname === '/' ? <Landing /> : <AuthForm key={pathname} initialStage={pathname === '/signup' ? 'signup' : 'signin'}
          onReady={async () => { await load(); navigate('/deck'); }} />
        : profile !== undefined && <>
          {profile && <nav className="frost-nav" aria-label="Giftfold">
            <NavLink to="/deck"><Compass size={21} /> Discover</NavLink>
            <NavLink to="/matches" className={/^\/(chat|lock)\//.test(pathname) ? 'active-section' : undefined}><MessageCircle size={21} /> Matches</NavLink>
            <NavLink to="/onboarding"><ListChecks size={21} /> Wishlist</NavLink>
            <NavLink to="/guide"><BookOpen size={21} /> Guide</NavLink>
          </nav>}
          <Routes>
            <Route path="/guide" element={<GiftfoldGuide onComplete={() => navigate(profile ? '/deck' : '/onboarding')}
              finishLabel={profile ? 'Back to wishlists' : 'Create my wishlist'} />} />
            <Route path="/onboarding" element={<Onboarding profile={profile} onSave={value => { setProfile(value); navigate('/deck'); }} />} />
            <Route path="/selfie" element={profile ? <PrivateSelfie returnToMeetup={Boolean(selfieReturn)} onContinue={() => navigate(selfieReturn ?? '/deck')} /> : <Navigate replace to="/guide" />} />
            <Route path="/deck" element={profile ? <Deck budget={budgetLabels[profile.budgetTier]} /> : <Navigate replace to="/guide" />} />
            <Route path="/matches" element={profile ? <Matches /> : <Navigate replace to="/onboarding" />} />
            <Route path="/chat/:matchId" element={profile ? <Chat actor={actor} /> : <Navigate replace to="/onboarding" />} />
            <Route path="/lock/:lockId" element={profile ? <LockedMeetup actor={actor} /> : <Navigate replace to="/onboarding" />} />
            <Route path="*" element={<Navigate replace to={profile ? '/deck' : '/guide'} />} />
          </Routes>
        </>}
    </main>
    <footer className="frost-page"><p className="muted">18+ campus exchange. Meet in public. Device location is checked only when you tap I’m Here and is never stored.</p></footer>
  </>;
}

createRoot(document.getElementById('root')!).render(<BrowserRouter><App /></BrowserRouter>);

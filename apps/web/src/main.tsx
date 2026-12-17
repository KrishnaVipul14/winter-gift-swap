import { StrictMode, useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { fetchAuthSession, signOut } from 'aws-amplify/auth';
import { ArrowRight, BadgeCheck, Compass, Gift, HeartHandshake, ListChecks, LogOut, Snowflake } from 'lucide-react';
import { campusEmail, type Output, type Swap } from '@winter/core';
import { awsApi, campus, cloud, demoApi, demoUsers, type Api } from './api';
import { AuthForm } from './auth';
import { Discover } from './discover';
import { Thread } from './thread';
import { WishlistForm, rupees } from './wishlist';
import './style.css';

type Tab = 'discover' | 'wishlist' | 'swaps';
const sections = [
  { value: 'discover', label: 'Discover', icon: Compass },
  { value: 'wishlist', label: 'Wishlist', icon: ListChecks },
  { value: 'swaps', label: 'Swaps', icon: HeartHandshake },
] satisfies { value: Tab; label: string; icon: typeof Gift }[];

const titles = {
  discover: { heading: 'Something to give.', description: 'Browse wishlists from people on your campus who share your gift budget.' },
  wishlist: { heading: 'Make a wish.', description: 'Your campus discovery card shows these gifts and descriptions.' },
  swaps: { heading: 'Your gift swaps.', description: 'Plan your exchange, commit to a gift and check in after you meet.' },
};

function Brand() {
  return <div className="brand"><span><Gift size={19} /></span> Between Bells</div>;
}

function Landing({ onReady, onDemo }: { onReady: () => Promise<void>; onDemo: () => void }) {
  return <main className="landing">
    <div className="landing-copy">
      <div className="campus-mark"><Snowflake size={17} /> The campus gift exchange</div>
      <h1>Good gifts.<br />Great campus.</h1>
      <p>A blind, platonic gift swap for campus. Trade wishes, make a mutual match, and meet to exchange a little winter cheer.</p>
      {!cloud && <button className="button primary" onClick={onDemo}>Open the local demo <ArrowRight size={18} /></button>}
    </div>
    {cloud ? <AuthForm onReady={onReady} /> : <div className="landing-art" aria-hidden="true">
      <Snowflake className="art-flake" size={38} />
      <div className="present"><div className="present-bow" /><div className="present-lid" /><div className="present-box" /></div>
      <Snowflake className="art-flake-small" size={26} />
    </div>}
  </main>;
}

function Workspace({ actor, api }: { actor: string; api: Api }) {
  const [tab, setTab] = useState<Tab>('discover');
  const [activeSwap, setActiveSwap] = useState<Swap | null>(null);
  const [dashboard, setDashboard] = useState<Output<'dashboard'>>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const result = await api('dashboard', undefined);
    setDashboard(result);
    return result;
  }, [api]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const result = await api('dashboard', undefined);
        if (active) setDashboard(result);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load your dashboard.');
      } finally {
        if (active) timer = setTimeout(poll, 7000);
      }
    }
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [api, tab]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await work(); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Try again.'); }
    finally { setBusy(false); }
  }

  const selected = dashboard && !dashboard.profile ? 'wishlist' : tab;
  const title = titles[selected];
  const dueCount = dashboard?.swaps.filter(swap => swap.checkInDue).length ?? 0;
  return <main className="workspace">
    <aside className="sidebar">
      <div className="campus-info"><Snowflake size={18} /><div><strong>Campus exchange</strong><small>{campus}</small></div></div>
      <nav aria-label="Gift swap">
        {sections.map(({ value, label, icon: Icon }) => <button key={value} className={selected === value ? 'nav-link active' : 'nav-link'}
          aria-current={selected === value ? 'page' : undefined} disabled={Boolean(dashboard && !dashboard.profile && value !== 'wishlist')}
          onClick={() => { setTab(value); setActiveSwap(null); setNotice(''); }}>
          <Icon size={20} /> {label}
          {value === 'swaps' && Boolean(dashboard?.swaps.length) && <span>{dashboard?.swaps.length}</span>}
        </button>)}
      </nav>
      {dashboard?.profile && <div className="my-stats"><BadgeCheck size={19} /><div><strong>{dashboard.profile.alias}</strong>
        <small>{dashboard.confirmed} confirmed {dashboard.confirmed === 1 ? 'swap' : 'swaps'}</small></div></div>}
    </aside>
    <div className="page">
      <header className="page-title"><h1>{title.heading}</h1><p>{title.description}</p></header>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p role="status" className="notice">{notice}</p>}
      {!dashboard && !error && <p role="status">Loading campus exchange…</p>}
      {dashboard && selected === 'wishlist' && <WishlistForm initial={dashboard.profile} busy={busy}
        onSave={wishlist => void run(async () => {
          await api('saveWishlist', wishlist);
          setTab('discover');
          setNotice('Wishlist saved.');
        })} />}
      {dashboard?.profile && selected === 'discover' && <div className="discover-grid">
        <Discover cards={dashboard.cards} busy={busy} onSwipe={(peer, direction) => void run(async () => {
          const match = await api('swipe', { peer, direction });
          if (match) {
            setActiveSwap(match);
            setTab('swaps');
            setNotice(`You and ${match.peer.alias} matched.`);
          } else setNotice(direction === 'like' ? 'Like sent. Mutual likes open a private chat.' : 'Card passed.');
        })} />
        <aside className="how-card">
          <div className="how-icon"><Gift size={25} /></div>
          <h2>How it works</h2>
          <ol>
            <li><strong>Find a match</strong><span>Like a campus card. A mutual like opens your chat.</span></li>
            <li><strong>Pick and lock a gift</strong><span>Use the wishlist, agree in chat or keep it a surprise.</span></li>
            <li><strong>Meet and check in</strong><span>Confirm the exchange privately after you meet.</span></li>
          </ol>
        </aside>
      </div>}
      {dashboard?.profile && selected === 'swaps' && (activeSwap
        ? <Thread key={activeSwap.id} initial={activeSwap} actor={actor} api={api} onBack={() => {
          setActiveSwap(null);
          void run(async () => {});
        }} />
        : <section className="content-card swap-list">
          <h2>Matches</h2>
          {dueCount > 0 && <p className="notice" role="status">
            {dueCount === 1 ? 'One swap is ready for a private check-in.' : `${dueCount} swaps are ready for private check-ins.`}
          </p>}
          {dashboard.swaps.length ? dashboard.swaps.map(swap => <button className="swap-row" key={swap.id} onClick={() => setActiveSwap(swap)}>
            <div className="swap-avatar">{Array.from(swap.peer.alias)[0]}</div>
            <span><strong>{swap.peer.alias}</strong><small>{rupees(swap.budget)} per gift</small></span>
            <span className="swap-status">{swap.result === 'confirmed' ? 'Confirmed' : swap.result === 'disputed' ? 'Unresolved' : swap.checkInDue ? 'Check in' : swap.committedAt ? 'Committed' : 'Matched'}</span>
            <ArrowRight size={18} />
          </button>) : <p className="muted">A mutual like opens a private swap here.</p>}
        </section>)}
    </div>
  </main>;
}

function App() {
  const [actor, setActor] = useState('');
  const [checking, setChecking] = useState(cloud);
  const [accountError, setAccountError] = useState('');
  const api = useMemo(() => cloud ? awsApi : actor ? demoApi(actor) : null, [actor]);

  const loadAccount = useCallback(async () => {
    const { tokens } = await fetchAuthSession();
    const claims = tokens?.idToken?.payload;
    if (!claims) return;
    if (typeof claims.sub !== 'string' || claims.email_verified !== true || !campusEmail(claims.email, campus)) {
      await signOut();
      throw new Error('Sign in with a verified campus email.');
    }
    setActor(claims.sub);
  }, []);

  useEffect(() => {
    if (cloud) void loadAccount().catch(cause => setAccountError(cause instanceof Error ? cause.message : 'Could not restore your session.'))
      .finally(() => setChecking(false));
  }, [loadAccount]);

  async function logout() {
    try { if (cloud) await signOut(); setActor(''); }
    catch { setAccountError('Could not sign out. Try again.'); }
  }

  return <>
    <a className="skip-link" href="#main-view">Skip to content</a>
    <header className="topbar"><div className="topbar-inner">
      <Brand />
      <div className="top-actions">
        {!cloud && <span className="demo-label">Local demo</span>}
        {!cloud && actor && <label className="demo-picker"><span className="sr-only">Demo participant</span>
          <select value={actor} onChange={event => setActor(event.target.value)}>
            {demoUsers.map(user => <option value={user.id} key={user.id}>{user.alias}</option>)}
          </select></label>}
        {actor && <button className="text-button logout" onClick={() => void logout()}><LogOut size={16} /> {cloud ? 'Sign out' : 'Exit demo'}</button>}
      </div>
    </div></header>
    <div id="main-view" tabIndex={-1}>
      {accountError && <p className="error account-error" role="alert">{accountError}</p>}
      {checking ? <main className="loading" role="status">Checking campus account…</main>
        : actor && api ? <Workspace key={actor} actor={actor} api={api} />
          : <Landing onReady={loadAccount} onDemo={() => setActor(demoUsers[0].id)} />}
    </div>
  </>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

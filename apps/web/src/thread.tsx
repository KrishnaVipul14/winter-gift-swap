import { ArrowLeft, Check, Gift, LockKeyhole, Send, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { Api } from './api';
import type { GiftMode, Message, Profile, Report, Swap } from '@winter/core';
import { rupees } from './wishlist';

function PinnedWishlist({ profile, label }: { profile: Profile; label: string }) {
  return <details className="pinned-list">
    <summary>{label}</summary>
    <ul>{profile.items.map(item => <li key={item.title}><strong>{item.title}</strong><p>{item.description}</p></li>)}</ul>
  </details>;
}

const modes: { value: GiftMode; label: string }[] = [
  { value: 'wishlist', label: 'From their wishlist' },
  { value: 'discussed', label: 'Agreed in chat' },
  { value: 'surprise', label: 'Surprise' },
];

export function Thread({ initial, actor, api, onBack }: { initial: Swap; actor: string; api: Api; onBack: () => void }) {
  const [swap, setSwap] = useState(initial);
  const [recent, setRecent] = useState<Message[]>([]);
  const [older, setOlder] = useState<Message[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [loadedHistory, setLoadedHistory] = useState(false);
  const [draft, setDraft] = useState('');
  const [mode, setMode] = useState<GiftMode>('wishlist');
  const [item, setItem] = useState(0);
  const [report, setReport] = useState<Report | ''>('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const result = await api('thread', { pair: initial.id });
        if (active) {
          setSwap(current => ({
            ...result.swap,
            myLock: result.swap.myLock ?? current.myLock,
            peerLocked: result.swap.peerLocked || current.peerLocked,
            committedAt: result.swap.committedAt ?? current.committedAt,
            myReport: result.swap.myReport ?? current.myReport,
            result: result.swap.result ?? current.result,
          }));
          setRecent(current => [...new Map([...current, ...result.messages].map(message => [message.id, message])).values()]
            .sort((a, b) => a.id.localeCompare(b.id)));
          if (!loadedHistory) setCursor(result.next);
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Chat could not refresh.');
      } finally {
        if (active) timer = setTimeout(refresh, 3000);
      }
    }
    void refresh();
    return () => { active = false; clearTimeout(timer); };
  }, [api, initial.id, loadedHistory]);

  async function action(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await work(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Try again.'); }
    finally { setBusy(false); }
  }

  function send(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    void action(async () => {
      const message = await api('sendMessage', { pair: swap.id, text: draft });
      setRecent(current => current.some(entry => entry.id === message.id) ? current : [...current, message].sort((a, b) => a.id.localeCompare(b.id)));
      setDraft('');
    });
  }

  const messages = [...new Map([...older, ...recent].map(message => [message.id, message])).values()]
    .sort((a, b) => a.id.localeCompare(b.id));
  return <section className="thread">
    <button className="text-button" onClick={onBack}><ArrowLeft size={17} /> All swaps</button>
    <div className="thread-grid">
      <section className="content-card conversation">
        <div className="thread-heading">
          <div><h2>{swap.peer.alias}</h2><p className="muted"><LockKeyhole size={15} /> Private two-person chat</p></div>
          <span className="pill">{rupees(swap.budget)} per gift</span>
        </div>
        <div className="chat-log" role="log" aria-label="Chat messages">
          {cursor && <button className="text-button" disabled={busy} onClick={() => void action(async () => {
            const page = await api('thread', { pair: swap.id, cursor });
            setLoadedHistory(true);
            setOlder(current => [...page.messages, ...current]);
            setCursor(page.next);
          })}>Load earlier messages</button>}
          {!messages.length && <p className="muted">Say hello and agree where and when to exchange gifts.</p>}
          {messages.map(message => <div className={message.from === actor ? 'bubble own' : 'bubble'} key={message.id}>
            <strong>{message.from === actor ? 'You' : swap.peer.alias}</strong>
            <p>{message.text}</p>
            <time dateTime={message.at}>{new Date(message.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
          </div>)}
        </div>
        <form className="composer" onSubmit={send}>
          <label className="sr-only" htmlFor="draft">Message</label>
          <input id="draft" maxLength={1000} placeholder="Write a message…" value={draft} onChange={event => setDraft(event.target.value)} />
          <button className="button primary" disabled={busy || !draft.trim()} aria-label="Send message"><Send size={18} /></button>
        </form>
      </section>
      <aside className="content-card swap-details">
        <h3><Gift size={19} /> Pinned wishlists</h3>
        <PinnedWishlist profile={swap.own} label="Your wishlist" />
        <PinnedWishlist profile={swap.peer} label={`${swap.peer.alias}’s wishlist`} />
        <div className="commitment">
          <h3><LockKeyhole size={18} /> Gift commitment</h3>
          {swap.committedAt ? <p className="success"><Check size={17} /> You both locked your gifts.</p>
            : <p className="muted">{swap.peerLocked ? 'Your partner has locked.' : 'A commitment is recorded when both people lock.'}</p>}
          {swap.myLock ? <p>Your choice: {swap.myLock.mode === 'wishlist'
            ? swap.peer.items[swap.myLock.itemIndex ?? 0]?.title : modes.find(entry => entry.value === swap.myLock?.mode)?.label}</p>
            : <div className="form-stack">
              <label>How will you choose?<select value={mode} onChange={event => setMode(event.target.value as GiftMode)}>
                {modes.map(entry => <option value={entry.value} key={entry.value}>{entry.label}</option>)}
              </select></label>
              {mode === 'wishlist' && <label>Gift<select value={item} onChange={event => setItem(Number(event.target.value))}>
                {swap.peer.items.map((wish, index) => <option value={index} key={wish.title}>{wish.title}</option>)}
              </select></label>}
              <button className="button primary" disabled={busy} onClick={() => void action(async () => {
                setSwap(await api('lock', { pair: swap.id, choice: { mode, ...(mode === 'wishlist' ? { itemIndex: item } : {}) } }));
              })}><LockKeyhole size={16} /> Lock gift choice</button>
            </div>}
        </div>
        {swap.committedAt && <div className="commitment">
          <h3><ShieldCheck size={19} /> Private check-in</h3>
          {swap.checkInDue && !swap.myReport && !swap.result && <p className="notice">If you’ve already met or the plan fell through, you can check in now.</p>}
          {swap.result === 'confirmed' ? <p className="success">Swap confirmed. Both reliability counts increased.</p>
            : swap.result === 'disputed' ? <p>This swap is disputed and remains unresolved.</p>
              : swap.myReport ? <p>Your check-in is recorded. Waiting for your partner.</p>
                : <div className="form-stack">
                  <label>How did the meetup go?<select value={report} onChange={event => setReport(event.target.value as Report | '')}>
                    <option value="">Choose after the meetup</option>
                    <option value="met">We exchanged gifts</option>
                    <option value="no-show">My partner didn’t show up</option>
                    <option value="issue">There was another problem</option>
                  </select></label>
                  <button className="button secondary" disabled={busy || !report} onClick={() => {
                    if (report) void action(async () => { setSwap(await api('checkIn', { pair: swap.id, report })); });
                  }}>Record check-in</button>
                </div>}
        </div>}
      </aside>
    </div>
    {error && <p role="alert" className="error">{error}</p>}
  </section>;
}

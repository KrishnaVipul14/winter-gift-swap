import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Gift,
  LockKeyhole,
  MessageCircle,
  Search,
  Send,
  Sparkles,
} from 'lucide-react';
import type { ChatMessage, MeetupState, Spot, ThreadMessage } from '../../backend/src/contracts';
import venueConfig from '../../backend/src/spots.json';
import { api, configured } from './api';
import {
  appendLocalPartnerReply,
  blockLocalMatch,
  getLocalMatches,
  getLocalMeetup,
  getLocalMessages,
  proposeLocalMeetup,
  sendLocalMessage,
  type MatchCard,
} from './local-store';
import { displayMeetupTime, earliestMeetupTime, verifiedMeetupTime } from './meetup-time';
import { SafetyActions } from './safety';
import { SharedMeetup } from './shared-meetup';

const readError = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong. Try again.');

const statusMeta: Record<MatchCard['status'], { label: string; tone: string }> = {
  CHATTING: { label: 'DM Unlocked', tone: 'unlocked' },
  LOCKED: { label: 'Meetup Locked', tone: 'locked' },
  COMPLETED: { label: 'Completed', tone: 'completed' },
  GHOSTED: { label: 'Meetup Missed', tone: 'missed' },
  BLOCKED: { label: 'Blocked', tone: 'missed' },
};

const QUICK_ICEBREAKERS = [
  'Hey! Loved your wishlist 🎁',
  'When are you free on campus?',
  'BIT Canteen or Nescafé?',
];

function formatMessageTime(iso: string): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return '';
  return new Date(time).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

export function MatchCelebrationModal({
  matchId,
  partnerTitle,
  vibeTags,
  onClose,
}: {
  matchId: string;
  partnerTitle: string;
  vibeTags: string[];
  onClose: () => void;
}) {
  const navigate = useNavigate();
  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="match-modal-title">
      <div className="comic-modal">
        <div className="modal-badge">🎉 MUTUAL LIKE</div>
        <h2 id="match-modal-title">IT’S A MATCH!</h2>
        <p className="muted">
          You and <strong>{partnerTitle}</strong> liked each other’s wishlists. Your private DM is now unlocked!
        </p>
        {vibeTags.length > 0 && (
          <div className="tag-list" style={{ justifyContent: 'center' }}>
            {vibeTags.map(tag => (
              <span key={tag}>#{tag}</span>
            ))}
          </div>
        )}
        <div className="modal-actions">
          <button
            className="button primary"
            onClick={() => {
              onClose();
              navigate('/chat/' + matchId);
            }}
          >
            <MessageCircle size={18} /> Open DM Chat
          </button>
          <button className="button secondary" onClick={onClose}>
            Keep Swiping
          </button>
        </div>
      </div>
    </div>
  );
}

export function Matches() {
  const [matches, setMatches] = useState<MatchCard[]>();
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!configured) {
      setMatches(getLocalMatches());
      return;
    }
    const request = new AbortController();
    void api<MatchCard[]>('/matches', 'GET', undefined, request.signal)
      .then(setMatches)
      .catch(cause => {
        if (!request.signal.aborted) setError(readError(cause));
      });
    return () => request.abort();
  }, [attempt]);

  const filtered = useMemo(() => {
    if (!matches) return undefined;
    const q = query.trim().toLowerCase();
    if (!q) return matches;
    return matches.filter(
      m =>
        m.peer.wishlist.some(w => w.name.toLowerCase().includes(q)) ||
        m.peer.vibeTags.some(t => t.toLowerCase().includes(q)) ||
        m.icebreaker.toLowerCase().includes(q),
    );
  }, [matches, query]);

  return (
    <section className="frost-form form-stack matches-view">
      <div className="matches-head">
        <div>
          <h1>Matches & DMs</h1>
          <p className="muted">Mutual likes unlock private campus DMs and meetup planning.</p>
        </div>
        {matches && matches.length > 0 && <span className="budget-chip">{matches.length} unlocked</span>}
      </div>

      {matches && matches.length > 0 && (
        <div className="search-box">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search matches"
            placeholder="Search by gift or vibe tag…"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </div>
      )}

      {filtered?.map((match, idx) => {
        const meta = statusMeta[match.status] ?? statusMeta.CHATTING;
        return (
          <article key={match.matchId} className="match-row comic-card">
            <Link className="match-link" to={'/chat/' + match.matchId}>
              <span className="exchange-avatar">
                <Gift size={20} aria-hidden="true" />
              </span>
              <div className="match-info">
                <div className="match-title-row">
                  <h2>
                    Match #{idx + 1} · {match.peer.wishlist[0]?.name ?? 'Swap partner'}
                  </h2>
                  <span className={`status-pill tone-${meta.tone}`}>{meta.label}</span>
                </div>
                <p className="muted match-sub">{match.icebreaker}</p>
                {match.peer.vibeTags.length > 0 && (
                  <div className="tag-list" style={{ marginTop: '0.35rem' }}>
                    {match.peer.vibeTags.slice(0, 3).map(tag => (
                      <span key={tag}>#{tag}</span>
                    ))}
                  </div>
                )}
              </div>
              <span className="open-dm-pill">
                DM <ChevronRight size={16} aria-hidden="true" />
              </span>
            </Link>

            <div className="match-footer">
              {match.activeLockId && (
                <Link className="match-meetup text-button" to={'/lock/' + match.activeLockId}>
                  View locked meetup
                </Link>
              )}
              <details className="match-options">
                <summary>Match options</summary>
                {configured ? (
                  <SafetyActions
                    peer={match.peer.userId}
                    matchId={match.matchId}
                    onBlock={() => setMatches(current => current?.filter(entry => entry.matchId !== match.matchId))}
                  />
                ) : (
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => {
                      blockLocalMatch(match.matchId);
                      setMatches(getLocalMatches());
                    }}
                  >
                    Remove local match
                  </button>
                )}
              </details>
            </div>
          </article>
        );
      })}

      {!matches && !error && (
        <p className="content-card" role="status">
          Loading matches…
        </p>
      )}
      {matches?.length === 0 && (
        <div className="content-card deck-empty">
          <Gift size={28} aria-hidden="true" />
          <h2>No DMs unlocked yet</h2>
          <p className="muted">Swipe right on wishlists in Discover — a mutual like unlocks private DM chat!</p>
          <Link className="button primary" to="/deck">
            Discover wishlists
          </Link>
        </div>
      )}
      {filtered?.length === 0 && matches && matches.length > 0 && (
        <p className="content-card muted">No matches match “{query}”.</p>
      )}
      {error && (
        <div className="content-card">
          <p className="error" role="alert">
            {error}
          </p>
          <button
            className="button secondary"
            onClick={() => {
              setError('');
              setAttempt(value => value + 1);
            }}
          >
            Retry matches
          </button>
        </div>
      )}
    </section>
  );
}

export function Chat({ actor }: { actor: string }) {
  const { matchId } = useParams();
  return <ChatThread key={matchId} actor={actor} matchId={matchId!} />;
}

function LocalMeetupBox({
  matchId,
  onProposed,
}: {
  matchId: string;
  onProposed: (next: MeetupState) => void;
}) {
  const spots: Spot[] = venueConfig;
  const [spotIndex, setSpotIndex] = useState(0);
  const [meetupTime, setMeetupTime] = useState(earliestMeetupTime());
  const valid = verifiedMeetupTime(meetupTime);

  return (
    <form
      className="frost-proposal form-stack"
      onSubmit={e => {
        e.preventDefault();
        if (!valid) return;
        const spot = spots[spotIndex] ?? spots[0];
        const next = proposeLocalMeetup(matchId, spot, valid);
        onProposed(next);
      }}
    >
      <h3>Propose a campus meetup</h3>
      <label>
        Public campus spot
        <select value={spotIndex} onChange={e => setSpotIndex(Number(e.target.value))}>
          {spots.map((s, idx) => (
            <option key={s.spotName} value={idx}>
              {s.spotName}
            </option>
          ))}
        </select>
      </label>
      <label>
        Date & time
        <input type="datetime-local" required value={meetupTime} min={earliestMeetupTime()} onChange={e => setMeetupTime(e.target.value)} />
      </label>
      <button className="button primary" disabled={!valid}>
        Send meetup proposal
      </button>
    </form>
  );
}

function ChatThread({ actor, matchId }: { actor: string; matchId: string }) {
  const [match, setMatch] = useState<MatchCard>();
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [messageStatus, setMessageStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [detailsError, setDetailsError] = useState('');
  const [planning, setPlanning] = useState(false);
  const [showWishlist, setShowWishlist] = useState(false);
  const [meetup, setMeetup] = useState<MeetupState>();
  const [partnerTyping, setPartnerTyping] = useState(false);
  const navigate = useNavigate();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [warningCount, setWarningCount] = useState(0);
  const [isBanned, setIsBanned] = useState(false);
  const chatLog = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLInputElement>(null);

  function applyMeetup(next: MeetupState) {
    setMeetup(current => {
      if (!current || next.lockId || next.draft.revision > current.draft.revision) return next;
      if (current.lockId || next.draft.revision < current.draft.revision) return current;
      return {
        draft: {
          ...next.draft,
          userAConfirmed: current.draft.userAConfirmed || next.draft.userAConfirmed,
          userBConfirmed: current.draft.userBConfirmed || next.draft.userBConfirmed,
        },
      };
    });
  }

  useEffect(() => {
    if (!configured) {
      const localMatch = getLocalMatches().find(m => m.matchId === matchId);
      setMatch(localMatch);
      setMessages(getLocalMessages(matchId));
      setMeetup(getLocalMeetup(matchId));
      setMessageStatus('ready');
      return;
    }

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
      } catch {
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
    async function checkWarnings() {
      if (!configured) return;
      try {
        const path = `/matches/warnings?matchId=${matchId}&userId=${actor}`;
        const result = await api<{ warningCount: number }>(path, 'GET', undefined);
        if (result?.warningCount >= 5) {
          setIsBanned(true);
        } else {
          setWarningCount(result?.warningCount ?? 0);
        }
      } catch {
        // Ignore errors for warning check
      }
    }
    void checkWarnings();
  }, [matchId, actor, configured]);

  useEffect(() => {
    const log = chatLog.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [busy, messages.length, partnerTyping, warningCount, isBanned]);

  async function sendText(text: string) {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    setError('');
    try {
      if (!configured) {
        const message = sendLocalMessage(matchId, clean);
        setMessages(current => [...current, message]);
        setDraft('');
        setPartnerTyping(true);
        setTimeout(() => {
          const reply = appendLocalPartnerReply(matchId, clean);
          if (reply) setMessages(current => [...current, reply]);
          setPartnerTyping(false);
        }, 850);
      } else {
        const message = await api<ChatMessage>(`/matches/${matchId}/messages`, 'POST', { type: 'TEXT', body: clean });
        setMessages(current => (current.some(item => item.id === message.id) ? current : [...current, message]));
        setDraft('');
      }
    } catch (cause) {
      setError(readError(cause));
    } finally {
      setBusy(false);
      composer.current?.focus();
    }
  }

  function send(event: FormEvent) {
    event.preventDefault();
    void sendText(draft);
  }

  const lockId = meetup?.lockId ?? match?.activeLockId;
  const sortedMessages = [...messages].sort((a, b) => a.id.localeCompare(b.id));

  return (
    <section className="comic-card thread-shell">
      <header className="thread-header">
        <Link className="icon-button" to="/matches" aria-label="Back to matches">
          <ArrowLeft size={20} aria-hidden="true" />
        </Link>
        <span className="exchange-avatar">
          <Gift size={20} aria-hidden="true" />
        </span>
        <div className="thread-title">
          <div className="thread-name-row">
            <h1>{match?.peer.wishlist[0]?.name ?? 'Swap partner'}</h1>
            <span className="live-pill">
              <span className="live-dot" /> DM Unlocked
            </span>
          </div>
          <p className="privacy-label">
            <LockKeyhole size={12} aria-hidden="true" /> Photo-free campus DM
            {match?.peer.verifiedSwapper && (
              <span className="verified-inline">
                <BadgeCheck size={13} /> Verified
              </span>
            )}
          </p>
        </div>
        {match && (
          <button
            type="button"
            className="button secondary compact-btn"
            onClick={() => setShowWishlist(v => !v)}
            aria-expanded={showWishlist}
          >
            Wishlist {showWishlist ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
        )}
      </header>

      {showWishlist && match && (
        <div className="wishlist-drawer">
          <strong>Partner’s wishlist</strong>
          <ul>
            {match.peer.wishlist.map((item, idx) => (
              <li key={idx}>
                {item.name} <span className="cat-chip">{item.category.toLowerCase()}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {detailsError && (
        <p className="error" role="status">
          {detailsError} Retrying meetup details…
        </p>
      )}

      {match && meetup && (
        <div className="meetup-banner">
          <CalendarClock size={22} aria-hidden="true" />
          <div style={{ flex: 1 }}>
            <strong>{lockId ? 'Meetup confirmed' : meetup.draft.meetupTime ? 'Meetup proposal' : 'Plan your exchange'}</strong>
            {meetup.draft.meetupTime && (
              <p className="muted">
                {meetup.draft.spotName ? `${meetup.draft.spotName} · ` : ''}
                {displayMeetupTime(meetup.draft.meetupTime)}
              </p>
            )}
          </div>
          {lockId ? (
            <Link className="button secondary compact-btn" to={'/lock/' + lockId}>
              View meetup
            </Link>
          ) : (
            <button className="button secondary compact-btn" aria-expanded={planning} onClick={() => setPlanning(value => !value)}>
              {planning ? 'Close' : meetup.draft.meetupTime ? 'Review' : 'Plan meetup'}
            </button>
          )}
        </div>
      )}

      {match && meetup && planning && !lockId && (
        configured ? (
          <SharedMeetup actor={actor} match={match} state={meetup} apply={applyMeetup} onLater={() => setPlanning(false)} />
        ) : (
          <LocalMeetupBox
            matchId={matchId}
            onProposed={next => {
              setMeetup(next);
              setMessages(getLocalMessages(matchId));
              setPlanning(false);
            }}
          />
        )
      )}

      {match && (
        <div className="icebreaker-bar">
          <Sparkles size={15} aria-hidden="true" />
          <span>{match.icebreaker}</span>
        </div>
      )}

      <div className="chat-log" ref={chatLog} role="log" aria-label="Messages">
        {messageStatus === 'loading' && (
          <p className="muted" role="status">
            Loading messages…
          </p>
        )}
        {messageStatus === 'error' && (
          <p className="error" role="status">
            Messages couldn’t refresh. Retrying…
          </p>
        )}
        {messageStatus === 'ready' && !sortedMessages.length && !busy && (
          <p className="muted" style={{ textAlign: 'center', margin: '1rem 0' }}>
            Say hello and talk about your gift exchange!
          </p>
        )}
        {sortedMessages.map(message => {
          const own = message.senderId === actor;
          return (
            <div className={own ? 'bubble own' : 'bubble'} key={message.id}>
              <div className="bubble-head">
                <strong>{own ? 'You' : 'Swap partner'}</strong>
                <span className="bubble-time">{formatMessageTime(message.createdAt)}</span>
              </div>
              {'proposalPayload' in message ? (
                <p>
                  📍 Proposed meetup: {message.proposalPayload.spotName} · {displayMeetupTime(message.proposalPayload.meetupTime)}
                </p>
              ) : (
                <p>{message.body}</p>
              )}
            </div>
          );
        })}
        {partnerTyping && (
          <div className="bubble typing-bubble">
            <strong>Swap partner</strong>
            <p className="muted">Typing…</p>
          </div>
        )}
        {busy && (
          <div className="bubble own">
            <strong>You</strong>
            <p>{draft}</p>
            <small>Sending…</small>
          </div>
        )}
      </div>

      <div className="quick-chips">
        {QUICK_ICEBREAKERS.map(chip => (
          <button key={chip} type="button" className="quick-chip" disabled={busy} onClick={() => void sendText(chip)}>
            {chip}
          </button>
        ))}
      </div>

      <form className="composer" onSubmit={send}>
        <input
          ref={composer}
          aria-label="Message"
          placeholder="Write a message…"
          maxLength={1000}
          readOnly={busy}
          value={draft}
          onChange={event => setDraft(event.target.value)}
        />
        <button className="button primary" disabled={!draft.trim() || busy} aria-label={error ? 'Retry send' : 'Send message'}>
          <Send size={18} aria-hidden="true" />
        </button>
      </form>

      {isBanned && (
        <div className="banner error" style={{ marginBottom: '1rem', background: '#ffeef0', border: '1px solid #d73a4a', padding: '0.75rem', borderRadius: '4px' }}>
          <strong>You have been banned from this match</strong>
          <p>Too many spam warnings. This match has been closed.</p>
          <button className="button secondary" onClick={() => navigate('/matches')} style={{ marginTop: '0.5rem' }}>Back to Matches</button>
        </div>
      )}

      {warningCount > 0 && (
        <div className="banner warning" style={{ marginBottom: '1rem', background: '#fffbeb', border: '1px solid #d4c208', padding: '0.75rem', borderRadius: '4px' }}>
          <strong>Spam warning</strong>
          <p>You've been warned about sending messages too quickly without a reply. Please wait for your partner to respond.</p>
          <p>Warnings: {warningCount}/5</p>
        </div>
      )}

      {match && configured && (
        <details className="match-options" style={{ marginTop: '0.5rem' }}>
          <summary>Safety & match options</summary>
          <SafetyActions peer={match.peer.userId} matchId={match.matchId} onBlock={() => navigate('/matches')} />
        </details>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

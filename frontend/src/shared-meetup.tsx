import { useRef, useState, type FormEvent } from 'react';
import type { Match, MeetupDraft, MeetupState, Spot } from '../../backend/src/contracts';
import presets from '../../backend/src/spots.json';
import { api, ApiError } from './api';
import { MeetupMap } from './meetup-map';
import { displayMeetupTime, earliestMeetupTime, meetupTimeInput, verifiedMeetupTime } from './meetup-time';

type Edit = { spot?: Spot; meetupTime?: string; demoMode?: boolean };

function TimeEditor({ value, busy, save }: { value: string | null; busy: boolean; save: (time: string) => void }) {
  const [time, setTime] = useState(value ? meetupTimeInput(new Date(value)) : '');
  const valid = verifiedMeetupTime(time);
  return <form className="form-stack" onSubmit={event => { event.preventDefault(); if (valid) save(valid); }}>
    <label>Meetup date and time (IST)
      <input type="datetime-local" min={earliestMeetupTime()} required value={time} onChange={event => setTime(event.target.value)} />
    </label>
    <button className="button secondary" disabled={busy || !valid || valid === value}>Save time</button>
  </form>;
}

export function SharedMeetup({ actor, match, state, apply }: {
  actor: string; match: Match; state: MeetupState; apply: (state: MeetupState) => void;
}) {
  const { draft, lockId } = state;
  const path = '/matches/' + match.matchId;
  const locked = Boolean(lockId || match.activeLockId || match.status !== 'CHATTING');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Spot[]>();
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const lastQuery = useRef('');
  const [reviewed, setReviewed] = useState<number>();
  const mine = actor === match.userA ? draft.userAConfirmed : draft.userBConfirmed;
  const theirs = actor === match.userA ? draft.userBConfirmed : draft.userAConfirmed;

  async function change(edit?: Edit) {
    if (inFlight.current || locked) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      apply(await api<MeetupState>(path + (edit ? '/meetup' : '/meetup/confirm'), edit ? 'PATCH' : 'POST',
        { ...edit, revision: draft.revision }));
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setReviewed(undefined);
        try { apply(await api<MeetupState>(path + '/meetup')); } catch { /* Chat polling will retry. */ }
      }
      setError(cause instanceof Error ? cause.message : 'Try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function search(text: string) {
    if (!text || searching) return;
    lastQuery.current = text;
    setSearching(true);
    setResults(undefined);
    setSearchError('');
    try { setResults(await api<Spot[]>(path + '/places?q=' + encodeURIComponent(text))); }
    catch (cause) { setSearchError(cause instanceof Error ? cause.message : 'Place search failed.'); }
    finally { setSearching(false); }
  }

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    void search(query.trim());
  }

  return <section className="form-stack frost-proposal" aria-label="Shared meetup">
    <h2>{locked ? 'Locked meetup' : 'Plan a meetup'}</h2>
    {!locked && <>
      <p>Choose a well-lit public venue. Tap the map or drag the pin to adjust the meeting point.</p>
      <form className="form-stack" onSubmit={submitSearch}>
        <label>Search near BIT Patna
          <input value={query} maxLength={200} onChange={event => setQuery(event.target.value)} placeholder="Place, address, or category" />
        </label>
        <button className="button secondary" disabled={searching || !query.trim()}>{searching ? 'Searching…' : 'Search places'}</button>
      </form>
      {searchError && <div>
        <p role="alert">{searchError}</p>
        <button className="button secondary" onClick={() => void search(lastQuery.current)}>Retry search</button>
      </div>}
      {results && (results.length ? <ul>
        {results.map((spot, index) => <li key={index}>
          <button className="text-button" disabled={busy} onClick={() => void change({ spot })}>{spot.spotName} · {spot.spotAddress}</button>
        </li>)}
      </ul> : <p role="status">No places found.</p>)}
      <label>Venue shortcuts
        <select value="" disabled={busy} onChange={event => void change({ spot: presets[Number(event.target.value)] })}>
          <option value="" disabled>Choose a preset</option>
          {presets.map((spot, index) => <option key={spot.spotName} value={index}>{spot.spotName}</option>)}
        </select>
      </label>
    </>}
    <MeetupMap spot={draft} onPin={locked || busy ? undefined : spot => void change({ spot })} />
    <p><strong>{draft.spotName}</strong> · {draft.spotAddress}</p>
    <p>{draft.meetupTime ? <time dateTime={draft.meetupTime}>{displayMeetupTime(draft.meetupTime)}</time> : 'Choose a meetup time.'}</p>
    {!locked && <>
      <TimeEditor key={draft.meetupTime} value={draft.meetupTime} busy={busy} save={meetupTime => void change({ meetupTime })} />
      {import.meta.env.VITE_DEMO_MODE_ENABLED === 'true' && <label className="adult-check">
        <input type="checkbox" disabled={busy} checked={draft.demoMode} onChange={event => void change({ demoMode: event.target.checked })} />
        Demo mode for this meetup
      </label>}
      <p role="status">{mine ? 'You confirmed.' : 'Your confirmation is pending.'} {theirs ? 'Your partner confirmed.' : 'Your partner’s confirmation is pending.'}</p>
      {!mine && draft.meetupTime && (reviewed === draft.revision ? <>
        <p>Confirm the displayed pin and time for this meetup.</p>
        <button className="button primary" disabled={busy || Date.parse(draft.meetupTime) <= Date.now()} onClick={() => void change()}>Confirm meetup</button>
      </> : <button className="button secondary" disabled={busy || Date.parse(draft.meetupTime) <= Date.now()} onClick={() => setReviewed(draft.revision)}>Review pin and time</button>)}
    </>}
    {error && <p role="alert" className="error">{error}</p>}
  </section>;
}

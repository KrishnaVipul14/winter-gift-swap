import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Profile, ProfileDetails } from '../../backend/src/contracts';
import { api, ApiError, configured } from './api';
import { getLocalSession, updateLocalDetails } from './local-store';

export function ProfilePage({ profile }: { profile: Profile }) {
  return <section className="frost-form form-stack profile-page">
    <h1>Your profile</h1>
    <div className="profile-columns">
      <PersonalDetails />
      <div className="comic-card form-stack profile-panel">
        <h2>Wishlist</h2>
        {profile.vibeTags.length > 0 && <p className="muted">Wishlist vibes · {profile.vibeTags.join(' · ')}</p>}
        <Link className="button secondary" to="/profile/wishlist">Open wishlist</Link>
        <Link className="text-button" to="/selfie">Manage private selfie</Link>
      </div>
    </div>
  </section>;
}

function PersonalDetails() {
  const [displayName, setDisplayName] = useState('');
  const [age, setAge] = useState('');
  const [interests, setInterests] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const request = new AbortController();
    async function load() {
      try {
        const details = configured ? await api<ProfileDetails>('/profile/details', 'GET', undefined, request.signal) : getLocalSession()?.profileDetails;
        if (request.signal.aborted) return;
        setDisplayName(details?.displayName ?? '');
        setAge(details ? String(details.age) : '');
        setInterests(details?.interests ?? '');
        setLoaded(true);
      } catch (cause) {
        if (request.signal.aborted) return;
        if (cause instanceof ApiError && cause.status === 404) setError('Personal details are unavailable on this deployment.');
        else if (cause instanceof TypeError) setError('Personal details are currently unavailable. Try again in a moment.');
        else setError(cause instanceof Error ? cause.message : 'Could not load your profile.');
      }
    }
    void load();
    return () => request.abort();
  }, [attempt]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const input = { displayName: displayName.trim(), age: Number(age), interests: interests.trim() };
      const details = configured ? await api<ProfileDetails>('/profile/details', 'PATCH', input) : updateLocalDetails(input);
      setDisplayName(details.displayName);
      setInterests(details.interests);
      setNotice('Profile details saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your profile.');
    } finally { setBusy(false); }
  }

  return <form className="comic-card form-stack profile-panel" onSubmit={save}>
    <h2>Personal details</h2>
    <p className="muted">These details are visible only to you.</p>
    {loaded ? <>
      <label>Name<input required autoComplete="name" maxLength={60} disabled={busy} value={displayName} onChange={event => setDisplayName(event.target.value)} /></label>
      <label>Age<input required type="number" min={18} max={100} disabled={busy} value={age} onChange={event => setAge(event.target.value)} /></label>
      <label>Interests <textarea maxLength={200} disabled={busy} value={interests} onChange={event => setInterests(event.target.value)} placeholder="Books, board games, campus cafés…" /></label>
      <button className="button primary" disabled={busy || !displayName.trim()}>{busy ? 'Saving…' : 'Save profile details'}</button>
    </> : error
      ? <button type="button" className="button secondary" onClick={() => { setError(''); setAttempt(value => value + 1); }}>Retry profile details</button>
      : <p role="status">Loading profile details…</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </form>;
}

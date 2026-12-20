import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { CampusLocation, Profile, ProfileDetails } from '../../backend/src/contracts';
import { profileDetailsInput } from '../../backend/src/validation';
import { suggestedCollege } from '../../backend/src/locations';
import { CampusLocationFields } from './campus-location';
import { api, ApiError, configured } from './api';
import { getLocalSession, updateLocalDetails } from './local-store';

export function ProfilePage({ profile }: { profile: Profile }) {
  return <section className="frost-form form-stack profile-page">
    <h1>Your profile</h1>
    <div className="profile-columns">
      <PersonalDetails key={profile.userId} />
      <div className="comic-card form-stack profile-panel">
        <h2>Wishlist</h2><Link className="button secondary" to="/profile/vibe">Edit vibe and public tags</Link>
        {profile.vibeTags.length > 0 && <p className="muted">Wishlist vibes · {profile.vibeTags.join(' · ')}</p>}
        <Link className="button secondary" to="/profile/wishlist">Open wishlist</Link>
        <Link className="text-button" to="/selfie">Manage private selfie</Link>
      </div>
    </div>
  </section>;
}

function PersonalDetails() {
  const [details, setDetails] = useState<ProfileDetails | null>();
  const [editing, setEditing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const request = new AbortController();
    async function load() {
      try {
        const saved = configured ? await api<ProfileDetails>('/profile/details', 'GET', undefined, request.signal) : getLocalSession()?.profileDetails;
        if (request.signal.aborted) return;
        const localSuggestion = !configured ? suggestedCollege(getLocalSession()?.email.split('@')[1] ?? '') : undefined;
        setDetails(saved ? { ...saved, ...(!configured && { suggestedCollege: localSuggestion }) }
          : localSuggestion ? { displayName: '', age: 18, interests: '', suggestedCollege: localSuggestion } : null);
        setEditing(!saved?.displayName.trim());
      } catch (cause) {
        if (request.signal.aborted) return;
        if (cause instanceof ApiError && cause.status === 404) {
          setError('Personal details are unavailable on this deployment.');
        } else if (cause instanceof TypeError) {
          setError('Could not connect to the profile service.');
        } else {
          setError(cause instanceof Error ? cause.message : 'Could not load your profile.');
        }
      }
    }
    void load();
    return () => request.abort();
  }, [attempt]);

  const hasDetails = Boolean(details?.displayName.trim());
  return <section className="comic-card form-stack profile-panel">
    <h2>Personal details</h2>
    <p className="muted">These details are visible only to you.</p>
    {hasDetails && details && <dl className="personal-details-summary">
      <div><dt>Name</dt><dd>{details.displayName}</dd></div>
      <div><dt>Age</dt><dd>{details.age}</dd></div>
      {details.interests && <div><dt>Interests</dt><dd>{details.interests}</dd></div>}
      {details.location && <>
        <div><dt>College and campus</dt><dd>{details.location.college}</dd></div>
        <div><dt>Location</dt><dd>{details.location.city}, {details.location.state}</dd></div>
      </>}
    </dl>}
    {details !== undefined ? <button className="button secondary" onClick={() => { setNotice(''); setEditing(true); }}>
      {hasDetails ? 'Edit personal details' : 'Add personal details'}
    </button> : error
      ? <><p className="error" role="alert">{error}</p>
        <button type="button" className="button secondary" onClick={() => { setError(''); setAttempt(value => value + 1); }}>Retry profile details</button></>
      : <p role="status">Loading profile details…</p>}
    {details !== undefined && !details?.location && <button type="button" className="text-button" onClick={() => setEditing(true)}>Set campus location</button>}
    {notice && <p role="status">{notice}</p>}
    {editing && <DetailsDialog details={details ?? null} onDismiss={() => setEditing(false)} onSaved={saved => {
      setDetails(saved);
      setEditing(false);
      setNotice('Profile details saved.');
    }} />}
  </section>;
}

function DetailsDialog({ details, onDismiss, onSaved }: {
  details: ProfileDetails | null;
  onDismiss: () => void;
  onSaved: (details: ProfileDetails) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [displayName, setDisplayName] = useState(details?.displayName ?? '');
  const [age, setAge] = useState(details?.displayName ? String(details.age) : '');
  const [interests, setInterests] = useState(details?.interests ?? '');
  const [location, setLocation] = useState<CampusLocation>(details?.location ?? { state: '', city: '', college: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !displayName.trim()) return;
    setBusy(true);
    setError('');
    try {
      const hasLocation = Boolean(location.state.trim() || location.city.trim() || location.college.trim());
      const result = profileDetailsInput.safeParse({ displayName: displayName.trim(), age: Number(age), interests: interests.trim(),
        ...(hasLocation && { location: { state: location.state, city: location.city.trim(), college: location.college.trim() } }) });
      if (!result.success) {
        setError('Check your name and age. For a campus location, choose a listed state and enter both your city and college.');
        return;
      }
      const input = result.data;
      onSaved(configured ? await api<ProfileDetails>('/profile/details', 'PATCH', input) : updateLocalDetails(input));
    } catch (cause) {
      setError(cause instanceof TypeError ? 'Could not connect to the profile service. Your edits are still here.'
        : cause instanceof Error ? cause.message : 'Could not save your profile.');
    } finally { setBusy(false); }
  }

  return <dialog ref={dialog} className="comic-card details-dialog" aria-labelledby={title} onCancel={event => {
    event.preventDefault();
    if (!busy) onDismiss();
  }}>
    <form className="form-stack" onSubmit={save}>
      <h2 id={title}>{details?.displayName ? 'Edit personal details' : 'Add personal details'}</h2>
      <label>Name<input required autoComplete="name" maxLength={60} disabled={busy} value={displayName} onChange={event => setDisplayName(event.target.value)} /></label>
      <label>Age<input required type="number" min={18} max={100} disabled={busy} value={age} onChange={event => setAge(event.target.value)} /></label>
      <label>Interests <textarea maxLength={200} disabled={busy} value={interests} onChange={event => setInterests(event.target.value)} placeholder="Books, board games, campus cafés…" /></label>
      <CampusLocationFields value={location} suggestion={details?.suggestedCollege} disabled={busy} onChange={setLocation} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="button primary" disabled={busy || !displayName.trim()}>{busy ? 'Saving…' : 'Save details'}</button>
        <button type="button" className="button secondary" disabled={busy} onClick={onDismiss}>{details?.displayName ? 'Cancel' : 'Later'}</button>
      </div>
    </form>
  </dialog>;
}

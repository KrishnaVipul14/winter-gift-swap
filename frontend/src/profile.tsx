import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { tiers, type BudgetTier, type Profile, type ProfileDetails } from '../../backend/src/contracts';
import { api, configured } from './api';
import { getLocalSession, updateLocalBudget, updateLocalDetails } from './local-store';

export const budgetLabels: Record<BudgetTier, string> = {
  UNDER_300: 'Under ₹300',
  '300_700': '₹300–₹700',
  '700_1000': '₹701–₹1,000',
  '1000_1500': '₹1,001–₹1,500',
  '1500_PLUS': 'Above ₹1,500',
  '700_PLUS': 'Any amount above ₹700',
};

export function ProfilePage({ profile, onBudgetChange }: {
  profile: Profile;
  onBudgetChange: (profile: Profile) => void;
}) {
  const [budget, setBudget] = useState(profile.budgetTier);
  const [budgetStatus, setBudgetStatus] = useState('');
  const [budgetError, setBudgetError] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);

  async function saveBudget(event: FormEvent) {
    event.preventDefault();
    setSavingBudget(true);
    setBudgetStatus('');
    setBudgetError('');
    try {
      onBudgetChange(configured ? await api<Profile>('/profile/budget', 'PATCH', { budgetTier: budget }) : updateLocalBudget(budget));
      setBudgetStatus('Budget saved.');
    } catch (cause) {
      setBudgetError(cause instanceof Error ? cause.message : 'Could not save your budget.');
    } finally { setSavingBudget(false); }
  }

  return <section className="frost-form form-stack profile-page">
    <h1>Your profile</h1>
    <div className="profile-columns">
      <PersonalDetails />
      <div className="form-stack profile-sidebar">
        <form className="comic-card form-stack profile-panel" onSubmit={saveBudget}>
          <h2>Gift budget</h2>
          <label>Budget per gift<select value={budget} disabled={savingBudget} onChange={event => {
            setBudget(event.target.value as BudgetTier);
            setBudgetStatus('');
          }}>
            {tiers.map(tier => <option key={tier} value={tier}>{budgetLabels[tier]}</option>)}
          </select></label>
          {budgetStatus && <p role="status">{budgetStatus}</p>}
          {budgetError && <p className="error" role="alert">{budgetError}</p>}
          <button className="button primary" disabled={savingBudget || budget === profile.budgetTier}>{savingBudget ? 'Saving…' : 'Save budget'}</button>
        </form>
        <div className="comic-card form-stack profile-panel">
          <h2>Wishlist</h2>
          {profile.vibeTags.length > 0 && <p className="muted">Wishlist vibes · {profile.vibeTags.join(' · ')}</p>}
          <Link className="button secondary" to="/onboarding">Edit wishlist</Link>
          <Link className="text-button" to="/selfie">Manage private selfie</Link>
        </div>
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
        if (!request.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load your profile.');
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

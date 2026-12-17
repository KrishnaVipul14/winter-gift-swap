import { useState, type FormEvent } from 'react';
import { reportReasons } from '../../backend/src/contracts';
import { api } from './api';

const labels = {
  HARASSMENT: 'Harassment',
  ROMANTIC_PRESSURE: 'Romantic pressure',
  UNSAFE_MEETUP: 'Unsafe meetup',
  FAKE_PROFILE: 'Fake profile',
  OTHER: 'Other',
};

export function SafetyActions({ peer, matchId, onBlock }: { peer: string; matchId: string; onBlock: () => void }) {
  const [mode, setMode] = useState<'block' | 'report'>();
  const [reason, setReason] = useState<typeof reportReasons[number]>('HARASSMENT');
  const [details, setDetails] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'block') {
        await api('/blocks', 'POST', { blockedUserId: peer });
        onBlock();
      } else {
        await api('/reports', 'POST', { reportedUserId: peer, matchId, reason, details: details.trim() });
        setNotice('Your private report was recorded.');
      }
      setMode(undefined);
      setDetails('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Try again.'); }
    finally { setBusy(false); }
  }

  return <div className="form-stack">
    <div className="actions">
      <button className="text-button" disabled={busy} onClick={() => setMode('block')}>Block</button>
      <button className="text-button" disabled={busy} onClick={() => setMode('report')}>Report</button>
    </div>
    {mode && <form className="form-stack" onSubmit={submit}>
      {mode === 'block' ? <p>Blocking closes this chat and cancels any active meetup.</p> : <>
        <label>Report reason<select value={reason} onChange={event => setReason(event.target.value as typeof reason)}>
          {reportReasons.map(key => <option key={key} value={key}>{labels[key]}</option>)}
        </select></label>
        <label>Optional details<textarea maxLength={500} value={details} onChange={event => setDetails(event.target.value)} /></label>
      </>}
      <div className="actions">
        <button disabled={busy} className="button secondary">{mode === 'block' ? 'Confirm block' : 'Send private report'}</button>
        <button disabled={busy} className="text-button" type="button" onClick={() => setMode(undefined)}>Cancel</button>
      </div>
    </form>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="error">{error}</p>}
  </div>;
}

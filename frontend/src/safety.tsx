import { useState, type FormEvent } from 'react';
import { reportReasons } from '../../backend/src/contracts';
import { api, configured } from './api';
import { removeLocalMatch } from './local-store';

const labels = {
  HARASSMENT: 'Harassment',
  ROMANTIC_PRESSURE: 'Romantic pressure',
  UNSAFE_MEETUP: 'Unsafe meetup',
  FAKE_PROFILE: 'Fake profile',
  OTHER: 'Other',
};

export function SafetyActions({ peer, matchId, onRemove }: { peer: string; matchId: string; onRemove: () => void }) {
  const [mode, setMode] = useState<'unmatch' | 'report'>();
  const [block, setBlock] = useState(false);
  const [report, setReport] = useState(false);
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
      if (mode === 'unmatch') {
        if (configured) await api(`/matches/${matchId}/unmatch`, 'POST', {
          block, ...(report && { report: { reason, details: details.trim() } }),
        });
        else removeLocalMatch(matchId, block);
        onRemove();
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
    {!mode && <div className="actions">
      <button className="text-button" onClick={() => { setBlock(false); setReport(false); setMode('unmatch'); }}>Unmatch</button>
      {configured && <button className="text-button" onClick={() => setMode('report')}>Report only</button>}
    </div>}
    {mode && <form className="form-stack" onSubmit={submit}>
      {mode === 'unmatch' && <>
        <p>Unmatching closes this DM and cancels any active meetup.</p>
        <label className="adult-check"><input type="checkbox" checked={block} disabled={busy} onChange={event => setBlock(event.target.checked)} /> Also block this partner</label>
        {configured && <label className="adult-check"><input type="checkbox" checked={report} disabled={busy} onChange={event => setReport(event.target.checked)} /> Also report this partner</label>}
      </>}
      {(mode === 'report' || report) && <>
        <label>Report reason<select value={reason} onChange={event => setReason(event.target.value as typeof reason)}>
          {reportReasons.map(key => <option key={key} value={key}>{labels[key]}</option>)}
        </select></label>
        <label>Optional details<textarea maxLength={500} value={details} onChange={event => setDetails(event.target.value)} /></label>
      </>}
      <div className="actions">
        <button disabled={busy} className="button secondary">{mode === 'unmatch' ? 'Confirm unmatch' : 'Send private report'}</button>
        <button disabled={busy} className="text-button" type="button" onClick={() => { setMode(undefined); setError(''); setReport(false); }}>Cancel</button>
      </div>
    </form>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="error">{error}</p>}
  </div>;
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock } from 'lucide-react';
import { api } from './api';

export function RepeatMeetup({ lockId, disabled = false, onStarted }: {
  lockId: string;
  disabled?: boolean;
  onStarted?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  async function repeat() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await api<{ matchId: string }>('/locks/' + lockId + '/repeat', 'POST');
      onStarted?.();
      navigate('/chat/' + result.matchId + '/meetup');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start another meetup.');
    } finally { setBusy(false); }
  }
  return <div className="form-stack repeat-meetup">
    <button className="button secondary compact-btn" disabled={disabled || busy} onClick={() => void repeat()}>
      <CalendarClock size={17} aria-hidden="true" /> {busy ? 'Opening planner…' : 'Meet again'}
    </button>
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}

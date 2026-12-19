import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MeetupReview, ReviewState } from '../../backend/src/contracts';
import { api } from './api';

const questions = [
  { key: 'punctuality', label: 'How did arrival go?', options: ['On time', 'Slightly late, kept me updated', 'Late without updates', 'Hard to assess'] },
  { key: 'communication', label: 'How was communication?', options: ['Clear and responsive', 'Mostly clear', 'Difficult to coordinate', 'Hard to assess'] },
  { key: 'respect', label: 'How did they treat you?', options: ['Respectful and considerate', 'Generally respectful', 'I felt uncomfortable', 'Prefer not to say'] },
  { key: 'energy', label: 'How would you describe the meetup energy?', options: ['Calm', 'Easygoing', 'Lively', 'Energetic'] },
] as const;

export function MeetupFeedback({ lockId, completed }: { lockId: string; completed: boolean }) {
  const [state, setState] = useState<ReviewState>();
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const path = '/locks/' + lockId;
  useEffect(() => {
    const request = new AbortController();
    void api<ReviewState>(path + '/review', 'GET', undefined, request.signal).then(result => {
      if (request.signal.aborted) return;
      setState(result);
      setOpen(!result.review);
    }).catch(cause => { if (!request.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load feedback.'); });
    return () => request.abort();
  }, [path, attempt]);

  async function repeat() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await api<{ matchId: string }>(path + '/repeat', 'POST');
      navigate('/chat/' + result.matchId + '/meetup');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not start another meetup.'); }
    finally { setBusy(false); }
  }

  return <section className="form-stack meetup-feedback">
    <h2>How was your meetup?</h2>
    <p>Share feedback about the exchange, or plan another with this partner.</p>
    <div className="actions">
      {state && (state.review ? <p role="status">Your feedback is saved. Thank you.</p>
        : <button className="button primary" onClick={() => setOpen(true)}>Review meetup</button>)}
      {!state && !error && <p role="status">Loading feedback…</p>}
      {!state && error && <button className="button secondary" onClick={() => { setError(''); setAttempt(value => value + 1); }}>Retry feedback</button>}
      <button className="button secondary" disabled={!completed || busy} onClick={() => void repeat()}>{busy ? 'Opening planner…' : 'Meet again'}</button>
    </div>
    {!completed && <p className="muted">Another meetup can be planned after this exchange finishes evaluating.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {open && <FeedbackDialog path={path} onClose={() => setOpen(false)} onSaved={result => { setState(result); setOpen(false); }} />}
  </section>;
}

function FeedbackDialog({ path, onClose, onSaved }: { path: string; onClose: () => void; onSaved: (state: ReviewState) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [answers, setAnswers] = useState<Partial<MeetupReview>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try { onSaved(await api<ReviewState>(path + '/review', 'POST', answers)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save feedback.'); }
    finally { setBusy(false); }
  }

  return <dialog ref={dialog} className="comic-card details-dialog" aria-labelledby={title} onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <form className="form-stack review-form" onSubmit={save}>
      <h2 id={title}>Your meetup experience</h2>
      <p>Your overall rating and reported energy contribute to the partner’s community summary. Answers are stored for future matching improvements.</p>
      {questions.map(question => <fieldset key={question.key} disabled={busy}>
        <legend>{question.label}</legend>
        {question.options.map((option, index) => <label className="adult-check" key={option}>
          <input type="radio" required name={question.key} checked={answers[question.key] === index}
            onChange={() => setAnswers(current => ({ ...current, [question.key]: index }))} /> {option}
        </label>)}
      </fieldset>)}
      <fieldset disabled={busy}><legend>Overall meetup rating</legend>
        {[1, 2, 3, 4, 5].map(rating => <label className="adult-check" key={rating}>
          <input type="radio" required name="rating" checked={answers.rating === rating} onChange={() => setAnswers(current => ({ ...current, rating }))} />
          {rating} {rating === 1 ? 'star' : 'stars'}
        </label>)}
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Submit review'}</button>
        <button type="button" className="button secondary" disabled={busy} onClick={onClose}>Later</button>
      </div>
    </form>
  </dialog>;
}

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { displayMeetupTime } from './meetup-time';
import type { MeetupReview, ReviewState, PendingMeetupReview } from '../../backend/src/contracts';
import { api } from './api';

const questions = [
  { key: 'punctuality', label: 'How did arrival go?', options: ['On time', 'Slightly late, kept me updated', 'Late without updates', 'Hard to assess'] },
  { key: 'communication', label: 'How was communication?', options: ['Clear and responsive', 'Mostly clear', 'Difficult to coordinate', 'Hard to assess'] },
  { key: 'respect', label: 'How did they treat you?', options: ['Respectful and considerate', 'Generally respectful', 'I felt uncomfortable', 'Prefer not to say'] },
  { key: 'energy', label: 'How would you describe the meetup energy?', options: ['Calm', 'Easygoing', 'Lively', 'Energetic'] },
] as const;

export function PendingMeetupFeedback() {
  const [meetup, setMeetup] = useState<PendingMeetupReview>();
  const prompted = useRef(false);
  useEffect(() => {
    const request = new AbortController();
    let fetching = false;
    async function refresh() {
      if (document.hidden || prompted.current || fetching || document.querySelector('dialog[open]')) return;
      fetching = true;
      try {
        const result = await api<{ meetups: PendingMeetupReview[] }>('/reviews/pending', 'GET', undefined, request.signal);
        if (request.signal.aborted || prompted.current || !result.meetups.length || document.querySelector('dialog[open]')) return;
        prompted.current = true;
        setMeetup(result.meetups[0]);
      } catch {
        // Retry on focus or the next poll while allowing the app to stay usable.
      } finally { fetching = false; }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 30000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      request.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return meetup ? <FeedbackDialog path={'/locks/' + meetup.lockId} meetup={meetup}
    onClose={() => setMeetup(undefined)} onSaved={() => setMeetup(undefined)} /> : null;
}

function FeedbackDialog({ path, meetup, onClose, onSaved }: { path: string; meetup: PendingMeetupReview; onClose: () => void; onSaved: (state: ReviewState) => void }) {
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
      <h2 id={title}>How was your meetup?</h2>
      <p>{meetup.spotName} · {displayMeetupTime(meetup.meetupTime)}</p>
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

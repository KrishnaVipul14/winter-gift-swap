import { useState } from 'react';
import { FaceCheck, type FaceProof } from './face-check';
import { api } from './api';

export function AccountFaceCheck({ email, onComplete }: { email: string; onComplete: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  async function verify(proof: FaceProof) {
    setBusy(true);
    setError('');
    try {
      await api('/account/face-check', 'POST', { token: proof.token });
      await onComplete();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your face check. Try again.');
      setAttempt(value => value + 1);
    } finally { setBusy(false); }
  }
  return <section className="comic-card frost-form form-stack">
    <h1>Complete your face check</h1>
    <p>Your campus email is confirmed. Complete a camera face check to continue using Giftfold.</p>
    <p className="muted">{email}</p>
    {busy ? <p role="status">Saving your face check…</p>
      : <FaceCheck key={attempt} email={email} onVerified={proof => void verify(proof)} />}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}

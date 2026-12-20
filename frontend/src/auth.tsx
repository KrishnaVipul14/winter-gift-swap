import { useState, type FormEvent } from 'react';
import { confirmSignUp, confirmResetPassword, resendSignUpCode, resetPassword, signIn, signUp } from 'aws-amplify/auth';
import { Link } from 'react-router-dom';
import { ArrowRight, MailCheck, ShieldCheck } from 'lucide-react';
import { configured } from './api';
import { FaceCheck, type FaceProof } from './face-check';
import { signInLocal } from './local-store';

type Stage = 'signin' | 'signup' | 'verify' | 'reset' | 'newPassword';

export function AuthForm({ onReady, initialStage = 'signin' }: {
  onReady: () => Promise<void>;
  initialStage?: 'signin' | 'signup';
}) {
  const [faceProof, setFaceProof] = useState<FaceProof>();
  const [stage, setStage] = useState<Stage>(initialStage);
  const [email, setEmail] = useState(configured ? '' : 'student@bitmesra.ac.in');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const verifying = stage === 'verify' || stage === 'newPassword';

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    const username = email.trim().toLowerCase();
    try {
      if (!configured) {
        if (!username.includes('@')) throw new Error('Enter a valid campus email address.');
        if (stage === 'reset' || stage === 'newPassword') {
          setStage('signin');
          setNotice('Password updated for local preview. Sign in to continue.');
          return;
        }
        signInLocal(username, stage === 'signup');
        await onReady();
        return;
      }

      if (stage === 'signup') {
        if (!faceProof || faceProof.email !== username || faceProof.expiresAt <= Date.now()) {
          setFaceProof(undefined);
          throw new Error('Complete the camera face check before creating your account.');
        }
        const proof = faceProof.token;
        setFaceProof(undefined);
        const account = await signUp({ username, password, options: { userAttributes: { email: username }, validationData: { faceProof: proof } } });
        if (account.isSignUpComplete) {
          setStage('signin');
          setNotice('Account created. Sign in to continue.');
        } else setStage('verify');
      } else if (stage === 'verify') {
        await confirmSignUp({ username, confirmationCode: code.trim() });
        setStage('signin');
        setNotice('Email verified. Sign in to continue.');
      } else if (stage === 'reset') {
        await resetPassword({ username });
        setStage('newPassword');
      } else if (stage === 'newPassword') {
        await confirmResetPassword({ username, confirmationCode: code.trim(), newPassword: password });
        setStage('signin');
        setNotice('Password updated. Sign in to continue.');
      } else {
        const result = await signIn({ username, password });
        if (result.isSignedIn) await onReady();
        else if (result.nextStep.signInStep === 'CONFIRM_SIGN_UP') {
          await resendSignUpCode({ username });
          setStage('verify');
        } else if (result.nextStep.signInStep === 'RESET_PASSWORD') {
          await resetPassword({ username });
          setStage('newPassword');
        } else throw new Error('Complete the required sign-in step through your campus administrator.');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Account action failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const labels: Record<Stage, string> = { signin: 'Sign in', signup: 'Create account', verify: 'Verify campus email', reset: 'Send reset code', newPassword: 'Update password' };
  return <form className="auth-form comic-card" onSubmit={submit}>
    <div className="auth-stickers">
      <span className="comic-sticker sticker-purple"><ShieldCheck size={14} /> CAMPUS EMAIL</span>
      <span className="comic-sticker sticker-orange">🕶 PHOTO-FREE</span>
    </div>
    <Link className="text-button auth-back" to="/">← Back to Giftfold</Link>
    <h1>{labels[stage]}</h1>
    <p className="muted"><MailCheck size={17} /> Use your .ac.in or .edu campus email</p>
    {!configured && <p className="notice">Local preview mode active — sign in with any campus email to test matching, DM unlock, and chat.</p>}
    <label>Campus email<input type="email" required autoComplete="username" placeholder="you@bitmesra.ac.in" value={email} onChange={event => { setEmail(event.target.value); setFaceProof(undefined); }} readOnly={verifying} /></label>
    {verifying && <label>Email code<input required inputMode="numeric" autoComplete="one-time-code" value={code} onChange={event => setCode(event.target.value)} /></label>}
    {stage !== 'verify' && stage !== 'reset' && <label>{stage === 'newPassword' ? 'New password' : 'Password'}<input type="password" required={configured} placeholder={configured ? '••••••••' : 'Optional in local preview'} autoComplete={stage === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)} /></label>}
    {stage === 'signup' && configured && (faceProof
      ? <p className="notice" role="status">Face check complete. Create your account within five minutes, then verify your campus email.</p>
      : <FaceCheck email={email} onVerified={setFaceProof} />)}
    {stage === 'signup' && <p className="muted">{configured ? 'Signup includes a camera face check and an email confirmation code.' : 'Camera and email verification run in the connected campus app.'}</p>}
    {stage === 'signup' && <p className="muted">Then complete your name, age, college and campus location during profile setup.</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {notice && <p role="status" className="notice">{notice}</p>}
    <button className="button primary" disabled={busy || (configured && stage === 'signup' && !faceProof)}>{busy ? 'Working…' : labels[stage]} <ArrowRight size={16} /></button>
    <div className="auth-actions">
      {stage === 'signin' || stage === 'signup'
        ? <Link className="text-button" to={stage === 'signin' ? '/signup' : '/login'}>{stage === 'signin' ? 'Create an account' : 'Back to sign in'}</Link>
        : <button className="text-button" type="button" disabled={busy} onClick={() => { setError(''); setNotice(''); setStage('signin'); }}>Back to sign in</button>}
      {stage === 'signin' && configured && <button type="button" className="text-button" disabled={busy} onClick={() => { setError(''); setNotice(''); setStage('reset'); }}>Forgot password?</button>}
      {stage === 'verify' && configured && <button type="button" className="text-button" disabled={busy} onClick={async () => {
        setBusy(true); setError(''); setNotice('');
        try { await resendSignUpCode({ username: email.trim().toLowerCase() }); setNotice('A new code is on its way.'); }
        catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not resend the code.'); }
        finally { setBusy(false); }
      }}>Resend code</button>}
    </div>
  </form>;
}

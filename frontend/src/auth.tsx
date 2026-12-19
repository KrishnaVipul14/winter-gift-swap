import { useState, type FormEvent } from 'react';
import { confirmSignUp, confirmResetPassword, resendSignUpCode, resetPassword, signIn, signUp } from 'aws-amplify/auth';
import { Link } from 'react-router-dom';
import { ArrowRight, MailCheck } from 'lucide-react';

type Stage = 'signin' | 'signup' | 'verify' | 'reset' | 'newPassword';

export function AuthForm({ onReady, initialStage = 'signin' }: {
  onReady: () => Promise<void>;
  initialStage?: 'signin' | 'signup';
}) {
  const [stage, setStage] = useState<Stage>(initialStage);
  const [email, setEmail] = useState('');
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
      if (stage === 'signup') {
        const account = await signUp({ username, password, options: { userAttributes: { email: username } } });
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
  return <form className="auth-form" onSubmit={submit}>
    <Link className="text-button auth-back" to="/">Back to Giftfold</Link>
    <h1>{labels[stage]}</h1>
    <p className="muted"><MailCheck size={17} /> Use your .ac.in or .edu campus email</p>
    <label>Campus email<input type="email" required autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} readOnly={verifying} /></label>
    {verifying && <label>Email code<input required inputMode="numeric" autoComplete="one-time-code" value={code} onChange={event => setCode(event.target.value)} /></label>}
    {stage !== 'verify' && stage !== 'reset' && <label>{stage === 'newPassword' ? 'New password' : 'Password'}<input type="password" required autoComplete={stage === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)} /></label>}
    {error && <p role="alert" className="error">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    <button className="button primary" disabled={busy}>{busy ? 'Working…' : labels[stage]} <ArrowRight size={16} /></button>
    <div className="auth-actions">
      {stage === 'signin' || stage === 'signup'
        ? <Link className="text-button" to={stage === 'signin' ? '/signup' : '/login'}>{stage === 'signin' ? 'Create an account' : 'Back to sign in'}</Link>
        : <button className="text-button" type="button" disabled={busy} onClick={() => { setError(''); setNotice(''); setStage('signin'); }}>Back to sign in</button>}
      {stage === 'signin' && <button type="button" className="text-button" disabled={busy} onClick={() => { setError(''); setNotice(''); setStage('reset'); }}>Forgot password?</button>}
      {stage === 'verify' && <button type="button" className="text-button" disabled={busy} onClick={async () => {
        setBusy(true); setError(''); setNotice('');
        try { await resendSignUpCode({ username: email.trim().toLowerCase() }); setNotice('A new code is on its way.'); }
        catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not resend the code.'); }
        finally { setBusy(false); }
      }}>Resend code</button>}
    </div>
  </form>;
}

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarClock, Check, MapPin } from 'lucide-react';
import type { LockView, QrPayload } from '../../backend/src/contracts';
import { api } from './api';
import { MeetupKeepsakes } from './keepsakes';
import { RepeatMeetup } from './repeat-meetup';
import { MeetupMap } from './meetup-map';
import { displayMeetupTime } from './meetup-time';

type RotatingQr = { payload: QrPayload; expiresInSec: number };
const demoEnabled = import.meta.env.VITE_DEMO_MODE_ENABLED === 'true';
const demoBypass = import.meta.env.VITE_ALLOW_DEMO_BYPASS === 'true';
const message = (cause: unknown) => cause instanceof Error ? cause.message : 'Try again.';
const outcomeLabels: Record<NonNullable<LockView['outcome']>, string> = {
  VERIFIED_SWAP: 'Verified swap',
  ONE_SIDED_GHOST: 'Only one participant checked in',
  MUTUAL_FLAKE: 'Neither participant checked in',
  BOTH_PRESENT_NO_QR: 'Both checked in without verifying the exchange',
};

function MeetupQr({ value }: { value: string }) {
  const [image, setImage] = useState<{ value: string; url: string }>();
  const [failedValue, setFailedValue] = useState<string>();

  useEffect(() => {
    let current = true;
    void import('./vendor/qr-encoder.mjs').then(({ default: createQr }) => {
      const qr = createQr(0, 'M');
      qr.addData(value);
      qr.make();
      return qr.createDataURL(4, 16);
    })
      .then(url => { if (current) setImage({ value, url }); })
      .catch(() => { if (current) setFailedValue(value); });
    return () => { current = false; };
  }, [value]);

  if (failedValue === value) return <p role="status">The QR could not render. Copy the meetup code instead.</p>;
  return image?.value === value
    ? <img src={image.url} width={188} height={188} alt="Your meetup QR code" />
    : <p role="status">Preparing meetup QR…</p>;
}

function Scanner({ onScan, onError }: { onScan: (text: string) => void; onError: (text: string) => void }) {
  useEffect(() => {
    let cancelled = false;
    let stop: () => void = () => {};
    void import('../node_modules/html5-qrcode/esm/index.js').then(async ({ Html5Qrcode }) => {
      if (cancelled) return;
      const scanner = new Html5Qrcode('meetup-camera', false);
      const cleanup = async () => {
        if (scanner.isScanning) await scanner.stop();
        scanner.clear();
      };
      stop = () => { if (scanner.isScanning) void cleanup().catch(() => {}); };
      try {
        await scanner.start({ facingMode: 'environment' }, { fps: 8, qrbox: { width: 180, height: 180 } },
          code => { if (!cancelled) onScan(code); }, () => {});
        if (cancelled) await cleanup();
      } catch {
        if (!cancelled) onError('The camera could not start. You can paste your partner’s code.');
      }
    }).catch(() => { if (!cancelled) onError('The scanner could not load. You can paste your partner’s code.'); });
    return () => { cancelled = true; stop(); };
  }, [onScan, onError]);
  return <div id="meetup-camera" aria-label="QR camera" />;
}

export function LockedMeetup({ actor }: { actor: string }) {
  const { lockId } = useParams();
  const { state } = useLocation();
  const meetupPath = typeof state?.meetupPath === 'string' && /^\/chat\/[^/]+\/meetup$/.test(state.meetupPath) ? state.meetupPath : undefined;
  const fromHistory = state?.fromHistory === true;
  const [lock, setLock] = useState<LockView>();
  const [qr, setQr] = useState<RotatingQr>();
  const [showQr, setShowQr] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [repScore, setRepScore] = useState<number>();
  const actionInFlight = useRef(false);
  const path = '/locks/' + lockId;
  const active = lock?.status === 'LOCKED';

  useEffect(() => {
    const request = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const clock = setInterval(() => setNow(Date.now()), 1000);
    async function refresh() {
      try {
        const result = await api<LockView>(path, 'GET', undefined, request.signal);
        if (!request.signal.aborted) setLock(result);
      } catch (cause) { if (!request.signal.aborted) setError(message(cause)); }
      finally { if (!request.signal.aborted) timer = setTimeout(refresh, 3000); }
    }
    void refresh();
    return () => { request.abort(); clearTimeout(timer); clearInterval(clock); };
  }, [path]);

  useEffect(() => {
    if (!showQr || !active) return;
    const request = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      let next = 2000;
      try {
        const result = await api<RotatingQr>(path + '/qr', 'GET', undefined, request.signal);
        if (request.signal.aborted) return;
        setQr(result);
        next = result.expiresInSec * 1000;
      } catch (cause) {
        if (!request.signal.aborted) { setQr(undefined); setError(message(cause)); }
      } finally { if (!request.signal.aborted) timer = setTimeout(refresh, next); }
    }
    void refresh();
    return () => { request.abort(); clearTimeout(timer); };
  }, [showQr, active, path]);

  useEffect(() => {
    if (!lock?.outcome) return;
    const request = new AbortController();
    void api<{ repScore: number }>('/profile', 'GET', undefined, request.signal).then(result => {
      if (!request.signal.aborted) setRepScore(result.repScore);
    }).catch(() => {});
    return () => request.abort();
  }, [lock?.outcome]);

  const act = useCallback(async (task: () => Promise<void>) => {
    if (actionInFlight.current) return;
    actionInFlight.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try { await task(); }
    catch (cause) { setError(message(cause)); }
    finally { actionInFlight.current = false; setBusy(false); }
  }, []);

  function checkIn(bypass = false) {
    void act(async () => {
      const coords = bypass ? { latitude: 0, longitude: 0 } : await new Promise<GeolocationCoordinates>((resolve, reject) => {
        if (!navigator.geolocation) { reject(new Error('This browser does not provide location access.')); return; }
        navigator.geolocation.getCurrentPosition(result => resolve(result.coords), () => reject(new Error('Unable to read your location. Check browser permissions.')),
          { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 });
      });
      const updated = await api<LockView>(path + '/checkin', 'POST', {
        lat: coords.latitude, lng: coords.longitude, ...(bypass && { demoBypassLocation: true }),
      });
      setLock(updated);
      setNotice('You’re checked in.');
    });
  }

  const submitCode = useCallback((text: string) => {
    void act(async () => {
      let payload: QrPayload;
      try { payload = JSON.parse(text) as QrPayload; }
      catch { throw new Error('Paste or scan the complete code from your partner.'); }
      if (payload?.lockId !== lockId) throw new Error('This code belongs to a different meetup.');
      const updated = await api<LockView>(path + '/verify-qr', 'POST', { presenterId: payload.presenterId, token: payload.token });
      setLock(updated);
      setCode('');
      setNotice(updated.qrVerified ? 'Exchange verified.' : 'Your scan is recorded.');
    });
  }, [act, lockId, path]);

  const scan = useCallback((text: string) => {
    setShowScanner(false);
    setCode(text);
    submitCode(text);
  }, [submitCode]);

  function verify(event: FormEvent) {
    event.preventDefault();
    submitCode(code);
  }

  const myPresence = lock && (actor === lock.userA ? lock.userACheckedIn : lock.userBCheckedIn);
  const partnerPresence = lock && (actor === lock.userA ? lock.userBCheckedIn : lock.userACheckedIn);
  const open = lock && now < Date.parse(lock.evaluateAt) && (lock.demoMode || now >= Date.parse(lock.meetupTime) - 15 * 60_000);
  const remaining = lock ? Math.max(0, Math.ceil((Date.parse(lock.evaluateAt) - now) / 1000)) : 0;
  return <section className="content-card frost-form form-stack">
    <Link className="button secondary page-back" to={fromHistory ? '/wishlist/meetups' : meetupPath ?? '/matches'}>
      <ArrowLeft size={17} aria-hidden="true" /> {fromHistory ? 'Back to past meetups' : meetupPath ? 'Back to meetup' : 'Back to matches'}
    </Link>
    {!fromHistory && <Link className="text-button" to="/wishlist/meetups">Past meetups and private photos</Link>}
    <h1>Meetup check-in</h1>
    {lock ? <>
      <div className="venue-summary"><MapPin size={20} aria-hidden="true" />
        <div><h2>{lock.spotName}</h2><p>{lock.spotAddress}</p></div>
      </div>
      <div className="venue-summary"><CalendarClock size={20} aria-hidden="true" />
        <time dateTime={lock.meetupTime}>{displayMeetupTime(lock.meetupTime)}</time>
      </div>
      <MeetupMap spot={lock} />
      {lock.outcome && <p className="notice">{outcomeLabels[lock.outcome]}{repScore !== undefined && ` · Your reputation is ${repScore}`}</p>}
      {lock.status === 'CANCELLED' && <p>This meetup was cancelled.</p>}
      {active && <>
        <p>{remaining > 0 ? `Outcome in ${Math.floor(remaining / 60)}m ${remaining % 60}s` : 'Evaluating the meetup…'}</p>
        <ul className="confirmation-status" aria-label="Check-in status">
          <li>{myPresence && <Check size={16} aria-hidden="true" />} You · {myPresence ? 'Checked in' : 'Pending'}</li>
          <li>{partnerPresence && <Check size={16} aria-hidden="true" />} Partner · {partnerPresence ? 'Checked in' : 'Pending'}</li>
        </ul>
        {!myPresence && <button disabled={busy || !open} className="button primary" onClick={() => checkIn()}>{busy ? 'Checking in…' : 'I’m Here'}</button>}
        {!open && remaining > 0 && <p>Check-in opens 15 minutes before the meetup.</p>}
        {demoEnabled && demoBypass && lock.demoMode && !myPresence && <button className="button secondary" disabled={busy || !open} onClick={() => checkIn(true)}>Demo check-in without location</button>}
        {!lock.qrVerified && <>
          <div className="actions">
            <button className="button secondary" onClick={() => setShowQr(value => !value)}>{showQr ? 'Hide QR' : 'Show my QR'}</button>
            <button className="button secondary" disabled={!open} onClick={() => setShowScanner(value => !value)}>{showScanner ? 'Close camera' : 'Scan partner QR'}</button>
          </div>
          {showQr && qr && <div className="form-stack">
            <MeetupQr value={JSON.stringify(qr.payload)} />
            <button className="text-button" onClick={() => void navigator.clipboard.writeText(JSON.stringify(qr.payload)).then(
              () => setNotice('Meetup code copied.'), () => setError('Could not copy the meetup code.'),
            )}>Copy meetup code</button>
          </div>}
          {showScanner && <Scanner onScan={scan} onError={setError} />}
          <form className="form-stack" onSubmit={verify}>
            <label>Partner’s meetup code<input maxLength={512} value={code} onChange={event => setCode(event.target.value)} /></label>
            <button className="button primary" disabled={!open || busy || !code.trim()}>Verify exchange</button>
          </form>
        </>}
        {lock.qrVerified && <p className="notice">Exchange verified.</p>}
      </>}
      {(lock.outcome === 'VERIFIED_SWAP' || lock.outcome === 'BOTH_PRESENT_NO_QR') && <RepeatMeetup lockId={lock.lockId} />}
      {(lock.qrVerified || lock.outcome === 'VERIFIED_SWAP') && <MeetupKeepsakes key={lock.lockId + actor} lockId={lock.lockId} actor={actor} />}
    </> : !error && <p role="status">Loading meetup…</p>}
    {notice && <p role="status" className="notice">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}

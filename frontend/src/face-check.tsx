import { useEffect, useRef, useState } from 'react';

export type FaceProof = { token: string; email: string; expiresAt: number };
const base = import.meta.env.VITE_API_URL?.replace(/\/$/, '');

export function FaceCheck({ email, onVerified }: { email: string; onVerified: (proof: FaceProof) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream>();
  const mounted = useRef(true);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [consent, setConsent] = useState(false);

  function stop() {
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = undefined;
    setReady(false);
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stream.current?.getTracks().forEach(track => track.stop());
    };
  }, []);

  async function start() {
    setBusy(true);
    setError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires HTTPS and a supported browser.');
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 }, audio: false });
      if (!mounted.current) { media.getTracks().forEach(track => track.stop()); return; }
      stream.current = media;
      if (video.current) { video.current.srcObject = media; await video.current.play(); }
      setReady(true);
    } catch (cause) {
      stop();
      setError(cause instanceof Error ? cause.message : 'Allow camera access to continue.');
    } finally { setBusy(false); }
  }

  async function check() {
    setBusy(true);
    setError('');
    try {
      const node = video.current;
      if (!node?.videoWidth) throw new Error('Wait for the camera image.');
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 640 / node.videoWidth);
      canvas.width = Math.round(node.videoWidth * scale);
      canvas.height = Math.round(node.videoHeight * scale);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Could not capture the camera image.');
      context.drawImage(node, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL('image/jpeg', .7).split(',')[1];
      const result = await fetch(base + '/signup/face-check', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), image }),
      });
      const payload = await result.json();
      if (!result.ok) throw new Error(payload.error?.message ?? 'Face check failed. Try again.');
      onVerified({ token: payload.token, email: email.trim().toLowerCase(), expiresAt: Date.now() + payload.expiresIn * 1000 });
      stop();
    } catch (cause) {
      setError(cause instanceof TypeError ? 'Could not reach the face check service. Try again shortly.'
        : cause instanceof Error ? cause.message : 'Face check failed.');
    } finally { setBusy(false); }
  }

  return <fieldset className="form-stack signup-face-check">
    <legend>Camera face check</legend>
    <p>Keep one face in view. A camera image is sent to Amazon Rekognition for face detection. Giftfold stores a temporary check result and discards the image.</p>
    <label className="adult-check"><input type="checkbox" checked={consent} disabled={busy || ready} onChange={event => setConsent(event.target.checked)} /> I agree to this camera face check.</label>
    <video ref={video} muted playsInline aria-label="Camera preview" hidden={!ready} />
    <div className="actions">
      {ready ? <>
        <button type="button" className="button primary" disabled={busy} onClick={() => void check()}>{busy ? 'Checking…' : 'Check my face'}</button>
        <button type="button" className="button secondary" disabled={busy} onClick={stop}>Close camera</button>
      </> : <button type="button" className="button secondary" disabled={busy || !consent || !email.includes('@')} onClick={() => void start()}>{busy ? 'Opening camera…' : 'Open camera'}</button>}
    </div>
    {error && <p className="error" role="alert">{error}</p>}
  </fieldset>;
}

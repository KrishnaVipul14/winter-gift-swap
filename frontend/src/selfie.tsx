import { useEffect, useState } from 'react';
import { Camera, LockKeyhole } from 'lucide-react';
import { api } from './api';
import { prepareSelfie } from './photo';

type Upload = { url: string; fields: Record<string, string> };


export function PrivateSelfie({ onContinue, returnToMeetup }: { onContinue: () => void; returnToMeetup: boolean }) {
  const [optedIn, setOptedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [url, setUrl] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File>();
  const [localPreview, setLocalPreview] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const request = new AbortController();
    void api<{ url: string | null }>('/profile/selfie', 'GET', undefined, request.signal)
      .then(result => { if (!request.signal.aborted) setUrl(result.url); })
      .catch(() => { if (!request.signal.aborted) setError('Private photo storage is unavailable. You can continue.'); })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, []);
  useEffect(() => {
    if (!photo) { setLocalPreview(undefined); return; }
    const preview = URL.createObjectURL(photo);
    setLocalPreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [photo]);

  async function update(action: 'upload' | 'remove') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (action === 'upload' && photo) {
        const cleaned = await prepareSelfie(photo);
        const target = await api<Upload>('/profile/selfie', 'POST');
        const form = new FormData();
        for (const [key, value] of Object.entries(target.fields)) form.append(key, value);
        form.append('file', cleaned, 'selfie.jpg');
        if (!(await fetch(target.url, { method: 'POST', body: form })).ok) throw new Error('The photo did not upload. Try again.');
        setUrl((await api<{ url: string | null }>('/profile/selfie')).url);
        setPhoto(undefined);
        setNotice('Private selfie saved.');
      } else if (action === 'remove') {
        await api('/profile/selfie', 'DELETE');
        setUrl(null);
        setPhoto(undefined);
        setNotice('Selfie removed.');
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The photo action failed.'); }
    finally { setBusy(false); }
  }

  const preview = localPreview ?? url;
  return <section className="content-card frost-form form-stack private-selfie">
    <div className="selfie-frame"><Camera size={36} aria-hidden="true" /></div>
    <h1>Save a private keepsake?</h1>
    <p className="privacy-label"><LockKeyhole size={16} aria-hidden="true" /> Optional. Your selfie is visible only to you.</p>
    {loading && <p role="status">Checking for your saved selfie…</p>}
    {preview && <img className="selfie-preview" src={preview} alt="Your private selfie preview" />}
    <label className="adult-check"><input type="checkbox" disabled={busy} checked={optedIn} onChange={event => {
      setOptedIn(event.target.checked);
      if (!event.target.checked) setPhoto(undefined);
    }} /> I want to save a private selfie.</label>
    {optedIn && <label>Choose a selfie<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event => {
      const file = event.target.files?.[0];
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
        setError('Choose a JPEG, PNG or WebP photo under 10 MB.');
        return;
      }
      setError('');
      setPhoto(file);
    }} /></label>}
    <div className="actions">
      {optedIn && <button className="button primary" disabled={!photo || busy || loading} onClick={() => void update('upload')}>{busy ? 'Saving…' : 'Save private selfie'}</button>}
      {url && <button className="text-button" disabled={busy} onClick={() => void update('remove')}>Remove saved selfie</button>}
      <button className="button secondary" disabled={busy} onClick={onContinue}>{returnToMeetup ? (url ? 'Back to meetup' : 'Skip and return to meetup') : 'Continue to wishlists'}</button>
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}

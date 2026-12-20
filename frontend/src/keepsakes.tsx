import { useEffect, useRef, useState } from 'react';
import type { Keepsakes } from '../../backend/src/contracts';
import { api } from './api';
import { prepareSelfie } from './photo';

type Upload = { url: string; fields: Record<string, string> };

export function MeetupKeepsakes({ lockId, actor, allowUpload = true }: { lockId: string; actor: string; allowUpload?: boolean }) {
  const path = '/locks/' + encodeURIComponent(lockId) + '/keepsakes';
  const [photos, setPhotos] = useState<Keepsakes['photos']>([]);
  const [loaded, setLoaded] = useState(false);
  const [photo, setPhoto] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const inFlight = useRef(false);

  useEffect(() => {
    const request = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      let delay = 15_000;
      try {
        const result = await api<Keepsakes>(path, 'GET', undefined, request.signal);
        if (request.signal.aborted) return;
        setPhotos(result.photos);
        setLoaded(true);
        setError('');
        delay = Math.max(1000, Math.min(delay, result.expiresInSec * 1000 - 10_000));
      } catch { if (!request.signal.aborted) setError('Photos could not refresh. Retrying shortly.'); }
      finally { if (!request.signal.aborted) timer = setTimeout(refresh, delay); }
    }
    void refresh();
    return () => { request.abort(); clearTimeout(timer); };
  }, [path, revision]);

  useEffect(() => {
    if (!photo) { setPreview(undefined); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function update(action: 'upload' | 'remove') {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (action === 'upload' && photo) {
        const cleaned = await prepareSelfie(photo);
        const target = await api<Upload>(path, 'POST');
        const form = new FormData();
        for (const [key, value] of Object.entries(target.fields)) form.append(key, value);
        form.append('file', cleaned, 'keepsake.jpg');
        if (!(await fetch(target.url, { method: 'POST', body: form })).ok) throw new Error('The photo did not upload. Try again.');
        setNotice('Keepsake saved.');
      } else if (action === 'remove') {
        await api(path, 'DELETE');
        setPhotos(current => current.filter(item => item.uploaderId !== actor));
        setNotice('Your keepsake was deleted.');
      }
      setPhoto(undefined);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The photo action failed.'); }
    finally {
      setRevision(value => value + 1);
      inFlight.current = false;
      setBusy(false);
    }
  }

  const own = photos.some(item => item.uploaderId === actor);
  return <section className="form-stack private-selfie" aria-label="Meetup keepsakes">
    <h2>Meetup keepsakes</h2>
    <p>Visible to you and your meetup partner.</p>
    {photos.map(item => <figure key={item.uploaderId} style={{ margin: 0, minWidth: 0 }}>
      <figcaption>{item.uploaderId === actor ? 'Uploaded by you' : 'Uploaded by your meetup partner'} · {item.uploaderId}</figcaption>
      <img className="selfie-preview" src={item.url} alt={item.uploaderId === actor ? 'Your meetup keepsake' : 'Your partner’s meetup keepsake'} onError={event => {
        // Each signed URL triggers at most one immediate retry; polling retries failures afterwards.
        if (event.currentTarget.dataset.failed) return;
        event.currentTarget.dataset.failed = 'true';
        setError('A photo could not load. Refreshing previews.');
        setRevision(value => value + 1);
      }} />
    </figure>)}
    {!loaded && !error && <p role="status">Loading private photos…</p>}
    {loaded && !photos.length && <p>No keepsake photos yet.</p>}
    {preview && <img className="selfie-preview" src={preview} alt="Your selected keepsake preview" />}
    {allowUpload && <label>{own ? 'Choose a replacement photo' : 'Choose your keepsake photo'}<input key={notice} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event => {
      const file = event.target.files?.[0];
      setPhoto(undefined);
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
        setError('Choose a JPEG, PNG or WebP photo under 10 MB.');
        return;
      }
      setError('');
      setPhoto(file);
    }} /></label>}
    <div className="actions">
      {allowUpload && <button className="button primary" disabled={busy || !photo} onClick={() => void update('upload')}>{busy ? 'Saving…' : own ? 'Replace my photo' : 'Share my photo'}</button>}
      {own && <button className="text-button" disabled={busy} onClick={() => void update('remove')}>Delete my photo</button>}
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}

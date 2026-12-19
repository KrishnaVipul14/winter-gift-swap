import { useEffect, useId, useState } from 'react';
import type { Profile, VibeInput } from '../../backend/src/contracts';
import { api, configured } from './api';
import { getLocalSession, saveLocalVibe } from './local-store';
export const questions = ['Quiet weekends → social weekends', 'Planned activities → spontaneous activities', 'Familiar hobbies → new hobbies', 'Practical gifts → playful gifts', 'Relaxing free time → energetic free time'];
export function VibeFields({ value, onChange }: {
    value: VibeInput;
    onChange: (v: VibeInput) => void;
}) {
    const groupId = useId();
    return <fieldset className="form-stack">
        <legend>Your vibe</legend>
        <p>Answers and hobbies stay private and will be used for profile suggestions</p>
        {questions.map((question, index) => {
            const [left, right] = question.split(' → ');
            return <div className="vibe-question" key={question}>
                <div className="vibe-endpoints" id={`${groupId}-${index}`}>
                    <span>{left}</span><span>{right}</span>
                </div>
                <div className="vibe-scale" role="radiogroup" aria-labelledby={`${groupId}-${index}`}>
                    {[1, 2, 3, 4, 5].map(answer => <label className="vibe-choice" key={answer}>
                        <input type="radio" required name={`${groupId}-answer-${index}`} value={answer}
                            checked={value.answers[index] === answer}
                            onChange={() => onChange({ ...value, answers: value.answers.map((current, position) => position === index ? answer : current) })} />
                        <span>{answer}</span>
                    </label>)}
                </div>
            </div>;
        })}
        <label>Hobbies (1–8, comma separated; 40 characters each)<input required value={value.hobbies.join(',')} onChange={e => onChange({ ...value, hobbies: e.target.value.split(',') })} /></label>
    </fieldset>;
}
export function VibeEditor({ onSave }: {
    onSave: (p: Profile) => void;
}) {
    const [value, setValue] = useState<VibeInput>({ version: 1, answers: [0, 0, 0, 0, 0], hobbies: [] });
    const [notice, setNotice] = useState('');
    const [tags, setTags] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => { if (configured)
        api<{
            vibe: VibeInput | null;
            vibeTags: string[];
        }>('/profile/vibe').then(x => { if (x.vibe)
            setValue(x.vibe); setTags(x.vibeTags.join(',')); }).catch(e => setError(e.message));
    else {
        const s = getLocalSession();
        if (s?.vibe)
            setValue(s.vibe);
        setTags(s?.profile?.vibeTags.join(',') ?? '');
    } }, []);
    return <form className="comic-card form-stack frost-form" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(''); setNotice(''); try {
        const input = { ...value, hobbies: value.hobbies.map(x => x.trim()), ...(tags && { vibeTags: tags.split(',').map(x => x.trim()) }) };
        onSave(configured ? await api<Profile>('/profile/vibe', 'PUT', input) : saveLocalVibe(input));
        setNotice('Vibe saved.');
    }
    catch (e) {
        setError(e instanceof Error ? e.message : 'Could not save');
    }
    finally {
        setBusy(false);
    } }}><h1>Your vibe profile</h1><VibeFields value={value} onChange={setValue}/><label>Public tags (3–5)<input value={tags} onChange={e => setTags(e.target.value)}/></label>{notice && <p role="status">{notice}</p>}{error && <p role="alert">{error}</p>}<button disabled={busy} className="button primary">{busy ? 'Saving…' : 'Save vibe'}</button></form>;
}

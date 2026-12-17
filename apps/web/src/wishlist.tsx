import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { budgetTiers, type Budget, type Wishlist } from '@winter/core';

const emptyItem = () => ({ title: '', description: '' });
export const rupees = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);

export function WishlistForm({ initial, onSave, busy }: {
  initial?: Wishlist | null; onSave: (wishlist: Wishlist) => void; busy: boolean;
}) {
  const [alias, setAlias] = useState(initial?.alias ?? '');
  const [tags, setTags] = useState(initial?.tags.join(', ') ?? '');
  const [items, setItems] = useState(initial?.items ?? [emptyItem(), emptyItem(), emptyItem()]);
  const [budget, setBudget] = useState<Budget | ''>(initial?.budget ?? '');

  function submit(event: FormEvent) {
    event.preventDefault();
    if (budget) onSave({ alias, tags: tags.split(',').map(tag => tag.trim()).filter(Boolean), items, budget });
  }

  return <section className="content-card">
    <h2>Your wishlist</h2>
    <p className="muted">Campus cards show your nickname, interests and budget. Wishlist details open after a match.</p>
    <form className="form-stack" onSubmit={submit}>
      <div className="form-row">
        <label>Nickname<input required minLength={2} maxLength={28} value={alias} onChange={event => setAlias(event.target.value)} placeholder="e.g. Ari" /></label>
        <label>Interest tags<input maxLength={220} aria-describedby="tag-help" value={tags} onChange={event => setTags(event.target.value)} placeholder="Reading, chai, board games" />
          <small id="tag-help">Separate up to eight interests with commas.</small>
        </label>
      </div>
      <fieldset className="budget-field">
        <legend>Budget per gift</legend>
        <div className="budget-options">{budgetTiers.map(tier => <label key={tier}>
          <input type="radio" name="budget" required value={tier} checked={budget === tier} onChange={() => setBudget(tier)} />
          <span>{rupees(tier)}</span>
        </label>)}</div>
        <small>You’ll discover campus members in the same INR tier.</small>
      </fieldset>
      {items.map((item, index) => <fieldset className="wish-item" key={index}>
        <legend>Gift {index + 1}</legend>
        <div className="wish-fields">
          <label>Gift name<input minLength={2} maxLength={60} required value={item.title} onChange={event => setItems(current => current.map((entry, i) => i === index ? { ...entry, title: event.target.value } : entry))} /></label>
          <label>Description<textarea minLength={3} maxLength={240} rows={2} required value={item.description} onChange={event => setItems(current => current.map((entry, i) => i === index ? { ...entry, description: event.target.value } : entry))} /></label>
          {items.length > 3 && <button className="icon-button remove" type="button" aria-label={`Remove gift ${index + 1}`} onClick={() => setItems(current => current.filter((_, i) => i !== index))}><Trash2 size={17} /></button>}
        </div>
      </fieldset>)}
      <div className="actions">
        {items.length < 4 && <button className="button secondary" type="button" onClick={() => setItems(current => [...current, emptyItem()])}><Plus size={17} /> Add a fourth gift</button>}
        <button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save wishlist'}</button>
      </div>
    </form>
  </section>;
}

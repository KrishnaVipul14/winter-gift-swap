import { useState, type FormEvent } from 'react';
import { tiers, type BudgetTier, type Profile } from '../../backend/src/contracts';
import { api, configured } from './api';
import { updateLocalBudget } from './local-store';

export const budgetLabels: Record<BudgetTier, string> = {
  UNDER_300: 'Under ₹300',
  '300_700': '₹300–₹700',
  '700_1000': '₹701–₹1,000',
  '1000_1500': '₹1,001–₹1,500',
  '1500_PLUS': 'Above ₹1,500',
  '700_PLUS': 'Any amount above ₹700',
};

export function WishlistBudget({ profile, onBudgetChange }: {
  profile: Profile;
  onBudgetChange: (profile: Profile) => void;
}) {
  const [budget, setBudget] = useState(profile.budgetTier);
  const [budgetStatus, setBudgetStatus] = useState('');
  const [budgetError, setBudgetError] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);

  async function saveBudget(event: FormEvent) {
    event.preventDefault();
    setSavingBudget(true);
    setBudgetStatus('');
    setBudgetError('');
    try {
      onBudgetChange(configured ? await api<Profile>('/profile/budget', 'PATCH', { budgetTier: budget }) : updateLocalBudget(budget));
      setBudgetStatus('Budget saved.');
    } catch (cause) {
      setBudgetError(cause instanceof Error ? cause.message : 'Could not save your budget.');
    } finally { setSavingBudget(false); }
  }

  return <form className="comic-card form-stack profile-panel" onSubmit={saveBudget}>
    <h2>Gift budget</h2>
    <label>Budget per gift
      <select value={budget} disabled={savingBudget} onChange={event => {
        setBudget(event.target.value as BudgetTier);
        setBudgetStatus('');
      }}>
        {tiers.map(tier => <option key={tier} value={tier}>{budgetLabels[tier]}</option>)}
      </select>
    </label>
    {budgetStatus && <p role="status">{budgetStatus}</p>}
    {budgetError && <p className="error" role="alert">{budgetError}</p>}
    <button className="button primary" disabled={savingBudget || budget === profile.budgetTier}>
      {savingBudget ? 'Saving…' : 'Save budget'}
    </button>
  </form>;
}

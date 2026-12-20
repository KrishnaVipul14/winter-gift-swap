import { useId, useRef, useState } from 'react';
import type { CampusLocation } from '../../backend/src/contracts';
import { indianStates } from '../../backend/src/locations';
// Adapted from nshntarora/Indian-Cities-JSON (MIT), with updated territory names
// and additional suggestions. Notice is shipped in public/third-party/.
import citiesByState from './data/india-cities.json';

export function CampusLocationFields({ value, suggestion, disabled, required: forceRequired = false, onChange }: {
  value: CampusLocation;
  suggestion?: string;
  disabled: boolean;
  required?: boolean;
  onChange: (location: CampusLocation) => void;
}) {
  const id = useId();
  const cityInput = useRef<HTMLInputElement>(null);
  const [customCity, setCustomCity] = useState(false);
  const stateValid = indianStates.some(state => state === value.state);
  const cities = stateValid ? citiesByState[value.state as keyof typeof citiesByState] : [];
  const required = forceRequired || Boolean(value.state || value.city || value.college);

  return <fieldset className="campus-location form-stack" disabled={disabled}>
    <legend>Your campus location</legend>
    <p className="muted" id={id + '-privacy'}>Choose your campus, without sharing a street address or GPS location. These details stay private.</p>
    <label>State or union territory
      <input list={id + '-states'} required={required} maxLength={100} autoComplete="address-level1"
        value={value.state} onChange={event => {
          setCustomCity(false);
          onChange({ ...value, state: event.target.value, city: '' });
        }} placeholder="Search states and union territories" aria-describedby={id + '-privacy'} />
    </label>
    <datalist id={id + '-states'}>{indianStates.map(state => <option key={state} value={state} />)}</datalist>
    <label>City
      <input ref={cityInput} list={customCity ? undefined : id + '-cities'} required={required} maxLength={100}
        autoComplete="address-level2" disabled={!stateValid} value={value.city}
        onChange={event => onChange({ ...value, city: event.target.value })}
        placeholder={!stateValid ? 'Choose a state first' : customCity ? 'Enter your city name' : 'Search cities'} />
    </label>
    <datalist id={id + '-cities'}>{cities.map(city => <option key={city} value={city} />)}</datalist>
    {stateValid && <button type="button" className="text-button" onClick={() => {
      setCustomCity(!customCity);
      cityInput.current?.focus();
    }}>{customCity ? 'Search listed cities' : 'Add a missing city'}</button>}
    {customCity && <p className="muted" role="status">Enter your city as you know it. It will be saved with your profile.</p>}
    <label>College and campus
      <input required={required} maxLength={160} value={value.college} list={id + '-colleges'}
        onChange={event => onChange({ ...value, college: event.target.value })}
        placeholder="Enter your college and branch" autoComplete="organization" />
    </label>
    <datalist id={id + '-colleges'}>
      {suggestion?.startsWith('Birla Institute of Technology') && !suggestion.includes('Science')
        ? ['Mesra', 'Patna', 'Jaipur', 'Deoghar'].map(branch => <option key={branch} value={'Birla Institute of Technology, ' + branch} />)
        : suggestion && <option value={suggestion} />}
    </datalist>
    {suggestion && <div className="campus-suggestion">
      <p className="muted">Your email suggests {suggestion}. Confirm or edit the college and branch. Shared email domains cannot identify your campus.</p>
      <button type="button" className="text-button" onClick={() => onChange({ ...value, college: suggestion })}>Use suggested college</button>
    </div>}
  </fieldset>;
}

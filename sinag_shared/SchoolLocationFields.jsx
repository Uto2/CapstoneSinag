import { useEffect, useId, useRef, useState } from 'react';
import directory from './deped_offices.json';

export function LocationDropdown({ id, name, value, options, prompt, disabled, onChange }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (event) => { if (!root.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const choose = (option) => { onChange(option); setOpen(false); };
  return <div className="location-dropdown" ref={root}>
    <input type="hidden" name={name} value={value} />
    <button id={id} type="button" className="location-dropdown-trigger" aria-haspopup="listbox"
      aria-expanded={open} aria-controls={`${id}-options`} disabled={disabled}
      onClick={() => { setActive(Math.max(0, options.indexOf(value))); setOpen(!open); }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') { setOpen(false); return; }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          setOpen(true);
          setActive((index) => Math.max(0, Math.min(options.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
        }
        if (event.key === 'Enter' && open && options[active]) { event.preventDefault(); choose(options[active]); }
      }}>
      <span className={value ? '' : 'location-dropdown-prompt'}>{value || prompt}</span><span aria-hidden="true">⌄</span>
    </button>
    {open && <div id={`${id}-options`} className="location-dropdown-options" role="listbox" aria-label={name}>
      {options.map((option, index) => <button type="button" role="option" aria-selected={value === option}
        className={index === active ? 'active' : ''} key={option}
        onMouseEnter={() => setActive(index)} onClick={() => choose(option)}>{option}</button>)}
    </div>}
  </div>;
}

export default function SchoolLocationFields({ region, division, onChange, readOnly = false, compact = false, shortLabels = false, dropdowns = false }) {
  const id = useId();
  const office = directory.regions.find((item) => item.name === region);
  const manual = (region && !office) || (division && !office?.divisions.includes(division));
  return (
    <div className={`school-location-fields${compact ? ' school-location-fields-compact' : ''}`}>
      <div className="school-field">
      <label className="school-field-label" htmlFor={`${id}-region`}>{shortLabels ? 'Region' : 'DepEd Region'}</label>
      {dropdowns ? (
        <LocationDropdown id={`${id}-region`} name="region" value={region} prompt="Select region" disabled={readOnly}
          options={directory.regions.map((item) => item.name)} onChange={(value) => onChange({ region: value, division: '' })} />
      ) : <>
        <input className="form-input" id={`${id}-region`} name="region" list={`${id}-regions`} value={region} required maxLength={100}
          readOnly={readOnly} aria-describedby={`${id}-region-help`} placeholder="Search or enter a region"
          onChange={(event) => onChange({ region: event.target.value, division: '' })} />
        <datalist id={`${id}-regions`}>{directory.regions.map((item) => <option key={item.name} value={item.name} />)}</datalist>
      </>}
      <small className="school-field-help" id={`${id}-region-help`}>Your regional education office.</small>
      </div>
      <div className="school-field">
      <label className="school-field-label" htmlFor={`${id}-division`}>{shortLabels ? 'Schools division' : 'Schools Division Office'}</label>
      {dropdowns ? (
        <LocationDropdown id={`${id}-division`} name="division" value={division}
          prompt={region ? 'Select division' : 'Select region first'} disabled={readOnly || !region}
          options={office?.divisions || []} onChange={(value) => onChange({ region, division: value })} />
      ) : <>
        <input className="form-input" id={`${id}-division`} name="division" list={`${id}-divisions`} value={division} required maxLength={150}
          readOnly={readOnly} aria-describedby={`${id}-division-help`} disabled={!region} placeholder={region ? 'Search or enter a division' : 'Select a region first'}
          onChange={(event) => onChange({ region, division: event.target.value })} />
        <datalist id={`${id}-divisions`}>{(office?.divisions || []).map((name) => <option key={name} value={name} />)}</datalist>
      </>}
      <small className="school-field-help" id={`${id}-division-help`}>The division responsible for your school.</small>
      </div>
      {manual && <p className="school-field-help school-location-notice" role="status">This typed location needs App Admin review.</p>}
    </div>
  );
}

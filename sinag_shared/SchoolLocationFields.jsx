import { useId } from 'react';
import directory from './deped_offices.json';

export default function SchoolLocationFields({ region, division, onChange, readOnly = false, compact = false }) {
  const id = useId();
  const office = directory.regions.find((item) => item.name === region);
  const manual = (region && !office) || (division && !office?.divisions.includes(division));
  return (
    <div className={`school-location-fields${compact ? ' school-location-fields-compact' : ''}`}>
      <div className="school-field">
      <label className="school-field-label" htmlFor={`${id}-region`}>DepEd Region</label>
      <input className="form-input" id={`${id}-region`} name="region" list={`${id}-regions`} value={region} required maxLength={100}
        readOnly={readOnly} aria-describedby={`${id}-region-help`} placeholder="Search or enter a region"
        onChange={(event) => onChange({ region: event.target.value, division: '' })} />
      <datalist id={`${id}-regions`}>{directory.regions.map((item) => <option key={item.name} value={item.name} />)}</datalist>
      <small className="school-field-help" id={`${id}-region-help`}>Your regional education office.</small>
      </div>
      <div className="school-field">
      <label className="school-field-label" htmlFor={`${id}-division`}>Schools Division Office</label>
      <input className="form-input" id={`${id}-division`} name="division" list={`${id}-divisions`} value={division} required maxLength={150}
        readOnly={readOnly} aria-describedby={`${id}-division-help`} disabled={!region} placeholder={region ? 'Search or enter a division' : 'Select a region first'}
        onChange={(event) => onChange({ region, division: event.target.value })} />
      <datalist id={`${id}-divisions`}>{(office?.divisions || []).map((name) => <option key={name} value={name} />)}</datalist>
      <small className="school-field-help" id={`${id}-division-help`}>The division responsible for your school.</small>
      </div>
      {manual && <p className="school-field-help school-location-notice" role="status">This typed location needs App Admin review.</p>}
    </div>
  );
}

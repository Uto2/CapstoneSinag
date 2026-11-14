import { passwordStrength } from './passwordStrength';
import { useId, useState } from 'react';

export default function WebPasswordField({ label, id, name = 'password', value, onChange, required = true, autoComplete = 'current-password', placeholder = 'Enter your password', minLength }) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const [visible, setVisible] = useState(false);
  return <div className="school-field auth-password-field">
    <label className="school-field-label" htmlFor={inputId}>{label}</label>
    <div className="auth-password-input">
      <input className="form-input" id={inputId} name={name} type={visible ? 'text' : 'password'}
        {...(value !== undefined ? { value } : {})} onChange={onChange} required={required} minLength={minLength}
        autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} placeholder={placeholder} />
      <button className="auth-password-toggle" type="button" aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        aria-pressed={visible} onClick={() => setVisible(current => !current)}>{visible ? 'Hide' : 'Show'}</button>
    </div>
  </div>;
}

export function PasswordRequirements({ password = '', confirmation = '' }) {
  const strength = passwordStrength(password);
  return <div className="auth-password-guidance">
    <strong style={{ color: strength.color }}>{strength.label}</strong>
    <div className="password-strength-bar" role="progressbar" aria-label="Password strength"
      aria-valuemin={0} aria-valuemax={5} aria-valuenow={strength.score} aria-valuetext={strength.label}>
      {strength.checks.map((check, index) => <span key={check.label}
        style={index < strength.score ? { backgroundColor: strength.color } : undefined} />)}
    </div>
    <div className="password-strength-checks">
      {strength.checks.map(check => <span key={check.label} className={check.met ? 'present' : ''}
        aria-label={check.label + (check.met ? ', present' : ', missing')}>
        <span aria-hidden="true">{check.met ? '✓' : '○'}</span> {check.label}
      </span>)}
    </div>
    {confirmation && <p role="status">{password === confirmation ? 'Passwords match' : 'Passwords do not match yet'}</p>}
  </div>;
}

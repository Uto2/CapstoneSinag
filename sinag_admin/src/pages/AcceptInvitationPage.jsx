import WebPasswordField, { PasswordRequirements } from '../../../sinag_shared/WebPasswordField';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { School, Mail, ShieldCheck, AlertCircle } from 'lucide-react';
import api from '../api';
import logo from '../assets/logo-symbol.svg';
import SchoolLocationFields from '../../../sinag_shared/SchoolLocationFields';

export default function AcceptInvitationPage() {
  const [token] = useState(
    () => new URLSearchParams(window.location.hash.slice(1)).get('token') || ''
  );
  const [invitation, setInvitation] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [location, setLocation] = useState({ region: '', division: '' });
  const navigate = useNavigate();

  useEffect(() => {
    api
      .post('/api/v1/admin/invitations/accept/', { token, preview: true })
      .then(({ data }) => {
        setInvitation(data);
        setLocation({ region: data.region || '', division: data.division || '' });
      })
      .catch((err) =>
        setError(err.response?.data?.error || 'Unable to verify invitation link.')
      );
  }, [token]);

  async function submit(event) {
    event.preventDefault();
    if (password !== confirmation) {
      setError('Enter the same password in both fields.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/api/v1/admin/invitations/accept/', {
        ...Object.fromEntries(new FormData(event.currentTarget)),
        token,
      });
      localStorage.setItem('sinag_admin_token', data.access);
      localStorage.setItem('sinag_admin_refresh_token', data.refresh);
      localStorage.setItem('sinag_admin_username', invitation.email);
      window.history.replaceState(null, '', window.location.pathname);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to activate school admin account.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '40px 20px',
        background: 'var(--bg-base)',
      }}
    >
      <main className="section-card" style={{ maxWidth: 560, width: '100%', margin: 0, padding: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 22 }}>
          <img className="sinag-brand-image"
            src={logo}
            alt="SINAG"
            style={{ width: 36, height: 36, borderRadius: 9, objectFit: 'contain' }}
          />
          <div>
            <div style={{ fontWeight: 800, fontSize: 17 }}>SINAG Admin Studio</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              School Onboarding &amp; Activation
            </div>
          </div>
        </div>

        <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 6 }}>
          Set Up School Admin Account
        </h1>
        <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginBottom: 20 }}>
          Complete your school registration details and set a password to activate your portal.
        </p>

        {invitation ? (
          <>
            <div
              style={{
                background: 'var(--bg-darker)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                padding: '12px 14px',
                marginBottom: 20,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                fontSize: 13,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <School size={14} style={{ color: 'var(--blue)' }} />
                <span style={{ color: 'var(--text-secondary)' }}>School:</span>
                <strong>{invitation.school}</strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Mail size={14} style={{ color: 'var(--cyan)' }} />
                <span style={{ color: 'var(--text-secondary)' }}>Official Email:</span>
                <strong>{invitation.email}</strong>
              </div>
            </div>

            <form className="school-form" onSubmit={submit}>
              <fieldset className="school-form-section">
                <legend>School details</legend>
                <div className="school-form-grid">
                  <div className="school-field school-field-wide">
                    <label className="school-field-label" htmlFor="school_code">DepEd School ID</label>
                    <input className="form-input" id="school_code" name="school_code" defaultValue={invitation.school_code || ''}
                      readOnly={Boolean(invitation.school_code)} required pattern="[0-9]{6}" maxLength={6} inputMode="numeric"
                      aria-describedby="school-code-help" placeholder="e.g. 301234" />
                    <small className="school-field-help" id="school-code-help">Your school’s permanent six-digit identifier, found on official school records.</small>
                  </div>
                  <SchoolLocationFields {...location} onChange={setLocation} readOnly={Boolean(invitation.school_code)} />
                  {invitation.school_code && <p className="school-field-help school-field-wide">Contact App Admin if these approved details need correction.</p>}
                </div>
              </fieldset>
              <fieldset className="school-form-section">
                <legend>Secure your account</legend>
                <WebPasswordField label="New password" name="password" value={password} autoComplete="new-password"
                  onChange={(event) => setPassword(event.target.value)} placeholder="Create a private password" />
                <WebPasswordField label="Confirm password" name="confirm_password" value={confirmation} autoComplete="new-password"
                  onChange={(event) => setConfirmation(event.target.value)} placeholder="Re-enter your password" />
                <PasswordRequirements requirements={invitation.password_requirements} password={password} confirmation={confirmation} />
              </fieldset>

              {error && (
                <div className="alert-banner error" role="alert">
                  <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary btn-full"
                style={{ padding: '11px 16px', marginTop: 6 }}
                disabled={busy}
              >
                <ShieldCheck size={16} />{' '}
                {busy ? 'Activating Account...' : 'Activate Admin Account'}
              </button>
            </form>
          </>
        ) : (
          !error && (
            <div
              style={{
                padding: '28px 0',
                textAlign: 'center',
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
              }}
            >
              <span className="spinner" />
              <span>Verifying school invitation...</span>
            </div>
          )
        )}

        {error && !invitation && (
          <div>
            <div className="alert-banner error" role="alert">
              <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-full"
              onClick={() => navigate('/login')}
            >
              Return to Sign In
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

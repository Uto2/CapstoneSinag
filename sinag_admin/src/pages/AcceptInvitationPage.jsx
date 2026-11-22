import WebPasswordField, { PasswordRequirements } from '../../../sinag_shared/WebPasswordField';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { School, Mail, ShieldCheck, AlertCircle, Sun, Moon, ArrowLeft } from 'lucide-react';
import api from '../api';
import SinagSolarBackdrop from '../components/SinagSolarBackdrop';
import logo from '../assets/logo-symbol.svg';
import SchoolLocationFields from '../../../sinag_shared/SchoolLocationFields';

function getInitialDark() {
  try {
    const unified = localStorage.getItem('sinag_appadmin_theme');
    if (unified === 'light' || unified === 'dark') return unified === 'dark';
    return localStorage.getItem('sinag_admin_dark_mode') !== 'false';
  } catch {
    return true;
  }
}

export default function AcceptInvitationPage() {
  const [token] = useState(
    () => new URLSearchParams(window.location.hash.slice(1)).get('token') || ''
  );
  const [isDark, setIsDark] = useState(getInitialDark);
  const [invitation, setInvitation] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [location, setLocation] = useState({ region: '', division: '' });
  const navigate = useNavigate();

  function toggleTheme() {
    const nextDark = !isDark;
    const nextTheme = nextDark ? 'dark' : 'light';
    setIsDark(nextDark);
    try {
      localStorage.setItem('sinag_admin_dark_mode', String(nextDark));
      localStorage.setItem('sinag_appadmin_theme', nextTheme);
    } catch {
      /* Ignore storage restrictions */
    }
    document.documentElement.dataset.theme = nextTheme;
  }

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
      localStorage.setItem('sinag_admin_email', invitation.email);
      window.history.replaceState(null, '', window.location.pathname);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const data = err.response?.data;
      const listErr =
        data && typeof data === 'object'
          ? Object.values(data).find((v) => Array.isArray(v) && v.length)
          : null;
      setError(
        data?.error ||
          (listErr ? listErr.join(' ') : null) ||
          'Unable to activate school admin account.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <SinagSolarBackdrop subtle={false} />

      <main className="auth-card auth-card-wide">
        <div className="auth-topbar">
          <div className="auth-brand">
            <div className="brand-orb-badge" style={{ width: 38, height: 38 }}>
              <img className="sinag-brand-image" src={logo} alt="SINAG" style={{ width: '100%', height: '100%' }} />
            </div>
            <div>
              <div className="auth-brand-title">
                <span>SINAG</span>
                <span className="auth-brand-pill">ONBOARDING</span>
              </div>
              <div className="auth-brand-sub">School Workspace Activation</div>
            </div>
          </div>

          <div className="auth-topbar-actions">
            <button
              type="button"
              className="topbar-icon-btn"
              onClick={toggleTheme}
              title={isDark ? 'Switch to Light Studio theme' : 'Switch to Dark Obsidian theme'}
              aria-label="Toggle color theme"
            >
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => window.location.replace('/?signin=1')}
            >
              <ArrowLeft size={14} /> Sign In
            </button>
          </div>
        </div>

        <div className="auth-heading">
          <h1 className="auth-card-title">Set Up School Admin Account</h1>
          <p className="auth-card-subtitle">
            Confirm your DepEd school details and set a private password to activate your school workspace.
          </p>
        </div>

        {invitation ? (
          <>
            <div className="auth-info-summary">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <School size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                <span style={{ color: 'var(--text-secondary)' }}>School:</span>
                <strong>{invitation.school}</strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Mail size={15} style={{ color: 'var(--cyan)', flexShrink: 0 }} />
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
                    <input
                      className="form-input"
                      id="school_code"
                      name="school_code"
                      defaultValue={invitation.school_code || ''}
                      readOnly={Boolean(invitation.school_code)}
                      required
                      pattern="[0-9]{6}"
                      maxLength={6}
                      inputMode="numeric"
                      aria-describedby="school-code-help"
                      placeholder="e.g. 301234"
                    />
                    <small className="school-field-help" id="school-code-help">
                      Your school&rsquo;s permanent six-digit identifier, found on official school records.
                    </small>
                  </div>
                  <SchoolLocationFields {...location} onChange={setLocation} readOnly={Boolean(invitation.school_code)} />
                  {invitation.school_code && (
                    <p className="school-field-help school-field-wide">
                      Contact App Admin if these approved details need correction.
                    </p>
                  )}
                </div>
              </fieldset>
              <fieldset className="school-form-section">
                <legend>Secure your account</legend>
                <WebPasswordField
                  label="New password"
                  name="password"
                  value={password}
                  autoComplete="new-password"
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Create a private password"
                />
                <WebPasswordField
                  label="Confirm password"
                  name="confirm_password"
                  value={confirmation}
                  autoComplete="new-password"
                  onChange={(event) => setConfirmation(event.target.value)}
                  placeholder="Re-enter your password"
                />
                <PasswordRequirements
                  requirements={invitation.password_requirements}
                  password={password}
                  confirmation={confirmation}
                />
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
                style={{ padding: '12px 16px', marginTop: 6 }}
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
                padding: '32px 0',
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
              className="btn btn-primary btn-full"
              style={{ padding: '12px 16px' }}
              onClick={() => window.location.replace('/?signin=1')}
            >
              Return to Sign In
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

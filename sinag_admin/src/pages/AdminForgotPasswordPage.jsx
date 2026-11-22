import WebPasswordField, { PasswordRequirements } from '../../../sinag_shared/WebPasswordField';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mail,
  Hash,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  KeyRound,
  Send,
  RefreshCw,
  Sun,
  Moon,
  LogIn,
} from 'lucide-react';
import api, { hasAdminSession } from '../api';
import SinagSolarBackdrop from '../components/SinagSolarBackdrop';
import logo from '../assets/logo-symbol.svg';

function extractErrorMessage(err, fallback) {
  const data = err?.response?.data;
  if (data && typeof data === 'object') {
    if (typeof data.error === 'string' && data.error) return data.error;
    if (typeof data.detail === 'string' && data.detail) return data.detail;
    if (Array.isArray(data.new_password) && data.new_password.length) {
      return data.new_password.join(' ');
    }
    const firstList = Object.values(data).find((v) => Array.isArray(v) && v.length);
    if (firstList) return firstList.join(' ');
  }
  return fallback;
}

function getInitialEmail() {
  try {
    const storedEmail = localStorage.getItem('sinag_admin_email');
    if (storedEmail && storedEmail.includes('@')) return storedEmail.trim();
    const storedUser = localStorage.getItem('sinag_admin_username');
    if (storedUser && storedUser.includes('@')) return storedUser.trim();
  } catch {
    /* Ignore storage access issues */
  }
  return '';
}

function getInitialDark() {
  try {
    const unified = localStorage.getItem('sinag_appadmin_theme');
    if (unified === 'light' || unified === 'dark') return unified === 'dark';
    return localStorage.getItem('sinag_admin_dark_mode') !== 'false';
  } catch {
    return true;
  }
}

export default function AdminForgotPasswordPage() {
  const navigate = useNavigate();
  const signedIn = hasAdminSession();
  const [isDark, setIsDark] = useState(getInitialDark);

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [email, setEmail] = useState(getInitialEmail);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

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

  function handleReturn() {
    if (signedIn) {
      navigate('/settings');
    } else {
      window.location.replace('/?signin=1');
    }
  }

  async function handleRequestOTP(e) {
    if (e) e.preventDefault();
    const cleanedEmail = email.trim();
    if (!cleanedEmail) {
      setError('Enter your registered administrator email address.');
      return;
    }
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await api.post('/api/v1/auth/request-password-reset/', {
        email: cleanedEmail,
        role: 'admin',
      });
      setEmail(cleanedEmail);
      setMessage(res.data?.message || 'A 6-digit verification code has been sent to your email.');
      setStep(2);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to request reset code.'));
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmReset(e) {
    e.preventDefault();
    const cleanedOtp = otp.replace(/\D/g, '');
    if (cleanedOtp.length < 6) {
      setError('Enter the complete 6-digit verification code.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await api.post('/api/v1/auth/confirm-password-reset/', {
        email: email.trim(),
        role: 'admin',
        otp: cleanedOtp,
        new_password: newPassword,
      });
      setMessage(res.data?.message || 'Your password has been updated.');
      setStep(3);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to reset password. Verify the OTP code and password rules.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      <SinagSolarBackdrop subtle={false} />

      <div className="auth-card">
        <div className="auth-topbar">
          <div className="auth-brand">
            <div className="brand-orb-badge" style={{ width: 38, height: 38 }}>
              <img className="sinag-brand-image" src={logo} alt="SINAG" style={{ width: '100%', height: '100%' }} />
            </div>
            <div>
              <div className="auth-brand-title">
                <span>SINAG</span>
                <span className="auth-brand-pill">ADMIN</span>
              </div>
              <div className="auth-brand-sub">Account Recovery</div>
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
              onClick={handleReturn}
            >
              <ArrowLeft size={14} /> {signedIn ? 'Settings' : 'Sign In'}
            </button>
          </div>
        </div>

        <div className="auth-heading">
          <div className="auth-heading-row">
            <span className="auth-icon-badge" aria-hidden="true">
              <KeyRound size={19} />
            </span>
            <div>
              <h1 className="auth-card-title">
                {step === 1
                  ? 'Reset Admin Password'
                  : step === 2
                    ? 'Verify 6-Digit Code'
                    : 'Password Updated'}
              </h1>
              <p className="auth-card-subtitle">
                {step === 1
                  ? 'Enter your registered administrator email to receive a 6-digit verification code.'
                  : step === 2
                    ? `Enter the code sent to ${email} and create a new password.`
                    : 'Your administrator password has been updated securely.'}
              </p>
            </div>
          </div>
        </div>

        <div className="auth-stepper" aria-label="Password reset progress">
          {[
            { num: 1, label: 'Email' },
            { num: 2, label: 'Verify' },
            { num: 3, label: 'Done' },
          ].map((item) => (
            <div
              key={item.num}
              className={`auth-step-pill${
                step === item.num ? ' active' : step > item.num ? ' done' : ''
              }`}
            >
              <span className="auth-step-num">{step > item.num ? '✓' : item.num}</span>
              <span>{item.label}</span>
            </div>
          ))}
        </div>

        {step === 1 && (
          <form onSubmit={handleRequestOTP}>
            <div className="form-group">
              <label className="form-label" htmlFor="reset-email">
                Administrator Email Address
              </label>
              <div className="auth-input-wrap">
                <Mail size={16} className="auth-input-icon" aria-hidden="true" />
                <input
                  id="reset-email"
                  className="form-input"
                  type="email"
                  autoComplete="email"
                  placeholder="admin@school.edu.ph"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  style={{ paddingLeft: 40, paddingTop: 11, paddingBottom: 11 }}
                />
              </div>
            </div>

            {error && (
              <div className="alert-banner error" role="alert">
                <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary btn-full"
              disabled={loading || !email.trim()}
              style={{ padding: '12px 16px', marginTop: 4 }}
            >
              <Send size={15} />
              {loading ? 'Sending Reset Code...' : 'Send 6-Digit Reset Code'}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleConfirmReset}>
            {message && (
              <div className="alert-banner success" role="status">
                <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{message}</span>
              </div>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="reset-otp">
                6-Digit Verification Code
              </label>
              <div className="auth-input-wrap">
                <Hash size={16} className="auth-input-icon" aria-hidden="true" />
                <input
                  id="reset-otp"
                  className="form-input mono auth-otp-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                  style={{ paddingLeft: 40 }}
                />
              </div>
              <div className="auth-inline-actions">
                <button
                  type="button"
                  className="auth-link-btn"
                  disabled={loading}
                  onClick={handleRequestOTP}
                >
                  <RefreshCw size={13} /> Resend code
                </button>
                <button
                  type="button"
                  className="auth-link-btn muted"
                  disabled={loading}
                  onClick={() => {
                    setError('');
                    setMessage('');
                    setOtp('');
                    setStep(1);
                  }}
                >
                  Change email
                </button>
              </div>
            </div>

            <WebPasswordField
              label="New password"
              id="reset-new-password"
              name="new_password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="Create a private password"
            />
            <WebPasswordField
              label="Confirm new password"
              id="reset-confirm-password"
              name="confirm_password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Re-enter your new password"
            />
            <PasswordRequirements password={newPassword} confirmation={confirmPassword} />

            {error && (
              <div className="alert-banner error" role="alert">
                <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary btn-full"
              disabled={loading || otp.length < 6 || !newPassword || !confirmPassword}
              style={{ padding: '12px 16px', marginTop: 4 }}
            >
              <KeyRound size={15} />
              {loading ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        )}

        {step === 3 && (
          <div className="auth-success-panel">
            <div className="auth-success-badge" aria-hidden="true">
              <CheckCircle2 size={28} />
            </div>
            <h2 className="auth-success-title">You&apos;re all set</h2>
            <p className="auth-card-subtitle" style={{ marginBottom: 22 }}>
              The password for <strong>{email}</strong> has been updated. Use your new password the next time you sign in.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={() => (signedIn ? navigate('/dashboard') : window.location.replace('/?signin=1'))}
              style={{ padding: '12px 16px' }}
            >
              <LogIn size={15} />
              {signedIn ? 'Return to School Dashboard' : 'Continue to Sign In'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

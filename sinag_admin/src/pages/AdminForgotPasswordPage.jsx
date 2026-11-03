import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, Key, Hash, AlertTriangle, CheckCircle, ArrowLeft } from 'lucide-react';
import api from '../api';
import logo from '../assets/logo-symbol.svg';

export default function AdminForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');

  async function handleRequestOTP(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await api.post('/api/v1/auth/request-password-reset/', {
        email,
        role: 'admin',
      });
      setMessage(res.data.message);
      setStep(2);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to request reset code.');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmReset(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await api.post('/api/v1/auth/confirm-password-reset/', {
        email,
        role: 'admin',
        otp,
        new_password: newPassword,
      });
      setMessage(res.data.message);
      setStep(3);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to reset password. Verify the OTP code.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        minHeight: '100vh',
        background: 'var(--bg-base)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '40px 20px',
      }}
    >
      <div className="section-card" style={{ width: '100%', maxWidth: 440, padding: 32, marginBottom: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 24,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img className="sinag-brand-image"
              src={logo}
              alt="SINAG"
              style={{ width: 34, height: 34, borderRadius: 9, objectFit: 'contain' }}
            />
            <span style={{ fontWeight: 800, fontSize: 17 }}>SINAG Admin</span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => navigate('/login')}
          >
            <ArrowLeft size={14} /> Sign In
          </button>
        </div>

        <div style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 6 }}>
            {step === 1
              ? 'Reset Admin Password'
              : step === 2
                ? 'Verify 6-Digit Code'
                : 'Password Updated'}
          </h2>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
            {step === 1
              ? 'Enter your registered school admin email address to receive a 6-digit verification code.'
              : step === 2
                ? `Enter the 6-digit code sent to ${email} and choose a new password.`
                : 'Your school admin password has been updated.'}
          </p>
        </div>

        {step === 1 && (
          <form onSubmit={handleRequestOTP}>
            <div className="form-group">
              <label className="form-label" htmlFor="reset-email">
                Email Address
              </label>
              <div style={{ position: 'relative' }}>
                <Mail
                  size={16}
                  style={{
                    position: 'absolute',
                    left: 13,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                  }}
                />
                <input
                  id="reset-email"
                  className="form-input"
                  type="email"
                  placeholder="admin@school.edu.ph"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  style={{ paddingLeft: 38, paddingTop: 11, paddingBottom: 11 }}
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
              disabled={loading}
              style={{ padding: '11px 16px', marginTop: 6 }}
            >
              {loading ? 'Sending Code...' : 'Send Reset Code'}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleConfirmReset}>
            {message && (
              <div className="alert-banner success" role="status">
                <CheckCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{message}</span>
              </div>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="reset-otp">
                6-Digit Verification Code
              </label>
              <div style={{ position: 'relative' }}>
                <Hash
                  size={16}
                  style={{
                    position: 'absolute',
                    left: 13,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                  }}
                />
                <input
                  id="reset-otp"
                  className="form-input mono"
                  type="text"
                  maxLength={6}
                  placeholder="123456"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  required
                  style={{
                    paddingLeft: 38,
                    fontSize: 16,
                    letterSpacing: '0.18em',
                  }}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reset-new-password">
                New Password
              </label>
              <div style={{ position: 'relative' }}>
                <Key
                  size={16}
                  style={{
                    position: 'absolute',
                    left: 13,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                  }}
                />
                <input
                  id="reset-new-password"
                  className="form-input"
                  type="password"
                  placeholder="••••••••••••"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  style={{ paddingLeft: 38 }}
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
              disabled={loading || otp.length < 6 || newPassword.length < 6}
              style={{ padding: '11px 16px', marginTop: 6 }}
            >
              {loading ? 'Updating Password...' : 'Reset Password'}
            </button>
          </form>
        )}

        {step === 3 && (
          <div>
            <div className="alert-banner success" role="status">
              <CheckCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>Your password has been reset. You can now sign in with your new password.</span>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={() => navigate('/login')}
              style={{ padding: '11px 16px' }}
            >
              Return to Sign In
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

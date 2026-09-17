import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, Key, Hash, AlertTriangle, CheckCircle, ArrowLeft } from 'lucide-react';
import api from '../api';
import logo from '../assets/logo.png';

export default function AdminForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Step 1
  const [email, setEmail] = useState('');

  // Step 2
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');

  async function handleRequestOTP(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await api.post('/api/v1/auth/request-password-reset/', { email, role: 'admin' });
      setMessage(res.data.message);
      setStep(2);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to request OTP. Check network connection.');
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
      const res = await api.post('/api/v1/auth/confirm-password-reset/', { email, role: 'admin', otp, new_password: newPassword });
      setMessage(res.data.message);
      setStep(3);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to reset password. Check OTP.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg-base)', fontFamily: 'Inter, sans-serif' }}>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '48px 32px' }}>
        <div style={{ width: '100%', maxWidth: 420 }}>
          
          <button onClick={() => navigate('/login')} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', marginBottom: 32, fontSize: 14, fontWeight: 600 }}>
            <ArrowLeft size={16} /> Back to Login
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, position: 'relative', marginBottom: 24 }}>
            <img src={logo} alt="SINAG" style={{ width: 40, height: 40, borderRadius: 11, objectFit: 'contain', boxShadow: '0 4px 20px rgba(99,102,241,0.5), 0 0 30px rgba(99,102,241,0.25)' }} />
            <span style={{ fontWeight: 800, fontSize: 20, letterSpacing: '-0.02em' }}>SINAG Reset</span>
          </div>

          <div style={{ marginBottom: 36 }}>
            <h2 style={{ fontSize: 28, fontWeight: 900, margin: '0 0 8px', letterSpacing: '-0.02em' }}>
              {step === 1 ? 'Forgot Password' : step === 2 ? 'Verify OTP' : 'Success!'}
            </h2>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: 0 }}>
              {step === 1 ? "Enter your email address and we'll send you a 6-digit code." : 
               step === 2 ? `Enter the 6-digit code sent to ${email} along with your new password.` : 
               'Your password has been successfully reset!'}
            </p>
          </div>

          {step === 1 && (
            <form onSubmit={handleRequestOTP}>
              <div style={{ marginBottom: 18 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, letterSpacing: '0.03em', textTransform: 'uppercase' }}>
                  Email Address
                </label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none', display: 'flex', alignItems: 'center' }}><Mail size={18} /></span>
                  <input
                    type="email"
                    placeholder="admin@school.edu"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                    style={{
                      width: '100%', padding: '13px 14px 13px 44px',
                      background: 'var(--bg-card)', border: '1px solid var(--border)',
                      borderRadius: 12, color: 'var(--text-primary)', fontSize: 14,
                      fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box',
                      transition: 'border-color 0.2s',
                    }}
                    onFocus={e => e.target.style.borderColor = 'var(--blue)'}
                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                  />
                </div>
              </div>

              {error && (
                <div style={{ marginTop: 14, padding: '12px 16px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, fontSize: 14, color: 'var(--red)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertTriangle size={18} /> {error}
                </div>
              )}

              <button type="submit" disabled={loading} style={{ width: '100%', marginTop: 22, padding: '14px', fontSize: 15, fontWeight: 700, fontFamily: 'inherit', background: loading ? 'rgba(99,102,241,0.4)' : 'linear-gradient(135deg, #3b82f6, #6366f1)', border: 'none', borderRadius: 12, color: '#fff', cursor: loading ? 'not-allowed' : 'pointer', transition: 'all 0.2s', boxShadow: loading ? 'none' : '0 4px 14px rgba(99,102,241,0.4)' }}>
                {loading ? 'Sending...' : 'Send Reset Code'}
              </button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleConfirmReset}>
              {message && (
                <div style={{ marginBottom: 18, padding: '12px 16px', background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 10, fontSize: 14, color: 'var(--green)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CheckCircle size={18} /> {message}
                </div>
              )}

              <div style={{ marginBottom: 18 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, letterSpacing: '0.03em', textTransform: 'uppercase' }}>
                  6-Digit OTP Code
                </label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none', display: 'flex', alignItems: 'center' }}><Hash size={18} /></span>
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="123456"
                    value={otp}
                    onChange={e => setOtp(e.target.value)}
                    required
                    style={{ width: '100%', padding: '13px 14px 13px 44px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--text-primary)', fontSize: 18, letterSpacing: '0.2em', fontFamily: 'monospace', outline: 'none', boxSizing: 'border-box', transition: 'border-color 0.2s' }}
                    onFocus={e => e.target.style.borderColor = 'var(--blue)'}
                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                  />
                </div>
              </div>

              <div style={{ marginBottom: 18 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, letterSpacing: '0.03em', textTransform: 'uppercase' }}>
                  New Password
                </label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none', display: 'flex', alignItems: 'center' }}><Key size={18} /></span>
                  <input
                    type="password"
                    placeholder="••••••••••••"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    required
                    style={{ width: '100%', padding: '13px 14px 13px 44px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--text-primary)', fontSize: 14, outline: 'none', boxSizing: 'border-box', transition: 'border-color 0.2s' }}
                    onFocus={e => e.target.style.borderColor = 'var(--blue)'}
                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                  />
                </div>
              </div>

              {error && (
                <div style={{ marginTop: 14, padding: '12px 16px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, fontSize: 14, color: 'var(--red)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertTriangle size={18} /> {error}
                </div>
              )}

              <button type="submit" disabled={loading || otp.length < 6 || newPassword.length < 6} style={{ width: '100%', marginTop: 22, padding: '14px', fontSize: 15, fontWeight: 700, fontFamily: 'inherit', background: (loading || otp.length < 6 || newPassword.length < 6) ? 'rgba(99,102,241,0.4)' : 'linear-gradient(135deg, #3b82f6, #6366f1)', border: 'none', borderRadius: 12, color: '#fff', cursor: (loading || otp.length < 6 || newPassword.length < 6) ? 'not-allowed' : 'pointer', transition: 'all 0.2s', boxShadow: (loading || otp.length < 6 || newPassword.length < 6) ? 'none' : '0 4px 14px rgba(99,102,241,0.4)' }}>
                {loading ? 'Resetting...' : 'Reset Password'}
              </button>
            </form>
          )}

          {step === 3 && (
            <div>
              <div style={{ marginBottom: 24, padding: '16px', background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 10, color: 'var(--green)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                <CheckCircle size={48} />
                <span style={{ fontSize: 16, fontWeight: 600, textAlign: 'center' }}>Your password has been successfully reset!</span>
              </div>
              <button onClick={() => navigate('/login')} style={{ width: '100%', padding: '14px', fontSize: 15, fontWeight: 700, fontFamily: 'inherit', background: 'linear-gradient(135deg, #3b82f6, #6366f1)', border: 'none', borderRadius: 12, color: '#fff', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 14px rgba(99,102,241,0.4)' }}>
                Return to Login
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

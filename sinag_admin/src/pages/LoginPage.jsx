import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { User, Key, Eye, EyeOff, AlertTriangle, Lock } from 'lucide-react';

export default function LoginPage() {
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [twoFa, setTwoFa] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/api/v1/auth/login/', { username: adminId, password });
      localStorage.setItem('sinag_admin_token', res.data.access);
      localStorage.setItem('sinag_admin_username', adminId);
      navigate('/dashboard');
    } catch {
      setError('Invalid credentials. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{
      minHeight: '100vh', display: 'flex',
      background: 'var(--bg-base)', fontFamily: 'Inter, sans-serif',
    }}>
      {/* ── Left Brand Panel ── */}
      <div style={{
        flex: '0 0 42%', display: 'flex', flexDirection: 'column',
        justifyContent: 'space-between', padding: '48px 52px',
        background: 'linear-gradient(160deg, rgba(59,130,246,0.12) 0%, rgba(99,102,241,0.08) 50%, transparent 100%)',
        borderRight: '1px solid var(--border)',
        position: 'relative', overflow: 'hidden',
      }}>
        {/* Background glow orbs */}
        <div style={{ position: 'absolute', top: -80, left: -80, width: 300, height: 300, borderRadius: '50%', background: 'radial-gradient(circle, rgba(59,130,246,0.15) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', bottom: 40, right: -60, width: 250, height: 250, borderRadius: '50%', background: 'radial-gradient(circle, rgba(99,102,241,0.12) 0%, transparent 70%)', pointerEvents: 'none' }} />

        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, position: 'relative' }}>
          <div style={{
            width: 40, height: 40, borderRadius: 11,
            background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 900, color: '#fff', fontSize: 20,
            boxShadow: '0 4px 20px rgba(99,102,241,0.5)',
          }}>S</div>
          <span style={{ fontWeight: 800, fontSize: 20, letterSpacing: '-0.02em' }}>SINAG</span>
        </div>

        {/* Center content */}
        <div style={{ position: 'relative' }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '5px 14px', borderRadius: 99,
            border: '1px solid rgba(34,211,238,0.3)',
            background: 'rgba(34,211,238,0.07)',
            fontSize: 11, color: 'var(--cyan)', fontWeight: 700,
            letterSpacing: '0.07em', marginBottom: 24,
          }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--cyan)', display: 'inline-block', boxShadow: '0 0 6px var(--cyan)' }} />
            SYSTEM ONLINE · v1.0
          </div>

          <h1 style={{ fontSize: 38, fontWeight: 900, lineHeight: 1.1, margin: '0 0 16px', letterSpacing: '-0.03em' }}>
            The Future of<br />
            <span style={{
              background: 'linear-gradient(135deg, #3b82f6, #a855f7)',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            }}>Math Education.</span>
          </h1>
          <p style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.7, margin: 0, maxWidth: 320 }}>
            Powered by Bayesian Knowledge Tracing and Google Gemini. Built for educators who believe in data-driven, personalized learning.
          </p>

          {/* Feature pills */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 28 }}>
            {['🧠 BKT Mastery', 'AI Hints', '🎮 Gamification', 'Analytics'].map(tag => (
              <span key={tag} style={{
                padding: '7px 14px', borderRadius: 99, fontSize: 13, fontWeight: 600,
                background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                color: 'var(--text-secondary)',
              }}>{tag}</span>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div style={{ fontSize: 12, color: 'var(--text-muted)', position: 'relative' }}>
          © 2025 SINAG Math Education · Secured Admin Portal
        </div>
      </div>

      {/* ── Right Login Panel ── */}
      <div style={{
        flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '48px 32px',
      }}>
        <div style={{ width: '100%', maxWidth: 420 }}>
          {/* Header */}
          <div style={{ marginBottom: 36 }}>
            <h2 style={{ fontSize: 28, fontWeight: 900, margin: '0 0 8px', letterSpacing: '-0.02em' }}>
              Welcome back
            </h2>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: 0 }}>
              Sign in to your admin account to continue.
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleLogin}>
            {/* Admin ID */}
            <div style={{ marginBottom: 18 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, letterSpacing: '0.03em', textTransform: 'uppercase' }}>
                Admin ID
              </label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none', display: 'flex', alignItems: 'center' }}><User size={18} /></span>
                <input
                  placeholder="admin.svc.001"
                  value={adminId}
                  onChange={e => setAdminId(e.target.value)}
                  autoComplete="username"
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

            {/* Password */}
            <div style={{ marginBottom: 18 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, letterSpacing: '0.03em', textTransform: 'uppercase' }}>
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none', display: 'flex', alignItems: 'center' }}><Key size={18} /></span>
                <input
                  type={showPw ? 'text' : 'password'}
                  placeholder="••••••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  style={{
                    width: '100%', padding: '13px 44px 13px 44px',
                    background: 'var(--bg-card)', border: '1px solid var(--border)',
                    borderRadius: 12, color: 'var(--text-primary)', fontSize: 14,
                    fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box',
                    letterSpacing: showPw ? 'normal' : '0.12em',
                    transition: 'border-color 0.2s',
                  }}
                  onFocus={e => e.target.style.borderColor = 'var(--blue)'}
                  onBlur={e => e.target.style.borderColor = 'var(--border)'}
                />
                {/* Show/hide toggle */}
                <button type="button" onClick={() => setShowPw(p => !p)} style={{
                  position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: 'var(--text-muted)', fontSize: 16, padding: 4,
                  transition: 'color 0.15s',
                }}
                  onMouseEnter={e => e.currentTarget.style.color = 'var(--text-primary)'}
                  onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                >{showPw ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </div>
            </div>

            {/* 2FA */}
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 18, marginBottom: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8, letterSpacing: '0.03em', textTransform: 'uppercase' }}>
                2FA Code
                <span style={{ fontSize: 10, color: 'var(--amber)', background: 'var(--amber-glow)', padding: '2px 8px', borderRadius: 4, fontWeight: 700, letterSpacing: '0.05em' }}>OPTIONAL</span>
              </label>
              <input
                placeholder="000000"
                value={twoFa}
                onChange={e => setTwoFa(e.target.value)}
                maxLength={6}
                style={{
                  width: '100%', padding: '13px 14px',
                  background: 'var(--bg-card)', border: '1px solid var(--border)',
                  borderRadius: 12, color: 'var(--text-primary)', fontSize: 18,
                  fontFamily: 'JetBrains Mono, monospace', outline: 'none', boxSizing: 'border-box',
                  letterSpacing: '0.4em', textAlign: 'center', transition: 'border-color 0.2s',
                }}
                onFocus={e => e.target.style.borderColor = 'var(--blue)'}
                onBlur={e => e.target.style.borderColor = 'var(--border)'}
              />
            </div>

            {/* Error */}
            {error && (
              <div style={{
                marginTop: 14, padding: '12px 16px',
                background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)',
                borderRadius: 10, fontSize: 14, color: 'var(--red)',
                display: 'flex', alignItems: 'center', gap: 8,
              }}>
                <AlertTriangle size={18} /> {error}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%', marginTop: 22, padding: '14px',
                fontSize: 15, fontWeight: 700, fontFamily: 'inherit',
                background: loading ? 'rgba(99,102,241,0.4)' : 'linear-gradient(135deg, #3b82f6, #6366f1)',
                border: 'none', borderRadius: 12, color: '#fff', cursor: loading ? 'not-allowed' : 'pointer',
                boxShadow: loading ? 'none' : '0 4px 20px rgba(99,102,241,0.4)',
                transition: 'all 0.2s',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
              }}
              onMouseEnter={e => { if (!loading) { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 6px 26px rgba(99,102,241,0.55)'; } }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = loading ? 'none' : '0 4px 20px rgba(99,102,241,0.4)'; }}
            >
              {loading ? (
                <>
                  <span style={{ width: 18, height: 18, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.8s linear infinite', display: 'inline-block' }} />
                  Authenticating...
                </>
              ) : <><Lock size={18} /> Access System</>}
            </button>
          </form>

          <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)', marginTop: 24 }}>
            Need access? Contact your system administrator.
          </p>
        </div>
      </div>
    </div>
  );
}

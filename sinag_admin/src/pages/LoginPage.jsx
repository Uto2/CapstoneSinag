import Turnstile, { turnstileEnabled } from '../components/Turnstile';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { jwtDecode } from 'jwt-decode';
import { motion } from 'motion/react';
import {
  User,
  Key,
  Eye,
  EyeOff,
  AlertTriangle,
  Lock,
  ArrowLeft,
  Building2,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import api from '../api';
import logo from '../assets/logo-symbol.svg';
import SinagSolarBackdrop from '../components/SinagSolarBackdrop';
import FloatingHeroSinagEmblem from '../components/FloatingHeroSinagEmblem';

export default function LoginPage() {
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const [challenge, setChallenge] = useState('');
  const [challengeReset, setChallengeReset] = useState(0);

  async function handleLogin(e) {
    e.preventDefault();
    if (loading || (turnstileEnabled && !challenge)) return;
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/api/v1/auth/school-admin/login/', {
        turnstile_token: challenge,
        username: adminId,
        password,
      });
      const claims = jwtDecode(res.data.access);
      if (claims.role !== 'admin' || claims.is_superuser) {
        setError('Please use a designated School Administrator account here. For platform-wide App Admin, visit the App Admin portal.');
        return;
      }
      localStorage.setItem('sinag_admin_token', res.data.access);
      localStorage.setItem('sinag_admin_refresh_token', res.data.refresh);
      localStorage.setItem('sinag_admin_username', adminId);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid credentials. Please verify your email/username and password or check if your 48-hour activation link was confirmed.');
    } finally {
      setLoading(false);
      setChallenge('');
      setChallengeReset(n => n + 1);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        background: 'var(--bg-base)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Volumetric Solar Backdrop */}
      <SinagSolarBackdrop subtle={false} />

      {/* Left Brand Panel */}
      <div
        style={{
          flex: '0 0 46%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '44px 52px',
          background: 'var(--glass-surface)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderRight: '1px solid var(--border)',
          position: 'relative',
          zIndex: 1,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <motion.div
              className="brand-orb-badge"
              style={{ width: 42, height: 42 }}
              whileHover={{ scale: 1.1, rotate: 6 }}
            >
              <img className="sinag-brand-image" src={logo} alt="SINAG Logo" style={{ width: 30, height: 30 }} />
            </motion.div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 18, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
                SINAG
              </div>
              <div style={{ fontSize: 11, color: 'var(--accent-cyan)', fontWeight: 700, letterSpacing: '0.04em' }}>
                SCHOOL ADMIN STUDIO
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => navigate('/')}
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}
          >
            <ArrowLeft size={14} /> Overview
          </button>
        </div>

        <div style={{ maxWidth: 440, margin: '32px 0' }}>
          {/* Floating Hero Emblem */}
          <FloatingHeroSinagEmblem
            badgeText="DEPED MATATAG GRADES 7–10"
            subText="Institutional Mathematics Workspace"
            size={88}
          />

          <h1
            style={{
              fontSize: 34,
              fontWeight: 800,
              lineHeight: 1.18,
              margin: '0 0 16px',
              letterSpacing: '-0.025em',
              color: 'var(--text-primary)',
            }}
          >
            School Administration &amp; Curriculum Control
          </h1>
          <p style={{ fontSize: 14.5, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
            Manage 12-digit student LRN rosters, provision math teacher accounts, inspect school-wide Bayesian Knowledge
            Tracing mastery matrices, and maintain verified MATATAG RAG documents.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 24 }}>
            {[
              '12-Digit LRN Provisioning',
              'BKT Mastery Matrix',
              'MATATAG Topics',
              'RAG Knowledge Base',
              'Human Review Queue',
            ].map((tag) => (
              <span
                key={tag}
                style={{
                  fontSize: 11.5,
                  padding: '4px 11px',
                  borderRadius: 99,
                  background: 'rgba(56, 189, 248, 0.1)',
                  border: '1px solid rgba(56, 189, 248, 0.22)',
                  color: 'var(--accent-cyan)',
                  fontWeight: 600,
                }}
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        {/* Onboarding Help Box */}
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 'var(--radius)',
            background: 'var(--bg-darker)',
            border: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Building2 size={16} style={{ color: 'var(--accent-amber)', flexShrink: 0 }} />
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              New school? Apply via <strong style={{ color: 'var(--text-primary)' }}>SINAG App Admin</strong>.
            </div>
          </div>
          <a
            href="http://localhost:5174"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              fontSize: 12,
              color: 'var(--accent-amber)',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <span>Apply</span>
            <ExternalLink size={11} />
          </a>
        </div>
      </div>

      {/* Right Sign-In Form Panel */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '48px 32px',
          position: 'relative',
          zIndex: 1,
        }}
      >
        <motion.div
          className="solar-card"
          style={{
            width: '100%',
            maxWidth: 440,
            padding: 36,
            boxShadow: '0 24px 60px -15px rgba(0,0,0,0.5)',
          }}
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.45 }}
        >
          <div style={{ marginBottom: 28 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 99,
                background: 'rgba(56, 189, 248, 0.12)',
                color: 'var(--accent-cyan)',
                fontSize: 11,
                fontWeight: 700,
                marginBottom: 10,
              }}
            >
              <Sparkles size={12} /> SECURE SCHOOL PORTAL
            </div>
            <h2 style={{ fontSize: 24, fontWeight: 800, marginBottom: 6, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
              Sign in to School Admin
            </h2>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Enter your verified school administrator credentials.
            </p>
          </div>

          <form onSubmit={handleLogin}>
            <div className="form-group" style={{ marginBottom: 18 }}>
              <label className="form-label" htmlFor="admin-username" style={{ fontWeight: 600 }}>
                School Admin Email or Username
              </label>
              <div style={{ position: 'relative' }}>
                <User
                  size={16}
                  style={{
                    position: 'absolute',
                    left: 14,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--accent-cyan)',
                  }}
                />
                <input
                  id="admin-username"
                  className="form-input"
                  placeholder="admin@school.edu.ph"
                  value={adminId}
                  onChange={(e) => setAdminId(e.target.value)}
                  autoComplete="username"
                  required
                  style={{
                    paddingLeft: 42,
                    paddingTop: 11,
                    paddingBottom: 11,
                    background: 'var(--bg-darker)',
                    border: '1px solid var(--border)',
                  }}
                />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label className="form-label" htmlFor="admin-password" style={{ marginBottom: 0, fontWeight: 600 }}>
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => navigate('/forgot-password')}
                  style={{
                    color: 'var(--accent-cyan)',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  Forgot password?
                </button>
              </div>
              <div style={{ position: 'relative' }}>
                <Key
                  size={16}
                  style={{
                    position: 'absolute',
                    left: 14,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--accent-cyan)',
                  }}
                />
                <input
                  id="admin-password"
                  className="form-input"
                  type={showPw ? 'text' : 'password'}
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  style={{
                    paddingLeft: 42,
                    paddingRight: 42,
                    paddingTop: 11,
                    paddingBottom: 11,
                    background: 'var(--bg-darker)',
                    border: '1px solid var(--border)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((p) => !p)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="alert-banner error" role="alert" style={{ marginBottom: 18 }}>
                <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </div>
            )}
            <Turnstile onToken={setChallenge} reset={challengeReset} />

            <button
              type="submit"
              className="btn btn-primary btn-full"
              disabled={loading || (turnstileEnabled && !challenge)}
              style={{
                padding: '12px 16px',
                fontSize: 14.5,
                fontWeight: 700,
                boxShadow: '0 4px 16px rgba(56, 189, 248, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              {loading ? (
                <>
                  <span className="spinner" style={{ width: 16, height: 16, borderTopColor: '#fff' }} />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <>
                  <Lock size={15} />
                  <span>Sign In to School Studio</span>
                </>
              )}
            </button>
          </form>

          <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)', marginTop: 22 }}>
            Single-Use 48-Hour Setup Link? Ensure you have clicked the link emailed to your institutional inbox to confirm your school code.
          </p>
        </motion.div>
      </div>
    </div>
  );
}

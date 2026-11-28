import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { jwtDecode } from 'jwt-decode';
import {
  User,
  Shield,
  BrainCircuit,
  Save,
  School,
  Sun,
  Moon,
  CheckCircle2,
  KeyRound,
  LogOut,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../components/Layout';
import api, { logoutAdminSession, redirectToLanding } from '../api';

export default function SettingsPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState(
    localStorage.getItem('sinag_admin_username') || 'School Admin'
  );
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [profileBio, setProfileBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('general');
  const [schoolInfo, setSchoolInfo] = useState(null);

  const [email, setEmail] = useState(
    localStorage.getItem('sinag_admin_email') || ''
  );
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const unified = localStorage.getItem('sinag_appadmin_theme');
      if (unified === 'light' || unified === 'dark') return unified === 'dark';
      return localStorage.getItem('sinag_admin_dark_mode') !== 'false';
    } catch {
      return true;
    }
  });
  const [alerts, setAlerts] = useState(
    localStorage.getItem('sinag_admin_alerts') !== 'false'
  );

  useEffect(() => {
    api
      .get('/api/v1/auth/profile/')
      .then((res) => {
        const p = res.data || {};
        if (p.username) setUsername(p.username);
        setFirstName(p.first_name || '');
        setLastName(p.last_name || '');
        setProfileBio(p.profile_bio || '');
        if (p.email) setEmail(p.email);
      })
      .catch(() => {});

    api
      .get('/api/v1/admin/schools/')
      .then((res) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          setSchoolInfo(res.data[0]);
        }
      })
      .catch(() => {
        try {
          const claims = jwtDecode(localStorage.getItem('sinag_admin_token'));
          setSchoolInfo({
            name: claims.school_name || 'Assigned School',
            school_code: claims.school_code || '—',
            region: '—',
          });
        } catch {
          setSchoolInfo(null);
        }
      });
  }, []);

  function applyTheme(nextDark) {
    const nextTheme = nextDark ? 'dark' : 'light';
    setDarkMode(nextDark);
    localStorage.setItem('sinag_admin_dark_mode', String(nextDark));
    localStorage.setItem('sinag_appadmin_theme', nextTheme);
    document.documentElement.dataset.theme = nextTheme;
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        username: username.trim(),
        profile_bio: profileBio.trim(),
      };
      const res = await api.patch('/api/v1/auth/profile/', payload);
      const updated = res.data || payload;
      const nextTheme = darkMode ? 'dark' : 'light';
      const displayName = `${updated.first_name || ''} ${updated.last_name || ''}`.trim() || updated.username || 'School Admin';
      if (updated.username) localStorage.setItem('sinag_admin_username', updated.username);
      localStorage.setItem('sinag_admin_display_name', displayName);
      if (updated.email || email) localStorage.setItem('sinag_admin_email', updated.email || email);
      localStorage.setItem('sinag_admin_dark_mode', String(darkMode));
      localStorage.setItem('sinag_appadmin_theme', nextTheme);
      localStorage.setItem('sinag_admin_alerts', String(alerts));
      document.documentElement.dataset.theme = nextTheme;
      window.dispatchEvent(new Event('sinag-profile-updated'));
      toast.success('Profile and portal preferences saved');
    } catch (err) {
      const data = err?.response?.data;
      const msg =
        (typeof data === 'string' && data) ||
        data?.detail ||
        data?.error ||
        (data?.username && (Array.isArray(data.username) ? data.username[0] : data.username)) ||
        'Could not save profile changes.';
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    await logoutAdminSession();
    redirectToLanding();
  }

  const tabs = [
    { id: 'general', label: 'School & Appearance', icon: <User size={16} /> },
    { id: 'pedagogy', label: 'BKT & AI Governance', icon: <BrainCircuit size={16} /> },
    { id: 'security', label: 'Session & Security', icon: <Shield size={16} /> },
  ];

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1 className="page-title">Portal Settings</h1>
          <p className="page-subtitle">
            Manage school profile details, interface preferences, and security controls
          </p>
        </div>
      </div>

      <div className="settings-layout-grid">
        {/* Left Navigation */}
        <div
          className="section-card settings-tabs-nav"
          style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 0 }}
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`nav-item${activeTab === t.id ? ' active' : ''}`}
              style={{ width: '100%', textAlign: 'left', margin: 0 }}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Right Content Area */}
        <div className="section-card" style={{ marginBottom: 0, maxWidth: 760, width: '100%', minWidth: 0 }}>
          <form onSubmit={handleSave}>
            {activeTab === 'general' && (
              <div>
                <div className="section-header" style={{ marginBottom: 16 }}>
                  <div>
                    <div className="section-title">School Workspace Profile</div>
                    <div className="section-subtitle">
                      Your account is scoped to the following registered institution
                    </div>
                  </div>
                  <span className="badge badge-amber">
                    <School size={12} /> Verified School Scope
                  </span>
                </div>

                <div className="settings-school-meta-grid">
                  <div
                    style={{
                      padding: '12px 14px',
                      background: 'var(--bg-darker)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius)',
                    }}
                  >
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
                      School Name
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 14, marginTop: 3 }}>
                      {schoolInfo?.name || 'Assigned School'}
                    </div>
                  </div>
                  <div
                    style={{
                      padding: '12px 14px',
                      background: 'var(--bg-darker)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius)',
                    }}
                  >
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
                      School Code
                    </div>
                    <div className="mono" style={{ fontWeight: 700, fontSize: 14, marginTop: 3, color: 'var(--cyan)' }}>
                      {schoolInfo?.school_code || '—'}
                    </div>
                  </div>
                  <div
                    style={{
                      padding: '12px 14px',
                      background: 'var(--bg-darker)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius)',
                    }}
                  >
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
                      DepEd Region
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 14, marginTop: 3 }}>
                      {schoolInfo?.region || '—'}
                    </div>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">First Name</label>
                    <input
                      className="form-input"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="e.g. Maria"
                      maxLength={150}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Last Name</label>
                    <input
                      className="form-input"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="e.g. Santos"
                      maxLength={150}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Administrator Username</label>
                    <input
                      className="form-input mono"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Account Email</label>
                    <input
                      className="form-input"
                      type="email"
                      value={email}
                      disabled
                      style={{ opacity: 0.7, cursor: 'not-allowed' }}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Role / Short Bio (Optional)</label>
                  <input
                    className="form-input"
                    value={profileBio}
                    onChange={(e) => setProfileBio(e.target.value)}
                    placeholder="e.g. School Principal / Mathematics Department Head"
                    maxLength={200}
                  />
                </div>

                <div
                  style={{
                    marginTop: 20,
                    paddingTop: 20,
                    borderTop: '1px solid var(--border)',
                  }}
                >
                  <div className="section-title" style={{ marginBottom: 12 }}>
                    Interface Theme
                  </div>
                  <div className="role-toggle" style={{ marginBottom: 16 }}>
                    <button
                      type="button"
                      className={`role-btn ${darkMode ? 'active' : ''}`}
                      onClick={() => applyTheme(true)}
                    >
                      <Moon size={16} /> Dark Slate
                    </button>
                    <button
                      type="button"
                      className={`role-btn ${!darkMode ? 'active' : ''}`}
                      onClick={() => applyTheme(false)}
                    >
                      <Sun size={16} /> Light Studio
                    </button>
                  </div>

                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      cursor: 'pointer',
                      fontSize: 13.5,
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={alerts}
                      onChange={(e) => setAlerts(e.target.checked)}
                      style={{ width: 16, height: 16, accentColor: 'var(--accent)' }}
                    />
                    <span>Show toast notifications for account provisioning and curriculum indexing</span>
                  </label>
                </div>
              </div>
            )}

            {activeTab === 'pedagogy' && (
              <div>
                <div className="section-header" style={{ marginBottom: 16 }}>
                  <div>
                    <div className="section-title">Pedagogical &amp; AI Governance Policy</div>
                    <div className="section-subtitle">
                      Active learning rules enforced across the Student App and Educator Studio
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {[
                    {
                      title: 'Bayesian Knowledge Tracing (95% Mastery Threshold)',
                      desc: 'Mastery probabilities update only from confirmed, independent assessment steps. Practice mode, hinted steps, and replayed submissions do not inflate mastery estimates.',
                    },
                    {
                      title: 'DepEd MATATAG Grounded RAG Pipeline',
                      desc: 'AI hints and remedial drafts retrieve passages strictly from indexed Grade 7–10 curriculum documents matching the active skill domain.',
                    },
                    {
                      title: 'Human-in-the-Loop Teacher Verification',
                      desc: 'AI-generated questions and remediation drafts enter the Educator Studio Review Queue and require explicit teacher approval before student release.',
                    },
                  ].map((rule) => (
                    <div
                      key={rule.title}
                      style={{
                        padding: '14px 16px',
                        background: 'var(--bg-darker)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius)',
                        display: 'flex',
                        gap: 12,
                        alignItems: 'flex-start',
                      }}
                    >
                      <CheckCircle2
                        size={18}
                        style={{ color: 'var(--green)', flexShrink: 0, marginTop: 2 }}
                      />
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 3 }}>
                          {rule.title}
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                          {rule.desc}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'security' && (
              <div>
                <div className="section-header" style={{ marginBottom: 16 }}>
                  <div>
                    <div className="section-title">Session &amp; Access Controls</div>
                    <div className="section-subtitle">
                      Authentication and school-scoped isolation safeguards
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    padding: '16px',
                    background: 'var(--bg-darker)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius)',
                    marginBottom: 16,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 6 }}>
                    School-Scoped Data Isolation
                  </div>
                  <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                    Every API request is bound to your current JWT refresh session and restricted to{' '}
                    <strong>{schoolInfo?.name || 'your assigned school'}</strong>. Cross-account or stale responses are automatically rejected.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => navigate('/forgot-password')}
                  >
                    <KeyRound size={15} /> Reset Admin Password
                  </button>
                  <button type="button" className="btn btn-danger" onClick={handleSignOut}>
                    <LogOut size={15} /> Sign Out of This Device
                  </button>
                </div>
              </div>
            )}

            <div
              style={{
                marginTop: 24,
                paddingTop: 18,
                borderTop: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'flex-end',
              }}
            >
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={15} /> {saving ? 'Saving...' : 'Save Preferences'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Layout>
  );
}

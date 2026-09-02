import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Layout from '../../components/Layout';
import api from '../../api';
import toast from 'react-hot-toast';

/* ── Shared loading & error states ── */
function LoadingState() {
  return (
    <Layout>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 300, gap: 16 }}>
        <div style={{ width: 44, height: 44, border: '3px solid var(--border)', borderTopColor: 'var(--blue)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        <span style={{ color: 'var(--text-muted)', fontSize: 14 }}>Loading details...</span>
      </div>
    </Layout>
  );
}

/* ── Stat pill component ── */
function StatPill({ label, value, color = 'var(--text-primary)', mono = false }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '14px 20px',
      background: 'linear-gradient(135deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0.01) 100%)',
      border: '1px solid var(--border)', borderRadius: 12,
      transition: 'border-color 0.2s',
    }}
    onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.15)'}
    onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
    >
      <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>{label}</span>
      <span style={{ fontSize: 15, fontWeight: 700, color, fontFamily: mono ? 'monospace' : 'inherit' }}>{value}</span>
    </div>
  );
}

/* ══════════════════════════════════════════════
   VIEW USER
══════════════════════════════════════════════ */
export function ViewUserPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/api/v1/admin/users/${id}/`)
      .then(res => setUser(res.data))
      .catch(() => toast.error('Failed to load user details.'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <LoadingState />;
  if (!user) return <Layout><div style={{ padding: 40, textAlign: 'center', color: 'var(--red)' }}>User not found.</div></Layout>;

  const initials = `${user.first_name?.[0] || ''}${user.last_name?.[0] || ''}`.toUpperCase() || user.username?.[0]?.toUpperCase();
  const roleColors = { student: 'var(--blue)', teacher: 'var(--green)', admin: 'var(--purple)' };
  const roleColor = roleColors[user.role] || 'var(--text-secondary)';

  return (
    <Layout>
      {/* Page header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
        <button onClick={() => navigate('/users')} style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)',
          borderRadius: 10, padding: '8px 14px', cursor: 'pointer', fontSize: 14, display: 'flex', alignItems: 'center', gap: 6
        }}>← Back</button>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>User Profile</h1>
          <p className="page-subtitle" style={{ margin: 0 }}>@{user.username}</p>
        </div>
      </div>

      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        {/* Hero card */}
        <div style={{
          background: 'linear-gradient(135deg, var(--bg-card) 0%, rgba(59,130,246,0.08) 100%)',
          border: '1px solid var(--border)', borderRadius: 20,
          padding: '32px 28px', marginBottom: 20,
          display: 'flex', alignItems: 'center', gap: 24,
        }}>
          {/* Avatar */}
          <div style={{
            width: 72, height: 72, borderRadius: '50%',
            background: `linear-gradient(135deg, ${roleColor}33, ${roleColor}66)`,
            border: `2px solid ${roleColor}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 26, fontWeight: 800, color: roleColor, flexShrink: 0,
          }}>
            {initials}
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 24, fontWeight: 800, marginBottom: 4 }}>
              {user.first_name} {user.last_name}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{
                padding: '3px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700,
                background: `${roleColor}22`, color: roleColor, border: `1px solid ${roleColor}44`,
                textTransform: 'capitalize',
              }}>
                {user.role}
              </span>
              {user.school_name && (
                <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  🏫 {user.school_name}
                </span>
              )}
            </div>
          </div>
          {/* XP badge */}
          <div style={{ textAlign: 'center', padding: '10px 18px', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 12 }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--amber)' }}>{user.current_xp}</div>
            <div style={{ fontSize: 11, color: 'var(--amber)', fontWeight: 600 }}>XP</div>
          </div>
        </div>

        {/* Stats grid */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 24 }}>
          <StatPill label="LRN / Student ID" value={user.student_id_number || '—'} mono />
          <StatPill label="Login Streak" value={`${user.login_streak || 0} 🔥`} color="var(--amber)" />
          <StatPill label="Date Joined" value={user.date_joined ? new Date(user.date_joined).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '—'} />
          <StatPill label="Account Status" value={user.account_status || 'unknown'} color={user.account_status === 'active' ? 'var(--green)' : 'var(--amber)'} />
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 12 }}>
          <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => navigate(`/users/${id}/edit`)}>
            Edit User
          </button>
          <button className="btn btn-danger" style={{ flex: 1 }} onClick={() => navigate(`/users/${id}/archive`)}>
            {user.account_status === 'archived' ? 'Restore User' : 'Archive User'}
          </button>
        </div>
      </div>
    </Layout>
  );
}

/* ══════════════════════════════════════════════
   EDIT USER
══════════════════════════════════════════════ */
export function EditUserPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState('student');
  const [studentId, setStudentId] = useState('');
  const [email, setEmail] = useState('');
  const [accountStatus, setAccountStatus] = useState('active');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    api.get(`/api/v1/admin/users/${id}/`).then(uRes => {
      setUser(uRes.data);
      setFirstName(uRes.data.first_name || '');
      setLastName(uRes.data.last_name || '');
      setRole(uRes.data.role || 'student');
      setStudentId(uRes.data.student_id_number || '');
      setEmail(uRes.data.email || '');
      setAccountStatus(uRes.data.account_status || 'active');
    }).catch(() => toast.error('Failed to load data.'))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put(`/api/v1/admin/users/${id}/`, {
        first_name: firstName, last_name: lastName,
        role, email, account_status: accountStatus,
        student_id_number: role === 'student' ? studentId : '',
        ...(newPassword ? { new_password: newPassword } : {})
      });
      toast.success('User updated successfully!');
      navigate('/users');
    } catch (err) {
      toast.error(err.response?.data?.new_password?.[0] || err.response?.data?.error || 'Failed to update user.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;
  if (!user) return <Layout><div style={{ padding: 40, textAlign: 'center', color: 'var(--red)' }}>User not found.</div></Layout>;

  return (
    <Layout>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
        <button onClick={() => navigate('/users')} style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)',
          borderRadius: 10, padding: '8px 14px', cursor: 'pointer', fontSize: 14
        }}>← Back</button>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Edit User</h1>
          <p className="page-subtitle" style={{ margin: 0 }}>Updating @{user.username}</p>
        </div>
      </div>

      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <div style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)',
          borderRadius: 20, padding: '32px 28px',
        }}>
          {/* Section label */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24, paddingBottom: 16, borderBottom: '1px solid var(--border)' }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(59,130,246,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}></div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Account Information</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Edit the fields below and save.</div>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="form-row" style={{ marginBottom: 18 }}>
              <div className="form-group">
                <label className="form-label">First Name</label>
                <input className="form-input" value={firstName} onChange={e => setFirstName(e.target.value)} required placeholder="First name..." />
              </div>
              <div className="form-group">
                <label className="form-label">Last Name</label>
                <input className="form-input" value={lastName} onChange={e => setLastName(e.target.value)} required placeholder="Last name..." />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 18 }}>
              <label className="form-label">Role</label>
              <select className="form-input" value={role} onChange={e => setRole(e.target.value)} required>
                <option value="student">🎓 Student</option>
                <option value="teacher">Teacher</option>
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 18 }}>
              <label className="form-label">Account Status</label>
              <select className="form-input" value={accountStatus} onChange={e => setAccountStatus(e.target.value)} required>
                <option value="active">Active</option>
                {user.is_first_login && <option value="pending">Pending</option>}
                <option value="inactive">Inactive</option>
                <option value="archived">Archived</option>
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 18 }}>
              <label className="form-label">Email {role === 'student' && '(optional)'}</label>
              <input className="form-input" type="email" value={email} onChange={e => setEmail(e.target.value)} required={role === 'teacher'} />
            </div>

            {role === 'student' && <div className="form-group" style={{ marginBottom: 28 }}>
              <label className="form-label">LRN / Student ID</label>
              <input className="form-input" value={studentId} onChange={e => setStudentId(e.target.value)} placeholder="Learner reference number" required style={{ fontFamily: 'monospace' }} />
            </div>}

            <div className="form-group" style={{ marginBottom: 28 }}>
              <label className="form-label">Set temporary password (optional)</label>
              <input
                className="form-input"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="Leave blank to keep the current password"
                minLength={8}
              />
              <div style={{ marginTop: 6, color: 'var(--text-muted)', fontSize: 12 }}>
                The current password and its hash are never shown. Entering a value replaces it securely.
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12 }}>
              <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={() => navigate('/users')} disabled={saving}>Cancel</button>
              <button type="submit" className="btn btn-primary" style={{ flex: 2 }} disabled={saving}>
                {saving
                  ? <span style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center' }}><span style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.8s linear infinite', display: 'inline-block' }} /> Saving...</span>
                  : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Layout>
  );
}

/* ══════════════════════════════════════════════
   ARCHIVE USER
══════════════════════════════════════════════ */
export function ArchiveUserPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    api.get(`/api/v1/admin/users/${id}/`)
      .then(res => setUser(res.data))
      .catch(() => toast.error('Failed to load user details.'))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleArchive() {
    setSaving(true);
    try {
      const restoring = user.account_status === 'archived';
      await api.patch(`/api/v1/admin/users/${id}/status/`, { status: restoring ? (user.is_first_login ? 'pending' : 'active') : 'archived' });
      toast.success(restoring ? 'User restored successfully!' : 'User archived successfully!');
      navigate('/users');
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to update account status.');
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;
  if (!user) return <Layout><div style={{ padding: 40, textAlign: 'center', color: 'var(--red)' }}>User not found.</div></Layout>;

  const initials = `${user.first_name?.[0] || ''}${user.last_name?.[0] || ''}`.toUpperCase() || '?';

  return (
    <Layout>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
        <button onClick={() => navigate('/users')} style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)',
          borderRadius: 10, padding: '8px 14px', cursor: 'pointer', fontSize: 14
        }}>← Back</button>
        <div>
          <h1 className="page-title" style={{ margin: 0, color: 'var(--amber)' }}>{user.account_status === 'archived' ? 'Restore User' : 'Archive User'}</h1>
          <p className="page-subtitle" style={{ margin: 0 }}>Account history and related records will be preserved.</p>
        </div>
      </div>

      <div style={{ maxWidth: 560, margin: '0 auto' }}>
        {/* User preview */}
        <div style={{
          background: 'linear-gradient(135deg, rgba(239,68,68,0.06) 0%, var(--bg-card) 100%)',
          border: '1px solid rgba(239,68,68,0.35)', borderRadius: 20,
          padding: '28px 24px', marginBottom: 16,
          display: 'flex', alignItems: 'center', gap: 20,
        }}>
          <div style={{
            width: 60, height: 60, borderRadius: '50%',
            background: 'rgba(239,68,68,0.15)', border: '2px solid rgba(239,68,68,0.5)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 22, fontWeight: 800, color: 'var(--red)', flexShrink: 0,
          }}>{initials}</div>
          <div>
            <div style={{ fontSize: 20, fontWeight: 800 }}>{user.first_name} {user.last_name}</div>
            <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>@{user.username}</div>
            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Role: <strong style={{ color: 'var(--text-primary)', textTransform: 'capitalize' }}>{user.role}</strong></span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>School: <strong style={{ color: 'var(--text-primary)' }}>{user.school_name || '—'}</strong></span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>XP: <strong style={{ color: 'var(--amber)' }}>{user.current_xp}</strong></span>
            </div>
          </div>
        </div>

        {/* Warning box */}
        <div style={{
          background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)',
          borderRadius: 12, padding: '14px 18px', marginBottom: 20,
          display: 'flex', gap: 12, alignItems: 'flex-start',
        }}>
          <span style={{ fontSize: 20, flexShrink: 0 }}></span>
          <div style={{ fontSize: 13, color: 'var(--red)', lineHeight: 1.6 }}>
            {user.account_status !== 'archived' ? 'Archiving prevents this user from signing in. Their progress, interactions, and enrollments remain available.' : 'Restoring allows this user to sign in again.'}
          </div>
        </div>

        {/* Confirm checkbox */}
        <label style={{
          display: 'flex', gap: 12, alignItems: 'center', cursor: 'pointer',
          padding: '14px 18px', borderRadius: 12,
          background: confirmed ? 'rgba(239,68,68,0.08)' : 'var(--bg-card)',
          border: `1px solid ${confirmed ? 'rgba(239,68,68,0.4)' : 'var(--border)'}`,
          marginBottom: 20, transition: 'all 0.2s',
        }}>
          <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}
            style={{ width: 18, height: 18, accentColor: 'var(--red)', cursor: 'pointer' }} />
          <span style={{ fontSize: 14, fontWeight: 500 }}>
            I confirm that I want to {user.account_status === 'archived' ? 'restore' : 'archive'} <strong>{user.first_name} {user.last_name}</strong>'s account.
          </span>
        </label>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 12 }}>
          <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => navigate('/users')} disabled={saving}>
            Cancel
          </button>
          <button
            className="btn btn-danger" style={{ flex: 1, opacity: confirmed ? 1 : 0.4, transition: 'opacity 0.2s' }}
            onClick={handleArchive} disabled={saving || !confirmed}
          >
            {saving
              ? <span style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center' }}><span style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.8s linear infinite', display: 'inline-block' }} /> Saving...</span>
              : (user.account_status === 'archived' ? 'Restore Account' : 'Archive Account')}
          </button>
        </div>
      </div>
    </Layout>
  );
}

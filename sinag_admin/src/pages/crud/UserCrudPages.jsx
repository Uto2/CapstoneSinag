import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Pencil,
  Archive,
  UserCheck,
  AlertTriangle,
  School,
  Flame,
  Calendar,
  Hash,
  Mail,
} from 'lucide-react';
import Layout from '../../components/Layout';
import api from '../../api';
import toast from 'react-hot-toast';

function LoadingState() {
  return (
    <Layout>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 300,
          gap: 14,
        }}
      >
        <span className="spinner" style={{ width: 32, height: 32 }} />
        <span style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>Loading account details...</span>
      </div>
    </Layout>
  );
}

function StatPill({ icon, label, value, color = 'var(--text-primary)', mono = false }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '13px 16px',
        background: 'var(--bg-darker)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius)',
      }}
    >
      <span
        style={{
          fontSize: 13,
          color: 'var(--text-secondary)',
          fontWeight: 500,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}
      >
        {icon}
        {label}
      </span>
      <span
        className={mono ? 'mono' : ''}
        style={{ fontSize: 13.5, fontWeight: 700, color }}
      >
        {value}
      </span>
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
    api
      .get(`/api/v1/admin/users/${id}/`)
      .then((res) => setUser(res.data))
      .catch(() => toast.error('Failed to load user details.'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <LoadingState />;
  if (!user) {
    return (
      <Layout>
        <div className="section-card" style={{ textAlign: 'center', color: 'var(--red)' }}>
          User account not found.
        </div>
      </Layout>
    );
  }

  const initials =
    `${user.first_name?.[0] || ''}${user.last_name?.[0] || ''}`.toUpperCase() ||
    user.username?.[0]?.toUpperCase() ||
    'U';
  const isStudent = user.role === 'student';

  return (
    <Layout>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => navigate('/users')}
          >
            <ArrowLeft size={14} /> Back to Directory
          </button>
          <div>
            <h1 className="page-title">Account Profile</h1>
            <p className="page-subtitle mono">@{user.username}</p>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <div className="section-card">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 20,
              paddingBottom: 20,
              marginBottom: 20,
              borderBottom: '1px solid var(--border)',
              flexWrap: 'wrap',
            }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 14,
                background: isStudent ? 'var(--blue-glow)' : 'var(--green-glow)',
                color: isStudent ? 'var(--blue)' : 'var(--green)',
                border: `1.5px solid ${isStudent ? 'rgba(59,130,246,0.35)' : 'rgba(16,185,129,0.35)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 22,
                fontWeight: 800,
                flexShrink: 0,
              }}
            >
              {initials}
            </div>

            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 21, fontWeight: 800, marginBottom: 6 }}>
                {user.first_name} {user.last_name}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className={`badge ${isStudent ? 'badge-blue' : 'badge-green'}`}>
                  {user.role}
                </span>
                <span
                  className={`badge ${
                    user.account_status === 'active'
                      ? 'badge-green'
                      : user.account_status === 'pending'
                        ? 'badge-amber'
                        : 'badge-red'
                  }`}
                >
                  {user.account_status}
                </span>
                {user.school_name && (
                  <span
                    style={{
                      fontSize: 12.5,
                      color: 'var(--text-secondary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <School size={13} /> {user.school_name}
                  </span>
                )}
              </div>
            </div>

            {isStudent && (
              <div
                style={{
                  textAlign: 'center',
                  padding: '10px 18px',
                  background: 'var(--amber-glow)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  borderRadius: 12,
                }}
              >
                <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--amber)' }}>
                  {user.current_xp}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--amber)', fontWeight: 700 }}>
                  TOTAL XP
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 22 }}>
            <StatPill
              icon={<Mail size={14} />}
              label="Email Address"
              value={user.email || '—'}
            />
            <StatPill
              icon={<Hash size={14} />}
              label={isStudent ? 'Learner Reference Number (LRN)' : 'Educator ID'}
              value={user.student_id_number || user.teacher_id_number || '—'}
              mono
            />
            {isStudent && (
              <StatPill
                icon={<Flame size={14} />}
                label="Current Login Streak"
                value={`${user.login_streak || 0} days`}
                color="var(--amber)"
              />
            )}
            <StatPill
              icon={<Calendar size={14} />}
              label="Date Provisioned"
              value={
                user.date_joined
                  ? new Date(user.date_joined).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })
                  : '—'
              }
            />
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1 }}
              onClick={() => navigate(`/users/${id}/edit`)}
            >
              <Pencil size={15} /> Edit Account
            </button>
            <button
              type="button"
              className="btn btn-danger"
              style={{ flex: 1 }}
              onClick={() => navigate(`/users/${id}/archive`)}
            >
              <Archive size={15} />{' '}
              {user.account_status === 'archived' ? 'Restore Account' : 'Archive Account'}
            </button>
          </div>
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
    api
      .get(`/api/v1/admin/users/${id}/`)
      .then((uRes) => {
        setUser(uRes.data);
        setFirstName(uRes.data.first_name || '');
        setLastName(uRes.data.last_name || '');
        setRole(uRes.data.role || 'student');
        setStudentId(uRes.data.student_id_number || '');
        setEmail(uRes.data.email || '');
        setAccountStatus(uRes.data.account_status || 'active');
      })
      .catch(() => toast.error('Failed to load user details.'))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put(`/api/v1/admin/users/${id}/`, {
        first_name: firstName,
        last_name: lastName,
        role,
        email,
        account_status: accountStatus,
        student_id_number: role === 'student' ? studentId : '',
        ...(newPassword ? { new_password: newPassword } : {}),
      });
      toast.success('Account updated');
      navigate('/users');
    } catch (err) {
      toast.error(
        err.response?.data?.new_password?.[0] ||
          err.response?.data?.error ||
          'Failed to update user.'
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;
  if (!user) {
    return (
      <Layout>
        <div className="section-card" style={{ textAlign: 'center', color: 'var(--red)' }}>
          User not found.
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => navigate('/users')}
          >
            <ArrowLeft size={14} /> Back to Directory
          </button>
          <div>
            <h1 className="page-title">Edit Account</h1>
            <p className="page-subtitle mono">@{user.username}</p>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 620, margin: '0 auto' }}>
        <div className="section-card">
          <form onSubmit={handleSubmit}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">First Name</label>
                <input
                  className="form-input"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Last Name</label>
                <input
                  className="form-input"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Role</label>
                <select
                  className="form-select"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  required
                >
                  <option value="student">Student</option>
                  <option value="teacher">Teacher</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Account Status</label>
                <select
                  className="form-select"
                  value={accountStatus}
                  onChange={(e) => setAccountStatus(e.target.value)}
                  required
                >
                  <option value="active">Active</option>
                  {user.is_first_login && <option value="pending">Pending</option>}
                  <option value="inactive">Inactive</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input
                className="form-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            {role === 'student' && (
              <div className="form-group">
                <label className="form-label">Learner Reference Number (LRN)</label>
                <input
                  className="form-input mono"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="12-digit LRN"
                  required
                />
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Set Temporary Password (Optional)</label>
              <input
                className="form-input"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Leave blank to keep existing password"
                minLength={8}
              />
              <div className="form-hint">
                Setting a temporary password marks the account as Pending until the user signs in and chooses a new password.
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                gap: 10,
                marginTop: 22,
                paddingTop: 16,
                borderTop: '1px solid var(--border)',
              }}
            >
              <button
                type="button"
                className="btn btn-outline"
                style={{ flex: 1 }}
                onClick={() => navigate('/users')}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ flex: 2 }}
                disabled={saving}
              >
                {saving ? 'Saving Changes...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Layout>
  );
}

/* ══════════════════════════════════════════════
   ARCHIVE / RESTORE USER
══════════════════════════════════════════════ */
export function ArchiveUserPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    api
      .get(`/api/v1/admin/users/${id}/`)
      .then((res) => setUser(res.data))
      .catch(() => toast.error('Failed to load user details.'))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleArchive() {
    setSaving(true);
    try {
      const restoring = user.account_status === 'archived';
      await api.patch(`/api/v1/admin/users/${id}/status/`, {
        status: restoring ? (user.is_first_login ? 'pending' : 'active') : 'archived',
      });
      toast.success(restoring ? 'Account restored' : 'Account archived');
      navigate('/users');
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to update account status.');
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;
  if (!user) {
    return (
      <Layout>
        <div className="section-card" style={{ textAlign: 'center', color: 'var(--red)' }}>
          User not found.
        </div>
      </Layout>
    );
  }

  const restoring = user.account_status === 'archived';

  return (
    <Layout>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => navigate('/users')}
          >
            <ArrowLeft size={14} /> Back to Directory
          </button>
          <div>
            <h1 className="page-title">{restoring ? 'Restore Account' : 'Archive Account'}</h1>
            <p className="page-subtitle">
              Learning records and historical attempts remain preserved
            </p>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 560, margin: '0 auto' }}>
        <div className="section-card">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              paddingBottom: 16,
              marginBottom: 16,
              borderBottom: '1px solid var(--border)',
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                background: restoring ? 'var(--green-glow)' : 'var(--amber-glow)',
                color: restoring ? 'var(--green)' : 'var(--amber)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {restoring ? <UserCheck size={22} /> : <Archive size={22} />}
            </div>
            <div>
              <div style={{ fontSize: 18, fontWeight: 800 }}>
                {user.first_name} {user.last_name}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                @{user.username} · <span style={{ textTransform: 'capitalize' }}>{user.role}</span>
              </div>
            </div>
          </div>

          <div className={`alert-banner ${restoring ? 'info' : 'warn'}`}>
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              {restoring
                ? 'Restoring this account re-enables sign-in access while keeping all prior enrollments and mastery records intact.'
                : 'Archiving disables sign-in access for this account without deleting any historical BKT evidence, quiz attempts, or class records.'}
            </div>
          </div>

          <label
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'center',
              cursor: 'pointer',
              padding: '12px 14px',
              borderRadius: 'var(--radius)',
              background: 'var(--bg-darker)',
              border: '1px solid var(--border)',
              marginBottom: 20,
              fontSize: 13.5,
            }}
          >
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              style={{ width: 16, height: 16, accentColor: 'var(--blue)' }}
            />
            <span>
              I confirm that I want to {restoring ? 'restore' : 'archive'}{' '}
              <strong>
                {user.first_name} {user.last_name}
              </strong>
              .
            </span>
          </label>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="btn btn-outline"
              style={{ flex: 1 }}
              onClick={() => navigate('/users')}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`btn ${restoring ? 'btn-success' : 'btn-danger'}`}
              style={{ flex: 1 }}
              onClick={handleArchive}
              disabled={saving || !confirmed}
            >
              {saving
                ? 'Updating...'
                : restoring
                  ? 'Restore Account'
                  : 'Archive Account'}
            </button>
          </div>
        </div>
      </div>
    </Layout>
  );
}

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { jwtDecode } from 'jwt-decode';
import {
  Archive,
  Eye,
  Pencil,
  Search,
  UserPlus,
  Upload,
  Users,
  GraduationCap,
  Clock,
  CheckCircle2,
  Copy,
  Check,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../components/Layout';
import api from '../api';
import StudentImport from '../components/StudentImport';

function CredentialsModal({ creds, onClose }) {
  const [copied, setCopied] = useState(false);

  function copyCredentials() {
    const text = creds.temporary_password
      ? `Username: ${creds.username}\nTemporary Password: ${creds.temporary_password}`
      : `Username: ${creds.username}`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    toast.success('Credentials copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="modal-overlay">
      <div className="modal" style={{ width: 460 }}>
        <div className="modal-icon">
          <CheckCircle2 size={24} />
        </div>
        <div className="modal-title">Account Provisioned</div>
        <div className="modal-subtitle">
          {creds.full_name} · <span style={{ textTransform: 'capitalize' }}>{creds.role}</span> at{' '}
          {creds.school}
        </div>

        <div className="credentials-box">
          <div className="credentials-row">
            <span className="credentials-label">Username</span>
            <span className="credentials-value">{creds.username}</span>
          </div>
          {creds.temporary_password && (
            <div
              className="credentials-row"
              style={{
                marginTop: 6,
                paddingTop: 6,
                borderTop: '1px solid var(--border-subtle)',
              }}
            >
              <span className="credentials-label">Temporary Password</span>
              <span className="credentials-value">{creds.temporary_password}</span>
            </div>
          )}
        </div>

        <div className="warn-text">
          {creds.temporary_password
            ? 'Share these credentials directly with the student. They will be prompted to set a personal password on first sign-in.'
            : 'Temporary sign-in credentials have been sent to the educator’s email address.'}
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={copyCredentials}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? 'Copied' : 'Copy Details'}
          </button>
          <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ManageUsersPage() {
  const navigate = useNavigate();
  const adminSchool = useMemo(() => {
    try {
      const claims = jwtDecode(localStorage.getItem('sinag_admin_token'));
      return claims.school_name || claims.school_code || 'Assigned School';
    } catch {
      return 'Assigned School';
    }
  }, []);

  const [tab, setTab] = useState('list'); // 'list' | 'create' | 'bulk'
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  // Create form state
  const [role, setRole] = useState('student');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [email, setEmail] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [newCreds, setNewCreds] = useState(null);

  const [sortConfig, setSortConfig] = useState({ key: 'full_name', direction: 'asc' });

  const loadUsers = useCallback(() => {
    setLoadingUsers(true);
    const params = new URLSearchParams();
    if (roleFilter) params.set('role', roleFilter);
    if (statusFilter) params.set('status', statusFilter);
    api
      .get(`/api/v1/admin/users/?${params}`)
      .then((r) => setUsers(r.data))
      .catch(() => setUsers([]))
      .finally(() => setLoadingUsers(false));
  }, [roleFilter, statusFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function handleCreate(e) {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      const payload = {
        role,
        first_name: firstName,
        last_name: lastName,
        id_number: role === 'student' ? idNumber : '',
        email,
      };
      const res = await api.post('/api/v1/admin/users/create/', payload);
      setNewCreds(res.data);
      setFirstName('');
      setLastName('');
      setIdNumber('');
      setEmail('');
      loadUsers();
    } catch (err) {
      setCreateError(err.response?.data?.error || 'Failed to create account.');
    } finally {
      setCreating(false);
    }
  }

  const sortedUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...users]
      .filter((u) => {
        return (
          !q ||
          u.full_name?.toLowerCase().includes(q) ||
          u.username?.toLowerCase().includes(q) ||
          u.student_id_number?.toLowerCase().includes(q) ||
          u.email?.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aValue = a[sortConfig.key] ?? '';
        const bValue = b[sortConfig.key] ?? '';
        if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
  }, [users, search, sortConfig]);

  const counts = useMemo(() => {
    const students = users.filter((u) => u.role === 'student').length;
    const teachers = users.filter((u) => u.role === 'teacher').length;
    const pending = users.filter((u) => u.account_status === 'pending').length;
    return { total: users.length, students, teachers, pending };
  }, [users]);

  function handleSort(key) {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
    setSortConfig({ key, direction });
  }

  return (
    <Layout>
      {newCreds && <CredentialsModal creds={newCreds} onClose={() => setNewCreds(null)} />}

      <div className="page-header">
        <div>
          <h1 className="page-title">User Directory</h1>
          <p className="page-subtitle">
            Manage student and educator accounts for <strong>{adminSchool}</strong>
          </p>
        </div>

        <div className="segmented-tabs">
          <button
            type="button"
            className={`segmented-tab${tab === 'list' ? ' active' : ''}`}
            onClick={() => setTab('list')}
          >
            <Users size={15} /> Directory
          </button>
          <button
            type="button"
            className={`segmented-tab${tab === 'create' ? ' active' : ''}`}
            onClick={() => setTab('create')}
          >
            <UserPlus size={15} /> Create Account
          </button>
          <button
            type="button"
            className={`segmented-tab${tab === 'bulk' ? ' active' : ''}`}
            onClick={() => setTab('bulk')}
          >
            <Upload size={15} /> Bulk CSV Import
          </button>
        </div>
      </div>

      {tab === 'list' && (
        <>
          {/* Summary KPI Row */}
          <div className="cards-row cards-row-4">
            <div className="kpi-card">
              <div className="kpi-label">
                <span>Total Accounts</span>
                <span className="kpi-icon">
                  <Users size={15} />
                </span>
              </div>
              <div className="kpi-value">{loadingUsers ? '—' : counts.total}</div>
              <div className="kpi-trend info">In current filter view</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">
                <span>Students</span>
                <span className="kpi-icon">
                  <GraduationCap size={15} />
                </span>
              </div>
              <div className="kpi-value">{loadingUsers ? '—' : counts.students}</div>
              <div className="kpi-trend info">Enrolled learner accounts</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">
                <span>Teachers</span>
                <span
                  className="kpi-icon"
                  style={{ background: 'var(--green-glow)', color: 'var(--green)' }}
                >
                  <Users size={15} />
                </span>
              </div>
              <div className="kpi-value">{loadingUsers ? '—' : counts.teachers}</div>
              <div className="kpi-trend info">Assigned faculty accounts</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">
                <span>Pending First Sign-In</span>
                <span
                  className="kpi-icon"
                  style={{ background: 'var(--amber-glow)', color: 'var(--amber)' }}
                >
                  <Clock size={15} />
                </span>
              </div>
              <div className="kpi-value">{loadingUsers ? '—' : counts.pending}</div>
              <div className="kpi-trend info">Awaiting password setup</div>
            </div>
          </div>

          <div className="section-card">
            {/* Search & Filter Toolbar */}
            <div className="toolbar">
              <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 380 }}>
                <Search
                  size={15}
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                  }}
                />
                <input
                  className="form-input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, username, email, or LRN..."
                  style={{ paddingLeft: 34, background: 'var(--bg-card)' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div className="segmented-tabs" style={{ background: 'var(--bg-card)' }}>
                  {[
                    { value: '', label: 'All Roles' },
                    { value: 'student', label: 'Students' },
                    { value: 'teacher', label: 'Teachers' },
                  ].map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      className={`segmented-tab${roleFilter === r.value ? ' active' : ''}`}
                      onClick={() => setRoleFilter(r.value)}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                <select
                  className="form-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  style={{ width: 155, background: 'var(--bg-card)', padding: '7px 12px' }}
                  aria-label="Filter by account status"
                >
                  <option value="">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="pending">Pending</option>
                  <option value="inactive">Inactive</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ cursor: 'pointer' }} onClick={() => handleSort('full_name')}>
                      Name {sortConfig.key === 'full_name' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th style={{ cursor: 'pointer' }} onClick={() => handleSort('username')}>
                      Username {sortConfig.key === 'username' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th style={{ cursor: 'pointer' }} onClick={() => handleSort('role')}>
                      Role {sortConfig.key === 'role' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th style={{ cursor: 'pointer' }} onClick={() => handleSort('student_id_number')}>
                      LRN / ID {sortConfig.key === 'student_id_number' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th style={{ cursor: 'pointer' }} onClick={() => handleSort('current_xp')}>
                      XP {sortConfig.key === 'current_xp' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th style={{ cursor: 'pointer' }} onClick={() => handleSort('account_status')}>
                      Status {sortConfig.key === 'account_status' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingUsers && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 44 }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                          <span className="spinner" />
                          <span>Loading accounts...</span>
                        </div>
                      </td>
                    </tr>
                  )}
                  {!loadingUsers && sortedUsers.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 44 }}>
                        No user accounts match your current search or filters.
                      </td>
                    </tr>
                  )}
                  {sortedUsers.map((u) => {
                    const initials =
                      u.full_name
                        ?.split(' ')
                        .map((p) => p[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase() || '?';
                    const isStudent = u.role === 'student';
                    return (
                      <tr key={u.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: 8,
                                flexShrink: 0,
                                background: isStudent ? 'var(--blue-glow)' : 'var(--green-glow)',
                                color: isStudent ? 'var(--blue)' : 'var(--green)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 11.5,
                                fontWeight: 700,
                              }}
                            >
                              {initials}
                            </div>
                            <div>
                              <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                                {u.full_name}
                              </div>
                              {u.email && (
                                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{u.email}</div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <code style={{ fontSize: 12.5, color: 'var(--cyan)' }}>{u.username}</code>
                        </td>
                        <td>
                          <span className={`badge ${isStudent ? 'badge-blue' : 'badge-green'}`}>
                            {u.role}
                          </span>
                        </td>
                        <td className="mono" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                          {u.student_id_number || u.teacher_id_number || '—'}
                        </td>
                        <td style={{ color: 'var(--amber)', fontWeight: 700 }}>
                          {u.role === 'student' ? `${u.current_xp} XP` : '—'}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              u.account_status === 'active'
                                ? 'badge-green'
                                : u.account_status === 'pending'
                                  ? 'badge-amber'
                                  : 'badge-red'
                            }`}
                          >
                            {u.account_status}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => navigate(`/users/${u.id}/view`)}
                            >
                              <Eye size={13} /> View
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => navigate(`/users/${u.id}/edit`)}
                            >
                              <Pencil size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              style={{ color: 'var(--amber)', borderColor: 'rgba(245,158,11,0.35)' }}
                              onClick={() => navigate(`/users/${u.id}/archive`)}
                            >
                              <Archive size={13} /> {u.account_status === 'archived' ? 'Restore' : 'Archive'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="pagination">
              <span>
                Showing <strong>{sortedUsers.length}</strong> of <strong>{users.length}</strong> accounts
              </span>
            </div>
          </div>
        </>
      )}

      {tab === 'create' && (
        <div style={{ maxWidth: 560, margin: '0 auto' }}>
          <div className="section-card">
            <div className="section-header" style={{ marginBottom: 18 }}>
              <div>
                <h2 className="section-title" style={{ fontSize: 18 }}>
                  Provision New Account
                </h2>
                <p className="section-subtitle">
                  Student credentials appear immediately after creation; teacher credentials are sent via email.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreate}>
              <div className="form-group">
                <label className="form-label">Account Role</label>
                <div className="role-toggle">
                  <button
                    type="button"
                    className={`role-btn ${role === 'student' ? 'active' : ''}`}
                    onClick={() => setRole('student')}
                  >
                    <GraduationCap size={16} /> Student
                  </button>
                  <button
                    type="button"
                    className={`role-btn ${role === 'teacher' ? 'active' : ''}`}
                    onClick={() => setRole('teacher')}
                  >
                    <Users size={16} /> Teacher
                  </button>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">First Name</label>
                  <input
                    className="form-input"
                    placeholder="e.g. Maria"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Last Name</label>
                  <input
                    className="form-input"
                    placeholder="e.g. Santos"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Email Address</label>
                <input
                  className="form-input"
                  type="email"
                  placeholder="name@school.edu.ph"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              {role === 'student' && (
                <div className="form-group">
                  <label className="form-label">Learner Reference Number (12-Digit LRN)</label>
                  <input
                    className="form-input mono"
                    placeholder="e.g. 109876543210"
                    value={idNumber}
                    onChange={(e) => setIdNumber(e.target.value)}
                    inputMode="numeric"
                    pattern="[0-9]{12}"
                    maxLength={12}
                    title="Enter exactly 12 digits"
                    required
                  />
                  <div className="form-hint">Must be a unique 12-digit DepEd Learner Reference Number.</div>
                </div>
              )}

              {createError && (
                <div className="alert-banner error" role="alert">
                  <span>{createError}</span>
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setTab('list')}
                  disabled={creating}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  disabled={creating}
                >
                  <UserPlus size={15} /> {creating ? 'Provisioning Account...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {tab === 'bulk' && <StudentImport onCreated={loadUsers} />}
    </Layout>
  );
}

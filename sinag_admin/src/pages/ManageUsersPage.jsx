import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { jwtDecode } from 'jwt-decode';
import { Archive, Eye, Pencil } from 'lucide-react';
import Layout from '../components/Layout';
import api from '../api';
import toast from 'react-hot-toast';

function CredentialsModal({ creds, onClose }) {
  return (
    <div className="modal-overlay">
      <div className="modal">
        <div className="modal-icon"></div>
        <div className="modal-title">Account Created!</div>
        <div className="modal-subtitle">
          {creds.full_name} — {creds.role.charAt(0).toUpperCase() + creds.role.slice(1)} at {creds.school}
        </div>
        <div className="credentials-box">
          <div className="credentials-row">
            <span className="credentials-label">Username</span>
            <span className="credentials-value">{creds.username}</span>
          </div>
        </div>
        <div className="warn-text">
          Passwords are stored as one-way hashes and are never displayed. Use Edit User to set a temporary password, or ask the user to use Forgot Password.
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-primary" style={{ flex: 1 }} onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ManageUsersPage() {
  const navigate = useNavigate();
  const adminClaims = jwtDecode(localStorage.getItem('sinag_admin_token'));
  const adminSchool = adminClaims.school_name || adminClaims.school_code || 'No school assigned';
  const [tab, setTab] = useState('list'); // 'list' | 'create'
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

  const [bulkFile, setBulkFile] = useState(null);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkError, setBulkError] = useState('');

  const [sortConfig, setSortConfig] = useState({ key: 'role', direction: 'asc' });

  const loadUsers = useCallback(() => {
    setLoadingUsers(true);
    const params = new URLSearchParams();
    if (roleFilter) params.set('role', roleFilter);
    if (statusFilter) params.set('status', statusFilter);
    api.get(`/api/v1/admin/users/?${params}`)
      .then(r => setUsers(r.data))
      .catch(() => setUsers([]))
      .finally(() => setLoadingUsers(false));
  }, [roleFilter, statusFilter]);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  async function handleCreate(e) {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      const payload = {
        role, first_name: firstName, last_name: lastName,
        id_number: role === 'student' ? idNumber : '', email,
      };
      const res = await api.post('/api/v1/admin/users/create/', payload);
      setNewCreds(res.data);
      setFirstName(''); setLastName(''); setIdNumber(''); setEmail('');
      loadUsers();
    } catch (err) {
      setCreateError(err.response?.data?.error || 'Failed to create account.');
    } finally {
      setCreating(false);
    }
  }

  async function handleBulkUpload(e) {
    e.preventDefault();
    setBulkError('');
    if (!bulkFile) return setBulkError('Please select a CSV file.');

    setBulkUploading(true);
    const form = new FormData();
    form.append('file', bulkFile);

    try {
      const res = await api.post('/api/v1/admin/users/bulk-create/', form);
      const created = res.data.created_users;
      
      // Passwords are intentionally excluded from exports.
      const csvContent = 'First Name,Last Name,ID Number,Role,Email,Username\n' +
        created.map(c => `${c.first_name},${c.last_name},${c.id_number},${c.role},${c.email || ''},${c.username}`).join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.setAttribute('download', `sinag_bulk_credentials.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.success(res.data.message || 'Accounts created successfully!');
      setBulkFile(null);
      setTab('list');
      loadUsers();
    } catch (err) {
      setBulkError(err.response?.data?.error || 'Failed to upload CSV.');
    } finally {
      setBulkUploading(false);
    }
  }

  const sortedUsers = [...users]
    .filter(u => {
      const q = search.toLowerCase();
      return !q ||
        u.full_name?.toLowerCase().includes(q) ||
        u.username?.toLowerCase().includes(q) ||
        u.student_id_number?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      let aValue = a[sortConfig.key] || '';
      let bValue = b[sortConfig.key] || '';
      if (sortConfig.key === 'is_first_login') {
        aValue = a.is_first_login ? 1 : 0;
        bValue = b.is_first_login ? 1 : 0;
      }
      if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });

  function handleSort(key) {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
    setSortConfig({ key, direction });
  }

  return (
    <Layout>
      {newCreds && <CredentialsModal creds={newCreds} onClose={() => setNewCreds(null)} />}

      <div className="page-header" style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
        <div>
          <h1 className="page-title">Manage Users</h1>
          <p className="page-subtitle">School: <strong>{adminSchool}</strong> · Accounts are automatically limited to this school.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className={`btn btn-sm ${tab === 'list' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('list')}>📋 User List</button>
          <button className={`btn btn-sm ${tab === 'create' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('create')}>+ Create Account</button>
          <button className={`btn btn-sm ${tab === 'bulk' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('bulk')}>📁 Bulk Import (CSV)</button>
        </div>
      </div>

      {tab === 'list' && (
        <div className="section-card">
          <div className="section-header">
            <div className="section-title">All Accounts ({users.length})</div>
            {/* Filters & Search */}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
              <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none', fontSize: 14 }}></span>
              <input
                value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search name, username, email, or LRN..."
                style={{
                  width: '100%', padding: '9px 12px 9px 36px',
                  background: 'var(--bg-darker)', border: '1px solid var(--border)',
                  borderRadius: 10, color: 'var(--text-primary)', fontSize: 13,
                  outline: 'none', boxSizing: 'border-box',
                }}
                onFocus={e => e.target.style.borderColor = 'var(--blue)'}
                onBlur={e => e.target.style.borderColor = 'var(--border)'}
              />
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {['', 'student', 'teacher'].map(r => (
                <button key={r} className={`btn btn-sm ${roleFilter === r ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setRoleFilter(r)}>
                  {r === '' ? 'All' : r === 'student' ? '🎓 Students' : 'Teachers'}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {['', 'active', 'pending', 'inactive', 'archived'].map(accountStatus => (
                <button key={accountStatus} className={`btn btn-sm ${statusFilter === accountStatus ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setStatusFilter(accountStatus)}>
                  {accountStatus === '' ? 'All Statuses' : accountStatus.charAt(0).toUpperCase() + accountStatus.slice(1)}
                </button>
              ))}
            </div>
          </div>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ cursor: 'pointer' }} onClick={() => handleSort('full_name')}>Name {sortConfig.key === 'full_name' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}</th>
                <th style={{ cursor: 'pointer' }} onClick={() => handleSort('username')}>Username {sortConfig.key === 'username' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}</th>
                <th style={{ cursor: 'pointer', minWidth: 100 }} onClick={() => handleSort('role')}>Role {sortConfig.key === 'role' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}</th>
                <th style={{ cursor: 'pointer' }} onClick={() => handleSort('student_id_number')}>LRN / Student ID {sortConfig.key === 'student_id_number' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}</th>
                <th style={{ cursor: 'pointer' }} onClick={() => handleSort('current_xp')}>XP {sortConfig.key === 'current_xp' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}</th>
                <th style={{ cursor: 'pointer' }} onClick={() => handleSort('account_status')}>Status {sortConfig.key === 'account_status' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loadingUsers && <tr><td colSpan={7} style={{ textAlign:'center', color:'var(--text-muted)', padding:40 }}><div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:10 }}><div style={{ width:28,height:28,border:'2px solid var(--border)',borderTopColor:'var(--blue)',borderRadius:'50%',animation:'spin 0.8s linear infinite' }} /><span style={{fontSize:13}}>Loading users...</span></div></td></tr>}
              {!loadingUsers && sortedUsers.length === 0 && <tr><td colSpan={7} style={{ textAlign:'center', color:'var(--text-muted)', padding:40 }}>No users found matching your search.</td></tr>}
              {sortedUsers.map(u => {
                const initials = u.full_name?.split(' ').map(p => p[0]).join('').slice(0,2).toUpperCase() || '?';
                const roleColor = u.role === 'student' ? '#3b82f6' : u.role === 'teacher' ? '#22c55e' : '#a855f7';
                return (
                  <tr key={u.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{
                          width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
                          background: `${roleColor}22`, border: `1.5px solid ${roleColor}55`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 12, fontWeight: 800, color: roleColor,
                        }}>{initials}</div>
                        <span style={{ fontWeight: 600 }}>{u.full_name}</span>
                      </div>
                    </td>
                    <td><code style={{ fontSize:12, color:'var(--cyan)' }}>{u.username}</code></td>
                    <td><span className={`badge ${u.role === 'student' ? 'badge-blue' : 'badge-amber'}`}>{u.role}</span></td>
                    <td style={{ fontFamily:'monospace', fontSize:12 }}>{u.student_id_number || '—'}</td>
                    <td style={{ color: 'var(--amber)', fontWeight: 700 }}>{u.current_xp} XP</td>
                    <td><span className={`badge ${u.account_status === 'active' ? 'badge-green' : u.account_status === 'pending' ? 'badge-amber' : 'badge-red'}`}>{u.account_status}</span></td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <button className="btn btn-outline btn-sm" style={{ padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 6 }} onClick={() => navigate(`/users/${u.id}/view`)}><Eye size={14} /> View</button>
                        <button className="btn btn-outline btn-sm" style={{ padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--blue)', borderColor: 'var(--blue)' }} onClick={() => navigate(`/users/${u.id}/edit`)}><Pencil size={14} /> Edit</button>
                        <button className="btn btn-outline btn-sm" style={{ padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--amber)', borderColor: 'var(--amber)' }} onClick={() => navigate(`/users/${u.id}/archive`)}><Archive size={14} /> {u.account_status === 'archived' ? 'Restore' : 'Archive'}</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="pagination">
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Showing <strong>{sortedUsers.length}</strong> of <strong>{users.length}</strong> accounts</span>
          </div>
        </div>
      )}

      {tab === 'create' && (
        <div style={{ display:'flex', justifyContent:'center' }}>
          <div style={{ width: 560 }}>
            <div className="section-card">
              <h2 style={{ fontSize:20, fontWeight:800, marginBottom:4 }}>Create New Account</h2>
              <p style={{ fontSize:13, color:'var(--text-secondary)', marginBottom:24 }}>
                The username will be shown after creation. Passwords are never displayed.
              </p>

              <form onSubmit={handleCreate}>
                <div className="form-group">
                  <label className="form-label">Role</label>
                  <div className="role-toggle">
                    <button type="button" className={`role-btn ${role === 'student' ? 'active' : ''}`} onClick={() => setRole('student')}>
                      🎓 Student
                    </button>
                    <button type="button" className={`role-btn ${role === 'teacher' ? 'active' : ''}`} onClick={() => setRole('teacher')}>
                      Teacher
                    </button>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">First Name</label>
                    <input className="form-input" placeholder="Jane" value={firstName} onChange={e => setFirstName(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Last Name</label>
                    <input className="form-input" placeholder="Doe" value={lastName} onChange={e => setLastName(e.target.value)} required />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Email {role === 'student' && '(optional)'}</label>
                  <input className="form-input" type="email" placeholder={role === 'teacher' ? 'Required for credential delivery' : 'Optional for students'} value={email} onChange={e => setEmail(e.target.value)} required={role === 'teacher'} />
                </div>

                {role === 'student' && <div className="form-group">
                  <label className="form-label">LRN / Student ID</label>
                  <input className="form-input" placeholder="Enter the learner reference number" value={idNumber} onChange={e => setIdNumber(e.target.value)} required />
                </div>}

                {createError && (
                  <div style={{ marginBottom:14, padding:'10px 14px', background:'var(--red-glow)', border:'1px solid rgba(239,68,68,0.3)', borderRadius:8, fontSize:13, color:'var(--red)' }}>
                    {createError}
                  </div>
                )}

                <button type="submit" className="btn btn-primary btn-full" style={{ padding:'12px', fontSize:15 }} disabled={creating}>
                  {creating ? 'Creating...' : 'Create Account'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {tab === 'bulk' && (
        <div style={{ display:'flex', justifyContent:'center' }}>
          <div style={{ width: 560 }}>
            <div className="section-card">
              <h2 style={{ fontSize:20, fontWeight:800, marginBottom:4 }}>Bulk Account Creation</h2>
              <p style={{ fontSize:13, color:'var(--text-secondary)', marginBottom:24 }}>
                Upload a CSV file to automatically generate multiple accounts. A username-only summary will download after success; temporary passwords are delivered by email when available.
              </p>
              
              <div style={{ marginBottom: 20, padding: 12, background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.2)', borderRadius: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
                <strong>Expected CSV Format (No headers needed, or must start with "First Name"):</strong><br/>
                <code>First Name, Last Name, LRN / Student ID, Role, Email</code><br/>
                <em>Example:</em><br/>
                <code>Jane, Doe, 2024-001, student, jane@example.com</code><br/>
                <code>John, Smith, 2024-002, teacher, john@school.edu</code>
              </div>

              <form onSubmit={handleBulkUpload}>
                <div className="form-group">
                  <label className="form-label">CSV File</label>
                  <input 
                    type="file" 
                    accept=".csv"
                    onChange={e => setBulkFile(e.target.files[0])}
                    style={{ width: '100%', padding: '10px', background: 'var(--bg-darker)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-primary)' }}
                    required
                  />
                </div>

                {bulkError && (
                  <div style={{ marginBottom:14, padding:'10px 14px', background:'var(--red-glow)', border:'1px solid rgba(239,68,68,0.3)', borderRadius:8, fontSize:13, color:'var(--red)' }}>
                    {bulkError}
                  </div>
                )}

                <button type="submit" className="btn btn-primary btn-full" style={{ padding:'12px', fontSize:15 }} disabled={bulkUploading}>
                  {bulkUploading ? 'Uploading & Generating...' : '⚡ Bulk Create Accounts'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

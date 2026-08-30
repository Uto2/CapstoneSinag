import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import api from '../api';
import toast from 'react-hot-toast';

function CredentialsModal({ creds, onClose }) {
  const [copied, setCopied] = useState(false);
  function copyToClipboard() {
    navigator.clipboard.writeText(`Username: ${creds.username}\nPassword: ${creds.default_password}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="modal-overlay">
      <div className="modal">
        <div className="modal-icon">✅</div>
        <div className="modal-title">Account Created!</div>
        <div className="modal-subtitle">
          {creds.full_name} — {creds.role.charAt(0).toUpperCase() + creds.role.slice(1)} at {creds.school}
        </div>
        <div className="credentials-box">
          <div className="credentials-row">
            <span className="credentials-label">Username</span>
            <span className="credentials-value">{creds.username}</span>
          </div>
          <div style={{ borderTop: '1px solid var(--border)', margin: '8px 0' }} />
          <div className="credentials-row">
            <span className="credentials-label">Default Password</span>
            <span className="credentials-value">{creds.default_password}</span>
          </div>
        </div>
        <div className="warn-text">
          ⚠ This password will only be shown once. Print or copy it now and give it to the user.
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-outline" style={{ flex: 1 }} onClick={copyToClipboard}>
            {copied ? '✅ Copied!' : '📋 Copy Credentials'}
          </button>
          <button className="btn btn-primary" style={{ flex: 1 }} onClick={onClose}>
            ✅ Done
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ManageUsersPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('list'); // 'list' | 'create'
  const [users, setUsers] = useState([]);
  const [schools, setSchools] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [roleFilter, setRoleFilter] = useState('');
  const [search, setSearch] = useState('');

  // Create form state
  const [role, setRole] = useState('student');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [gradeLevel, setGradeLevel] = useState('7');
  const [assignedGrades, setAssignedGrades] = useState([]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [newCreds, setNewCreds] = useState(null);

  const [bulkFile, setBulkFile] = useState(null);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkError, setBulkError] = useState('');

  const [sortConfig, setSortConfig] = useState({ key: 'role', direction: 'asc' });

  useEffect(() => {
    loadUsers();
    api.get('/api/v1/admin/schools/').then(r => setSchools(r.data)).catch(() => {});
  }, []);

  function loadUsers() {
    setLoadingUsers(true);
    const params = roleFilter ? `?role=${roleFilter}` : '';
    api.get(`/api/v1/admin/users/${params}`)
      .then(r => setUsers(r.data))
      .catch(() => setUsers([]))
      .finally(() => setLoadingUsers(false));
  }

  useEffect(() => { loadUsers(); }, [roleFilter]);

  async function handleCreate(e) {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      const payload = {
        role, first_name: firstName, last_name: lastName,
        id_number: idNumber, school_id: schoolId,
        ...(role === 'student' ? { grade_level: parseInt(gradeLevel) } : { assigned_grades: assignedGrades }),
      };
      const res = await api.post('/api/v1/admin/users/create/', payload);
      setNewCreds(res.data);
      setFirstName(''); setLastName(''); setIdNumber(''); setSchoolId(''); setGradeLevel('7');
      loadUsers();
    } catch (err) {
      setCreateError(err.response?.data?.error || 'Failed to create account.');
    } finally {
      setCreating(false);
    }
  }

  function toggleGrade(g) {
    setAssignedGrades(prev => prev.includes(g) ? prev.filter(x => x !== g) : [...prev, g]);
  }

  async function handleBulkUpload(e) {
    e.preventDefault();
    setBulkError('');
    if (!schoolId) return setBulkError('Please select a school.');
    if (!bulkFile) return setBulkError('Please select a CSV file.');

    setBulkUploading(true);
    const form = new FormData();
    form.append('school_id', schoolId);
    form.append('file', bulkFile);

    try {
      const res = await api.post('/api/v1/admin/users/bulk-create/', form);
      const created = res.data.created_users;
      
      // Auto-download credentials CSV
      const csvContent = 'First Name,Last Name,ID Number,Role,Username,Default Password\n' + 
        created.map(c => `${c.first_name},${c.last_name},${c.id_number},${c.role},${c.username},${c.default_password}`).join('\n');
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
        u.school?.toLowerCase().includes(q);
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
          <p className="page-subtitle">Create and manage all student and teacher accounts.</p>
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
              <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none', fontSize: 14 }}>🔍</span>
              <input
                value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search name, username, ID, school..."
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
                  {r === '' ? 'All' : r === 'student' ? '🎓 Students' : '👨‍🏫 Teachers'}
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
                <th style={{ cursor: 'pointer' }} onClick={() => handleSort('school')}>School {sortConfig.key === 'school' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}</th>
                <th style={{ cursor: 'pointer' }} onClick={() => handleSort('student_id_number')}>ID No. {sortConfig.key === 'student_id_number' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}</th>
                <th style={{ cursor: 'pointer' }} onClick={() => handleSort('current_xp')}>XP {sortConfig.key === 'current_xp' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}</th>
                <th style={{ cursor: 'pointer' }} onClick={() => handleSort('is_first_login')}>Status {sortConfig.key === 'is_first_login' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loadingUsers && <tr><td colSpan={8} style={{ textAlign:'center', color:'var(--text-muted)', padding:40 }}><div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:10 }}><div style={{ width:28,height:28,border:'2px solid var(--border)',borderTopColor:'var(--blue)',borderRadius:'50%',animation:'spin 0.8s linear infinite' }} /><span style={{fontSize:13}}>Loading users...</span></div></td></tr>}
              {!loadingUsers && sortedUsers.length === 0 && <tr><td colSpan={8} style={{ textAlign:'center', color:'var(--text-muted)', padding:40 }}>No users found matching your search.</td></tr>}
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
                    <td style={{ color:'var(--text-secondary)', fontSize:12 }}>{u.school || '—'}</td>
                    <td style={{ fontFamily:'monospace', fontSize:12 }}>{u.student_id_number || '—'}</td>
                    <td style={{ color: 'var(--amber)', fontWeight: 700 }}>{u.current_xp} XP</td>
                    <td><span className={`badge ${u.is_first_login ? 'badge-amber' : 'badge-green'}`}>{u.is_first_login ? '⏳ First Login' : '● Active'}</span></td>
                    <td>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button title="View" style={{
                          width: 30, height: 30, borderRadius: 8, border: '1px solid var(--border)',
                          background: 'var(--bg-darker)', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 14,
                          display:'flex',alignItems:'center',justifyContent:'center', transition:'all 0.15s'
                        }}
                          onClick={() => navigate(`/users/${u.id}/view`)}
                          onMouseEnter={e => { e.currentTarget.style.borderColor='var(--blue)'; e.currentTarget.style.color='var(--blue)'; }}
                          onMouseLeave={e => { e.currentTarget.style.borderColor='var(--border)'; e.currentTarget.style.color='var(--text-secondary)'; }}
                        >👁</button>
                        <button title="Edit" style={{
                          width: 30, height: 30, borderRadius: 8, border: '1px solid var(--border)',
                          background: 'var(--bg-darker)', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 14,
                          display:'flex',alignItems:'center',justifyContent:'center', transition:'all 0.15s'
                        }}
                          onClick={() => navigate(`/users/${u.id}/edit`)}
                          onMouseEnter={e => { e.currentTarget.style.borderColor='var(--blue)'; e.currentTarget.style.color='var(--blue)'; }}
                          onMouseLeave={e => { e.currentTarget.style.borderColor='var(--border)'; e.currentTarget.style.color='var(--text-secondary)'; }}
                        >✏️</button>
                        <button title="Delete" style={{
                          width: 30, height: 30, borderRadius: 8, border: '1px solid var(--border)',
                          background: 'var(--bg-darker)', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 14,
                          display:'flex',alignItems:'center',justifyContent:'center', transition:'all 0.15s'
                        }}
                          onClick={() => navigate(`/users/${u.id}/delete`)}
                          onMouseEnter={e => { e.currentTarget.style.borderColor='var(--red)'; e.currentTarget.style.color='var(--red)'; }}
                          onMouseLeave={e => { e.currentTarget.style.borderColor='var(--border)'; e.currentTarget.style.color='var(--text-secondary)'; }}
                        >🗑️</button>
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
                Generated credentials will be shown once. Save them before closing.
              </p>

              <form onSubmit={handleCreate}>
                <div className="form-group">
                  <label className="form-label">Role</label>
                  <div className="role-toggle">
                    <button type="button" className={`role-btn ${role === 'student' ? 'active' : ''}`} onClick={() => setRole('student')}>
                      🎓 Student
                    </button>
                    <button type="button" className={`role-btn ${role === 'teacher' ? 'active' : ''}`} onClick={() => setRole('teacher')}>
                      👨‍🏫 Teacher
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

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">ID Number</label>
                    <input className="form-input" placeholder="e.g. 2024-0001" value={idNumber} onChange={e => setIdNumber(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">School</label>
                    <select className="form-select" value={schoolId} onChange={e => setSchoolId(e.target.value)} required>
                      <option value="">Select school...</option>
                      {schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                </div>

                {role === 'student' && (
                  <div className="form-group">
                    <label className="form-label">Grade Level</label>
                    <select className="form-select" value={gradeLevel} onChange={e => setGradeLevel(e.target.value)}>
                      {[7, 8, 9, 10].map(g => <option key={g} value={g}>Grade {g}</option>)}
                    </select>
                  </div>
                )}

                {role === 'teacher' && (
                  <div className="form-group">
                    <label className="form-label">Assigned Grade Levels</label>
                    <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginTop:6 }}>
                      {[7, 8, 9, 10].map(g => (
                        <button key={g} type="button"
                          className={`btn btn-sm ${assignedGrades.includes(g) ? 'btn-primary' : 'btn-outline'}`}
                          onClick={() => toggleGrade(g)}>
                          Grade {g}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {createError && (
                  <div style={{ marginBottom:14, padding:'10px 14px', background:'var(--red-glow)', border:'1px solid rgba(239,68,68,0.3)', borderRadius:8, fontSize:13, color:'var(--red)' }}>
                    {createError}
                  </div>
                )}

                <button type="submit" className="btn btn-primary btn-full" style={{ padding:'12px', fontSize:15 }} disabled={creating}>
                  {creating ? 'Creating...' : '⚡ Generate Account & Credentials'}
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
                Upload a CSV file to automatically generate multiple accounts. A credentials file will be downloaded automatically upon success.
              </p>
              
              <div style={{ marginBottom: 20, padding: 12, background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.2)', borderRadius: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
                <strong>Expected CSV Format (No headers needed, or must start with "First Name"):</strong><br/>
                <code>First Name, Last Name, ID Number, Role</code><br/>
                <em>Example:</em><br/>
                <code>Jane, Doe, 2024-001, student</code><br/>
                <code>John, Smith, 2024-002, teacher</code>
              </div>

              <form onSubmit={handleBulkUpload}>
                <div className="form-group">
                  <label className="form-label">School</label>
                  <select className="form-select" value={schoolId} onChange={e => setSchoolId(e.target.value)} required>
                    <option value="">Select school...</option>
                    {schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>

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

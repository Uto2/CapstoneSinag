import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil, Trash2, UserPlus } from 'lucide-react';
import Layout from '../components/Layout';
import api from '../api';
import toast from 'react-hot-toast';

export default function ClassManagementPage() {
  const navigate = useNavigate();
  const [classes, setClasses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Form states
  const [showAddForm, setShowAddForm] = useState(false);
  const [className, setClassName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('7');
  const [teacherId, setTeacherId] = useState('');
  const [creating, setCreating] = useState(false);

  // Enrollment states
  const [enrollModal, setEnrollModal] = useState(null); // stores class_id
  const [selectedStudents, setSelectedStudents] = useState([]);

  useEffect(() => {
    loadData();
  }, []);

  function loadData() {
    setLoading(true);
    Promise.all([
      api.get('/api/v1/admin/classes/'),
      api.get('/api/v1/admin/users/?role=teacher'),
      api.get('/api/v1/admin/users/?role=student')
    ]).then(([clsRes, tRes, sRes]) => {
      setClasses(clsRes.data);
      setTeachers(tRes.data);
      setStudents(sRes.data);
    }).catch(e => {
      console.error(e);
      toast.error('Failed to load data');
    }).finally(() => setLoading(false));
  }

  async function handleCreate(e) {
    e.preventDefault();
    setCreating(true);
    try {
      await api.post('/api/v1/admin/classes/', {
        name: className,
        grade_level: parseInt(gradeLevel),
        teacher_id: teacherId
      });
      setShowAddForm(false);
      setClassName('');
      setTeacherId('');
      toast.success('Class created successfully!');
      loadData();
    } catch (e) {
      toast.error('Failed to create class.');
    } finally {
      setCreating(false);
    }
  }

  async function handleEnroll() {
    if (selectedStudents.length === 0) return;
    try {
      await api.post('/api/v1/admin/classes/enroll/', {
        class_id: enrollModal,
        student_ids: selectedStudents
      });
      setEnrollModal(null);
      setSelectedStudents([]);
      toast.success('Students enrolled successfully!');
      loadData();
    } catch (e) {
      toast.error('Failed to enroll students.');
    }
  }

  return (
    <Layout>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Class Management</h1>
          <p className="page-subtitle">Group students into sections and assign teachers</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowAddForm(true)}>
          + Create Class
        </button>
      </div>

      {showAddForm && (
        <div className="section-card" style={{ marginBottom: 20 }}>
          <div className="section-header">
            <div className="section-title">Create New Class</div>
          </div>
          <form onSubmit={handleCreate} style={{ display: 'flex', gap: 15, alignItems: 'flex-end' }}>
            <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
              <label className="form-label">Class / Section Name</label>
              <input 
                type="text" className="form-input" required 
                placeholder="e.g. Newton Section A"
                value={className} onChange={e => setClassName(e.target.value)} 
              />
            </div>
            <div className="form-group" style={{ width: 120, marginBottom: 0 }}>
              <label className="form-label">Grade</label>
              <select className="form-input" value={gradeLevel} onChange={e => setGradeLevel(e.target.value)}>
                <option value="7">Grade 7</option>
                <option value="8">Grade 8</option>
                <option value="9">Grade 9</option>
                <option value="10">Grade 10</option>
              </select>
            </div>
            <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
              <label className="form-label">Assign Teacher</label>
              <select className="form-input" required value={teacherId} onChange={e => setTeacherId(e.target.value)}>
                <option value="" disabled>Select Teacher...</option>
                {teachers.map(t => (
                  <option key={t.id} value={t.id}>{t.first_name} {t.last_name}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn btn-primary" disabled={creating}>
              {creating ? 'Saving...' : 'Save Class'}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => setShowAddForm(false)}>
              Cancel
            </button>
          </form>
        </div>
      )}

      <div className="section-card">
        <div className="section-header">
          <div className="section-title">All Classes</div>
          <input className="form-input" placeholder="Search by name, teacher, or code..." style={{ width: 280 }}
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Class Name</th>
              <th>Grade</th>
              <th>Teacher</th>
              <th>Invite Code</th>
              <th>Students</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6" style={{ textAlign: 'center', padding: 20 }}>Loading classes...</td></tr>
            ) : classes.length === 0 ? (
              <tr><td colSpan="6" style={{ textAlign: 'center', padding: 20 }}>No classes created yet.</td></tr>
            ) : (
              classes
                .filter(c => c.name.toLowerCase().includes(search.toLowerCase()) || 
                             c.teacher_name.toLowerCase().includes(search.toLowerCase()) ||
                             c.invite_code.toLowerCase().includes(search.toLowerCase()))
                .map(c => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong></td>
                  <td>Grade {c.grade_level}</td>
                  <td>{c.teacher_name}</td>
                  <td><span className="badge badge-blue" style={{ fontFamily: 'monospace' }}>{c.invite_code}</span></td>
                  <td>{c.student_count}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <button className="btn btn-outline btn-sm" style={{ padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 6 }} onClick={() => setEnrollModal(c.id)}><UserPlus size={14} /> Enroll</button>
                      <button className="btn btn-outline btn-sm" style={{ padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--blue)', borderColor: 'var(--blue)' }} onClick={() => navigate(`/classes/${c.id}/edit`)}><Pencil size={14} /> Edit</button>
                      <button className="btn btn-outline btn-sm" style={{ padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--red)', borderColor: 'var(--red)' }} onClick={() => navigate(`/classes/${c.id}/delete`)}><Trash2 size={14} /> Delete</button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {enrollModal && (
        <div className="modal-overlay">
          <div className="modal" style={{ maxWidth: 500 }}>
            <div className="modal-title">Enroll Students</div>
            <div className="modal-subtitle">Select students to add to this class.</div>
            
            <div style={{ maxHeight: 300, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8, margin: '15px 0' }}>
              {students
                .filter(s => {
                  const targetClass = classes.find(c => c.id === enrollModal);
                  // Optional: filter students that match the grade level (if s.grade_level exists, otherwise just a visual warning)
                  // Assuming backend returns students of all grades for now, we'll just show full_name
                  return true; 
                })
                .map(s => (
                <label key={s.id} style={{ display: 'flex', padding: 10, borderBottom: '1px solid var(--border)', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                  <input 
                    type="checkbox" 
                    checked={selectedStudents.includes(s.id)}
                    onChange={(e) => {
                      if (e.target.checked) setSelectedStudents(prev => [...prev, s.id]);
                      else setSelectedStudents(prev => prev.filter(id => id !== s.id));
                    }}
                  />
                  <span>
                    <strong>{s.full_name || `${s.first_name || ''} ${s.last_name || ''}`.trim() || 'Unnamed Student'}</strong>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>ID: {s.student_id_number || 'N/A'} • {s.school || s.school_name || 'No School'}</div>
                  </span>
                </label>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setEnrollModal(null)}>Cancel</button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleEnroll} disabled={selectedStudents.length === 0}>
                Enroll {selectedStudents.length} Students
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

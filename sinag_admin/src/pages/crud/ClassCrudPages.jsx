import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Layout from '../../components/Layout';
import api from '../../api';
import toast from 'react-hot-toast';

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

function StatPill({ label, value, color = 'var(--text-primary)', mono = false }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '14px 20px',
      background: 'linear-gradient(135deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0.01) 100%)',
      border: '1px solid var(--border)', borderRadius: 12,
    }}>
      <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>{label}</span>
      <span style={{ fontSize: 15, fontWeight: 700, color, fontFamily: mono ? 'monospace' : 'inherit' }}>{value}</span>
    </div>
  );
}

/* ══════════════════════════════════════════════
   EDIT CLASS
══════════════════════════════════════════════ */
export function EditClassPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [cls, setCls] = useState(null);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('7');
  const [teacherId, setTeacherId] = useState('');

  useEffect(() => {
    Promise.all([
      api.get(`/api/v1/admin/classes/${id}/`),
      api.get('/api/v1/admin/users/?role=teacher')
    ]).then(([clsRes, tRes]) => {
      setCls(clsRes.data);
      setName(clsRes.data.name || '');
      setGradeLevel(clsRes.data.grade_level || '7');
      setTeacherId(clsRes.data.teacher_id || '');
      setTeachers(tRes.data);
    }).catch(() => toast.error('Failed to load class data.'))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put(`/api/v1/admin/classes/${id}/`, {
        name, grade_level: parseInt(gradeLevel), teacher_id: teacherId
      });
      toast.success('Class updated successfully!');
      navigate('/classes');
    } catch (err) {
      toast.error('Failed to update class.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;
  if (!cls) return <Layout><div style={{ padding: 40, textAlign: 'center', color: 'var(--red)' }}>Class not found.</div></Layout>;

  return (
    <Layout>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
        <button onClick={() => navigate('/classes')} style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)',
          borderRadius: 10, padding: '8px 14px', cursor: 'pointer', fontSize: 14
        }}>← Back</button>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Edit Class</h1>
          <p className="page-subtitle" style={{ margin: 0 }}>Updating &quot;{cls.name}&quot;</p>
        </div>
      </div>

      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <div style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)',
          borderRadius: 20, padding: '32px 28px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24, paddingBottom: 16, borderBottom: '1px solid var(--border)' }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(59,130,246,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📚</div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Class Information</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Edit the fields below and save.</div>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="form-group" style={{ marginBottom: 18 }}>
              <label className="form-label">Class Name</label>
              <input className="form-input" value={name} onChange={e => setName(e.target.value)} required placeholder="e.g. Section A - Mathematics" />
            </div>

            <div className="form-row" style={{ marginBottom: 28 }}>
              <div className="form-group">
                <label className="form-label">Grade Level</label>
                <select className="form-input" value={gradeLevel} onChange={e => setGradeLevel(e.target.value)}>
                  <option value="7">Grade 7</option>
                  <option value="8">Grade 8</option>
                  <option value="9">Grade 9</option>
                  <option value="10">Grade 10</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Assign Teacher</label>
                <select className="form-input" value={teacherId} onChange={e => setTeacherId(e.target.value)} required>
                  <option value="" disabled>Select teacher...</option>
                  {teachers.map(t => <option key={t.id} value={t.id}>{t.full_name || `${t.first_name} ${t.last_name}`}</option>)}
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12 }}>
              <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={() => navigate('/classes')} disabled={saving}>Cancel</button>
              <button type="submit" className="btn btn-primary" style={{ flex: 2 }} disabled={saving}>
                {saving
                  ? <span style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center' }}><span style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.8s linear infinite', display: 'inline-block' }} /> Saving...</span>
                  : '💾 Save Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Layout>
  );
}

/* ══════════════════════════════════════════════
   DELETE CLASS
══════════════════════════════════════════════ */
export function DeleteClassPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [cls, setCls] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    api.get(`/api/v1/admin/classes/${id}/`)
      .then(res => setCls(res.data))
      .catch(() => toast.error('Failed to load class data.'))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleDelete() {
    setDeleting(true);
    try {
      await api.delete(`/api/v1/admin/classes/${id}/delete/`);
      toast.success('Class deleted successfully!');
      navigate('/classes');
    } catch (e) {
      toast.error('Failed to delete class.');
      setDeleting(false);
    }
  }

  if (loading) return <LoadingState />;
  if (!cls) return <Layout><div style={{ padding: 40, textAlign: 'center', color: 'var(--red)' }}>Class not found.</div></Layout>;

  return (
    <Layout>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
        <button onClick={() => navigate('/classes')} style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)',
          borderRadius: 10, padding: '8px 14px', cursor: 'pointer', fontSize: 14
        }}>← Back</button>
        <div>
          <h1 className="page-title" style={{ margin: 0, color: 'var(--red)' }}>Delete Class</h1>
          <p className="page-subtitle" style={{ margin: 0 }}>This action is permanent and cannot be undone.</p>
        </div>
      </div>

      <div style={{ maxWidth: 560, margin: '0 auto' }}>
        {/* Class preview card */}
        <div style={{
          background: 'linear-gradient(135deg, rgba(239,68,68,0.06) 0%, var(--bg-card) 100%)',
          border: '1px solid rgba(239,68,68,0.35)', borderRadius: 20,
          padding: '28px 24px', marginBottom: 16,
          display: 'flex', alignItems: 'center', gap: 20,
        }}>
          <div style={{
            width: 60, height: 60, borderRadius: 16,
            background: 'rgba(239,68,68,0.15)', border: '2px solid rgba(239,68,68,0.5)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 26, flexShrink: 0,
          }}>📚</div>
          <div>
            <div style={{ fontSize: 20, fontWeight: 800 }}>{cls.name}</div>
            <div style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 4 }}>Grade {cls.grade_level}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
              Invite Code: <span style={{ fontFamily: 'monospace', color: 'var(--cyan)', fontWeight: 700 }}>{cls.invite_code}</span>
            </div>
          </div>
        </div>

        {/* Warning */}
        <div style={{
          background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)',
          borderRadius: 12, padding: '14px 18px', marginBottom: 20,
          display: 'flex', gap: 12, alignItems: 'flex-start',
        }}>
          <span style={{ fontSize: 20, flexShrink: 0 }}>⚠️</span>
          <div style={{ fontSize: 13, color: 'var(--red)', lineHeight: 1.6 }}>
            <strong>Warning: This cannot be undone.</strong> All students enrolled in this class will be unenrolled, and the class data will be permanently removed.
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
            I understand this will permanently delete <strong>{cls.name}</strong> and all enrollments.
          </span>
        </label>

        <div style={{ display: 'flex', gap: 12 }}>
          <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => navigate('/classes')} disabled={deleting}>Cancel</button>
          <button className="btn btn-danger" style={{ flex: 1, opacity: confirmed ? 1 : 0.4, transition: 'opacity 0.2s' }}
            onClick={handleDelete} disabled={deleting || !confirmed}>
            {deleting
              ? <span style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center' }}><span style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.8s linear infinite', display: 'inline-block' }} /> Deleting...</span>
              : '🗑️ Yes, Delete Permanently'}
          </button>
        </div>
      </div>
    </Layout>
  );
}

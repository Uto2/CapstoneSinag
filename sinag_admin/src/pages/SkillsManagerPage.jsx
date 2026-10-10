import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import api from '../api';
import toast from 'react-hot-toast';
import { Pencil, Trash2, Plus, Save, X, BookOpen } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';

export default function SkillsManagerPage() {
  const [skills, setSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [gradeLevel, setGradeLevel] = useState('7');
  const [termFilter, setTermFilter] = useState('ALL');

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    deped_code: '',
    domain: '',
    term_number: 1,
    grade_level: 7
  });

  // Delete Confirm State
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [skillToDelete, setSkillToDelete] = useState(null);

  function loadSkills() {
    setLoading(true);
    let url = `/api/v1/admin/skills/?grade_level=${gradeLevel}`;
    if (termFilter !== 'ALL') {
      url += `&term_number=${termFilter}`;
    }
    
    api.get(url)
      .then(r => setSkills(r.data))
      .catch(() => {
        setSkills([]);
        toast.error('Failed to load skills');
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadSkills();
  }, [gradeLevel, termFilter]);

  function handleOpenModal(skill = null) {
    if (skill) {
      setEditingId(skill.id);
      setFormData({
        name: skill.name,
        deped_code: skill.deped_code || '',
        domain: skill.domain || '',
        term_number: skill.term_number,
        grade_level: skill.grade_level
      });
    } else {
      setEditingId(null);
      setFormData({
        name: '',
        deped_code: '',
        domain: '',
        term_number: 1,
        grade_level: parseInt(gradeLevel)
      });
    }
    setModalOpen(true);
  }

  async function handleSaveSkill(e) {
    e.preventDefault();
    try {
      if (editingId) {
        await api.patch(`/api/v1/admin/skills/${editingId}/`, formData);
        toast.success('Topic updated');
      } else {
        await api.post('/api/v1/admin/skills/', formData);
        toast.success('Topic created');
      }
      setModalOpen(false);
      loadSkills();
    } catch (err) {
      toast.error('Failed to save topic');
    }
  }

  function confirmDelete(skill) {
    setSkillToDelete(skill);
    setDeleteConfirmOpen(true);
  }

  async function handleDelete() {
    if (!skillToDelete) return;
    try {
      await api.delete(`/api/v1/admin/skills/${skillToDelete.id}/`);
      toast.success('Topic deleted');
      loadSkills();
    } catch (err) {
      toast.error('Failed to delete topic');
    } finally {
      setDeleteConfirmOpen(false);
      setSkillToDelete(null);
    }
  }

  return (
    <Layout>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Skills &amp; Topics Manager</h1>
          <p className="page-subtitle">Manage DepEd-aligned standard curriculum topics for teachers.</p>
        </div>
        <button className="btn btn-primary" onClick={() => handleOpenModal()} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Plus size={16} /> Add Topic
        </button>
      </div>

      <div className="section-card">
        <div style={{ display: 'flex', gap: 15, marginBottom: 20 }}>
          <div className="form-group" style={{ flex: 1, maxWidth: 200, marginBottom: 0 }}>
            <label className="form-label" style={{ marginBottom: 4 }}>Grade Level</label>
            <select className="form-select" value={gradeLevel} onChange={e => setGradeLevel(e.target.value)}>
              <option value="7">Grade 7</option>
              <option value="8">Grade 8</option>
              <option value="9">Grade 9</option>
              <option value="10">Grade 10</option>
            </select>
          </div>
          <div className="form-group" style={{ flex: 1, maxWidth: 200, marginBottom: 0 }}>
            <label className="form-label" style={{ marginBottom: 4 }}>Trimester</label>
            <select className="form-select" value={termFilter} onChange={e => setTermFilter(e.target.value)}>
              <option value="ALL">All Trimesters</option>
              <option value="1">Trimester 1</option>
              <option value="2">Trimester 2</option>
              <option value="3">Trimester 3</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Loading topics...</div>
        ) : skills.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
            No topics found for this grade and term. Click "Add Topic" to create one.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {[1, 2, 3].map(term => {
              if (termFilter !== 'ALL' && termFilter !== String(term)) return null;
              
              const termSkills = skills.filter(s => s.term_number === term);
              if (termSkills.length === 0) return null;

              return (
                <div key={term}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    Trimester {term} <span style={{ fontWeight: 400, marginLeft: 8 }}>({termSkills.length} topics)</span>
                  </div>
                  <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
                    {termSkills.map((skill, index) => (
                      <div key={skill.id} style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '12px 16px', background: 'var(--bg-primary)',
                        borderBottom: index < termSkills.length - 1 ? '1px solid var(--border)' : 'none'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <BookOpen size={16} color="var(--blue)" />
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{skill.name}</div>
                            {skill.deped_code && <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>Code: {skill.deped_code}</div>}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button onClick={() => handleOpenModal(skill)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', padding: 4 }}>
                            <Pencil size={16} />
                          </button>
                          <button onClick={() => confirmDelete(skill)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--red)', padding: 4 }}>
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit/Create Modal */}
      {modalOpen && (
        <div className="modal-backdrop">
          <div className="modal-content" style={{ maxWidth: 500 }}>
            <div className="modal-header">
              <h2>{editingId ? 'Edit Topic' : 'Add New Topic'}</h2>
              <button className="modal-close" onClick={() => setModalOpen(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveSkill} className="modal-body">
              <div className="form-group">
                <label className="form-label">Topic Name</label>
                <input 
                  type="text" 
                  className="form-input" 
                  value={formData.name} 
                  onChange={e => setFormData({...formData, name: e.target.value})} 
                  placeholder="e.g. Linear Equations"
                  required 
                />
              </div>
              
              <div className="form-group">
                <label className="form-label">DepEd Code (Optional)</label>
                <input 
                  type="text" 
                  className="form-input" 
                  value={formData.deped_code} 
                  onChange={e => setFormData({...formData, deped_code: e.target.value})} 
                  placeholder="e.g. M7AL-Ia-1"
                />
              </div>
              
              <div style={{ display: 'flex', gap: 15 }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label">Grade Level</label>
                  <select className="form-select" value={formData.grade_level} onChange={e => setFormData({...formData, grade_level: parseInt(e.target.value)})}>
                    <option value="7">Grade 7</option>
                    <option value="8">Grade 8</option>
                    <option value="9">Grade 9</option>
                    <option value="10">Grade 10</option>
                  </select>
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label">Trimester</label>
                  <select className="form-select" value={formData.term_number} onChange={e => setFormData({...formData, term_number: parseInt(e.target.value)})}>
                    <option value="1">Trimester 1</option>
                    <option value="2">Trimester 2</option>
                    <option value="3">Trimester 3</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
                <div className="form-group" style={{ flex: 1 }}><label className="form-label">Domain (matches curriculum documents)</label><input className="form-input" maxLength={80} value={formData.domain} placeholder="For example: Algebra" onChange={e => setFormData({ ...formData, domain: e.target.value })} /></div>
                <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Save size={16} /> Save Topic
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmModal 
        isOpen={deleteConfirmOpen}
        title="Delete Topic"
        message={`Are you sure you want to delete "${skillToDelete?.name}"? This may affect classes that have already assigned work for this topic.`}
        confirmText="Delete"
        cancelText="Cancel"
        onConfirm={handleDelete}
        onCancel={() => { setDeleteConfirmOpen(false); setSkillToDelete(null); }}
        isDanger={true}
      />
    </Layout>
  );
}

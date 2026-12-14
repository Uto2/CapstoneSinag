import { useState, useEffect, useMemo, useCallback } from 'react';
import Layout from '../components/Layout';
import api from '../api';
import toast from 'react-hot-toast';
import { Pencil, Trash2, Plus, Save, X, BookOpen, Search, Layers } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';

export default function SkillsManagerPage() {
  const [skills, setSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [gradeLevel, setGradeLevel] = useState('7');
  const [termFilter, setTermFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    deped_code: '',
    domain: '',
    term_number: 1,
    grade_level: 7,
  });

  // Delete Confirm State
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [skillToDelete, setSkillToDelete] = useState(null);

  const loadSkills = useCallback(() => {
    setLoading(true);
    let url = `/api/v1/admin/skills/?grade_level=${gradeLevel}`;
    if (termFilter !== 'ALL') {
      url += `&term_number=${termFilter}`;
    }

    api
      .get(url)
      .then((r) => setSkills(r.data))
      .catch(() => {
        setSkills([]);
        toast.error('Failed to load curriculum topics');
      })
      .finally(() => setLoading(false));
  }, [gradeLevel, termFilter]);

  useEffect(() => {
    loadSkills();
  }, [loadSkills]);

  function handleOpenModal(skill = null) {
    if (skill) {
      setEditingId(skill.id);
      setFormData({
        name: skill.name,
        deped_code: skill.deped_code || '',
        domain: skill.domain || '',
        term_number: skill.term_number,
        grade_level: skill.grade_level,
      });
    } else {
      setEditingId(null);
      setFormData({
        name: '',
        deped_code: '',
        domain: '',
        term_number: termFilter !== 'ALL' ? parseInt(termFilter, 10) : 1,
        grade_level: parseInt(gradeLevel, 10),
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
      toast.error(err.response?.data?.error || 'Failed to save topic');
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
      toast.error(err.response?.data?.error || 'Failed to delete topic');
    } finally {
      setDeleteConfirmOpen(false);
      setSkillToDelete(null);
    }
  }

  const filteredSkills = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return skills;
    return skills.filter(
      (s) =>
        s.name?.toLowerCase().includes(q) ||
        s.deped_code?.toLowerCase().includes(q) ||
        s.domain?.toLowerCase().includes(q)
    );
  }, [skills, search]);

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1 className="page-title">Curriculum Topics</h1>
          <p className="page-subtitle">
            Manage DepEd MATATAG Grade 7–10 mathematics competencies, codes, and trimester mapping
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => handleOpenModal()}>
          <Plus size={16} /> Add Topic
        </button>
      </div>

      <div className="section-card">
        {/* Filter Toolbar */}
        <div className="toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div className="segmented-tabs" style={{ background: 'var(--bg-card)' }}>
              {['7', '8', '9', '10'].map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`segmented-tab${gradeLevel === g ? ' active' : ''}`}
                  onClick={() => setGradeLevel(g)}
                >
                  Grade {g}
                </button>
              ))}
            </div>

            <select
              className="form-select toolbar-select"
              value={termFilter}
              onChange={(e) => setTermFilter(e.target.value)}
              style={{ width: 165, background: 'var(--bg-card)', padding: '7px 12px' }}
              aria-label="Filter by trimester"
            >
              <option value="ALL">All Trimesters</option>
              <option value="1">Trimester 1</option>
              <option value="2">Trimester 2</option>
              <option value="3">Trimester 3</option>
            </select>
          </div>

          <div className="toolbar-search-box" style={{ position: 'relative', flex: '1 1 220px', maxWidth: 320 }}>
            <Search
              size={14}
              style={{
                position: 'absolute',
                left: 11,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              className="form-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search topic, code, or domain..."
              style={{ paddingLeft: 32, background: 'var(--bg-card)', paddingTop: 7, paddingBottom: 7 }}
            />
          </div>
        </div>

        {loading ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-secondary)' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
              <span className="spinner" />
              <span>Loading Grade {gradeLevel} topics...</span>
            </div>
          </div>
        ) : filteredSkills.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <BookOpen size={40} />
            </div>
            <div className="empty-state-title">No curriculum topics found</div>
            <p style={{ fontSize: 13 }}>
              No topics match Grade {gradeLevel}{' '}
              {termFilter !== 'ALL' ? `· Trimester ${termFilter}` : ''}. Click &ldquo;Add Topic&rdquo; to create one.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            {[1, 2, 3].map((term) => {
              if (termFilter !== 'ALL' && termFilter !== String(term)) return null;

              const termSkills = filteredSkills.filter((s) => s.term_number === term);
              if (termSkills.length === 0) return null;

              return (
                <div key={term}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 10,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: 12.5,
                        fontWeight: 700,
                        color: 'var(--text-secondary)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                      }}
                    >
                      <Layers size={14} style={{ color: 'var(--blue)' }} />
                      <span>Trimester {term}</span>
                      <span className="badge badge-muted">{termSkills.length} topics</span>
                    </div>
                  </div>

                  <div className="table-wrap">
                    <table className="data-table responsive-table">
                      <thead>
                        <tr>
                          <th>Topic / Competency Name</th>
                          <th style={{ width: 170 }}>DepEd Code</th>
                          <th style={{ width: 180 }}>Domain</th>
                          <th style={{ width: 140, textAlign: 'right' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {termSkills.map((skill) => (
                          <tr key={skill.id}>
                            <td data-label="Topic" className="mobile-primary-cell">
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div
                                  style={{
                                    width: 28,
                                    height: 28,
                                    borderRadius: 7,
                                    background: 'var(--blue-glow)',
                                    color: 'var(--blue)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                  }}
                                >
                                  <BookOpen size={14} />
                                </div>
                                <span style={{ fontWeight: 600 }}>{skill.name}</span>
                              </div>
                            </td>
                            <td data-label="DepEd Code">
                              {skill.deped_code ? (
                                <code
                                  style={{
                                    fontSize: 12,
                                    color: 'var(--cyan)',
                                    background: 'var(--cyan-glow)',
                                    padding: '2px 8px',
                                    borderRadius: 6,
                                  }}
                                >
                                  {skill.deped_code}
                                </code>
                              ) : (
                                <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>
                              )}
                            </td>
                            <td data-label="Domain">
                              {skill.domain ? (
                                <span className="chip chip-purple">{skill.domain}</span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>General</span>
                              )}
                            </td>
                            <td data-label="Actions" className="mobile-actions-cell" style={{ textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', gap: 6 }}>
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  onClick={() => handleOpenModal(skill)}
                                >
                                  <Pencil size={13} /> Edit
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  onClick={() => confirmDelete(skill)}
                                >
                                  <Trash2 size={13} /> Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit/Create Modal */}
      {modalOpen && (
        <div className="modal-overlay">
          <div className="modal" style={{ width: 500 }}>
            <div className="modal-header">
              <h2>{editingId ? 'Edit Curriculum Topic' : 'Add Curriculum Topic'}</h2>
              <button type="button" className="modal-close" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveSkill}>
              <div className="form-group">
                <label className="form-label">Topic / Competency Name</label>
                <input
                  type="text"
                  className="form-input"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Linear Equations in One Variable"
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">DepEd Code (Optional)</label>
                  <input
                    type="text"
                    className="form-input mono"
                    value={formData.deped_code}
                    onChange={(e) => setFormData({ ...formData, deped_code: e.target.value })}
                    placeholder="e.g. M7AL-IIh-4"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Curriculum Domain</label>
                  <input
                    type="text"
                    className="form-input"
                    maxLength={80}
                    value={formData.domain}
                    placeholder="e.g. Algebra"
                    onChange={(e) => setFormData({ ...formData, domain: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Grade Level</label>
                  <select
                    className="form-select"
                    value={formData.grade_level}
                    onChange={(e) =>
                      setFormData({ ...formData, grade_level: parseInt(e.target.value, 10) })
                    }
                  >
                    <option value="7">Grade 7</option>
                    <option value="8">Grade 8</option>
                    <option value="9">Grade 9</option>
                    <option value="10">Grade 10</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Trimester</label>
                  <select
                    className="form-select"
                    value={formData.term_number}
                    onChange={(e) =>
                      setFormData({ ...formData, term_number: parseInt(e.target.value, 10) })
                    }
                  >
                    <option value="1">Trimester 1</option>
                    <option value="2">Trimester 2</option>
                    <option value="3">Trimester 3</option>
                  </select>
                </div>
              </div>

              <p
                style={{
                  fontSize: '0.8rem',
                  color: 'var(--text-muted)',
                  marginTop: 4,
                  marginBottom: 0,
                  lineHeight: 1.45,
                }}
              >
                New topics appear right away in Teacher Studio and automatically receive an island
                on the Student Adventure Map for the selected Grade &amp; Trimester (DepEd code is
                optional).
              </p>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 10,
                  marginTop: 20,
                  paddingTop: 16,
                  borderTop: '1px solid var(--border)',
                }}
              >
                <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  <Save size={15} /> {editingId ? 'Save Changes' : 'Create Topic'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmModal
        isOpen={deleteConfirmOpen}
        title="Delete Curriculum Topic"
        message={`Are you sure you want to delete "${skillToDelete?.name}"? Topics linked to existing student mastery records or prerequisite rules are protected.`}
        confirmText="Delete Topic"
        cancelText="Cancel"
        type="danger"
        onConfirm={handleDelete}
        onCancel={() => {
          setDeleteConfirmOpen(false);
          setSkillToDelete(null);
        }}
      />
    </Layout>
  );
}

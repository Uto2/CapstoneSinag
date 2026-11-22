import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Pencil, Trash2, Plus, Search, X, Layers } from 'lucide-react';
import Layout from '../components/Layout';
import WebPaginationBar from '../../../sinag_shared/WebPaginationBar';
import api from '../api';
import toast from 'react-hot-toast';

export default function QuestionBankPage() {
  const navigate = useNavigate();
  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('grade');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [showAddForm, setShowAddForm] = useState(false);
  const [skills, setSkills] = useState([]);

  // Add form state
  const [skillId, setSkillId] = useState('');
  const [questName, setQuestName] = useState('');
  const [problemText, setProblemText] = useState('');
  const [steps, setSteps] = useState([{ expected_regex: '', xp_reward: 10 }]);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(t);
  }, [search]);

  const loadProblems = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      page_size: String(pageSize),
      sort: sortBy,
    });
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (gradeFilter !== 'ALL') params.set('grade', gradeFilter);
    if (sourceFilter !== 'ALL') params.set('source', sourceFilter);

    api
      .get(`/api/v1/admin/problems/?${params.toString()}`)
      .then((r) => {
        if (Array.isArray(r.data)) {
          setProblems(r.data);
          setTotal(r.data.length);
          setTotalPages(1);
        } else {
          setProblems(r.data.results || []);
          setTotal(r.data.total ?? 0);
          setTotalPages(r.data.total_pages ?? 1);
          if (r.data.page && r.data.page !== page) setPage(r.data.page);
        }
      })
      .catch(() => {
        setProblems([]);
        setTotal(0);
        setTotalPages(1);
      })
      .finally(() => setLoading(false));
  }, [page, pageSize, debouncedSearch, gradeFilter, sourceFilter, sortBy]);

  useEffect(() => {
    loadProblems();
  }, [loadProblems]);

  useEffect(() => {
    api
      .get('/api/v1/admin/skills/')
      .then((r) => {
        if (Array.isArray(r.data) && r.data.length > 0) {
          setSkills(r.data.map((s) => ({ id: s.id, name: `Grade ${s.grade_level} · ${s.name}` })));
        }
      })
      .catch(() => {
        api
          .get('/api/v1/quests/')
          .then((r) => {
            const skillsMap = {};
            r.data.forEach((q) => {
              if (q.skill_id) skillsMap[q.skill_id] = q.skill_name;
            });
            setSkills(Object.entries(skillsMap).map(([id, name]) => ({ id, name })));
          })
          .catch(() => {});
      });
  }, []);

  function addStep() {
    setSteps((prev) => [...prev, { expected_regex: '', xp_reward: 10 }]);
  }

  function removeStep(index) {
    setSteps((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev));
  }

  function updateStep(i, field, val) {
    setSteps((prev) => prev.map((s, idx) => (idx === i ? { ...s, [field]: val } : s)));
  }

  async function handleAdd(e) {
    e.preventDefault();
    setAdding(true);
    try {
      await api.post('/api/v1/admin/problems/create/', {
        skill_id: skillId,
        quest_name: questName,
        problem_text: problemText,
        steps,
      });
      setProblemText('');
      setQuestName('');
      setSkillId('');
      setSteps([{ expected_regex: '', xp_reward: 10 }]);
      setShowAddForm(false);
      toast.success('Problem added to question bank');
      loadProblems();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add problem.');
    } finally {
      setAdding(false);
    }
  }

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1 className="page-title">Question Bank &amp; Scaffolding</h1>
          <p className="page-subtitle">
            Author and manage curriculum-aligned math problems and step-by-step solutions
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowAddForm((v) => !v)}
        >
          {showAddForm ? <X size={15} /> : <Plus size={15} />}
          {showAddForm ? 'Close Builder' : 'Add Problem'}
        </button>
      </div>

      {/* Add Problem Builder */}
      {showAddForm && (
        <div
          className="section-card"
          style={{ borderColor: 'var(--border-active)', marginBottom: 20 }}
        >
          <div className="section-header">
            <div>
              <div className="section-title">Create New Question</div>
              <div className="section-subtitle">
                Define the problem statement and one or more scaffolded answer steps
              </div>
            </div>
          </div>

          <form onSubmit={handleAdd}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Curriculum Topic / Skill</label>
                <select
                  className="form-select"
                  value={skillId}
                  onChange={(e) => setSkillId(e.target.value)}
                  required
                >
                  <option value="">Select topic...</option>
                  {skills.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Activity / Quest Name (Optional)</label>
                <input
                  className="form-input"
                  placeholder="e.g. Factoring Quadratic Expressions"
                  value={questName}
                  onChange={(e) => setQuestName(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Problem Statement</label>
              <textarea
                className="form-textarea"
                placeholder="Write the complete math problem statement shown to students..."
                value={problemText}
                onChange={(e) => setProblemText(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 10,
                }}
              >
                <label className="form-label" style={{ marginBottom: 0 }}>
                  Scaffolded Solution Steps ({steps.length})
                </label>
                <button type="button" className="btn btn-outline btn-sm" onClick={addStep}>
                  <Plus size={13} /> Add Step
                </button>
              </div>

              {steps.map((s, i) => (
                <div key={i} className="step-item">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="step-num">{i + 1}</span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                        Step {i + 1}
                      </span>
                    </div>
                    {steps.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: 'var(--red)' }}
                        onClick={() => removeStep(i)}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="step-answer-grid">
                    <div>
                      <label className="form-label">Expected Answer / Pattern</label>
                      <input
                        className="form-input mono"
                        placeholder="e.g. x=3 or 12"
                        value={s.expected_regex}
                        onChange={(e) => updateStep(i, 'expected_regex', e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="form-label">XP Reward</label>
                      <input
                        className="form-input"
                        type="number"
                        min={1}
                        value={s.xp_reward}
                        onChange={(e) => updateStep(i, 'xp_reward', parseInt(e.target.value, 10) || 10)}
                        required
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setShowAddForm(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={adding}>
                {adding ? 'Saving Question...' : 'Save to Question Bank'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Question Bank Table Card */}
      <div className="section-card">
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
              placeholder="Search by topic, quest, or problem text..."
              style={{ paddingLeft: 34, background: 'var(--bg-card)' }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div className="segmented-tabs" style={{ background: 'var(--bg-card)' }}>
              {[
                { key: 'ALL', label: 'All Grades' },
                { key: '7', label: 'G7' },
                { key: '8', label: 'G8' },
                { key: '9', label: 'G9' },
                { key: '10', label: 'G10' },
              ].map((g) => (
                <button
                  key={g.key}
                  type="button"
                  className={`segmented-tab${gradeFilter === g.key ? ' active' : ''}`}
                  onClick={() => {
                    setGradeFilter(g.key);
                    setPage(1);
                  }}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <select
              className="form-select"
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(1);
              }}
              style={{ width: 145, background: 'var(--bg-card)', padding: '7px 12px' }}
              aria-label="Filter by source"
            >
              <option value="ALL">All Sources</option>
              <option value="MANUAL">Manual</option>
              <option value="AI">AI Generated</option>
            </select>

            <select
              className="form-select"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              style={{ width: 145, background: 'var(--bg-card)', padding: '7px 12px' }}
              aria-label="Sort questions"
            >
              <option value="grade">Grade (10→7)</option>
              <option value="grade_asc">Grade (7→10)</option>
              <option value="skill">Topic (A–Z)</option>
              <option value="newest">Newest First</option>
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table responsive-table">
            <thead>
              <tr>
                <th style={{ width: 95 }}>Grade</th>
                <th style={{ width: 190 }}>Topic</th>
                <th>Question Statement</th>
                <th style={{ width: 140 }}>Final Answer</th>
                <th style={{ width: 110 }}>Steps</th>
                <th style={{ width: 110 }}>Source</th>
                <th style={{ width: 210, textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={7} className="mobile-empty-cell" style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 44 }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      <span className="spinner" />
                      <span>Loading question bank...</span>
                    </div>
                  </td>
                </tr>
              )}
              {!loading && problems.length === 0 && (
                <tr>
                  <td colSpan={7} className="mobile-empty-cell" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 44 }}>
                    No questions match your current filters.
                  </td>
                </tr>
              )}
              {!loading && problems.map((p) => (
                <tr key={p.id}>
                  <td data-label="Grade">
                    <span className="chip">Grade {p.grade_level}</span>
                  </td>
                  <td data-label="Topic">
                    <span className="chip chip-amber" title={p.skill_name}>
                      {p.skill_name?.split(':')[0] || '—'}
                    </span>
                  </td>
                  <td
                    data-label="Question"
                    className="mobile-primary-cell mobile-question-cell"
                    style={{
                      maxWidth: 320,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      fontWeight: 500,
                    }}
                    title={p.text}
                  >
                    {p.text}
                  </td>
                  <td data-label="Final Answer">
                    <code
                      style={{
                        fontSize: 12,
                        color: 'var(--cyan)',
                        background: 'var(--bg-darker)',
                        padding: '2px 7px',
                        borderRadius: 5,
                      }}
                    >
                      {p.steps?.[p.steps.length - 1]?.expected_regex || '—'}
                    </code>
                  </td>
                  <td data-label="Steps">
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 12.5,
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <Layers size={13} style={{ color: 'var(--blue)' }} />
                      {p.steps?.length || 0} {p.steps?.length === 1 ? 'step' : 'steps'}
                    </span>
                  </td>
                  <td data-label="Source">
                    <span className={`badge ${p.is_generated ? 'badge-purple' : 'badge-green'}`}>
                      {p.is_generated ? 'AI Draft' : 'Manual'}
                    </span>
                  </td>
                  <td data-label="Actions" className="mobile-actions-cell" style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => navigate(`/questions/${p.id}/view`)}
                      >
                        <Eye size={13} /> View
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => navigate(`/questions/${p.id}/edit`)}
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => navigate(`/questions/${p.id}/delete`)}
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

        <WebPaginationBar
          page={page}
          pageSize={pageSize}
          total={total}
          totalPages={totalPages}
          loading={loading}
          itemLabel="questions"
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      </div>
    </Layout>
  );
}

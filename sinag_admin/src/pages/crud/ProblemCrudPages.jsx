import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Pencil,
  Trash2,
  Layers,
  FileText,
  AlertTriangle,
  Save,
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
        <span style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>Loading question details...</span>
      </div>
    </Layout>
  );
}

/* ══════════════════════════════════════════════
   VIEW PROBLEM
══════════════════════════════════════════════ */
export function ViewProblemPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [problem, setProblem] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get(`/api/v1/admin/problems/${id}/`)
      .then((res) => setProblem(res.data))
      .catch(() => toast.error('Failed to load problem details.'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <LoadingState />;
  if (!problem) {
    return (
      <Layout>
        <div className="section-card" style={{ textAlign: 'center', color: 'var(--red)' }}>
          Problem not found.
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
            onClick={() => navigate('/questions')}
          >
            <ArrowLeft size={14} /> Back to Question Bank
          </button>
          <div>
            <h1 className="page-title">Question Details</h1>
            <p className="page-subtitle">
              {problem.skill_name || 'Curriculum Topic'} · {problem.quest_name || 'Activity'}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => navigate(`/questions/${id}/edit`)}
          >
            <Pencil size={14} /> Edit
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => navigate(`/questions/${id}/delete`)}
          >
            <Trash2 size={14} /> Delete
          </button>
        </div>
      </div>

      <div style={{ maxWidth: 780, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Problem Statement */}
        <div className="section-card" style={{ marginBottom: 0 }}>
          <div className="section-header" style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileText size={16} style={{ color: 'var(--blue)' }} />
              <span className="section-title">Problem Statement</span>
            </div>
            <span className={`badge ${problem.is_generated ? 'badge-purple' : 'badge-green'}`}>
              {problem.is_generated ? 'AI Generated' : 'Manual'}
            </span>
          </div>
          <p style={{ fontSize: 15.5, lineHeight: 1.7, color: 'var(--text-primary)' }}>
            {problem.text}
          </p>
        </div>

        {/* Scaffolded Steps */}
        <div className="section-card" style={{ marginBottom: 0 }}>
          <div className="section-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Layers size={16} style={{ color: 'var(--cyan)' }} />
              <span className="section-title">Scaffolded Solution Steps</span>
            </div>
            <span className="chip">{problem.steps?.length || 0} steps</span>
          </div>

          {problem.steps?.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>
              No scaffolded steps defined.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {problem.steps?.map((step, index) => (
                <div key={step.id || index} className="step-item" style={{ marginBottom: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="step-num">{index + 1}</span>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
                          EXPECTED ANSWER PATTERN
                        </div>
                        <code style={{ fontSize: 13, color: 'var(--cyan)', fontWeight: 600 }}>
                          {step.expected_regex}
                        </code>
                      </div>
                    </div>
                    <span className="chip chip-amber">+{step.xp_reward} XP</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}

/* ══════════════════════════════════════════════
   EDIT PROBLEM
══════════════════════════════════════════════ */
export function EditProblemPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [problem, setProblem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [scenarioText, setScenarioText] = useState('');
  const [steps, setSteps] = useState([]);

  useEffect(() => {
    api
      .get(`/api/v1/admin/problems/${id}/`)
      .then((res) => {
        setProblem(res.data);
        setScenarioText(res.data.text || '');
        setSteps(res.data.steps?.map((s) => ({ ...s })) || []);
      })
      .catch(() => toast.error('Failed to load problem details.'))
      .finally(() => setLoading(false));
  }, [id]);

  function updateStep(i, field, val) {
    setSteps((prev) => prev.map((s, idx) => (idx === i ? { ...s, [field]: val } : s)));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put(`/api/v1/admin/problems/${id}/`, { text: scenarioText, steps });
      toast.success('Question updated');
      navigate('/questions');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update problem.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;
  if (!problem) {
    return (
      <Layout>
        <div className="section-card" style={{ textAlign: 'center', color: 'var(--red)' }}>
          Problem not found.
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
            onClick={() => navigate('/questions')}
          >
            <ArrowLeft size={14} /> Back to Question Bank
          </button>
          <div>
            <h1 className="page-title">Edit Question</h1>
            <p className="page-subtitle">
              {problem.skill_name || 'Curriculum Topic'} · {problem.quest_name || 'Activity'}
            </p>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 740, margin: '0 auto' }}>
        <form onSubmit={handleSubmit}>
          <div className="section-card">
            <div className="form-group">
              <label className="form-label">Problem Statement</label>
              <textarea
                className="form-textarea"
                value={scenarioText}
                onChange={(e) => setScenarioText(e.target.value)}
                required
                rows={4}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ marginBottom: 10 }}>
                Scaffolded Steps ({steps.length})
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {steps.map((s, i) => (
                  <div key={s.id || i} className="step-item" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                      <span className="step-num">{i + 1}</span>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>Step {i + 1}</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: 12 }}>
                      <div>
                        <label className="form-label">Expected Answer Pattern</label>
                        <input
                          className="form-input mono"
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
                          value={s.xp_reward || 10}
                          onChange={(e) => updateStep(i, 'xp_reward', parseInt(e.target.value, 10) || 10)}
                          required
                        />
                      </div>
                    </div>
                  </div>
                ))}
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
                onClick={() => navigate('/questions')}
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
                <Save size={15} /> {saving ? 'Saving Changes...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </Layout>
  );
}

/* ══════════════════════════════════════════════
   DELETE PROBLEM
══════════════════════════════════════════════ */
export function DeleteProblemPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [problem, setProblem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    api
      .get(`/api/v1/admin/problems/${id}/`)
      .then((res) => setProblem(res.data))
      .catch(() => toast.error('Failed to load problem data.'))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleDelete() {
    setDeleting(true);
    try {
      await api.delete(`/api/v1/admin/problems/${id}/delete/`);
      toast.success('Problem deleted from question bank');
      navigate('/questions');
    } catch {
      toast.error('Failed to delete problem.');
      setDeleting(false);
    }
  }

  if (loading) return <LoadingState />;
  if (!problem) {
    return (
      <Layout>
        <div className="section-card" style={{ textAlign: 'center', color: 'var(--red)' }}>
          Problem not found.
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
            onClick={() => navigate('/questions')}
          >
            <ArrowLeft size={14} /> Back to Question Bank
          </button>
          <div>
            <h1 className="page-title">Delete Question</h1>
            <p className="page-subtitle">Permanent removal from the question bank</p>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 580, margin: '0 auto' }}>
        <div className="section-card">
          <div
            style={{
              padding: '16px',
              background: 'var(--bg-darker)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              marginBottom: 16,
            }}
          >
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700, marginBottom: 6 }}>
              {problem.skill_name || 'Curriculum Topic'} · {problem.steps?.length || 0} steps
            </div>
            <p style={{ fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.6 }}>
              {problem.text}
            </p>
          </div>

          <div className="alert-banner error">
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Permanent Action:</strong> Deleting this problem permanently removes it and all{' '}
              {problem.steps?.length || 0} associated scaffolded steps.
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
              style={{ width: 16, height: 16, accentColor: 'var(--red)' }}
            />
            <span>I understand this will permanently delete this question and all its steps.</span>
          </label>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="btn btn-outline"
              style={{ flex: 1 }}
              onClick={() => navigate('/questions')}
              disabled={deleting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              style={{ flex: 1, background: confirmed ? 'var(--red)' : undefined, color: confirmed ? '#fff' : undefined }}
              onClick={handleDelete}
              disabled={deleting || !confirmed}
            >
              <Trash2 size={15} /> {deleting ? 'Deleting...' : 'Delete Permanently'}
            </button>
          </div>
        </div>
      </div>
    </Layout>
  );
}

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

/* ══════════════════════════════════════════════
   VIEW PROBLEM
══════════════════════════════════════════════ */
export function ViewProblemPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [problem, setProblem] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/api/v1/admin/problems/${id}/`)
      .then(res => setProblem(res.data))
      .catch(() => toast.error('Failed to load problem details.'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <LoadingState />;
  if (!problem) return <Layout><div style={{ padding: 40, textAlign: 'center', color: 'var(--red)' }}>Problem not found.</div></Layout>;

  return (
    <Layout>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
        <button onClick={() => navigate('/questions')} style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)',
          borderRadius: 10, padding: '8px 14px', cursor: 'pointer', fontSize: 14
        }}>← Back</button>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Problem Details</h1>
          <p className="page-subtitle" style={{ margin: 0 }}>ID: {problem.id?.slice(0, 12)}...</p>
        </div>
      </div>

      <div style={{ maxWidth: 800, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Problem text hero */}
        <div style={{
          background: 'linear-gradient(135deg, rgba(99,102,241,0.08) 0%, var(--bg-card) 100%)',
          border: '1px solid rgba(99,102,241,0.3)', borderRadius: 20, padding: '28px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <span style={{ fontSize: 22 }}>📋</span>
            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--purple)' }}>Scenario Text</span>
            {problem.is_generated && (
              <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20, background: 'rgba(139,92,246,0.2)', color: 'var(--purple)', border: '1px solid rgba(139,92,246,0.4)' }}>
                🤖 AI Generated
              </span>
            )}
          </div>
          <p style={{ fontSize: 16, lineHeight: 1.7, margin: 0, color: 'var(--text-primary)' }}>{problem.text}</p>
        </div>

        {/* Meta info */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 14, padding: '16px 18px' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>Skill</div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{problem.skill_name || '—'}</div>
          </div>
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 14, padding: '16px 18px' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>Quest</div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{problem.quest_name || '—'}</div>
          </div>
        </div>

        {/* Scaffolded steps */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 20, padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
            <span style={{ fontSize: 20 }}>🔢</span>
            <span style={{ fontWeight: 700, fontSize: 15 }}>Scaffolded Steps</span>
            <span style={{
              marginLeft: 'auto', fontSize: 12, fontWeight: 700, padding: '2px 10px',
              borderRadius: 20, background: 'rgba(34,211,238,0.15)', color: 'var(--cyan)',
              border: '1px solid rgba(34,211,238,0.3)'
            }}>{problem.steps?.length || 0} steps</span>
          </div>
          {problem.steps?.length === 0 && (
            <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>No scaffolded steps defined.</p>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {problem.steps?.map((step, index) => (
              <div key={index} style={{
                display: 'flex', gap: 14, alignItems: 'flex-start',
                padding: '16px', background: 'var(--bg-darker)',
                borderRadius: 12, borderLeft: '3px solid var(--blue)',
              }}>
                <div style={{
                  width: 30, height: 30, borderRadius: '50%', background: 'rgba(59,130,246,0.2)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 13, fontWeight: 800, color: 'var(--blue)', flexShrink: 0,
                }}>{index + 1}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>XP REWARD</div>
                      <div style={{ fontWeight: 700, color: 'var(--amber)' }}>+{step.xp_reward} XP</div>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>EXPECTED PATTERN</div>
                      <code style={{ fontSize: 13, color: 'var(--cyan)', background: 'rgba(34,211,238,0.08)', padding: '2px 8px', borderRadius: 6 }}>{step.expected_regex}</code>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 12 }}>
          <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => navigate(`/questions/${id}/edit`)}>✏️ Edit Problem</button>
          <button className="btn btn-danger" style={{ flex: 1 }} onClick={() => navigate(`/questions/${id}/delete`)}>🗑️ Delete Problem</button>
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
    api.get(`/api/v1/admin/problems/${id}/`)
      .then(res => {
        setProblem(res.data);
        setScenarioText(res.data.text || '');
        setSteps(res.data.steps?.map(s => ({ ...s })) || []);
      })
      .catch(() => toast.error('Failed to load problem details.'))
      .finally(() => setLoading(false));
  }, [id]);

  function updateStep(i, field, val) {
    setSteps(prev => prev.map((s, idx) => idx === i ? { ...s, [field]: val } : s));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put(`/api/v1/admin/problems/${id}/`, { text: scenarioText, steps });
      toast.success('Problem updated successfully!');
      navigate('/questions');
    } catch (err) {
      toast.error('Failed to update problem.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;
  if (!problem) return <Layout><div style={{ padding: 40, textAlign: 'center', color: 'var(--red)' }}>Problem not found.</div></Layout>;

  return (
    <Layout>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
        <button onClick={() => navigate('/questions')} style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)',
          borderRadius: 10, padding: '8px 14px', cursor: 'pointer', fontSize: 14
        }}>← Back</button>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Edit Problem</h1>
          <p className="page-subtitle" style={{ margin: 0 }}>ID: {problem.id?.slice(0, 12)}...</p>
        </div>
      </div>

      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Problem text */}
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 20, padding: '24px 28px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18, paddingBottom: 16, borderBottom: '1px solid var(--border)' }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(99,102,241,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📋</div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>Problem Scenario</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>The main problem statement shown to students.</div>
              </div>
            </div>
            <textarea
              className="form-textarea" value={scenarioText}
              onChange={e => setScenarioText(e.target.value)} required rows={5}
              placeholder="Enter the problem scenario text..."
              style={{ lineHeight: 1.7 }}
            />
          </div>

          {/* Steps */}
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 20, padding: '24px 28px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18, paddingBottom: 16, borderBottom: '1px solid var(--border)' }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(34,211,238,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>🔢</div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>Scaffolded Steps</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{steps.length} step{steps.length !== 1 ? 's' : ''} defined.</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {steps.map((s, i) => (
                <div key={i} style={{
                  padding: '16px', background: 'var(--bg-darker)', borderRadius: 12,
                  borderLeft: '3px solid var(--cyan)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'rgba(34,211,238,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, color: 'var(--cyan)' }}>{i + 1}</div>
                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>Step {i + 1}</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12 }}>
                    <div className="form-group">
                      <label className="form-label">XP Reward</label>
                      <input className="form-input" type="number" value={s.xp_reward || 10} onChange={e => updateStep(i, 'xp_reward', e.target.value)} required />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Expected Answer Pattern (regex)</label>
                      <input className="form-input" value={s.expected_regex} onChange={e => updateStep(i, 'expected_regex', e.target.value)} required style={{ fontFamily: 'monospace' }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 12 }}>
            <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={() => navigate('/questions')} disabled={saving}>Cancel</button>
            <button type="submit" className="btn btn-primary" style={{ flex: 2 }} disabled={saving}>
              {saving
                ? <span style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center' }}><span style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.8s linear infinite', display: 'inline-block' }} /> Saving...</span>
                : '💾 Save Changes'}
            </button>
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
    api.get(`/api/v1/admin/problems/${id}/`)
      .then(res => setProblem(res.data))
      .catch(() => toast.error('Failed to load problem data.'))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleDelete() {
    setDeleting(true);
    try {
      await api.delete(`/api/v1/admin/problems/${id}/delete/`);
      toast.success('Problem deleted successfully!');
      navigate('/questions');
    } catch (e) {
      toast.error('Failed to delete problem.');
      setDeleting(false);
    }
  }

  if (loading) return <LoadingState />;
  if (!problem) return <Layout><div style={{ padding: 40, textAlign: 'center', color: 'var(--red)' }}>Problem not found.</div></Layout>;

  return (
    <Layout>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
        <button onClick={() => navigate('/questions')} style={{
          background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)',
          borderRadius: 10, padding: '8px 14px', cursor: 'pointer', fontSize: 14
        }}>← Back</button>
        <div>
          <h1 className="page-title" style={{ margin: 0, color: 'var(--red)' }}>Delete Problem</h1>
          <p className="page-subtitle" style={{ margin: 0 }}>This action is permanent and cannot be undone.</p>
        </div>
      </div>

      <div style={{ maxWidth: 600, margin: '0 auto' }}>
        {/* Problem preview */}
        <div style={{
          background: 'linear-gradient(135deg, rgba(239,68,68,0.06) 0%, var(--bg-card) 100%)',
          border: '1px solid rgba(239,68,68,0.35)', borderRadius: 20,
          padding: '24px', marginBottom: 16,
        }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginBottom: 16 }}>
            <div style={{ width: 42, height: 42, borderRadius: 12, background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>📋</div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>Problem Scenario</div>
              <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.6, fontSize: 14 }}>{problem.text}</p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 16, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Skill: <strong style={{ color: 'var(--text-primary)' }}>{problem.skill_name || '—'}</strong></span>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Steps: <strong style={{ color: 'var(--cyan)' }}>{problem.steps?.length || 0}</strong></span>
            {problem.is_generated && <span style={{ fontSize: 12, color: 'var(--purple)' }}>🤖 AI Generated</span>}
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
            <strong>Warning: This cannot be undone.</strong> This will permanently delete the problem and all {problem.steps?.length || 0} scaffolded steps associated with it.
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
            I understand this will permanently delete this problem and all its steps.
          </span>
        </label>

        <div style={{ display: 'flex', gap: 12 }}>
          <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => navigate('/questions')} disabled={deleting}>Cancel</button>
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

import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Layout from '../../components/Layout';
import api from '../../api';
import toast from 'react-hot-toast';

export default function AIReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [problemText, setProblemText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.get(`/api/v1/verification/queue/`)
      .then(r => {
        const found = r.data.find(x => x.id.toString() === id);
        if (found) {
          setItem(found);
          setProblemText(found.payload?.problem_text || '');
        } else {
          toast.error('Review item not found.');
          navigate('/verification'); // Fallback route or just queue page
        }
      })
      .catch(() => {
        toast.error('Failed to load review item.');
        navigate('/');
      })
      .finally(() => setLoading(false));
  }, [id, navigate]);

  const priorityMap = {
    high_confidence: { label: 'LOW PRIORITY', cls: 'badge-green' },
    medium_confidence: { label: 'NORMAL PRIORITY', cls: 'badge-amber' },
    low_confidence: { label: 'HIGH PRIORITY', cls: 'badge-red' },
  };

  async function submitReview(status) {
    setSubmitting(true);
    try {
      await api.post(`/api/v1/verification/review/${item.id}/`, {
        status,
        edited_problem_text: problemText,
      });
      toast.success(status === 'approved' ? 'Problem approved and published!' : 'Problem rejected.');
      navigate('/');
    } catch (e) {
      toast.error('Failed to submit review.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <Layout><div style={{ padding: 40, textAlign: 'center' }}>Loading review details...</div></Layout>;
  if (!item) return <Layout><div style={{ padding: 40, textAlign: 'center', color: 'var(--red)' }}>Item not found.</div></Layout>;

  const p = priorityMap[item.tier] || priorityMap.medium_confidence;
  const steps = item.payload?.steps || [];

  return (
    <Layout>
      <div className="page-header" style={{ marginBottom: 30 }}>
        <h1 className="page-title">Review AI Problem</h1>
        <p className="page-subtitle">
          {item.skill_name}
          <span className={`badge ${p.cls}`} style={{ marginLeft: 10 }}>● {p.label}</span>
        </p>
      </div>

      <div className="section-card" style={{ maxWidth: 800, margin: '0 auto' }}>
        {/* Editable problem */}
        <div className="drawer-section" style={{ marginBottom: 25 }}>
          <div className="drawer-section-title" style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>✏️ Problem Content</div>
          <textarea
            className="form-textarea"
            value={problemText}
            onChange={e => setProblemText(e.target.value)}
            style={{ minHeight: 130 }}
          />
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
            ℹ You may edit the problem text before approving.
          </p>
        </div>

        {/* Scaffolded steps */}
        <div className="drawer-section" style={{ marginBottom: 25 }}>
          <div className="drawer-section-title" style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>🔢 Scaffolded Steps</div>
          {steps.length === 0 && <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>No steps defined.</p>}
          {steps.map((s, i) => (
            <div className="step-item" key={i} style={{ padding: 15, background: 'var(--bg-darker)', borderRadius: 8, marginBottom: 10 }}>
              <span className="step-num" style={{ marginRight: 10 }}>{i + 1}</span>
              <span style={{ fontSize: 14 }}>{s.text}</span>
              <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text-secondary)' }}>
                ANSWER PATTERN <span className="step-answer-tag">{s.regex}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Confidence report */}
        <div className="drawer-section" style={{ marginBottom: 25 }}>
          <div className="drawer-section-title" style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>📊 AI Confidence Report</div>
          <div className="info-card" style={{ padding: 15, background: 'var(--bg-base)', border: '1px solid var(--border)', borderRadius: 8 }}>
            <div className="info-card-title" style={{ fontWeight: 600, marginBottom: 5 }}>
              Confidence Level: {item.tier?.replace('_', ' ').toUpperCase()}
            </div>
            {item.tier === 'low_confidence'
              ? 'The AI flagged this problem as uncertain. Please review carefully before approving.'
              : item.tier === 'medium_confidence'
              ? 'The AI has moderate confidence. A quick review is recommended.'
              : 'The AI is highly confident this problem is correct.'}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 15, marginTop: 30 }}>
          <button className="btn btn-danger" style={{ flex: 1 }} onClick={() => submitReview('rejected')} disabled={submitting}>
            ✕ Reject
          </button>
          <button className="btn btn-success" style={{ flex: 1 }} onClick={() => submitReview('approved')} disabled={submitting}>
            {submitting ? '⏳...' : '✅ Approve & Publish'}
          </button>
        </div>
      </div>
    </Layout>
  );
}

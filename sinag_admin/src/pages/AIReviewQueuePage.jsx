import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import api from '../api';
import toast from 'react-hot-toast';

export default function AIReviewQueuePage() {
  const navigate = useNavigate();
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);

  function loadQueue() {
    setLoading(true);
    api.get('/api/v1/verification/queue/')
      .then(r => setQueue(r.data))
      .catch(() => setQueue([]))
      .finally(() => setLoading(false));
  }

  useEffect(() => { loadQueue(); }, []);

  async function quickReject(id) {
    toast((t) => (
      <div>
        <p style={{ margin: '0 0 10px 0', fontSize: 14 }}>Quick reject this item?</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn btn-danger btn-sm"
            onClick={async () => {
              toast.dismiss(t.id);
              try {
                await api.post(`/api/v1/verification/review/${id}/`, { status: 'rejected' });
                toast.success('Review item rejected.');
                loadQueue();
              } catch (e) {
                toast.error('Failed to reject item.');
              }
            }}
          >
            Confirm
          </button>
          <button className="btn btn-outline btn-sm" onClick={() => toast.dismiss(t.id)}>
            Cancel
          </button>
        </div>
      </div>
    ), { duration: Infinity });
  }

  const urgentCount = queue.filter(i => i.tier === 'low_confidence').length;
  const pendingCount = queue.length;

  const tierConfig = {
    low_confidence:    { cls: 'priority-high',   badgeCls: 'badge-red',   label: '🔴 HIGH PRIORITY — Low Confidence' },
    medium_confidence: { cls: 'priority-medium', badgeCls: 'badge-amber', label: '🟡 NORMAL PRIORITY — Medium Confidence' },
    high_confidence:   { cls: 'priority-low',    badgeCls: 'badge-green', label: '🟢 LOW PRIORITY — High Confidence' },
  };

  // Sort: low_confidence first
  const sorted = [...queue].sort((a, b) => {
    const order = { low_confidence: 0, medium_confidence: 1, high_confidence: 2 };
    return order[a.tier] - order[b.tier];
  });

  return (
    <Layout>

      <div className="page-header" style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
        <div>
          <h1 className="page-title">🤖 AI Lesson Review Queue</h1>
          <p className="page-subtitle">All AI-generated content must be reviewed before students can see it.</p>
        </div>
        <div style={{ display:'flex', gap:8, alignItems:'center' }}>
          {urgentCount > 0 && <span className="badge badge-red">● {urgentCount} Urgent</span>}
          {pendingCount > 0 && <span className="badge badge-amber">● {pendingCount} Pending</span>}
          <button className="btn btn-outline btn-sm" onClick={loadQueue}>↻ Refresh</button>
        </div>
      </div>

      {loading && (
        <div style={{ textAlign:'center', color:'var(--text-muted)', padding:60, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 24, height: 24, border: '2px solid var(--border)', borderTopColor: 'var(--blue)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
          Loading queue...
        </div>
      )}

      {!loading && sorted.length === 0 && (
        <div className="empty-state">
          <div className="empty-state-icon">✅</div>
          <div className="empty-state-title">All caught up!</div>
          <div>No items pending review.</div>
        </div>
      )}

      {!loading && sorted.map(item => {
        const t = tierConfig[item.tier] || tierConfig.medium_confidence;
        const preview = item.payload?.problem_text || 'No preview available';
        return (
          <div key={item.id} className={`queue-card ${t.cls}`}>
            <div className="queue-card-body">
              <div className="queue-card-meta">
                <span className={`badge ${t.badgeCls}`}>{t.label}</span>
              </div>
              <div style={{ display:'flex', gap:24, marginBottom: 4 }}>
                <div>
                  <div style={{ fontSize:11, color:'var(--text-secondary)', marginBottom:2 }}>Skill</div>
                  <div className="queue-card-skill">{item.skill_name || 'Unknown Skill'}</div>
                </div>
                <div>
                  <div style={{ fontSize:11, color:'var(--text-secondary)', marginBottom:2 }}>Grade Level</div>
                  <div className="queue-card-skill">Grade {item.grade_level || '—'}</div>
                </div>
              </div>
              <div className="queue-card-preview">
                "{preview.slice(0, 100)}{preview.length > 100 ? '...' : ''}"
              </div>
              <div style={{ fontSize:12, color:'var(--text-muted)', marginTop:8 }}>
                Submitted {new Date(item.created_at).toLocaleString()}
              </div>
            </div>
            <div className="queue-card-actions">
              <button className="btn btn-outline btn-sm" onClick={() => navigate(`/verification/review/${item.id}`)}>
                👁 Review
              </button>
              <button className="btn btn-danger btn-sm" onClick={() => quickReject(item.id)}>
                ✕ Quick Reject
              </button>
            </div>
          </div>
        );
      })}
    </Layout>
  );
}

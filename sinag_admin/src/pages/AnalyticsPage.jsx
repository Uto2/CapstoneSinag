import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import Layout from '../components/Layout';
import api from '../api';

export default function AnalyticsPage() {
  const [data, setData] = useState({ skills: [], students: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAnalytics();
  }, []);

  function loadAnalytics() {
    setLoading(true);
    api.get('/api/v1/admin/analytics/mastery/')
      .then(r => setData(r.data))
      .catch(() => toast.error('Failed to load analytics'))
      .finally(() => setLoading(false));
  }

  function getMasteryColor(pl) {
    if (pl === undefined || pl === null) return 'var(--border)';
    if (pl >= 80) return 'var(--green)';
    if (pl >= 50) return 'var(--amber)';
    return 'var(--red)';
  }

  return (
    <Layout>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">BKT Mastery Analytics</h1>
          <p className="page-subtitle">Track student progress and skill acquisition in real-time</p>
        </div>
        <button className="btn btn-outline" onClick={loadAnalytics} disabled={loading}>
          {loading ? '↻ Loading...' : '↻ Refresh Data'}
        </button>
      </div>

      <div className="cards-row cards-row-3" style={{ marginBottom: 20 }}>
        <div className="health-card">
          <div className="kpi-label">Legend</div>
          <div style={{ display: 'flex', gap: 15, marginTop: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
              <div style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--green)' }}></div>
              &gt; 80% (Mastered)
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
              <div style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--amber)' }}></div>
              50-79% (Learning)
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
              <div style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--red)' }}></div>
              &lt; 50% (Struggling)
            </div>
          </div>
        </div>
      </div>

      <div className="section-card" style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ minWidth: 200, position: 'sticky', left: 0, background: 'var(--bg-secondary)', zIndex: 10 }}>Student Name</th>
              <th>School</th>
              {data.skills.map(skill => (
                <th key={skill.id} style={{ textAlign: 'center', minWidth: 100 }}>{skill.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={data.skills.length + 2} style={{ textAlign: 'center', padding: 20 }}>Loading BKT data...</td>
              </tr>
            ) : data.students.length === 0 ? (
              <tr>
                <td colSpan={data.skills.length + 2} style={{ textAlign: 'center', padding: 20 }}>No students found.</td>
              </tr>
            ) : (
              data.students.map(student => (
                <tr key={student.id}>
                  <td style={{ position: 'sticky', left: 0, background: 'var(--bg-primary)', zIndex: 5 }}>
                    <strong>{student.name}</strong>
                  </td>
                  <td style={{ color: 'var(--text-secondary)' }}>{student.school}</td>
                  {data.skills.map(skill => {
                    const pl = student.mastery[skill.id];
                    return (
                      <td key={skill.id} style={{ textAlign: 'center' }}>
                        {pl !== undefined ? (
                          <div style={{
                            display: 'inline-block', padding: '4px 8px', borderRadius: 12,
                            background: getMasteryColor(pl) + '22',
                            color: getMasteryColor(pl),
                            fontWeight: 'bold',
                            fontSize: 12
                          }}>
                            {pl}%
                          </div>
                        ) : (
                          <span style={{ color: 'var(--border)', fontSize: 12 }}>—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Layout>
  );
}

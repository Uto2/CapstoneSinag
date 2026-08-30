import { useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { Chart, CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip } from 'chart.js';
import { Download, RefreshCw, Users, GraduationCap, Bot } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../components/Layout';
import api from '../api';

Chart.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState('7D');

  useEffect(() => {
    api.get('/api/v1/admin/stats/')
      .then(r => setStats(r.data))
      .catch(() => setStats({ total_students: 0, total_teachers: 0, total_problems: 0, rag_queries_today: 0, dau_history: [] }))
      .finally(() => setLoading(false));
  }, []);

  const chartData = {
    labels: stats?.dau_history?.map(d => d.date.slice(5)) || [],
    datasets: [{
      label: 'Daily Active Users',
      data: stats?.dau_history?.map(d => d.count) || [],
      borderColor: '#3b82f6',
      backgroundColor: 'rgba(59,130,246,0.08)',
      pointBackgroundColor: '#3b82f6',
      pointRadius: 4,
      tension: 0.4,
      fill: true,
    }]
  };

  const chartOptions = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8892a4', fontSize: 11 } },
      y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8892a4' }, beginAtZero: true }
    }
  };

  function handleExport() {
    if (!stats?.dau_history) return toast.error('No data to export.');
    const csvContent = 'Date,Daily Active Users\n' + stats.dau_history.map(d => `${d.date},${d.count}`).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `sinag_stats_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  return (
    <Layout>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">System Overview</h1>
          <p className="page-subtitle">Real-time metrics for SINAG infrastructure</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-outline btn-sm" onClick={handleExport} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Download size={14} /> Export</button>
          <button className="btn btn-primary btn-sm" onClick={() => window.location.reload()} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><RefreshCw size={14} /> Sync</button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="cards-row">
        <div className="kpi-card">
          <div className="kpi-label">Total Active Students <span className="kpi-icon"><Users size={16} /></span></div>
          <div className="kpi-value">{loading ? '—' : stats?.total_students?.toLocaleString()}</div>
          <div className={`kpi-trend ${stats?.total_students > 0 ? 'up' : 'info'}`}>
            {stats?.total_students > 0 ? '↑ Growing' : 'New Platform'}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Total Teachers <span className="kpi-icon"><GraduationCap size={16} /></span></div>
          <div className="kpi-value">{loading ? '—' : stats?.total_teachers}</div>
          <div className="kpi-trend info">Active accounts</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">RAG Interactions Today <span className="kpi-icon"><Bot size={16} /></span></div>
          <div className="kpi-value">{loading ? '—' : stats?.rag_queries_today?.toLocaleString()}</div>
          <div className="kpi-trend info">Avg latency: 240ms</div>
        </div>
      </div>

      {/* DAU Chart */}
      <div className="section-card">
        <div className="section-header">
          <div>
            <div className="section-title">Daily Active Users</div>
            <div className="section-subtitle">Last 7 days</div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {['7D', '30D', 'YTD'].map(t => (
              <button key={t} onClick={() => setTimeRange(t)} style={{
                padding: '4px 10px', borderRadius: 6, fontSize: 12, fontWeight: 600,
                background: t === timeRange ? 'var(--blue)' : 'var(--bg-base)',
                color: t === timeRange ? '#fff' : 'var(--text-secondary)',
                border: '1px solid var(--border)', cursor: 'pointer'
              }}>{t}</button>
            ))}
          </div>
        </div>
        <div className="chart-container">
          {!loading && <Line data={chartData} options={chartOptions} />}
          {loading && <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100%', color:'var(--text-muted)' }}>Loading chart...</div>}
        </div>
      </div>

      {/* Bottom row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div className="section-card" style={{ marginBottom: 0 }}>
          <div className="section-title" style={{ marginBottom: 14 }}>Question Bank</div>
          <div style={{ fontSize: 36, fontWeight: 800, color: 'var(--cyan)', marginBottom: 4 }}>
            {loading ? '—' : stats?.total_problems?.toLocaleString()}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Problems in database</div>
        </div>
        <div className="section-card" style={{ marginBottom: 0 }}>
          <div className="section-title" style={{ marginBottom: 14 }}>Curriculum Chunks</div>
          <div style={{ fontSize: 36, fontWeight: 800, color: 'var(--purple)', marginBottom: 4 }}>
            {loading ? '—' : stats?.total_curriculum_chunks?.toLocaleString()}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>RAG knowledge base entries</div>
        </div>
      </div>
    </Layout>
  );
}

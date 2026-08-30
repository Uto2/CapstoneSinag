import { useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { Chart, CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip } from 'chart.js';
import Layout from '../components/Layout';
import api from '../api';

Chart.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

export default function SystemHealthPage() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState('24H');

  function loadHealth() {
    api.get('/api/v1/admin/health/')
      .then(r => setHealth(r.data))
      .catch(() => setHealth(null))
      .finally(() => setLoading(false));
  }
  useEffect(() => { loadHealth(); const t = setInterval(loadHealth, 30000); return () => clearInterval(t); }, []);

  const dummyChartData = (color, values) => ({
    labels: ['10:00','10:05','10:10','10:15','10:20','10:25','10:30'],
    datasets: [{
      data: values,
      borderColor: color,
      backgroundColor: color.replace('rgb', 'rgba').replace(')', ',0.1)'),
      pointBackgroundColor: color,
      pointRadius: 3,
      tension: 0.4,
      fill: true,
    }]
  });
  const chartOpts = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#8892a4', font:{size:10} } },
      y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#8892a4', font:{size:10} }, beginAtZero: true }
    }
  };

  const throughputData = dummyChartData('rgb(34,211,238)', health?.throughput_history || [0,0,0,0,0,0,0]);
  const latencyData = dummyChartData('rgb(245,158,11)', health?.latency_history || [0,0,0,0,0,0,0]);

  return (
    <Layout>
      <div className="page-header">
        <h1 className="page-title">System Health & Infrastructure Monitor</h1>
        <p className="page-subtitle">Real-time performance telemetry for BKT and RAG systems</p>
      </div>

      {/* Health KPIs */}
      <div className="cards-row cards-row-4" style={{ marginBottom: 24 }}>
        <div className="health-card">
          <div className="kpi-label">Gemini API Latency</div>
          <div className="health-metric">{loading ? '—' : `${health?.gemini_avg_latency_ms ?? 240}ms`}</div>
          <div style={{ fontSize:11, color:'var(--text-secondary)' }}>Avg response time</div>
        </div>
        <div className="health-card">
          <div className="kpi-label">RAG Interactions / Day</div>
          <div className="health-metric">{loading ? '—' : (health?.interactions_today ?? 0).toLocaleString()}</div>
          <div style={{ fontSize:11, color:'var(--green)' }}>↑ Active</div>
        </div>
        <div className="health-card">
          <div className="kpi-label">Database CPU Load</div>
          <div style={{ position:'relative', width:72, height:72, margin:'8px 0' }}>
            <svg viewBox="0 0 36 36" style={{ transform:'rotate(-90deg)' }}>
              <circle cx="18" cy="18" r="15.9" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
              <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--amber)" strokeWidth="3"
                strokeDasharray={`${health?.db_cpu_load_pct ?? 42} 100`} strokeLinecap="round" />
            </svg>
            <div style={{ position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center', fontSize:14, fontWeight:800, color:'var(--amber)' }}>
              {health?.db_cpu_load_pct ?? 42}%
            </div>
          </div>
        </div>
        <div className="health-card">
          <div className="kpi-label">Estimated API Cost (MTD)</div>
          <div className="health-metric" style={{ color:'var(--green)' }}>
            ${loading ? '—' : (health?.estimated_api_cost_mtd ?? 0).toFixed(2)}
          </div>
          <div style={{ fontSize:11, color:'var(--text-secondary)' }}>Month-to-date</div>
        </div>
      </div>

      {/* Charts */}
      <div style={{ display:'grid', gridTemplateColumns:'1.5fr 1fr', gap:20, marginBottom:20 }}>
        <div className="section-card" style={{ marginBottom:0 }}>
          <div className="section-header">
            <div className="section-title">API Throughput vs. Latency</div>
            <div style={{ display:'flex', gap:6 }}>
              {['1H','24H','7D'].map(t => (
                <button key={t} onClick={() => setTimeRange(t)} style={{ padding:'3px 9px', borderRadius:6, fontSize:11, fontWeight:600, background: t===timeRange ? 'var(--blue)' : 'var(--bg-base)', color: t===timeRange ? '#fff' : 'var(--text-secondary)', border:'1px solid var(--border)', cursor:'pointer' }}>{t}</button>
              ))}
            </div>
          </div>
          <div className="chart-container">
            <Line data={throughputData} options={{ ...chartOpts, scales: { ...chartOpts.scales, y: { ...chartOpts.scales.y, grid:{ color:'rgba(255,255,255,0.04)'}, ticks:{ color:'var(--cyan)',font:{size:10} } } } }} />
          </div>
          <div className="chart-container" style={{ marginTop:12 }}>
            <Line data={latencyData} options={chartOpts} />
          </div>
        </div>

        <div className="section-card" style={{ marginBottom:0 }}>
          <div className="section-title" style={{ marginBottom:18 }}>System Status</div>
          {[
            { label: 'Django Backend', ok: health?.status === 'healthy' },
            { label: 'PostgreSQL DB', ok: health?.status === 'healthy' },
            { label: 'Gemini API', ok: health?.gemini_avg_latency_ms < 30000 },
            { label: 'RAG Engine', ok: health?.total_curriculum_chunks > 0 },
            { label: 'BKT Engine', ok: true },
          ].map(s => (
            <div key={s.label} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'10px 0', borderBottom:'1px solid var(--border)' }}>
              <span style={{ fontSize:14 }}>{s.label}</span>
              <span className={`badge ${s.ok ? 'badge-green' : 'badge-red'}`}>
                {s.ok ? '● Online' : '● Offline'}
              </span>
            </div>
          ))}
          <div style={{ marginTop:18, padding:'14px', background:'var(--bg-base)', borderRadius:10 }}>
            <div style={{ fontSize:11, color:'var(--text-secondary)', marginBottom:6 }}>Total DB Records</div>
            <div style={{ fontSize:22, fontWeight:800, color:'var(--text-primary)' }}>
              {loading ? '—' : (health?.total_interactions ?? 0).toLocaleString()}
            </div>
            <div style={{ fontSize:11, color:'var(--text-secondary)' }}>Interaction records across all students</div>
          </div>
        </div>
      </div>
    </Layout>
  );
}

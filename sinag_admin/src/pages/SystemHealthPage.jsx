import { useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { Chart, CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip } from 'chart.js';
import Layout from '../components/Layout';
import api from '../api';
import { healthFailure, serviceStatus, metric } from '../healthState.mjs';

Chart.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);
const services = [['django', 'Django Backend'], ['database', 'PostgreSQL DB'], ['gemini', 'Gemini API'], ['rag', 'RAG Engine'], ['bkt', 'BKT Engine']];

export default function SystemHealthPage() {
  const [health, setHealth] = useState(null);
  const [state, setState] = useState('loading');
  const [refresh, setRefresh] = useState(0);
  const [timeRange, setTimeRange] = useState('24H');
  useEffect(() => {
    let disposed = false, restricted = false, inFlight = false;
    setHealth(null); setState('loading');
    const load = async () => {
      if (restricted || inFlight) return;
      inFlight = true;
      try {
        const response = await api.get('/api/v1/admin/health/', { params: { range: timeRange } });
        if (!response.data || typeof response.data !== 'object' || Array.isArray(response.data)) throw new Error('Invalid health response');
        if (!disposed) { setHealth(response.data); setState('ready'); }
      } catch (error) {
        restricted = healthFailure(error) === 'restricted';
        if (!disposed) { setHealth(null); setState(healthFailure(error)); }
      } finally { inFlight = false; }
    };
    void load();
    const timer = setInterval(load, 30000);
    return () => { disposed = true; clearInterval(timer); };
  }, [refresh, timeRange]);

  const windowMs = { '1H': 3600000, '24H': 86400000, '7D': 604800000 }[timeRange];
  const windowEnd = health?.checked_at ? Date.parse(health.checked_at) : Date.now();
  const samples = (health?.telemetry_samples || []).filter(row => Number.isFinite(row.latency_ms) &&
    Date.parse(row.timestamp) >= windowEnd - windowMs && Date.parse(row.timestamp) <= windowEnd);
  const chartData = (color, label, values) => ({
    labels: samples.map(row => new Date(row.timestamp).toLocaleString()),
    datasets: [{ label, data: values, borderColor: color,
      backgroundColor: color.replace('rgb', 'rgba').replace(')', ',0.1)'),
      pointBackgroundColor: color, pointRadius: 3, tension: 0.4, fill: true }],
  });
  const chartOpts = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#8892a4', font: { size: 10 } } },
      y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#8892a4', font: { size: 10 } }, beginAtZero: true },
    },
  };
  const days = health?.telemetry?.daily || [];
  const throughputData = { ...chartData('rgb(34,211,238)', 'Recorded generation requests per day', days.map(row => row.requests)), labels: days.map(row => row.date) };
  const latencyData = { ...chartData('rgb(245,158,11)', 'Daily p95 request latency (ms)', days.map(row => row.latency_p95_ms)), labels: days.map(row => row.date) };
  const displayMetric = (value, suffix = '') => state === 'loading' ? '—' : metric(value, suffix);
  async function exportTelemetry() {
    try {
      const response = await api.get('/api/v1/admin/health/', { params: { range: timeRange, export: 'csv' }, responseType: 'blob' });
      const url = URL.createObjectURL(response.data); const link = document.createElement('a'); link.href = url; link.download = 'sinag-ai-telemetry.csv'; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setState('error'); setHealth(null); }
  }
  return <Layout>
    <div className="page-header">
      <div><h1 className="page-title">System Health &amp; Infrastructure Monitor</h1><p className="page-subtitle">Performance telemetry for BKT and RAG systems{health?.access_scope === 'local_development' ? ' · Temporary local development preview' : ''}</p></div>
    </div>
    {(state === 'restricted' || state === 'error') && <div className="section-card" role="status">
      <h2 className="section-title">{state === 'loading' ? 'Checking access…' : state === 'restricted' ? 'Restricted to app admins' : 'Health data unavailable'}</h2>
      <p style={{ color: 'var(--text-secondary)', marginTop: 12 }}>{state === 'loading' ? 'Waiting for the health endpoint.' : state === 'restricted' ? 'Your school-admin account cannot view system-wide infrastructure data. No service status was measured for this account.' : 'The health request failed. Service status and metrics could not be verified. Check your connection and refresh.'}</p>
      <button className="btn btn-outline" onClick={() => setRefresh(value => value + 1)}>Retry</button>
    </div>}
      <div className="cards-row cards-row-4" style={{ marginBottom: 24 }}>
        <div className="health-card"><div className="kpi-label">Gemini API Latency</div><div className="health-metric">{displayMetric(health?.gemini_avg_latency_ms, 'ms')}</div><div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Recorded average response time</div></div>
        <div className="health-card"><div className="kpi-label">Student Answers / Day</div><div className="health-metric">{displayMetric(health?.interactions_today)}</div><div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Confirmed answer interactions</div></div>
        <div className="health-card"><div className="kpi-label">Database CPU Load</div>
          <div style={{ position: 'relative', width: 72, height: 72, margin: '8px 0' }}><svg viewBox="0 0 36 36" style={{ transform: 'rotate(-90deg)' }}>
            <circle cx="18" cy="18" r="15.9" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
            {Number.isFinite(health?.db_cpu_load_pct) && <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--amber)" strokeWidth="3" strokeDasharray={`${health.db_cpu_load_pct} 100`} strokeLinecap="round" />}
          </svg><div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 800, color: 'var(--amber)' }}>{Number.isFinite(health?.db_cpu_load_pct) ? `${health.db_cpu_load_pct}%` : '—'}</div></div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{Number.isFinite(health?.db_cpu_load_pct) ? 'Measured CPU load' : 'Unavailable'}</div>
        </div>
        <div className="health-card"><div className="kpi-label">Estimated API Cost (MTD)</div><div className="health-metric" style={{ color: 'var(--green)' }}>{Number.isFinite(health?.estimated_api_cost_mtd) ? `$${health.estimated_api_cost_mtd.toFixed(2)}` : state === 'loading' ? '—' : 'Unavailable'}</div><div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Month-to-date</div></div>
      </div>
      {health?.telemetry && <div className="section-card">
        <div className="section-header"><div className="section-title">Recorded AI telemetry · {timeRange}</div><button className="btn btn-outline btn-sm" onClick={exportTelemetry}>Export CSV</button></div>
        <p style={{color: 'var(--text-secondary)'}}>Requests: {health.telemetry.request_count} · Success: {health.telemetry.success_count}/{health.telemetry.request_count} {health.telemetry.success_rate === null ? '(Unavailable)' : `(${(health.telemetry.success_rate * 100).toFixed(1)}%)`} · p50: {displayMetric(health.telemetry.latency_p50_ms, ' ms')} · p95: {displayMetric(health.telemetry.latency_p95_ms, ' ms')}</p>
        <p style={{color: 'var(--text-secondary)', fontSize: 12}}>{health.telemetry.definition}</p>
        <p style={{color: 'var(--text-secondary)', fontSize: 12}}>Month-to-date pricing coverage: {health.month_telemetry.priced_request_count}/{health.month_telemetry.request_count} recorded requests. {health.month_telemetry.unpriced_request_count} unpriced. A partial estimate is not presented as a total bill.</p>
      </div>}
      <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 20, marginBottom: 20 }}>
        <div className="section-card" style={{ marginBottom: 0 }}>
          <div className="section-header"><div className="section-title">API Throughput vs. Latency</div><div style={{ display: 'flex', gap: 6 }}>{['1H', '24H', '7D'].map(range => <button key={range} onClick={() => setTimeRange(range)} style={{ padding: '3px 9px', borderRadius: 6, fontSize: 11, fontWeight: 600, background: range === timeRange ? 'var(--blue)' : 'var(--bg-base)', color: range === timeRange ? '#fff' : 'var(--text-secondary)', border: '1px solid var(--border)', cursor: 'pointer' }}>{range}</button>)}</div></div>
          <div className="chart-container"><Line data={throughputData} options={chartOpts} /></div>
          <div className="chart-container" style={{ marginTop: 12 }}><Line data={latencyData} options={chartOpts} /></div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 12 }}>{days.length ? 'Recorded generation requests per day (cyan) and daily p95 latency in ms (amber), across the complete selected server period.' : 'No recorded telemetry available for this period.'}</div>
        </div>
      <div className="section-card" style={{ marginBottom: 0 }}>
        <div className="section-title" style={{ marginBottom: 18 }}>System Status</div>
        {services.map(([key, label]) => {
          const service = serviceStatus(health, key);
          return <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
            <span style={{ fontSize: 14 }}>{label}</span>
            <span title={service.detail} className={`badge ${service.status === 'online' ? 'badge-green' : service.status === 'offline' ? 'badge-red' : 'badge-amber'}`}>{service.status === 'online' ? '● Online' : service.status === 'offline' ? '● Offline' : state === 'loading' ? 'Checking…' : 'Unavailable'}</span>
          </div>;
        })}
        <div style={{ marginTop: 18, padding: 14, background: 'var(--bg-base)', borderRadius: 10 }}><div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 6 }}>Total DB Records</div><div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>{displayMetric(health?.total_interactions)}</div><div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Interaction records across all students</div></div>
        <p style={{ color: 'var(--text-secondary)', fontSize: 11, marginTop: 12 }}>Unavailable means no verified live check is configured.</p>
        {health?.checked_at && <p style={{ color: 'var(--text-secondary)', fontSize: 11 }}>Last successful check: {new Date(health.checked_at).toLocaleString()}</p>}
      </div>
      </div>
  </Layout>;
}

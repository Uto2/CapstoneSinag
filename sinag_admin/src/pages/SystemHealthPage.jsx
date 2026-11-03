import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Line } from 'react-chartjs-2';
import {
  Chart,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
} from 'chart.js';
import {
  Download,
  RefreshCw,
  ShieldAlert,
  Activity,
  Server,
  Cpu,
  DollarSign,
  Info,
  LayoutDashboard,
  LineChart as LineChartIcon,
} from 'lucide-react';
import Layout from '../components/Layout';
import api from '../api';
import { healthFailure, serviceStatus, metric } from '../healthState.mjs';

Chart.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

const SERVICES = [
  ['django', 'Django REST API', 'Authenticated backend request verified'],
  ['database', 'PostgreSQL & pgvector', 'Relational & vector store connection verified'],
  ['bkt', 'BKT Mastery Engine', 'Evaluated per student step submission'],
  ['rag', 'MATATAG RAG Pipeline', 'Evaluated during curriculum retrieval'],
  ['gemini', 'Google Gemini AI', 'Evaluated on hint & draft generation'],
];

export default function SystemHealthPage() {
  const navigate = useNavigate();
  const [health, setHealth] = useState(null);
  const [state, setState] = useState('loading');
  const [refresh, setRefresh] = useState(0);
  const [timeRange, setTimeRange] = useState('24H');

  useEffect(() => {
    let disposed = false;
    let restricted = false;
    let inFlight = false;
    setHealth(null);
    setState('loading');

    const load = async () => {
      if (restricted || inFlight) return;
      inFlight = true;
      try {
        const response = await api.get('/api/v1/admin/health/', { params: { range: timeRange } });
        if (!response.data || typeof response.data !== 'object' || Array.isArray(response.data)) {
          throw new Error('Invalid health response');
        }
        if (!disposed) {
          setHealth(response.data);
          setState('ready');
        }
      } catch (error) {
        restricted = healthFailure(error) === 'restricted';
        if (!disposed) {
          setHealth(null);
          setState(healthFailure(error));
        }
      } finally {
        inFlight = false;
      }
    };

    void load();
    const timer = setInterval(load, 30000);
    return () => {
      disposed = true;
      clearInterval(timer);
    };
  }, [refresh, timeRange]);

  const days = health?.telemetry?.daily || [];

  const throughputData = {
    labels: days.map((row) => row.date),
    datasets: [
      {
        label: 'Generation Requests / Day',
        data: days.map((row) => row.requests),
        borderColor: '#06b6d4',
        backgroundColor: 'rgba(6, 182, 212, 0.12)',
        pointBackgroundColor: '#06b6d4',
        pointRadius: 3,
        tension: 0.35,
        fill: true,
      },
    ],
  };

  const latencyData = {
    labels: days.map((row) => row.date),
    datasets: [
      {
        label: 'Daily p95 Latency (ms)',
        data: days.map((row) => row.latency_p95_ms),
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.12)',
        pointBackgroundColor: '#f59e0b',
        pointRadius: 3,
        tension: 0.35,
        fill: true,
      },
    ],
  };

  const chartOpts = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: {
        grid: { color: 'rgba(148, 163, 184, 0.08)' },
        ticks: { color: '#94a3b8', font: { size: 10 } },
      },
      y: {
        grid: { color: 'rgba(148, 163, 184, 0.08)' },
        ticks: { color: '#94a3b8', font: { size: 10 } },
        beginAtZero: true,
      },
    },
  };

  const displayMetric = (value, suffix = '') =>
    state === 'loading' ? '—' : metric(value, suffix);

  async function exportTelemetry() {
    try {
      const response = await api.get('/api/v1/admin/health/', {
        params: { range: timeRange, export: 'csv' },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'sinag-ai-telemetry.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setState('error');
      setHealth(null);
    }
  }

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1 className="page-title">System Status &amp; Telemetry</h1>
          <p className="page-subtitle">
            Infrastructure status and AI generation performance
            {health?.access_scope === 'local_development' ? ' · Local development preview' : ''}
          </p>
        </div>
        {state === 'ready' && (
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={exportTelemetry}>
              <Download size={14} /> Export Telemetry CSV
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setRefresh((v) => v + 1)}
            >
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        )}
      </div>

      {/* Clean Scoped Notice for School Admins when Platform Telemetry is Restricted */}
      {state === 'restricted' && (
        <div className="section-card" role="status" style={{ maxWidth: 680 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 11,
                background: 'var(--blue-glow)',
                color: 'var(--blue)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <ShieldAlert size={22} />
            </div>
            <div style={{ flex: 1 }}>
              <h2 className="section-title" style={{ marginBottom: 6 }}>
                Platform-Level Telemetry Scope
              </h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, lineHeight: 1.6, marginBottom: 18 }}>
                Global server diagnostics and cross-school AI provider telemetry are managed by SINAG Platform Administrators. Your school-scoped daily activity, student responses, and AI request totals are available directly on your School Overview and Mastery Analytics pages.
              </p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => navigate('/dashboard')}
                >
                  <LayoutDashboard size={14} /> Go to School Overview
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => navigate('/analytics')}
                >
                  <LineChartIcon size={14} /> View Mastery Analytics
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setRefresh((value) => value + 1)}
                >
                  <RefreshCw size={13} /> Retry Check
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {state === 'error' && (
        <div className="section-card" role="status">
          <h2 className="section-title" style={{ marginBottom: 6 }}>
            Health Data Unavailable
          </h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 14 }}>
            Could not reach the health telemetry endpoint. Check your connection and try again.
          </p>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setRefresh((value) => value + 1)}
          >
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}

      {(state === 'ready' || state === 'loading') && (
        <>
          <div className="cards-row cards-row-4">
            <div className="health-card">
              <div className="kpi-label">
                <span>Gemini Avg Latency</span>
                <span className="kpi-icon">
                  <Activity size={15} />
                </span>
              </div>
              <div className="health-metric">
                {displayMetric(health?.gemini_avg_latency_ms, ' ms')}
              </div>
              <div className="kpi-trend info">Average recorded generation time</div>
            </div>

            <div className="health-card">
              <div className="kpi-label">
                <span>Student Answers Today</span>
                <span
                  className="kpi-icon"
                  style={{ background: 'var(--green-glow)', color: 'var(--green)' }}
                >
                  <Server size={15} />
                </span>
              </div>
              <div className="health-metric">{displayMetric(health?.interactions_today)}</div>
              <div className="kpi-trend info">Confirmed step interactions today</div>
            </div>

            <div className="health-card">
              <div className="kpi-label">
                <span>Total DB Interactions</span>
                <span
                  className="kpi-icon"
                  style={{ background: 'var(--purple-glow)', color: 'var(--purple)' }}
                >
                  <Cpu size={15} />
                </span>
              </div>
              <div className="health-metric">{displayMetric(health?.total_interactions)}</div>
              <div className="kpi-trend info">Cumulative student step records</div>
            </div>

            <div className="health-card">
              <div className="kpi-label">
                <span>Est. API Usage (MTD)</span>
                <span
                  className="kpi-icon"
                  style={{ background: 'var(--amber-glow)', color: 'var(--amber)' }}
                >
                  <DollarSign size={15} />
                </span>
              </div>
              <div className="health-metric">
                {Number.isFinite(health?.estimated_api_cost_mtd)
                  ? `$${health.estimated_api_cost_mtd.toFixed(2)}`
                  : state === 'loading'
                    ? '—'
                    : 'Not Configured'}
              </div>
              <div className="kpi-trend info">Month-to-date token pricing estimate</div>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1.5fr 1fr',
              gap: 20,
              marginBottom: 20,
            }}
          >
            {/* Throughput & Latency Charts */}
            <div className="section-card" style={{ marginBottom: 0 }}>
              <div className="section-header">
                <div>
                  <div className="section-title">AI Generation Throughput &amp; Latency</div>
                  <div className="section-subtitle">
                    Daily request volume (cyan) and p95 latency in ms (amber)
                  </div>
                </div>
                <div className="segmented-tabs">
                  {['1H', '24H', '7D'].map((range) => (
                    <button
                      key={range}
                      type="button"
                      onClick={() => setTimeRange(range)}
                      className={`segmented-tab${range === timeRange ? ' active' : ''}`}
                    >
                      {range}
                    </button>
                  ))}
                </div>
              </div>

              {health?.telemetry && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: 10,
                    marginBottom: 16,
                    padding: '10px 12px',
                    background: 'var(--bg-darker)',
                    borderRadius: 'var(--radius)',
                    border: '1px solid var(--border)',
                    fontSize: 12,
                  }}
                >
                  <div>
                    <div style={{ color: 'var(--text-muted)' }}>Requests</div>
                    <strong style={{ fontSize: 14 }}>{health.telemetry.request_count}</strong>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)' }}>Success Rate</div>
                    <strong style={{ fontSize: 14 }}>
                      {health.telemetry.success_rate === null
                        ? '—'
                        : `${(health.telemetry.success_rate * 100).toFixed(1)}%`}
                    </strong>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)' }}>p50 Latency</div>
                    <strong style={{ fontSize: 14 }}>
                      {displayMetric(health.telemetry.latency_p50_ms, ' ms')}
                    </strong>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)' }}>p95 Latency</div>
                    <strong style={{ fontSize: 14 }}>
                      {displayMetric(health.telemetry.latency_p95_ms, ' ms')}
                    </strong>
                  </div>
                </div>
              )}

              <div className="chart-container" style={{ height: 175 }}>
                <Line data={throughputData} options={chartOpts} />
              </div>
              <div className="chart-container" style={{ height: 175, marginTop: 14 }}>
                <Line data={latencyData} options={chartOpts} />
              </div>
            </div>

            {/* Service Status Panel */}
            <div className="section-card" style={{ marginBottom: 0 }}>
              <div className="section-header">
                <div>
                  <div className="section-title">Component Status</div>
                  <div className="section-subtitle">Core backend &amp; on-demand engines</div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {SERVICES.map(([key, label, fallbackDesc]) => {
                  const service = serviceStatus(health, key);
                  const isOnline = service.status === 'online';
                  const isOffline = service.status === 'offline';

                  return (
                    <div
                      key={key}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '11px 14px',
                        background: 'var(--bg-darker)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius)',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                          {label}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {fallbackDesc}
                        </div>
                      </div>
                      <span
                        title={service.detail}
                        className={`badge ${
                          isOnline ? 'badge-green' : isOffline ? 'badge-red' : 'badge-blue'
                        }`}
                      >
                        {isOnline
                          ? '● Online'
                          : isOffline
                            ? '● Offline'
                            : state === 'loading'
                              ? 'Checking...'
                              : 'On-Demand'}
                      </span>
                    </div>
                  );
                })}
              </div>

              {health?.checked_at && (
                <div
                  style={{
                    marginTop: 16,
                    fontSize: 11.5,
                    color: 'var(--text-muted)',
                    textAlign: 'right',
                  }}
                >
                  Last checked: {new Date(health.checked_at).toLocaleTimeString()}
                </div>
              )}
            </div>
          </div>

          {health?.telemetry?.definition && (
            <details className="methodology-details">
              <summary>
                <Info size={14} style={{ color: 'var(--blue)' }} />
                <span>Telemetry &amp; Cost Estimation Notes</span>
              </summary>
              <div style={{ marginTop: 10, lineHeight: 1.6 }}>
                <p>{health.telemetry.definition}</p>
                {health.month_telemetry && (
                  <p style={{ marginTop: 6 }}>
                    Month-to-date pricing coverage: {health.month_telemetry.priced_request_count}/
                    {health.month_telemetry.request_count} recorded requests (
                    {health.month_telemetry.unpriced_request_count} unpriced).
                  </p>
                )}
              </div>
            </details>
          )}
        </>
      )}
    </Layout>
  );
}

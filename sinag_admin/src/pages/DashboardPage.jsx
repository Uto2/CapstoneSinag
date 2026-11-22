import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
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
  Users,
  GraduationCap,
  Bot,
  FolderPen,
  BookOpen,
  LineChart,
  Database,
  Info,
  AlertCircle,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../components/Layout';
import AnimatedNumber from '../components/AnimatedNumber';
import api from '../api';

Chart.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

export default function DashboardPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState('7D');
  const [error, setError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let disposed = false;
    api
      .get('/api/v1/admin/stats/', { params: { range: timeRange } })
      .then((r) => {
        if (!disposed) {
          setStats(r.data);
          setError('');
        }
      })
      .catch(() => {
        if (!disposed) {
          setError('Unable to load dashboard metrics. Please check your connection and try again.');
        }
      })
      .finally(() => {
        if (!disposed) setLoading(false);
      });
    return () => {
      disposed = true;
    };
  }, [timeRange, refreshTick]);

  const chartData = {
    labels: stats?.dau_history?.map((d) => d.date.slice(5)) || [],
    datasets: [
      {
        label: 'Active Users',
        data: stats?.dau_history?.map((d) => d.count) || [],
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.14)',
        pointBackgroundColor: '#f59e0b',
        pointBorderColor: '#ffffff',
        pointBorderWidth: 1.5,
        pointRadius: 4,
        pointHoverRadius: 6,
        borderWidth: 2.4,
        tension: 0.35,
        fill: true,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
    },
    scales: {
      x: {
        grid: { color: 'rgba(148, 163, 184, 0.08)' },
        ticks: { color: '#94a3b8', font: { size: 11 } },
      },
      y: {
        grid: { color: 'rgba(148, 163, 184, 0.08)' },
        ticks: { color: '#94a3b8', precision: 0, font: { size: 11 } },
        beginAtZero: true,
      },
    },
  };

  async function handleExport() {
    if (!stats || loading) return;
    try {
      const response = await api.get('/api/v1/admin/stats/', {
        params: { range: timeRange, export: 'csv' },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `sinag-activity-${timeRange.toLowerCase()}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('Could not export activity report.');
    }
  }

  const formatNum = (val) =>
    loading ? (
      '—'
    ) : typeof val === 'number' ? (
      <AnimatedNumber value={val} />
    ) : (
      '0'
    );

  const QUICK_LINKS = [
    {
      title: 'User Directory',
      desc: 'Create student & teacher accounts or import CSV rosters',
      icon: <Users size={18} />,
      color: 'var(--accent-cyan)',
      bg: 'rgba(56, 189, 248, 0.14)',
      to: '/users',
    },
    {
      title: 'Mastery Analytics',
      desc: 'Inspect BKT skill estimates and student evidence',
      icon: <LineChart size={18} />,
      color: 'var(--green)',
      bg: 'var(--green-glow)',
      to: '/analytics',
    },
    {
      title: 'Curriculum Topics',
      desc: 'Manage DepEd MATATAG Grade 7–10 topics & domains',
      icon: 'var(--accent-amber)',
      iconNode: <BookOpen size={18} />,
      bg: 'rgba(245, 158, 11, 0.14)',
      to: '/skills',
    },
    {
      title: 'RAG Knowledge Base',
      desc: 'Upload reference guides and test curriculum retrieval',
      icon: 'var(--purple)',
      iconNode: <Database size={18} />,
      bg: 'rgba(139, 92, 246, 0.14)',
      to: '/curriculum',
    },
  ];

  return (
    <Layout>
      <div className="page-header">
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 800, color: 'var(--accent)', letterSpacing: '0.09em', textTransform: 'uppercase', marginBottom: 4 }}>
            <Sparkles size={12} /> SCHOOL WORKSPACE METRICS
          </div>
          <h1 className="page-title">School Overview</h1>
          <p className="page-subtitle">
            Active accounts, daily learning engagement, and curriculum resources
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleExport}
            disabled={loading || !stats}
          >
            <Download size={14} /> Export Activity CSV
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setLoading(true);
              setRefreshTick((v) => v + 1);
            }}
            disabled={loading}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {!!error && (
        <div className="alert-banner error" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      )}

      {/* Primary KPI Row with Solar Cards */}
      <div className="cards-row cards-row-4">
        <motion.div className="kpi-card solar-card" whileHover={{ y: -3, scale: 1.01 }}>
          <div className="kpi-label">
            <span>Active Students</span>
            <span className="kpi-icon" style={{ background: 'rgba(56, 189, 248, 0.15)', color: 'var(--accent-cyan)' }}>
              <Users size={16} />
            </span>
          </div>
          <div className="kpi-value">{formatNum(stats?.total_students)}</div>
          <div className="kpi-trend info">
            {loading ? 'Loading...' : `${stats?.active_today ?? 0} active on platform today`}
          </div>
        </motion.div>

        <motion.div className="kpi-card solar-card" whileHover={{ y: -3, scale: 1.01 }}>
          <div className="kpi-label">
            <span>Active Teachers</span>
            <span
              className="kpi-icon"
              style={{ background: 'var(--green-glow)', color: 'var(--green)' }}
            >
              <GraduationCap size={16} />
            </span>
          </div>
          <div className="kpi-value">{formatNum(stats?.total_teachers)}</div>
          <div className="kpi-trend info">Assigned educator accounts</div>
        </motion.div>

        <motion.div className="kpi-card solar-card" whileHover={{ y: -3, scale: 1.01 }}>
          <div className="kpi-label">
            <span>Question Bank</span>
            <span
              className="kpi-icon"
              style={{ background: 'var(--purple-glow)', color: 'var(--purple)' }}
            >
              <FolderPen size={16} />
            </span>
          </div>
          <div className="kpi-value">{formatNum(stats?.total_problems)}</div>
          <div className="kpi-trend info">
            {loading
              ? 'Loading...'
              : `${stats?.confirmed_answers_today ?? 0} student responses today`}
          </div>
        </motion.div>

        <motion.div className="kpi-card solar-card" whileHover={{ y: -3, scale: 1.01 }}>
          <div className="kpi-label">
            <span>AI Guidance Today</span>
            <span
              className="kpi-icon"
              style={{ background: 'rgba(245, 158, 11, 0.15)', color: 'var(--accent-amber)' }}
            >
              <Bot size={16} />
            </span>
          </div>
          <div className="kpi-value">{formatNum(stats?.rag_queries_today)}</div>
          <div className="kpi-trend info">
            {Number.isFinite(stats?.ai_avg_latency_today_ms)
              ? `Avg response: ${stats.ai_avg_latency_today_ms} ms`
              : 'No AI requests recorded today'}
          </div>
        </motion.div>
      </div>

      {/* Main Activity Chart in Solar Card */}
      <div className="section-card solar-card" style={{ background: 'var(--glass-surface)', backdropFilter: 'blur(16px)' }}>
        <div className="section-header">
          <div>
            <div className="section-title">Daily Active Users</div>
            <div className="section-subtitle">
              Unique students and teachers active per day ({timeRange})
            </div>
          </div>
          <div className="segmented-tabs">
            {['7D', '30D', 'YTD'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTimeRange(t)}
                className={`segmented-tab${t === timeRange ? ' active' : ''}`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="chart-container">
          {!loading && <Line data={chartData} options={chartOptions} />}
          {loading && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100%',
                color: 'var(--text-muted)',
                gap: 10,
              }}
            >
              <span className="spinner" />
              <span>Loading activity trend...</span>
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions Grid */}
      <div style={{ marginBottom: 16 }}>
        <div
          style={{
            fontSize: 12,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: 'var(--text-muted)',
            marginBottom: 10,
          }}
        >
          Workspace Shortcuts
        </div>
        <div className="cards-row cards-row-4" style={{ marginBottom: 0 }}>
          {QUICK_LINKS.map((item) => (
            <motion.button
              key={item.to}
              type="button"
              onClick={() => navigate(item.to)}
              className="solar-card"
              style={{
                marginBottom: 0,
                padding: '18px 20px',
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 12,
                cursor: 'pointer',
              }}
              whileHover={{ y: -3, scale: 1.01 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 9,
                    background: item.bg,
                    color: item.color || item.icon,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {item.iconNode || item.icon}
                </div>
                <ArrowRight size={15} style={{ color: 'var(--text-muted)' }} />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14.5, color: 'var(--text-primary)', marginBottom: 4 }}>
                  {item.title}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  {item.desc}
                </div>
              </div>
            </motion.button>
          ))}
        </div>
      </div>

      {/* Collapsible Metric Definitions */}
      {stats?.definitions && (
        <details className="methodology-details solar-card" style={{ padding: '14px 18px' }}>
          <summary>
            <Info size={14} style={{ color: 'var(--accent-cyan)' }} />
            <span>Metric Definitions &amp; Data Scope</span>
          </summary>
          <div className="methodology-grid">
            {Object.entries(stats.definitions).map(([key, definition]) => (
              <div key={key} className="methodology-item">
                <div className="methodology-item-label">{key.replace(/_/g, ' ')}</div>
                <div>{definition}</div>
              </div>
            ))}
          </div>
        </details>
      )}
    </Layout>
  );
}

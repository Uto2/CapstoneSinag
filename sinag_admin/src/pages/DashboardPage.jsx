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

  const [error, setError] = useState('');



  useEffect(() => {

    let disposed = false;

    setLoading(true); setStats(null); setError('');

    api.get('/api/v1/admin/stats/', { params: { range: timeRange } })

      .then(r => { if (!disposed) setStats(r.data); })

      .catch(() => { if (!disposed) setError('Dashboard data unavailable. Check access and connection, then retry.'); })

      .finally(() => { if (!disposed) setLoading(false); });

    return () => { disposed = true; };

  }, [timeRange]);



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



  async function handleExport() {

    if (!stats || loading) return;

    try {

      const response = await api.get('/api/v1/admin/stats/', { params: { range: timeRange, export: 'csv' }, responseType: 'blob' });

      const url = URL.createObjectURL(response.data);

      const link = document.createElement('a'); link.href = url; link.download = 'sinag-activity.csv'; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);

    } catch { toast.error('Could not export the selected period.'); }

  }

  const display = value => loading ? '—' : typeof value === 'number' ? value.toLocaleString() : 'Unavailable';



  return (

    <Layout>

      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>

        <div>

          <h1 className="page-title">System Overview</h1>

          <p className="page-subtitle">Recorded activity and scoped account totals</p>

        </div>

        <div style={{ display: 'flex', gap: 10 }}>

          <button className="btn btn-outline btn-sm" onClick={handleExport} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Download size={14} /> Export</button>

          <button className="btn btn-primary btn-sm" onClick={() => window.location.reload()} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><RefreshCw size={14} /> Sync</button>

        </div>

      </div>



      {!!error && <div className="section-card" role="alert">{error}</div>}

      {/* KPI Cards */}

      <div className="cards-row">

        <div className="kpi-card">

          <div className="kpi-label">Total Active Students <span className="kpi-icon"><Users size={16} /></span></div>

          <div className="kpi-value">{loading ? '—' : stats?.total_students?.toLocaleString()}</div>

          <div className="kpi-trend info">

            Current active accounts

          </div>

        </div>

        <div className="kpi-card">

          <div className="kpi-label">Total Teachers <span className="kpi-icon"><GraduationCap size={16} /></span></div>

          <div className="kpi-value">{loading ? '—' : stats?.total_teachers}</div>

          <div className="kpi-trend info">Active accounts</div>

        </div>

        <div className="kpi-card">

          <div className="kpi-label">Recorded AI Requests Today <span className="kpi-icon"><Bot size={16} /></span></div>

          <div className="kpi-value">{loading ? '—' : stats?.rag_queries_today?.toLocaleString()}</div>

          <div className="kpi-trend info">Average recorded latency: {display(stats?.ai_avg_latency_today_ms)}{Number.isFinite(stats?.ai_avg_latency_today_ms) ? ' ms' : ''}</div>

        </div>

      </div>



      {/* DAU Chart */}

      <div className="section-card">

        <div className="section-header">

          <div>

            <div className="section-title">Daily Active Users</div>

            <div className="section-subtitle">{timeRange} · Distinct users per server day</div>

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



      {stats && <div className="section-card"><div className="section-title">Metric definitions</div>{Object.entries(stats.definitions).map(([key, definition]) => <p key={key} style={{color: 'var(--text-secondary)', fontSize: 12}}>{definition}</p>)}</div>}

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

          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Global corpus totals are restricted to app admins</div>

        </div>

      </div>

    </Layout>

  );

}

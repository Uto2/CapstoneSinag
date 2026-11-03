import { useState, useEffect, useMemo } from 'react';
import {
  Download,
  RefreshCw,
  Search,
  Calendar,
  Info,
  X,
  CheckCircle2,
  Clock,
  AlertCircle,
  Users,
  BookOpen,
  Award,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../components/Layout';
import api from '../api';

export default function AnalyticsPage() {
  const [data, setData] = useState({ skills: [], students: [] });
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState('ALL');
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [dates, setDates] = useState({ start: '', end: '' });
  const [custom, setCustom] = useState(null);
  const [studentSearch, setStudentSearch] = useState('');
  const params = custom || { range };
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let disposed = false;
    setLoading(true);
    setError('');
    setSelected(null);
    setData({ skills: [], students: [] });
    api
      .get('/api/v1/admin/analytics/mastery/', { params: custom || { range } })
      .then((r) => {
        if (!disposed) setData(r.data);
      })
      .catch(() => {
        if (!disposed) {
          setError('Analytics unavailable. Verify your connection or date range and try again.');
        }
      })
      .finally(() => {
        if (!disposed) setLoading(false);
      });
    return () => {
      disposed = true;
    };
  }, [range, custom, refresh]);

  const loadAnalytics = () => setRefresh((value) => value + 1);

  async function exportAnalytics() {
    try {
      const r = await api.get('/api/v1/admin/analytics/mastery/', {
        params: { ...params, export: 'csv' },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(r.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'sinag-mastery-insights.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('Could not export mastery analytics.');
    }
  }

  function getMasteryTone(pl, status) {
    if (pl === undefined || pl === null) {
      return {
        color: 'var(--text-muted)',
        bg: 'var(--bg-darker)',
        border: 'var(--border)',
        label: 'Unassessed',
      };
    }
    if (status === 'mastered' || pl >= 95) {
      return {
        color: 'var(--green)',
        bg: 'var(--green-glow)',
        border: 'rgba(16, 185, 129, 0.3)',
        label: 'Mastered',
      };
    }
    if (pl >= 40) {
      return {
        color: 'var(--amber)',
        bg: 'var(--amber-glow)',
        border: 'rgba(245, 158, 11, 0.3)',
        label: 'Learning',
      };
    }
    return {
      color: 'var(--red)',
      bg: 'var(--red-glow)',
      border: 'rgba(239, 68, 68, 0.3)',
      label: 'Needs Practice',
    };
  }

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return data.students || [];
    return (data.students || []).filter(
      (s) =>
        s.name?.toLowerCase().includes(q) ||
        s.school?.toLowerCase().includes(q)
    );
  }, [data.students, studentSearch]);

  const summaryStats = useMemo(() => {
    const students = data.students || [];
    const skills = data.skills || [];
    let assessedStudents = 0;
    let masteredPairs = 0;
    let totalAssessedPairs = 0;

    students.forEach((student) => {
      let hasAny = false;
      skills.forEach((skill) => {
        const pl = student.mastery?.[skill.id];
        const status = student.mastery_status?.[skill.id];
        if (pl !== undefined && pl !== null) {
          hasAny = true;
          totalAssessedPairs += 1;
          if (status === 'mastered' || pl >= 95) {
            masteredPairs += 1;
          }
        }
      });
      if (hasAny) assessedStudents += 1;
    });

    return {
      totalStudents: students.length,
      assessedStudents,
      totalSkills: skills.length,
      masteredPairs,
      totalAssessedPairs,
    };
  }, [data.students, data.skills]);

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h1 className="page-title">BKT Mastery Analytics</h1>
          <p className="page-subtitle">
            Skill-level mastery probabilities and independent assessment evidence across your school
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={loading || !!error}
            onClick={exportAnalytics}
          >
            <Download size={14} /> Export CSV
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={loadAnalytics}
            disabled={loading}
          >
            <RefreshCw size={14} /> {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {!!error && (
        <div className="alert-banner error" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      )}

      {/* Summary KPI Row */}
      <div className="cards-row">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Students Tracked</span>
            <span className="kpi-icon">
              <Users size={16} />
            </span>
          </div>
          <div className="kpi-value">
            {loading ? '—' : summaryStats.totalStudents.toLocaleString()}
          </div>
          <div className="kpi-trend info">
            {loading
              ? 'Loading...'
              : `${summaryStats.assessedStudents} with recorded skill evidence`}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Curriculum Skills</span>
            <span
              className="kpi-icon"
              style={{ background: 'var(--purple-glow)', color: 'var(--purple)' }}
            >
              <BookOpen size={16} />
            </span>
          </div>
          <div className="kpi-value">
            {loading ? '—' : summaryStats.totalSkills.toLocaleString()}
          </div>
          <div className="kpi-trend info">Active MATATAG math competencies</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Mastered Skill Records</span>
            <span
              className="kpi-icon"
              style={{ background: 'var(--green-glow)', color: 'var(--green)' }}
            >
              <Award size={16} />
            </span>
          </div>
          <div className="kpi-value">
            {loading ? '—' : summaryStats.masteredPairs.toLocaleString()}
          </div>
          <div className="kpi-trend info">
            {loading
              ? 'Loading...'
              : `Out of ${summaryStats.totalAssessedPairs} assessed student-skill pairs (≥95%)`}
          </div>
        </div>
      </div>

      {/* Filter & Legend Card */}
      <div className="section-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
            flexWrap: 'wrap',
            marginBottom: 16,
          }}
        >
          {/* Period Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div className="segmented-tabs">
              {[
                { key: 'ALL', label: 'All Evidence' },
                { key: '7D', label: 'Last 7D' },
                { key: '30D', label: 'Last 30D' },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`segmented-tab${!custom && range === item.key ? ' active' : ''}`}
                  onClick={() => {
                    setCustom(null);
                    setRange(item.key);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Custom Date Range */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--bg-darker)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                padding: '4px 10px',
              }}
            >
              <Calendar size={14} style={{ color: 'var(--text-muted)' }} />
              <input
                aria-label="Analytics start date"
                type="date"
                value={dates.start}
                style={{ border: 'none', background: 'transparent', padding: '3px 4px' }}
                onChange={(e) => setDates({ ...dates, start: e.target.value })}
                onInput={(e) => {
                  const value = e.currentTarget.value;
                  setDates((previous) => ({ ...previous, start: value }));
                }}
              />
              <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>to</span>
              <input
                aria-label="Analytics end date"
                type="date"
                value={dates.end}
                style={{ border: 'none', background: 'transparent', padding: '3px 4px' }}
                onChange={(e) => setDates({ ...dates, end: e.target.value })}
                onInput={(e) => {
                  const value = e.currentTarget.value;
                  setDates((previous) => ({ ...previous, end: value }));
                }}
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={!dates.start || !dates.end}
                onClick={() => setCustom({ ...dates })}
              >
                Apply
              </button>
            </div>
          </div>

          {/* Search Student */}
          <div style={{ position: 'relative', minWidth: 240 }}>
            <Search
              size={14}
              style={{
                position: 'absolute',
                left: 11,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              className="form-input"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Filter by student name..."
              style={{ paddingLeft: 32, paddingTop: 7, paddingBottom: 7, fontSize: 13 }}
            />
          </div>
        </div>

        {/* Mastery Legend Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            paddingTop: 12,
            borderTop: '1px solid var(--border-subtle)',
            fontSize: 12,
            color: 'var(--text-secondary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', fontSize: 11 }}>
              Mastery Thresholds:
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: 'var(--green)' }} />
              <strong>≥ 95%</strong> Mastered
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: 'var(--amber)' }} />
              <strong>40% – 94%</strong> Learning
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: 'var(--red)' }} />
              <strong>&lt; 40%</strong> Needs Practice
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: 'var(--border-strong)' }} />
              Unassessed
            </span>
          </div>
          {data.period && (
            <span style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>
              Window: <strong>{data.period.range}</strong> ({data.period.timezone}) · Click any student row to inspect evidence
            </span>
          )}
        </div>

        {/* Selected Student Evidence Panel */}
        {selected && (
          <div
            style={{
              marginTop: 16,
              padding: '18px 20px',
              background: 'var(--bg-darker)',
              border: '1px solid var(--border-active)',
              borderRadius: 'var(--radius-lg)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 14,
              }}
            >
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
                  Evidence Breakdown: {selected.name}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {selected.school} · Confirmed BKT observations and independent accuracy per topic
                </div>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setSelected(null)}
              >
                <X size={14} /> Close
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
                gap: 10,
              }}
            >
              {data.skills.map((skill) => {
                const pl = selected.mastery?.[skill.id];
                const status = selected.mastery_status?.[skill.id];
                const evidence = selected.evidence?.[skill.id];
                const metric = evidence?.independent_accuracy;
                const tone = getMasteryTone(pl, status);

                return (
                  <div
                    key={skill.id}
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius)',
                      padding: '12px 14px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        marginBottom: 8,
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 600,
                          fontSize: 13,
                          color: 'var(--text-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={skill.name}
                      >
                        {skill.name}
                      </span>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 99,
                          fontSize: 11,
                          fontWeight: 700,
                          background: tone.bg,
                          color: tone.color,
                          border: `1px solid ${tone.border}`,
                          flexShrink: 0,
                        }}
                      >
                        {pl !== undefined && pl !== null ? `${pl}%` : 'Unassessed'}
                      </span>
                    </div>

                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Confirmed observations:</span>
                        <strong style={{ color: 'var(--text-primary)' }}>
                          {evidence?.observation_count ?? 0}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Independent accuracy:</span>
                        <strong style={{ color: 'var(--text-primary)' }}>
                          {metric?.denominator
                            ? `${metric.correct}/${metric.denominator} (${Math.round((metric.correct / metric.denominator) * 100)}%)`
                            : 'No independent items'}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Last response:</span>
                        <span>
                          {evidence?.last_received_at
                            ? new Date(evidence.last_received_at).toLocaleDateString()
                            : '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Mastery Matrix Table */}
        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th
                  style={{
                    minWidth: 210,
                    position: 'sticky',
                    left: 0,
                    background: 'var(--bg-darker)',
                    zIndex: 10,
                    borderRight: '1px solid var(--border)',
                  }}
                >
                  Student
                </th>
                <th style={{ minWidth: 140 }}>School</th>
                {data.skills.map((skill) => (
                  <th
                    key={skill.id}
                    style={{ textAlign: 'center', minWidth: 115 }}
                    title={skill.name}
                  >
                    {skill.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={data.skills.length + 2}
                    style={{ textAlign: 'center', padding: 44, color: 'var(--text-secondary)' }}
                  >
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      <span className="spinner" />
                      <span>Loading BKT mastery matrix...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td
                    colSpan={data.skills.length + 2}
                    style={{ textAlign: 'center', padding: 44, color: 'var(--text-muted)' }}
                  >
                    No students match the current filter.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student) => {
                  const isSelected = selected?.id === student.id;
                  return (
                    <tr
                      key={student.id}
                      onClick={() => setSelected(isSelected ? null : student)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td
                        style={{
                          position: 'sticky',
                          left: 0,
                          background: isSelected ? 'var(--bg-card-hover)' : 'var(--bg-card)',
                          zIndex: 5,
                          borderRight: '1px solid var(--border)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span style={{ fontWeight: 600, color: isSelected ? 'var(--blue)' : 'var(--text-primary)' }}>
                            {student.name}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--blue)', fontWeight: 600 }}>
                            {isSelected ? 'Hide' : 'Details'}
                          </span>
                        </div>
                      </td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>
                        {student.school}
                      </td>
                      {data.skills.map((skill) => {
                        const pl = student.mastery?.[skill.id];
                        const status = student.mastery_status?.[skill.id];
                        const evidence = student.evidence?.[skill.id];
                        const tone = getMasteryTone(pl, status);

                        return (
                          <td key={skill.id} style={{ textAlign: 'center' }}>
                            {pl !== undefined && pl !== null ? (
                              <span
                                title={
                                  evidence
                                    ? `${evidence.observation_count} confirmed observations · ${evidence.independent_accuracy.correct}/${evidence.independent_accuracy.denominator} independent correct`
                                    : 'No detailed evidence'
                                }
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  padding: '3px 10px',
                                  borderRadius: 99,
                                  background: tone.bg,
                                  color: tone.color,
                                  border: `1px solid ${tone.border}`,
                                  fontWeight: 700,
                                  fontSize: 12,
                                }}
                              >
                                {status === 'mastered' ? (
                                  <CheckCircle2 size={11} />
                                ) : (
                                  <Clock size={11} />
                                )}
                                {pl}%
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Collapsible Metric Definitions */}
      {data.definitions && (
        <details className="methodology-details">
          <summary>
            <Info size={14} style={{ color: 'var(--blue)' }} />
            <span>Assessment Rules &amp; BKT Definitions</span>
          </summary>
          <div className="methodology-grid">
            {Object.entries(data.definitions).map(([key, detail]) => (
              <div key={key} className="methodology-item">
                <div className="methodology-item-label">{key.replace(/_/g, ' ')}</div>
                <div>{detail}</div>
              </div>
            ))}
          </div>
        </details>
      )}
    </Layout>
  );
}

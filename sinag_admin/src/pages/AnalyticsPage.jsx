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
  AlertTriangle,
  Users,
  BookOpen,
  Award,
  ChevronRight,
  ChevronDown,
  Layers,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../components/Layout';
import WebPaginationBar from '../../../sinag_shared/WebPaginationBar';
import api from '../api';

function classifySkill(pl, status) {
  if (pl === undefined || pl === null || status === 'not_assessed') return 'unassessed';
  if (status === 'mastered' || pl >= 95) return 'mastered';
  if (pl >= 40) return 'learning';
  return 'needs_practice';
}

function getMasteryTone(pl, status) {
  const bucket = classifySkill(pl, status);
  if (bucket === 'unassessed') {
    return {
      bucket,
      color: 'var(--text-muted)',
      bg: 'var(--bg-darker)',
      border: 'var(--border)',
      bar: 'var(--border-strong)',
      label: 'Unassessed',
    };
  }
  if (bucket === 'mastered') {
    return {
      bucket,
      color: 'var(--green)',
      bg: 'var(--green-glow)',
      border: 'rgba(16, 185, 129, 0.32)',
      bar: 'var(--green)',
      label: 'Mastered',
    };
  }
  if (bucket === 'learning') {
    return {
      bucket,
      color: 'var(--amber)',
      bg: 'var(--amber-glow)',
      border: 'rgba(245, 158, 11, 0.32)',
      bar: 'var(--amber)',
      label: 'Learning',
    };
  }
  return {
    bucket,
    color: 'var(--red)',
    bg: 'var(--red-glow)',
    border: 'rgba(239, 68, 68, 0.32)',
    bar: 'var(--red)',
    label: 'Needs Practice',
  };
}

const STATUS_PRIORITY = {
  needs_practice: 0,
  learning: 1,
  mastered: 2,
  unassessed: 3,
};

function formatShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getInitials(name) {
  if (!name) return '?';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export default function AnalyticsPage() {
  const [data, setData] = useState({ skills: [], students: [] });
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState('ALL');
  const [error, setError] = useState('');
  const [dates, setDates] = useState({ start: '', end: '' });
  const [custom, setCustom] = useState(null);
  const [refresh, setRefresh] = useState(0);

  // Main view controls (Zero horizontal scroll!)
  const [activeView, setActiveView] = useState('students'); // 'students' | 'topics'
  const [studentSearch, setStudentSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState('ALL');
  const [domainFilter, setDomainFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('attention'); // 'attention' | 'avg_desc' | 'avg_asc' | 'name'
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // Topic view expansion
  const [expandedTopicId, setExpandedTopicId] = useState(null);

  // Organized Student Details Modal state
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [detailStatusFilter, setDetailStatusFilter] = useState('assessed'); // 'assessed' | 'all' | 'needs_practice' | 'learning' | 'mastered' | 'unassessed'
  const [detailGradeFilter, setDetailGradeFilter] = useState('ALL');
  const [detailSearch, setDetailSearch] = useState('');

  const params = custom || { range };

  useEffect(() => {
    let disposed = false;
    api
      .get('/api/v1/admin/analytics/mastery/', { params: custom || { range } })
      .then((r) => {
        if (!disposed) {
          setData(r.data);
          setError('');
        }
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

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') setSelectedStudent(null);
    }
    if (selectedStudent) {
      document.addEventListener('keydown', onKeyDown);
      return () => document.removeEventListener('keydown', onKeyDown);
    }
    return undefined;
  }, [selectedStudent]);

  function triggerReload(nextRange, nextCustom) {
    setLoading(true);
    setError('');
    setSelectedStudent(null);
    setPage(1);
    if (nextRange !== undefined) setRange(nextRange);
    if (nextCustom !== undefined) setCustom(nextCustom);
    setRefresh((value) => value + 1);
  }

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

  const allSkills = useMemo(() => data.skills || [], [data.skills]);
  const allStudents = useMemo(() => data.students || [], [data.students]);

  const availableGrades = useMemo(() => {
    const grades = new Set();
    allSkills.forEach((s) => {
      if (s.grade_level) grades.add(Number(s.grade_level));
    });
    return Array.from(grades).sort((a, b) => a - b);
  }, [allSkills]);

  const availableDomains = useMemo(() => {
    const domains = new Set();
    allSkills.forEach((s) => {
      if (s.domain) domains.add(s.domain);
    });
    return Array.from(domains).sort();
  }, [allSkills]);

  const showSchoolColumn = useMemo(() => {
    if (data.scope === 'platform') return true;
    const distinctSchools = new Set(allStudents.map((s) => s.school).filter(Boolean));
    return distinctSchools.size > 1;
  }, [data.scope, allStudents]);

  // Skills matching active Grade + Domain filters
  const scopedSkills = useMemo(() => {
    return allSkills.filter((skill) => {
      if (gradeFilter !== 'ALL' && Number(skill.grade_level) !== Number(gradeFilter)) return false;
      if (domainFilter !== 'ALL' && (skill.domain || 'General Mathematics') !== domainFilter) return false;
      return true;
    });
  }, [allSkills, gradeFilter, domainFilter]);

  // Compute rich per-student rollup within scopedSkills
  const studentRollups = useMemo(() => {
    return allStudents.map((student) => {
      let mastered = 0;
      let learning = 0;
      let needsPractice = 0;
      let unassessed = 0;
      let plSum = 0;
      let assessedCount = 0;
      let latestIso = null;
      const focusTopics = [];

      scopedSkills.forEach((skill) => {
        const pl = student.mastery?.[skill.id];
        const status = student.mastery_status?.[skill.id];
        const evidence = student.evidence?.[skill.id];
        const bucket = classifySkill(pl, status);

        if (bucket === 'unassessed') {
          unassessed += 1;
        } else {
          assessedCount += 1;
          plSum += pl;
          if (bucket === 'mastered') {
            mastered += 1;
          } else if (bucket === 'learning') {
            learning += 1;
            focusTopics.push({ skill, pl, bucket });
          } else {
            needsPractice += 1;
            focusTopics.push({ skill, pl, bucket });
          }
        }

        if (evidence?.last_received_at) {
          if (!latestIso || new Date(evidence.last_received_at) > new Date(latestIso)) {
            latestIso = evidence.last_received_at;
          }
        }
      });

      focusTopics.sort((a, b) => a.pl - b.pl);

      return {
        student,
        mastered,
        learning,
        needsPractice,
        unassessed,
        assessedCount,
        totalTopics: scopedSkills.length,
        avgMastery: assessedCount > 0 ? Math.round(plSum / assessedCount) : null,
        latestIso,
        focusTopics,
      };
    });
  }, [allStudents, scopedSkills]);

  // Filtered + Sorted students
  const filteredStudentRollups = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    const list = studentRollups.filter((row) => {
      if (q) {
        const matchName = row.student.name?.toLowerCase().includes(q);
        const matchUser = row.student.username?.toLowerCase().includes(q);
        const matchSchool = row.student.school?.toLowerCase().includes(q);
        if (!matchName && !matchUser && !matchSchool) return false;
      }
      if (statusFilter === 'needs_practice') return row.needsPractice > 0;
      if (statusFilter === 'learning') return row.learning > 0;
      if (statusFilter === 'mastered') return row.mastered > 0;
      if (statusFilter === 'assessed') return row.assessedCount > 0;
      if (statusFilter === 'unassessed') return row.assessedCount === 0;
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'attention') {
        if (b.needsPractice !== a.needsPractice) return b.needsPractice - a.needsPractice;
        if (b.learning !== a.learning) return b.learning - a.learning;
        if (b.assessedCount !== a.assessedCount) return b.assessedCount - a.assessedCount;
        return (a.student.name || '').localeCompare(b.student.name || '');
      }
      if (sortBy === 'avg_desc') {
        const av = a.avgMastery ?? -1;
        const bv = b.avgMastery ?? -1;
        if (bv !== av) return bv - av;
        return (a.student.name || '').localeCompare(b.student.name || '');
      }
      if (sortBy === 'avg_asc') {
        const av = a.avgMastery ?? 999;
        const bv = b.avgMastery ?? 999;
        if (av !== bv) return av - bv;
        return (a.student.name || '').localeCompare(b.student.name || '');
      }
      return (a.student.name || '').localeCompare(b.student.name || '');
    });

    return list;
  }, [studentRollups, studentSearch, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredStudentRollups.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedStudents = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredStudentRollups.slice(start, start + pageSize);
  }, [filteredStudentRollups, safePage, pageSize]);

  // Summary KPIs across active scope
  const summaryStats = useMemo(() => {
    let assessedStudents = 0;
    let masteredPairs = 0;
    let needsPracticePairs = 0;
    let totalAssessedPairs = 0;

    studentRollups.forEach((r) => {
      if (r.assessedCount > 0) assessedStudents += 1;
      masteredPairs += r.mastered;
      needsPracticePairs += r.needsPractice;
      totalAssessedPairs += r.assessedCount;
    });

    return {
      totalStudents: allStudents.length,
      assessedStudents,
      totalSkills: scopedSkills.length,
      masteredPairs,
      needsPracticePairs,
      totalAssessedPairs,
    };
  }, [studentRollups, allStudents.length, scopedSkills.length]);

  // Topic-by-Topic Rollup grouped by Grade -> Domain (for "By Curriculum Topic" view)
  const groupedTopicRollups = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    const groups = new Map();

    scopedSkills.forEach((skill) => {
      if (q) {
        const hitName = skill.name?.toLowerCase().includes(q);
        const hitDomain = (skill.domain || '').toLowerCase().includes(q);
        const hitCode = (skill.deped_code || '').toLowerCase().includes(q);
        if (!hitName && !hitDomain && !hitCode) return;
      }

      let mastered = 0;
      let learning = 0;
      let needsPractice = 0;
      let unassessed = 0;
      let plSum = 0;
      let assessedCount = 0;
      const assessedStudents = [];

      allStudents.forEach((student) => {
        const pl = student.mastery?.[skill.id];
        const status = student.mastery_status?.[skill.id];
        const evidence = student.evidence?.[skill.id];
        const bucket = classifySkill(pl, status);
        if (bucket === 'unassessed') {
          unassessed += 1;
        } else {
          assessedCount += 1;
          plSum += pl;
          if (bucket === 'mastered') mastered += 1;
          else if (bucket === 'learning') learning += 1;
          else needsPractice += 1;
          assessedStudents.push({ student, pl, status, evidence, bucket });
        }
      });

      if (statusFilter === 'needs_practice' && needsPractice === 0) return;
      if (statusFilter === 'learning' && learning === 0) return;
      if (statusFilter === 'mastered' && mastered === 0) return;
      if (statusFilter === 'assessed' && assessedCount === 0) return;
      if (statusFilter === 'unassessed' && assessedCount > 0) return;

      assessedStudents.sort((a, b) => a.pl - b.pl);

      const gradeLabel = skill.grade_level ? `Grade ${skill.grade_level}` : 'General';
      const domainLabel = skill.domain || 'General Mathematics';
      const groupKey = `${skill.grade_level || 99}::${domainLabel}`;

      if (!groups.has(groupKey)) {
        groups.set(groupKey, {
          key: groupKey,
          grade: skill.grade_level || 99,
          gradeLabel,
          domainLabel,
          topics: [],
        });
      }

      groups.get(groupKey).topics.push({
        skill,
        mastered,
        learning,
        needsPractice,
        unassessed,
        assessedCount,
        avgMastery: assessedCount > 0 ? Math.round(plSum / assessedCount) : null,
        assessedStudents,
      });
    });

    const sortedGroups = Array.from(groups.values()).sort((a, b) => {
      if (a.grade !== b.grade) return a.grade - b.grade;
      return a.domainLabel.localeCompare(b.domainLabel);
    });

    sortedGroups.forEach((g) => {
      g.topics.sort((a, b) => {
        if ((a.skill.term_number || 0) !== (b.skill.term_number || 0)) {
          return (a.skill.term_number || 0) - (b.skill.term_number || 0);
        }
        return (a.skill.name || '').localeCompare(b.skill.name || '');
      });
    });

    return sortedGroups;
  }, [scopedSkills, allStudents, studentSearch, statusFilter]);

  function openStudentDetails(student) {
    let assessedCount = 0;
    allSkills.forEach((skill) => {
      const bucket = classifySkill(student.mastery?.[skill.id], student.mastery_status?.[skill.id]);
      if (bucket !== 'unassessed') assessedCount += 1;
    });
    setDetailStatusFilter(assessedCount > 0 ? 'assessed' : 'all');
    setDetailGradeFilter(gradeFilter);
    setDetailSearch('');
    setSelectedStudent(student);
  }

  // Organized Student Detail Breakdown (grouped by Grade -> Domain, sorted by priority)
  const studentDetailView = useMemo(() => {
    if (!selectedStudent) return null;

    const counts = {
      all: 0,
      assessed: 0,
      mastered: 0,
      learning: 0,
      needs_practice: 0,
      unassessed: 0,
    };

    const gradeScoped = allSkills.filter((skill) => {
      if (detailGradeFilter !== 'ALL' && Number(skill.grade_level) !== Number(detailGradeFilter)) {
        return false;
      }
      return true;
    });

    const items = gradeScoped.map((skill) => {
      const pl = selectedStudent.mastery?.[skill.id];
      const status = selectedStudent.mastery_status?.[skill.id];
      const evidence = selectedStudent.evidence?.[skill.id];
      const tone = getMasteryTone(pl, status);

      counts.all += 1;
      if (tone.bucket === 'unassessed') {
        counts.unassessed += 1;
      } else {
        counts.assessed += 1;
        counts[tone.bucket] += 1;
      }

      return { skill, pl, status, evidence, tone };
    });

    const q = detailSearch.trim().toLowerCase();
    const visibleItems = items.filter((item) => {
      if (detailStatusFilter === 'assessed' && item.tone.bucket === 'unassessed') return false;
      if (
        detailStatusFilter !== 'all' &&
        detailStatusFilter !== 'assessed' &&
        item.tone.bucket !== detailStatusFilter
      ) {
        return false;
      }
      if (q) {
        const hitName = item.skill.name?.toLowerCase().includes(q);
        const hitDomain = (item.skill.domain || '').toLowerCase().includes(q);
        const hitCode = (item.skill.deped_code || '').toLowerCase().includes(q);
        if (!hitName && !hitDomain && !hitCode) return false;
      }
      return true;
    });

    const groupsMap = new Map();
    visibleItems.forEach((item) => {
      const gradeNum = item.skill.grade_level || 99;
      const gradeLabel = item.skill.grade_level ? `Grade ${item.skill.grade_level}` : 'General';
      const domainLabel = item.skill.domain || 'General Mathematics';
      const key = `${gradeNum}::${domainLabel}`;
      if (!groupsMap.has(key)) {
        groupsMap.set(key, {
          key,
          gradeNum,
          gradeLabel,
          domainLabel,
          masteredCount: 0,
          assessedCount: 0,
          items: [],
        });
      }
      const g = groupsMap.get(key);
      g.items.push(item);
      if (item.tone.bucket !== 'unassessed') g.assessedCount += 1;
      if (item.tone.bucket === 'mastered') g.masteredCount += 1;
    });

    const groups = Array.from(groupsMap.values()).sort((a, b) => {
      if (a.gradeNum !== b.gradeNum) return a.gradeNum - b.gradeNum;
      return a.domainLabel.localeCompare(b.domainLabel);
    });

    groups.forEach((g) => {
      g.items.sort((a, b) => {
        const pa = STATUS_PRIORITY[a.tone.bucket];
        const pb = STATUS_PRIORITY[b.tone.bucket];
        if (pa !== pb) return pa - pb;
        if ((a.skill.term_number || 0) !== (b.skill.term_number || 0)) {
          return (a.skill.term_number || 0) - (b.skill.term_number || 0);
        }
        return (a.skill.name || '').localeCompare(b.skill.name || '');
      });
    });

    return { counts, groups, visibleCount: visibleItems.length };
  }, [selectedStudent, allSkills, detailGradeFilter, detailStatusFilter, detailSearch]);

  return (
    <Layout>
      <div className="page-header">
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              fontWeight: 800,
              color: 'var(--accent)',
              letterSpacing: '0.09em',
              textTransform: 'uppercase',
              marginBottom: 4,
            }}
          >
            <Sparkles size={12} /> BAYESIAN KNOWLEDGE TRACING
          </div>
          <h1 className="page-title">Mastery Analytics</h1>
          <p className="page-subtitle">
            Organized student mastery summaries and DepEd MATATAG topic performance without horizontal scrolling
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
            onClick={() => triggerReload()}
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
      <div className="cards-row cards-row-4">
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
            {loading ? 'Loading...' : `${summaryStats.assessedStudents} with recorded evidence`}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Topics in Scope</span>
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
          <div className="kpi-trend info">
            {gradeFilter === 'ALL' ? 'Grades 7–10 MATATAG' : `Grade ${gradeFilter} competencies`}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Mastered Records</span>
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
          <div className="kpi-trend up">
            {loading
              ? 'Loading...'
              : `Out of ${summaryStats.totalAssessedPairs} assessed pairs (≥95%)`}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Needs Practice</span>
            <span
              className="kpi-icon"
              style={{ background: 'var(--red-glow)', color: 'var(--red)' }}
            >
              <AlertTriangle size={16} />
            </span>
          </div>
          <div className="kpi-value">
            {loading ? '—' : summaryStats.needsPracticePairs.toLocaleString()}
          </div>
          <div className="kpi-trend warn">
            {loading ? 'Loading...' : 'Student-topic pairs below 40% BKT'}
          </div>
        </div>
      </div>

      {/* Main Analytics Workspace Card */}
      <div className="section-card">
        {/* Top Row: View Switcher + Period & Custom Dates */}
        <div className="analytics-controls-top">
          <div className="segmented-tabs" role="tablist" aria-label="Analytics view mode">
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'students'}
              className={`segmented-tab${activeView === 'students' ? ' active' : ''}`}
              onClick={() => setActiveView('students')}
            >
              <Users size={14} /> By Student ({filteredStudentRollups.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'topics'}
              className={`segmented-tab${activeView === 'topics' ? ' active' : ''}`}
              onClick={() => setActiveView('topics')}
            >
              <Layers size={14} /> By Curriculum Topic ({scopedSkills.length})
            </button>
          </div>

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
                  onClick={() => triggerReload(item.key, null)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="analytics-date-box">
              <Calendar size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              <input
                aria-label="Analytics start date"
                type="date"
                value={dates.start}
                onChange={(e) => setDates({ ...dates, start: e.target.value })}
              />
              <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>to</span>
              <input
                aria-label="Analytics end date"
                type="date"
                value={dates.end}
                onChange={(e) => setDates({ ...dates, end: e.target.value })}
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={!dates.start || !dates.end}
                onClick={() => triggerReload(undefined, { ...dates })}
              >
                Apply
              </button>
            </div>
          </div>
        </div>

        {/* Second Row: Search, Grade, Domain, Status & Sort Filters */}
        <div className="toolbar analytics-filter-toolbar">
          <div style={{ position: 'relative', flex: '1 1 220px', minWidth: 200 }}>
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
              onChange={(e) => {
                setStudentSearch(e.target.value);
                setPage(1);
              }}
              placeholder={
                activeView === 'students'
                  ? 'Search student name or username...'
                  : 'Search topic name, domain, or DepEd code...'
              }
              style={{ paddingLeft: 34, paddingTop: 7, paddingBottom: 7, fontSize: 13 }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select
              aria-label="Filter by grade level"
              className="form-select"
              style={{ width: 'auto', minWidth: 126, padding: '7px 10px', fontSize: 12.5 }}
              value={gradeFilter}
              onChange={(e) => {
                setGradeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Grades</option>
              {availableGrades.map((g) => (
                <option key={g} value={String(g)}>
                  Grade {g}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by math domain"
              className="form-select"
              style={{ width: 'auto', minWidth: 168, padding: '7px 10px', fontSize: 12.5 }}
              value={domainFilter}
              onChange={(e) => {
                setDomainFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Math Domains</option>
              {availableDomains.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by mastery status"
              className="form-select"
              style={{ width: 'auto', minWidth: 148, padding: '7px 10px', fontSize: 12.5 }}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Statuses</option>
              <option value="needs_practice">Has Needs Practice</option>
              <option value="learning">In Progress</option>
              <option value="mastered">Has Mastered</option>
              <option value="assessed">Assessed Only</option>
              <option value="unassessed">Unassessed Only</option>
            </select>

            {activeView === 'students' && (
              <select
                aria-label="Sort students"
                className="form-select"
                style={{ width: 'auto', minWidth: 150, padding: '7px 10px', fontSize: 12.5 }}
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  setPage(1);
                }}
              >
                <option value="attention">Needs Attention First</option>
                <option value="avg_desc">Highest Avg. Mastery</option>
                <option value="avg_asc">Lowest Avg. Mastery</option>
                <option value="name">Student Name (A–Z)</option>
              </select>
            )}
          </div>
        </div>

        {/* Compact Mastery Legend */}
        <div className="analytics-legend-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', fontSize: 11 }}>
              Legend:
            </span>
            <span className="analytics-legend-item">
              <span className="legend-dot" style={{ background: 'var(--green)' }} />
              <strong>≥ 95%</strong> Mastered
            </span>
            <span className="analytics-legend-item">
              <span className="legend-dot" style={{ background: 'var(--amber)' }} />
              <strong>40% – 94%</strong> Learning
            </span>
            <span className="analytics-legend-item">
              <span className="legend-dot" style={{ background: 'var(--red)' }} />
              <strong>&lt; 40%</strong> Needs Practice
            </span>
            <span className="analytics-legend-item">
              <span className="legend-dot" style={{ background: 'var(--border-strong)' }} />
              Unassessed
            </span>
          </div>
          {data.period && (
            <span style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>
              Window: <strong>{data.period.range}</strong> ({data.period.timezone})
            </span>
          )}
        </div>

        {/* VIEW 1: BY STUDENT (CLEAN, ZERO HORIZONTAL SCROLL, PAGINATED) */}
        {activeView === 'students' && (
          <>
            <div className="table-wrap" style={{ marginTop: 14 }}>
              <table className="data-table responsive-table">
                <thead>
                  <tr>
                    <th style={{ minWidth: 200 }}>Student</th>
                    {showSchoolColumn && <th style={{ minWidth: 140 }}>School</th>}
                    <th style={{ minWidth: 220 }}>Topic Progress</th>
                    <th style={{ width: 130, textAlign: 'center' }}>Avg. Mastery</th>
                    <th style={{ minWidth: 210 }}>Priority Focus Topics</th>
                    <th style={{ width: 120 }}>Last Activity</th>
                    <th style={{ width: 110, textAlign: 'right' }}>Breakdown</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan={showSchoolColumn ? 7 : 6}
                        className="mobile-empty-cell"
                        style={{ textAlign: 'center', padding: 48, color: 'var(--text-secondary)' }}
                      >
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                          <span className="spinner" />
                          <span>Loading BKT mastery analytics...</span>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedStudents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={showSchoolColumn ? 7 : 6}
                        className="mobile-empty-cell"
                        style={{ textAlign: 'center', padding: 48, color: 'var(--text-muted)' }}
                      >
                        No students match the current filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedStudents.map((row) => {
                      const { student } = row;
                      const avgTone = getMasteryTone(
                        row.avgMastery,
                        row.avgMastery === null
                          ? 'not_assessed'
                          : row.avgMastery >= 95
                            ? 'mastered'
                            : 'learning'
                      );
                      const denom = Math.max(1, row.totalTopics);
                      const pctMastered = (row.mastered / denom) * 100;
                      const pctLearning = (row.learning / denom) * 100;
                      const pctNeeds = (row.needsPractice / denom) * 100;

                      return (
                        <tr
                          key={student.id}
                          onClick={() => openStudentDetails(student)}
                          style={{ cursor: 'pointer' }}
                        >
                          <td data-label="Student" className="mobile-primary-cell">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <div className="analytics-student-avatar">
                                {getInitials(student.name)}
                              </div>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.3 }}>
                                  {student.name}
                                </div>
                                {student.username && (
                                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                                    @{student.username}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          {showSchoolColumn && (
                            <td data-label="School" style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>
                              {student.school}
                            </td>
                          )}

                          <td data-label="Progress" className="mobile-stack-cell">
                            <div className="mastery-stacked-bar" title={`${row.mastered} mastered, ${row.learning} learning, ${row.needsPractice} needs practice, ${row.unassessed} unassessed`}>
                              {pctMastered > 0 && (
                                <span style={{ width: `${pctMastered}%`, background: 'var(--green)' }} />
                              )}
                              {pctLearning > 0 && (
                                <span style={{ width: `${pctLearning}%`, background: 'var(--amber)' }} />
                              )}
                              {pctNeeds > 0 && (
                                <span style={{ width: `${pctNeeds}%`, background: 'var(--red)' }} />
                              )}
                            </div>
                            <div className="mastery-mini-counts">
                              <span style={{ color: 'var(--green)' }}>
                                <strong>{row.mastered}</strong> mastered
                              </span>
                              <span>·</span>
                              <span style={{ color: 'var(--amber)' }}>
                                <strong>{row.learning}</strong> learning
                              </span>
                              <span>·</span>
                              <span style={{ color: row.needsPractice > 0 ? 'var(--red)' : 'var(--text-muted)' }}>
                                <strong>{row.needsPractice}</strong> low
                              </span>
                              <span>·</span>
                              <span>
                                {row.assessedCount}/{row.totalTopics} assessed
                              </span>
                            </div>
                          </td>

                          <td data-label="Avg. Mastery" style={{ textAlign: 'center' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '4px 10px',
                                borderRadius: 999,
                                background: avgTone.bg,
                                color: avgTone.color,
                                border: `1px solid ${avgTone.border}`,
                                fontWeight: 700,
                                fontSize: 12,
                              }}
                            >
                              {row.avgMastery !== null ? `${row.avgMastery}%` : 'Unassessed'}
                            </span>
                          </td>

                          <td data-label="Priority Focus" className="mobile-stack-cell">
                            {row.focusTopics.length > 0 ? (
                              <div className="mastery-focus-list">
                                {row.focusTopics.slice(0, 2).map((item) => {
                                  const t = getMasteryTone(item.pl, item.bucket);
                                  return (
                                    <span
                                      key={item.skill.id}
                                      className="mastery-focus-chip"
                                      style={{
                                        background: t.bg,
                                        color: t.color,
                                        borderColor: t.border,
                                      }}
                                      title={`${item.skill.name} (Grade ${item.skill.grade_level || '—'}) — ${item.pl}%`}
                                    >
                                      <span className="mastery-focus-name">{item.skill.name}</span>
                                      <strong>{item.pl}%</strong>
                                    </span>
                                  );
                                })}
                                {row.focusTopics.length > 2 && (
                                  <span className="mastery-focus-more">
                                    +{row.focusTopics.length - 2} more
                                  </span>
                                )}
                              </div>
                            ) : row.mastered > 0 ? (
                              <span style={{ fontSize: 12, color: 'var(--green)', fontWeight: 600 }}>
                                All assessed topics mastered
                              </span>
                            ) : (
                              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                No assessments yet
                              </span>
                            )}
                          </td>

                          <td data-label="Last Activity" style={{ fontSize: 12.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                            {formatShortDate(row.latestIso)}
                          </td>

                          <td data-label="Breakdown" className="mobile-actions-cell" style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                openStudentDetails(student);
                              }}
                            >
                              Details <ChevronRight size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {!loading && filteredStudentRollups.length > 0 && (
              <WebPaginationBar
                page={safePage}
                totalPages={totalPages}
                total={filteredStudentRollups.length}
                pageSize={pageSize}
                itemLabel="students"
                onPageChange={setPage}
                onPageSizeChange={(nextSize) => {
                  setPageSize(nextSize);
                  setPage(1);
                }}
              />
            )}
          </>
        )}

        {/* VIEW 2: BY CURRICULUM TOPIC (GROUPED BY GRADE & DOMAIN — ZERO SIDE SCROLL) */}
        {activeView === 'topics' && (
          <div style={{ marginTop: 16 }}>
            {loading ? (
              <div style={{ textAlign: 'center', padding: 48, color: 'var(--text-secondary)' }}>
                <span className="spinner" /> Loading curriculum topics...
              </div>
            ) : groupedTopicRollups.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-title">No topics match these filters</div>
                <p>Try clearing the search query or switching Grade / Domain filters.</p>
              </div>
            ) : (
              <div className="mastery-groups-stack">
                {groupedTopicRollups.map((group) => (
                  <div key={group.key} className="mastery-group-section">
                    <div className="mastery-group-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className="badge badge-amber">{group.gradeLabel}</span>
                        <span className="mastery-group-title">{group.domainLabel}</span>
                      </div>
                      <span className="mastery-group-meta">
                        {group.topics.length} {group.topics.length === 1 ? 'topic' : 'topics'}
                      </span>
                    </div>

                    <div className="mastery-topic-rows">
                      {group.topics.map((topic) => {
                        const isExpanded = expandedTopicId === topic.skill.id;
                        const totalCount = Math.max(1, allStudents.length);
                        const pctM = (topic.mastered / totalCount) * 100;
                        const pctL = (topic.learning / totalCount) * 100;
                        const pctN = (topic.needsPractice / totalCount) * 100;
                        const avgTone = getMasteryTone(
                          topic.avgMastery,
                          topic.avgMastery === null
                            ? 'not_assessed'
                            : topic.avgMastery >= 95
                              ? 'mastered'
                              : 'learning'
                        );

                        return (
                          <div key={topic.skill.id} className="mastery-topic-accordion">
                            <button
                              type="button"
                              className={`mastery-topic-row-btn${isExpanded ? ' expanded' : ''}`}
                              onClick={() =>
                                setExpandedTopicId(isExpanded ? null : topic.skill.id)
                              }
                            >
                              <div className="mastery-topic-row-main">
                                <span style={{ color: 'var(--text-muted)', display: 'flex' }}>
                                  {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                                </span>
                                <div style={{ minWidth: 0, textAlign: 'left' }}>
                                  <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: 13.5 }}>
                                    {topic.skill.name}
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                                    {topic.skill.term_number ? (
                                      <span className="chip chip-muted">
                                        Trimester {topic.skill.term_number}
                                      </span>
                                    ) : null}
                                    {topic.skill.deped_code ? (
                                      <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                        {topic.skill.deped_code}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                              </div>

                              <div className="mastery-topic-row-stats">
                                <div style={{ minWidth: 160 }}>
                                  <div className="mastery-stacked-bar">
                                    {pctM > 0 && <span style={{ width: `${pctM}%`, background: 'var(--green)' }} />}
                                    {pctL > 0 && <span style={{ width: `${pctL}%`, background: 'var(--amber)' }} />}
                                    {pctN > 0 && <span style={{ width: `${pctN}%`, background: 'var(--red)' }} />}
                                  </div>
                                  <div className="mastery-mini-counts">
                                    <span style={{ color: 'var(--green)' }}>{topic.mastered}M</span>
                                    <span>·</span>
                                    <span style={{ color: 'var(--amber)' }}>{topic.learning}L</span>
                                    <span>·</span>
                                    <span style={{ color: topic.needsPractice > 0 ? 'var(--red)' : 'var(--text-muted)' }}>
                                      {topic.needsPractice} Low
                                    </span>
                                    <span>·</span>
                                    <span>{topic.assessedCount}/{allStudents.length}</span>
                                  </div>
                                </div>

                                <span
                                  style={{
                                    padding: '4px 10px',
                                    borderRadius: 999,
                                    fontSize: 12,
                                    fontWeight: 700,
                                    background: avgTone.bg,
                                    color: avgTone.color,
                                    border: `1px solid ${avgTone.border}`,
                                    minWidth: 74,
                                    textAlign: 'center',
                                  }}
                                >
                                  {topic.avgMastery !== null ? `${topic.avgMastery}%` : '—'}
                                </span>
                              </div>
                            </button>

                            {isExpanded && (
                              <div className="mastery-topic-expanded">
                                {topic.assessedStudents.length === 0 ? (
                                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '6px 4px' }}>
                                    No students have recorded evidence for this topic in the selected window.
                                  </div>
                                ) : (
                                  <div className="mastery-topic-students-grid">
                                    {topic.assessedStudents.map((entry) => {
                                      const t = getMasteryTone(entry.pl, entry.status);
                                      const acc = entry.evidence?.independent_accuracy;
                                      return (
                                        <button
                                          key={entry.student.id}
                                          type="button"
                                          className="mastery-topic-student-pill"
                                          onClick={() => openStudentDetails(entry.student)}
                                        >
                                          <div style={{ minWidth: 0, textAlign: 'left' }}>
                                            <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-primary)' }}>
                                              {entry.student.name}
                                            </div>
                                            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                                              {entry.evidence?.observation_count ?? 0} obs
                                              {acc?.denominator
                                                ? ` · ${acc.correct}/${acc.denominator} independent`
                                                : ''}
                                            </div>
                                          </div>
                                          <span
                                            style={{
                                              padding: '3px 9px',
                                              borderRadius: 999,
                                              fontSize: 11.5,
                                              fontWeight: 700,
                                              background: t.bg,
                                              color: t.color,
                                              border: `1px solid ${t.border}`,
                                              flexShrink: 0,
                                            }}
                                          >
                                            {entry.pl}%
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ORGANIZED STUDENT DETAILS MODAL */}
      {selectedStudent && studentDetailView && (
        <div
          className="modal-overlay"
          onClick={() => setSelectedStudent(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-mastery-modal-title"
        >
          <div
            className="modal mastery-detail-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="modal-header" style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <div className="analytics-student-avatar lg">
                  {getInitials(selectedStudent.name)}
                </div>
                <div style={{ minWidth: 0 }}>
                  <h2 id="student-mastery-modal-title" style={{ marginBottom: 2 }}>
                    {selectedStudent.name}
                  </h2>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {selectedStudent.username && (
                      <span className="mono">@{selectedStudent.username}</span>
                    )}
                    <span>·</span>
                    <span>{selectedStudent.school}</span>
                    {data.period && (
                      <>
                        <span>·</span>
                        <span>Window: {data.period.range}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Close student breakdown"
                onClick={() => setSelectedStudent(null)}
              >
                <X size={16} />
              </button>
            </div>

            {/* Clickable 4-Stat Student Summary Strip */}
            <div className="mastery-student-kpis">
              {[
                {
                  key: 'mastered',
                  label: 'Mastered (≥95%)',
                  count: studentDetailView.counts.mastered,
                  color: 'var(--green)',
                  bg: 'var(--green-glow)',
                },
                {
                  key: 'learning',
                  label: 'Learning (40–94%)',
                  count: studentDetailView.counts.learning,
                  color: 'var(--amber)',
                  bg: 'var(--amber-glow)',
                },
                {
                  key: 'needs_practice',
                  label: 'Needs Practice',
                  count: studentDetailView.counts.needs_practice,
                  color: 'var(--red)',
                  bg: 'var(--red-glow)',
                },
                {
                  key: 'unassessed',
                  label: 'Unassessed',
                  count: studentDetailView.counts.unassessed,
                  color: 'var(--text-muted)',
                  bg: 'var(--bg-darker)',
                },
              ].map((stat) => {
                const isActive = detailStatusFilter === stat.key;
                return (
                  <button
                    key={stat.key}
                    type="button"
                    className={`mastery-student-kpi-chip${isActive ? ' active' : ''}`}
                    onClick={() =>
                      setDetailStatusFilter(isActive ? 'assessed' : stat.key)
                    }
                  >
                    <span className="mastery-student-kpi-label">{stat.label}</span>
                    <strong style={{ color: stat.color, fontSize: 20 }}>{stat.count}</strong>
                  </button>
                );
              })}
            </div>

            {/* Organized Filter Bar Inside Modal */}
            <div className="mastery-modal-filters">
              <div className="mastery-pill-row">
                {[
                  { key: 'assessed', label: `Assessed (${studentDetailView.counts.assessed})` },
                  { key: 'all', label: `All Topics (${studentDetailView.counts.all})` },
                  { key: 'needs_practice', label: 'Needs Practice' },
                  { key: 'learning', label: 'Learning' },
                  { key: 'mastered', label: 'Mastered' },
                  { key: 'unassessed', label: 'Unassessed' },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    className={`mastery-filter-pill${detailStatusFilter === tab.key ? ' active' : ''}`}
                    onClick={() => setDetailStatusFilter(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="mastery-modal-subfilters">
                <div className="mastery-pill-row">
                  <button
                    type="button"
                    className={`mastery-filter-pill subtle${detailGradeFilter === 'ALL' ? ' active' : ''}`}
                    onClick={() => setDetailGradeFilter('ALL')}
                  >
                    All Grades
                  </button>
                  {availableGrades.map((g) => (
                    <button
                      key={g}
                      type="button"
                      className={`mastery-filter-pill subtle${String(detailGradeFilter) === String(g) ? ' active' : ''}`}
                      onClick={() => setDetailGradeFilter(String(g))}
                    >
                      Grade {g}
                    </button>
                  ))}
                </div>

                <div style={{ position: 'relative', minWidth: 200, flex: '0 1 240px' }}>
                  <Search
                    size={13}
                    style={{
                      position: 'absolute',
                      left: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)',
                    }}
                  />
                  <input
                    className="form-input"
                    value={detailSearch}
                    onChange={(e) => setDetailSearch(e.target.value)}
                    placeholder="Find a topic..."
                    style={{ paddingLeft: 30, paddingTop: 6, paddingBottom: 6, fontSize: 12.5 }}
                  />
                </div>
              </div>
            </div>

            {/* Grouped & Priority-Sorted Topic Breakdown Body */}
            <div className="mastery-modal-body">
              {studentDetailView.groups.length === 0 ? (
                <div className="empty-state" style={{ padding: '36px 16px' }}>
                  <div className="empty-state-title">
                    {detailStatusFilter === 'assessed' && studentDetailView.counts.assessed === 0
                      ? 'No assessed topics yet'
                      : 'No topics match these filters'}
                  </div>
                  <p style={{ fontSize: 13, marginBottom: 14 }}>
                    {detailStatusFilter === 'assessed' && studentDetailView.counts.assessed === 0
                      ? `${selectedStudent.name} has no confirmed BKT assessment evidence in this time window.`
                      : 'Try switching the status filter or clearing your topic search.'}
                  </p>
                  {detailStatusFilter !== 'all' && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        setDetailStatusFilter('all');
                        setDetailGradeFilter('ALL');
                        setDetailSearch('');
                      }}
                    >
                      Show All Curriculum Topics
                    </button>
                  )}
                </div>
              ) : (
                <div className="mastery-groups-stack">
                  {studentDetailView.groups.map((group) => (
                    <div key={group.key} className="mastery-group-section">
                      <div className="mastery-group-header">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span className="badge badge-amber">{group.gradeLabel}</span>
                          <span className="mastery-group-title">{group.domainLabel}</span>
                        </div>
                        <span className="mastery-group-meta">
                          {group.masteredCount} mastered · {group.items.length} shown
                        </span>
                      </div>

                      <div className="mastery-topic-cards-grid">
                        {group.items.map(({ skill, pl, status, evidence, tone }) => {
                          const metric = evidence?.independent_accuracy;
                          const pctWidth = pl !== null && pl !== undefined ? Math.max(4, Math.min(100, pl)) : 0;

                          return (
                            <div key={skill.id} className="mastery-topic-card">
                              <div className="mastery-topic-card-top">
                                <div style={{ minWidth: 0 }}>
                                  <div className="mastery-topic-card-name" title={skill.name}>
                                    {skill.name}
                                  </div>
                                  <div className="mastery-topic-card-tags">
                                    {skill.term_number ? (
                                      <span className="chip chip-muted">T{skill.term_number}</span>
                                    ) : null}
                                    {skill.deped_code ? (
                                      <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                                        {skill.deped_code}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    padding: '3px 9px',
                                    borderRadius: 999,
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    background: tone.bg,
                                    color: tone.color,
                                    border: `1px solid ${tone.border}`,
                                    flexShrink: 0,
                                  }}
                                >
                                  {status === 'mastered' ? (
                                    <CheckCircle2 size={11} />
                                  ) : pl !== null && pl !== undefined ? (
                                    <Clock size={11} />
                                  ) : null}
                                  {pl !== undefined && pl !== null ? `${pl}%` : 'Unassessed'}
                                </span>
                              </div>

                              <div className="mastery-topic-progress-track">
                                <div
                                  className="mastery-topic-progress-fill"
                                  style={{ width: `${pctWidth}%`, background: tone.bar }}
                                />
                              </div>

                              <div className="mastery-topic-metrics">
                                <div>
                                  <span>Observations</span>
                                  <strong>{evidence?.observation_count ?? 0}</strong>
                                </div>
                                <div>
                                  <span>Independent</span>
                                  <strong>
                                    {metric?.denominator
                                      ? `${metric.correct}/${metric.denominator} (${Math.round((metric.correct / metric.denominator) * 100)}%)`
                                      : '—'}
                                  </strong>
                                </div>
                                <div>
                                  <span>Last Seen</span>
                                  <strong>{formatShortDate(evidence?.last_received_at)}</strong>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {detailStatusFilter === 'assessed' && studentDetailView.counts.unassessed > 0 && (
                <div className="mastery-hidden-banner">
                  <span>
                    Showing <strong>{studentDetailView.visibleCount}</strong> assessed topics (
                    {studentDetailView.counts.unassessed} unassessed topics hidden for clarity)
                  </span>
                  <button
                    type="button"
                    className="auth-link-btn"
                    onClick={() => setDetailStatusFilter('all')}
                  >
                    Show all topics
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Metric Definitions */}
      {data.definitions && (
        <details className="methodology-details">
          <summary>
            <Info size={14} style={{ color: 'var(--accent)' }} />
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

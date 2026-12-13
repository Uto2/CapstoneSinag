import {classifyLearnerTier} from './learnerPriority';
import TeacherStruggleAlerts from './TeacherStruggleAlerts';
import TeacherTopicMonitoringPanel from './TeacherTopicMonitoringPanel';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Svg, { Circle, G } from 'react-native-svg';
import {
  accuracyText,
  ClassInsight,
  comparisonText,
  InsightRequests,
  probabilityText,
} from './insightContract';
import { useJourneyReady } from './journeyMetrics';
import {
  StudioBadge,
  StudioKpiCard,
  StudioProgressBar,
  teacherCardShadow,
  teacherColors,
} from './teacherTheme';

type Api = { get: (url: string, options?: any) => Promise<{ data: any }> };
type Props = {
  api: Api;
  classId: string;
  viewerId: string;
  openPlans: (studentId?: string) => void;
};

const dateText = (value: string | null) =>
  value ? new Date(value).toLocaleString() : 'Not recorded';

function numericPercent(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value * 100)));
}

export default function TeacherInsights({ api, classId, viewerId, openPlans }: Props) {
  const [range, setRange] = useState('ALL');
  const [showCustomDates, setShowCustomDates] = useState(false);
  const [dates, setDates] = useState({ start: '', end: '' });
  const [custom, setCustom] = useState<{ start: string; end: string } | null>(null);
  const [record, setRecord] = useState<{ scope: string; data: ClassInsight } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [studentFilter, setStudentFilter] = useState<
    'all' | 'review' | 'mid' | 'on_track' | 'engagement'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedSkillsByStudent, setExpandedSkillsByStudent] = useState<Record<string, boolean>>({});
  const [showDefinitions, setShowDefinitions] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [exporting, setExporting] = useState(false);

  const guard = useRef(new InsightRequests());
  const scope = `${viewerId}:${classId}:${range}:${custom?.start || ''}:${custom?.end || ''}`;
  guard.current.setScope(scope);
  const data = record?.scope === scope ? record.data : null;
  const params = custom || { range };

  useJourneyReady('teacher.analytics', !loading && !!data && !error);

  useEffect(() => {
    setLoading(true);
    setError('');
    setExpanded(null);
    setExporting(false);
    if (!viewerId) {
      setLoading(false);
      return;
    }
    void guard.current.load(
      async () => {
        const result = (await api.get(`/classes/${classId}/analytics/`, { params }))
          .data as ClassInsight;
        if (result.class_id !== classId || !Array.isArray(result.students) || !result.definitions) {
          throw new Error('Invalid insights response');
        }
        return result;
      },
      (result) => {
        setRecord({ scope, data: result });
        setLoading(false);
      },
      () => {
        setRecord(null);
        setLoading(false);
        setError('Insights unavailable. Check your access, connection and date range, then retry.');
      }
    );
    return () => guard.current.invalidate();
  }, [api, scope, refresh]);

  const exportData = async () => {
    const isCurrent = guard.current.capture();
    setExporting(true);
    setError('');
    try {
      const csv = (
        await api.get(`/classes/${classId}/analytics/`, {
          params: { ...params, export: 'csv' },
          responseType: 'text',
        })
      ).data;
      if (!isCurrent()) return;
      if (typeof csv !== 'string' || !csv.includes('BKT probability')) {
        throw new Error('Invalid export response');
      }
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'sinag-class-insights.csv';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        await Share.share({ message: csv, title: 'SINAG class insights' });
      }
    } catch {
      if (isCurrent()) {
        setError('The export could not be loaded. No report was produced.');
      }
    } finally {
      if (isCurrent()) setExporting(false);
    }
  };

  const filteredStudents = useMemo(() => {
    if (!data?.students) return [];
    const q = searchQuery.trim().toLowerCase();
    return [...data.students]
      .filter((s) => {
        const tierInfo = classifyLearnerTier(s);
        if (studentFilter === 'review' && tierInfo.tier !== 'needs_help') return false;
        if (studentFilter === 'mid' && tierInfo.tier !== 'mid') return false;
        if (studentFilter === 'on_track' && tierInfo.tier !== 'on_track') return false;
        if (studentFilter === 'engagement' && s.engagement.status !== 'check_engagement') return false;
        if (!q) return true;
        const fullName = `${s.first_name || ''} ${s.last_name || ''}`.toLowerCase();
        return fullName.includes(q) || s.username.toLowerCase().includes(q);
      })
      .sort((a, b) => classifyLearnerTier(b).priorityRank - classifyLearnerTier(a).priorityRank);
  }, [data?.students, searchQuery, studentFilter]);

  const pulseStats = useMemo(() => {
    const students = data?.students ?? [];
    let needsHelp = 0;
    let mid = 0;
    let onTrack = 0;
    const skillBuckets = new Map<string, { name: string; totalPct: number; count: number }>();

    for (const s of students) {
      const tier = classifyLearnerTier(s).tier;
      if (tier === 'needs_help') needsHelp += 1;
      else if (tier === 'mid') mid += 1;
      else onTrack += 1;

      for (const sk of s.skill_insights || []) {
        if (sk.observation_count > 0 || (typeof sk.p_l === 'number' && Number.isFinite(sk.p_l))) {
          const pct = numericPercent(sk.p_l);
          const existing = skillBuckets.get(sk.skill_id);
          if (existing) {
            existing.totalPct += pct;
            existing.count += 1;
          } else {
            skillBuckets.set(sk.skill_id, { name: sk.skill_name, totalPct: pct, count: 1 });
          }
        }
      }
    }

    const focusSkills = Array.from(skillBuckets.entries())
      .map(([id, entry]) => ({
        id,
        name: entry.name,
        avgPct: Math.round(entry.totalPct / Math.max(1, entry.count)),
        learners: entry.count,
      }))
      .sort((a, b) => a.avgPct - b.avgPct)
      .slice(0, 4);

    return { total: students.length, needsHelp, mid, onTrack, focusSkills };
  }, [data?.students]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <TeacherTopicMonitoringPanel api={api} classId={classId} />
      <TeacherStruggleAlerts api={api} viewerId={viewerId} classId={classId} reteachOnly />
      {/* Top Analytics Header Card */}
      <View style={styles.headerCard}>
        <View style={styles.headerTopRow}>
          <View style={{ flex: 1 }}>
            <StudioBadge label="BKT & ASSESSMENT ANALYTICS" tone="primary" icon="insights" />
            <Text style={styles.title}>Class Analytics</Text>
            <Text style={styles.copy}>
              Confirmed performance, current assignments and recorded activity. Missing evidence remains unknown.
            </Text>
          </View>
        </View>

        {/* Time Range & Quick Actions Toolbar */}
        <View style={styles.toolbarWrap}>
          <View style={styles.rangeGroup}>
            {(['ALL', '7D', '30D'] as const).map((value) => {
              const active = !custom && range === value;
              const label = value === 'ALL' ? 'All records' : value === '7D' ? '7 days' : '30 days';
              return (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  onPress={() => {
                    setCustom(null);
                    setRange(value);
                  }}
                  style={[styles.rangePill, active && styles.rangePillActive]}
                >
                  <Text style={[styles.rangePillText, active && styles.rangePillTextActive]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowCustomDates((v) => !v)}
              style={[styles.rangePill, (showCustomDates || !!custom) && styles.rangePillActive]}
            >
              <MaterialIcons
                name="date-range"
                size={14}
                color={showCustomDates || !!custom ? '#FFF' : teacherColors.inkSecondary}
              />
              <Text
                style={[
                  styles.rangePillText,
                  (showCustomDates || !!custom) && styles.rangePillTextActive,
                ]}
              >
                Custom
              </Text>
            </Pressable>
          </View>

          <View style={styles.utilityRow}>
            <Pressable
              accessibilityRole="button"
              disabled={loading}
              onPress={() => setRefresh((value) => value + 1)}
              style={[styles.utilBtn, loading && { opacity: 0.5 }]}
            >
              <MaterialIcons name="refresh" size={16} color={teacherColors.inkSecondary} />
              <Text style={styles.utilBtnText}>Refresh</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={!data || loading || exporting}
              onPress={() => {
                void exportData();
              }}
              style={[styles.utilBtn, (!data || loading || exporting) && { opacity: 0.5 }]}
            >
              <MaterialIcons name="file-download" size={16} color={teacherColors.inkSecondary} />
              <Text style={styles.utilBtnText}>{exporting ? 'Exporting…' : 'Export CSV'}</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => openPlans()}
              style={styles.remediationJumpBtn}
            >
              <MaterialIcons name="healing" size={16} color={teacherColors.primary} />
              <Text style={styles.remediationJumpText}>Approved practice & follow-up</Text>
            </Pressable>
          </View>
        </View>

        {/* Custom Date Range Drawer */}
        {showCustomDates && (
          <View style={styles.customDateRow}>
            <View style={{ flex: 1, minWidth: 140 }}>
              <Text style={styles.inputLabel}>Start Date</Text>
              <TextInput
                accessibilityLabel="Insights start date"
                placeholder="Start YYYY-MM-DD"
                placeholderTextColor={teacherColors.inkMuted}
                value={dates.start}
                onChangeText={(start) => setDates({ ...dates, start })}
                style={styles.input}
              />
            </View>
            <View style={{ flex: 1, minWidth: 140 }}>
              <Text style={styles.inputLabel}>End Date</Text>
              <TextInput
                accessibilityLabel="Insights end date"
                placeholder="End YYYY-MM-DD"
                placeholderTextColor={teacherColors.inkMuted}
                value={dates.end}
                onChangeText={(end) => setDates({ ...dates, end })}
                style={styles.input}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={!dates.start || !dates.end}
              onPress={() => {
                setRange('CUSTOM');
                setCustom({ ...dates });
              }}
              style={[styles.applyDateBtn, (!dates.start || !dates.end) && { opacity: 0.5 }]}
            >
              <Text style={styles.applyDateBtnText}>Apply dates</Text>
            </Pressable>
          </View>
        )}
      </View>

      {!!error && (
        <View style={styles.errorBox}>
          <MaterialIcons name="error-outline" size={20} color={teacherColors.danger} />
          <Text accessibilityRole="alert" style={styles.errorText}>
            {error}
          </Text>
        </View>
      )}

      {loading && (
        <View style={styles.loaderWrap}>
          <ActivityIndicator color={teacherColors.primary} size="large" />
          <Text style={styles.loaderText}>Calculating Bayesian Knowledge Tracing insights…</Text>
        </View>
      )}

      {data && !loading && (
        <>
          {/* Period Metadata Bar */}
          <View style={styles.periodBanner}>
            <MaterialIcons name="schedule" size={15} color={teacherColors.inkSecondary} />
            <Text style={styles.periodText}>
              Period: {data.period.range} · {data.period.timezone} · Updated{' '}
              {dateText(data.generated_at)}
            </Text>
          </View>

          {/* 3 Visual KPI Summary Cards */}
          <View style={styles.kpiGrid}>
            <StudioKpiCard
              label="Homework Done"
              value={
                data.class_stats.homework_completion === null
                  ? '—'
                  : `${Math.round(data.class_stats.homework_completion)}%`
              }
              subtitle={`${data.class_stats.completed_assignment_pairs}/${data.class_stats.assignment_denominator} submitted`}
              icon="assignment-turned-in"
              tone="success"
            />
            <StudioKpiCard
              label="Check-in Needed"
              value={data.class_stats.at_risk_count}
              subtitle={`${data.class_stats.engagement_unknown_count} unknown`}
              icon="notifications-active"
              tone={data.class_stats.at_risk_count > 0 ? 'warning' : 'neutral'}
            />
            <StudioKpiCard
              label="Review Suggested"
              value={data.class_stats.review_suggested_count}
              subtitle="Independent gaps"
              icon="psychology"
              tone={data.class_stats.review_suggested_count > 0 ? 'danger' : 'neutral'}
            />
          </View>

          {/* Visual Class Mastery Pulse Donut + Top Focus Skills */}
          {pulseStats.total > 0 && (() => {
            const radius = 38;
            const strokeWidth = 11;
            const circumference = 2 * Math.PI * radius;
            const segments = [
              { key: 'on_track' as const, label: 'On Track', count: pulseStats.onTrack, color: teacherColors.success },
              { key: 'mid' as const, label: 'Developing', count: pulseStats.mid, color: teacherColors.gold },
              { key: 'review' as const, label: 'Needs Help', count: pulseStats.needsHelp, color: teacherColors.danger },
            ];
            let cumulative = 0;

            return (
              <View style={styles.pulseCard}>
                <View style={styles.pulseHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pulseTitle}>Class Mastery Pulse</Text>
                    <Text style={styles.pulseSubtitle}>Tap any tier to filter learners below</Text>
                  </View>
                  <StudioBadge label={`${pulseStats.total} LEARNERS`} tone="primary" icon="pie-chart" />
                </View>

                <View style={styles.pulseBodyRow}>
                  <View style={styles.donutWrap}>
                    <Svg width={104} height={104} viewBox="0 0 104 104">
                      <Circle
                        cx={52}
                        cy={52}
                        r={radius}
                        stroke={teacherColors.surfaceMuted}
                        strokeWidth={strokeWidth}
                        fill="none"
                      />
                      <G rotation={-90} origin="52, 52">
                        {segments.map((seg) => {
                          if (seg.count <= 0) return null;
                          const ratio = seg.count / pulseStats.total;
                          const segLength = ratio * circumference;
                          const offset = circumference - cumulative;
                          cumulative += segLength;
                          return (
                            <Circle
                              key={seg.key}
                              cx={52}
                              cy={52}
                              r={radius}
                              stroke={seg.color}
                              strokeWidth={strokeWidth}
                              strokeDasharray={`${Math.max(2, segLength - 2)} ${circumference}`}
                              strokeDashoffset={offset}
                              strokeLinecap="butt"
                              fill="none"
                            />
                          );
                        })}
                      </G>
                    </Svg>
                    <View style={styles.donutCenter}>
                      <Text style={styles.donutCenterValue}>{pulseStats.total}</Text>
                      <Text style={styles.donutCenterLabel}>Total</Text>
                    </View>
                  </View>

                  <View style={styles.pulseLegendCol}>
                    {segments.map((seg) => {
                      const pct = Math.round((seg.count / pulseStats.total) * 100);
                      const selected = studentFilter === seg.key;
                      return (
                        <Pressable
                          key={seg.key}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          onPress={() => setStudentFilter(selected ? 'all' : seg.key)}
                          style={[styles.legendRow, selected && styles.legendRowSelected]}
                        >
                          <View style={[styles.legendDot, { backgroundColor: seg.color }]} />
                          <Text style={styles.legendLabel} numberOfLines={1}>{seg.label}</Text>
                          <Text style={styles.legendCount}>{seg.count}</Text>
                          <Text style={styles.legendPct}>{pct}%</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {pulseStats.focusSkills.length > 0 && (
                  <View style={styles.focusSkillsWrap}>
                    <Text style={styles.focusSkillsHeading}>LOWEST AVERAGE BKT SKILLS</Text>
                    {pulseStats.focusSkills.map((sk) => (
                      <View key={sk.id} style={styles.focusSkillRow}>
                        <View style={styles.focusSkillTop}>
                          <Text style={styles.focusSkillName} numberOfLines={1}>{sk.name}</Text>
                          <Text style={styles.focusSkillPct}>{sk.avgPct}%</Text>
                        </View>
                        <StudioProgressBar
                          value={sk.avgPct}
                          tone={sk.avgPct >= 80 ? 'success' : sk.avgPct >= 55 ? 'warning' : 'danger'}
                          height={6}
                        />
                      </View>
                    ))}
                  </View>
                )}
              </View>
            );
          })()}

          {/* Student Filter & Search Bar */}
          {data.students.length > 0 && (
            <View style={styles.studentFilterWrap}>
              <View style={styles.filterPillsRow}>
                {[
                  { id: 'all', label: `All Learners (${data.students.length})` },
                  {
                    id: 'review',
                    label: `Needs Help · Priority (${data.students.filter((s) => classifyLearnerTier(s).tier === 'needs_help').length})`,
                  },
                  {
                    id: 'mid',
                    label: `Mid · Developing (${data.students.filter((s) => classifyLearnerTier(s).tier === 'mid').length})`,
                  },
                  {
                    id: 'on_track',
                    label: `On Track (${data.students.filter((s) => classifyLearnerTier(s).tier === 'on_track').length})`,
                  },
                  {
                    id: 'engagement',
                    label: `Check Engagement (${data.students.filter((s) => s.engagement.status === 'check_engagement').length})`,
                  },
                ].map((f) => {
                  const active = studentFilter === f.id;
                  return (
                    <Pressable
                      key={f.id}
                      onPress={() => setStudentFilter(f.id as any)}
                      style={[styles.studentFilterPill, active && styles.studentFilterPillActive]}
                    >
                      <Text
                        style={[
                          styles.studentFilterPillText,
                          active && styles.studentFilterPillTextActive,
                        ]}
                      >
                        {f.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.searchBox}>
                <MaterialIcons name="search" size={18} color={teacherColors.inkMuted} />
                <TextInput
                  placeholder="Filter learners by name or @username…"
                  placeholderTextColor={teacherColors.inkMuted}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  style={styles.searchInput}
                />
                {searchQuery.length > 0 && (
                  <Pressable onPress={() => setSearchQuery('')}>
                    <MaterialIcons name="close" size={17} color={teacherColors.inkMuted} />
                  </Pressable>
                )}
              </View>
            </View>
          )}

          {data.students.length > 0 && filteredStudents.length === 0 && (
            <View style={styles.emptyCard}>
              <MaterialIcons name="search-off" size={28} color={teacherColors.inkMuted} />
              <Text style={styles.emptyTitle}>No learners match this filter or search</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setStudentFilter('all');
                  setSearchQuery('');
                }}
                style={[styles.rangePill, styles.rangePillActive, { marginTop: 8 }]}
              >
                <Text style={[styles.rangePillText, styles.rangePillTextActive]}>Reset filters</Text>
              </Pressable>
            </View>
          )}

          {!data.students.length && (
            <View style={styles.emptyCard}>
              <MaterialIcons name="groups" size={32} color={teacherColors.inkMuted} />
              <Text style={styles.emptyTitle}>No enrolled students in this class</Text>
              <Text style={styles.copy}>
                Share the class invite code so students can join and complete assessments.
              </Text>
            </View>
          )}

          {/* Student Analytics Cards */}
          {filteredStudents.map((student) => {
            const isExpanded = expanded === student.id;
            const fullName =
              `${student.first_name} ${student.last_name}`.trim() || student.username;
            const initials = fullName
              .split(' ')
              .map((p) => p.charAt(0))
              .join('')
              .slice(0, 2)
              .toUpperCase();

            const engTone =
              student.engagement.status === 'check_engagement'
                ? 'warning'
                : student.engagement.status === 'unknown'
                  ? 'neutral'
                  : 'success';
            const engLabel =
              student.engagement.status === 'check_engagement'
                ? 'Check engagement'
                : student.engagement.status === 'unknown'
                  ? 'Engagement unknown'
                  : 'Active recently';

            const learnerTier = classifyLearnerTier(student);
            const mathTone = learnerTier.tone;
            const mathLabel = learnerTier.label;
            const tierAccentColor =
              learnerTier.tier === 'needs_help'
                ? teacherColors.danger
                : learnerTier.tier === 'mid'
                  ? teacherColors.gold
                  : teacherColors.success;

            return (
              <View key={student.id} style={[styles.studentCard, { borderLeftWidth: 4, borderLeftColor: tierAccentColor }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`View insights for ${student.username}`}
                  onPress={() => setExpanded(isExpanded ? null : student.id)}
                >
                  {/* Student Header */}
                  <View style={styles.studentHeaderRow}>
                    <View style={styles.studentAvatar}>
                      <Text style={styles.studentAvatarText}>{initials}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.studentName}>{fullName}</Text>
                      <Text style={styles.studentHandle}>@{student.username}</Text>
                    </View>
                    <View style={styles.badgeStack}>
                      <StudioBadge
                        label={mathLabel}
                        tone={mathTone}
                        icon={
                          student.difficulty === 'review_suggested'
                            ? 'priority-high'
                            : 'check-circle-outline'
                        }
                      />
                      <StudioBadge label={engLabel} tone={engTone} />
                    </View>
                  </View>

                  {/* 3-Column Student Metric Strip */}
                  <View style={styles.metricStrip}>
                    <View style={styles.metricCell}>
                      <Text style={styles.metricCellLabel}>1st-Try Accuracy</Text>
                      <Text style={styles.metricCellValue}>
                        {accuracyText(student.first_accuracy)}
                      </Text>
                    </View>
                    <View style={styles.metricDivider} />
                    <View style={styles.metricCell}>
                      <Text style={styles.metricCellLabel}>Independent</Text>
                      <Text style={styles.metricCellValue}>
                        {accuracyText(student.independent_accuracy)}
                      </Text>
                    </View>
                    <View style={styles.metricDivider} />
                    <View style={styles.metricCell}>
                      <Text style={styles.metricCellLabel}>Assignments</Text>
                      <Text style={styles.metricCellValue}>
                        {student.homeworks_completed}/{student.total_assigned}
                      </Text>
                    </View>
                  </View>

                  {/* Summary Footnote + Expand Link */}
                  <View style={styles.studentFooterRow}>
                    <Text style={styles.studentMetaText} numberOfLines={2}>
                      {student.observation_count} confirmed observations ·{' '}
                      {student.finalized_attempts} finalized runs · {student.engagement.reason}
                    </Text>
                    <View style={styles.expandChip}>
                      <Text style={styles.expandChipText}>
                        {isExpanded
                          ? 'Hide details'
                          : 'View skills, assignments and remediation'}
                      </Text>
                      <MaterialIcons
                        name={isExpanded ? 'expand-less' : 'expand-more'}
                        size={18}
                        color={teacherColors.primary}
                      />
                    </View>
                  </View>
                </Pressable>

                {/* Expanded Student Drawer */}
                {isExpanded && (
                  <View style={styles.expandedDrawer}>
                    {/* Activity Timestamps */}
                    <View style={styles.timestampGrid}>
                      <View style={styles.timestampItem}>
                        <Text style={styles.timestampLabel}>Last class activity</Text>
                        <Text style={styles.timestampValue}>
                          {dateText(student.last_activity_at)}
                        </Text>
                      </View>
                      <View style={styles.timestampItem}>
                        <Text style={styles.timestampLabel}>Last server receipt</Text>
                        <Text style={styles.timestampValue}>
                          {dateText(student.last_received_at)}
                        </Text>
                      </View>
                      <View style={styles.timestampItem}>
                        <Text style={styles.timestampLabel}>Last password login</Text>
                        <Text style={styles.timestampValue}>{dateText(student.last_login_at)}</Text>
                      </View>
                    </View>

                    {/* BKT Skill Mastery Section */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <Text style={styles.sectionHeading}>Skill evidence (BKT Mastery)</Text>
                      {student.skill_insights.length > 0 && (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() =>
                            setExpandedSkillsByStudent((prev) => ({
                              ...prev,
                              [student.id]: !prev[student.id],
                            }))
                          }
                          style={styles.expandChip}
                        >
                          <Text style={styles.expandChipText}>
                            {expandedSkillsByStudent[student.id]
                              ? 'Hide per-skill details'
                              : `Expand per-skill details (${student.skill_insights.length})`}
                          </Text>
                          <MaterialIcons
                            name={expandedSkillsByStudent[student.id] ? 'expand-less' : 'expand-more'}
                            size={16}
                            color={teacherColors.primary}
                          />
                        </Pressable>
                      )}
                    </View>
                    {(() => {
                      const masteredCount = student.skill_insights.filter(
                        (s) => s.mastery_status === 'mastered' || numericPercent(s.p_l) >= 95,
                      ).length;
                      const inProgressCount = student.skill_insights.filter(
                        (s) =>
                          s.mastery_status !== 'mastered' &&
                          numericPercent(s.p_l) < 95 &&
                          (s.observation_count > 0 || numericPercent(s.p_l) > 0),
                      ).length;
                      const unassessedCount = Math.max(
                        0,
                        student.skill_insights.length - masteredCount - inProgressCount,
                      );
                      const showAllSkills = Boolean(expandedSkillsByStudent[student.id]);
                      const visibleSkills = showAllSkills
                        ? student.skill_insights
                        : student.skill_insights
                            .filter((s) => s.observation_count > 0 || s.mastery_status !== 'unassessed')
                            .slice(0, 3);
                      return (
                        <View style={{ gap: 8 }}>
                          <View
                            style={{
                              flexDirection: 'row',
                              flexWrap: 'wrap',
                              gap: 8,
                              padding: 10,
                              borderRadius: 10,
                              backgroundColor: teacherColors.surfaceSubtle,
                              borderWidth: 1,
                              borderColor: teacherColors.border,
                            }}
                          >
                            <StudioBadge label={`${masteredCount} Mastered`} tone="success" />
                            <StudioBadge label={`${inProgressCount} In progress`} tone="warning" />
                            <StudioBadge label={`${unassessedCount} Unassessed`} tone="neutral" />
                          </View>
                          {visibleSkills.map((skill) => {
                            const pct = numericPercent(skill.p_l);
                            const isMastered = skill.mastery_status === 'mastered' || pct >= 95;
                            const barTone = isMastered
                              ? 'success'
                              : pct >= 60
                                ? 'warning'
                                : 'primary';
                            return (
                              <View key={skill.skill_id} style={styles.skillCard}>
                                <View style={styles.skillHeaderRow}>
                                  <Text style={styles.skillName}>{skill.skill_name}</Text>
                                  <StudioBadge
                                    label={`${probabilityText(skill.p_l)} · ${skill.mastery_status.replaceAll('_', ' ')}`}
                                    tone={isMastered ? 'success' : pct > 0 ? 'warning' : 'neutral'}
                                  />
                                </View>
                                <StudioProgressBar value={pct} tone={barTone} height={7} />
                                <Text style={styles.skillSubText}>
                                  {skill.observation_count} observations · Independent:{' '}
                                  {accuracyText(skill.independent_accuracy)} · First responses:{' '}
                                  {accuracyText(skill.first_accuracy)}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      );
                    })()}

                    {/* Current Assignments Section */}
                    <Text style={styles.sectionHeading}>Current assignments</Text>
                    {!student.assignments.length && (
                      <Text style={styles.copy}>No current assignments.</Text>
                    )}
                    {student.assignments.map((assignment) => (
                      <View key={assignment.id} style={styles.assignmentRow}>
                        <MaterialIcons
                          name={assignment.completed ? 'check-circle' : 'schedule'}
                          size={18}
                          color={
                            assignment.completed ? teacherColors.success : teacherColors.warning
                          }
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.assignmentTitle}>
                            {assignment.name}
                            {assignment.targeted ? ' (Targeted)' : ''}
                          </Text>
                          <Text style={styles.assignmentSub}>
                            {assignment.mode} ·{' '}
                            {assignment.completed ? 'Completed' : 'Not completed'} · Due{' '}
                            {dateText(assignment.due_date)}
                          </Text>
                        </View>
                      </View>
                    ))}

                    {/* Remediation Outcomes Section */}
                    <Text style={styles.sectionHeading}>Remediation outcomes</Text>
                    {!student.remediations.length && (
                      <Text style={styles.copy}>No recorded remediation plan.</Text>
                    )}
                    {student.remediations.map((plan) => (
                      <View key={plan.id} style={styles.remediationRow}>
                        <MaterialIcons name="healing" size={17} color={teacherColors.primary} />
                        <Text style={styles.remediationRowText}>
                          {plan.skill_name} · {plan.state.replaceAll('_', ' ')} ·{' '}
                          {comparisonText(plan)}
                        </Text>
                      </View>
                    ))}

                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openPlans(student.id)}
                      style={styles.assignPracticeBtn}
                    >
                      <MaterialIcons name="auto-fix-high" size={17} color="#FFF" />
                      <Text style={styles.assignPracticeBtnText}>
                        Review or assign approved practice
                      </Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })}

          {/* Collapsible Metric Definitions Card */}
          <View style={styles.definitionsCard}>
            <Pressable
              onPress={() => setShowDefinitions((v) => !v)}
              style={styles.definitionsHeader}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <MaterialIcons name="info-outline" size={18} color={teacherColors.primary} />
                <Text style={styles.definitionsTitle}>Metric definitions & methodology</Text>
              </View>
              <MaterialIcons
                name={showDefinitions ? 'expand-less' : 'expand-more'}
                size={20}
                color={teacherColors.inkSecondary}
              />
            </Pressable>
            {showDefinitions && (
              <View style={styles.definitionsList}>
                {Object.entries(data.definitions).map(([name, detail]) => (
                  <View key={name} style={styles.definitionItem}>
                    <Text style={styles.definitionKey}>
                      {name.replaceAll('_', ' ').toUpperCase()}
                    </Text>
                    <Text style={styles.copy}>{detail}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 18,
    paddingBottom: 48,
    gap: 14,
  },
  headerCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 14,
    ...teacherCardShadow,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  title: {
    color: teacherColors.ink,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 8,
  },
  copy: {
    color: teacherColors.inkSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  toolbarWrap: {
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: teacherColors.surfaceSubtle,
  },
  rangeGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  rangePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  rangePillActive: {
    backgroundColor: teacherColors.primary,
    borderColor: teacherColors.primary,
  },
  rangePillText: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  rangePillTextActive: {
    color: '#FFF',
  },
  utilityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  utilBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  utilBtnText: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  remediationJumpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
  },
  remediationJumpText: {
    color: teacherColors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  customDateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: teacherColors.surfaceSubtle,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: teacherColors.inkSecondary,
    marginBottom: 4,
  },
  input: {
    height: 42,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    color: teacherColors.ink,
    fontSize: 13,
  },
  applyDateBtn: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: teacherColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyDateBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: teacherColors.dangerSoft,
    borderWidth: 1,
    borderColor: teacherColors.dangerBorder,
  },
  errorText: {
    color: teacherColors.danger,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  loaderWrap: {
    padding: 36,
    alignItems: 'center',
    gap: 10,
  },
  loaderText: {
    color: teacherColors.inkSecondary,
    fontSize: 13,
  },
  periodBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  periodText: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  pulseCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 14,
    ...teacherCardShadow,
  },
  pulseHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pulseTitle: {
    color: teacherColors.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  pulseSubtitle: {
    color: teacherColors.inkMuted,
    fontSize: 11.5,
    marginTop: 2,
  },
  pulseBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  donutWrap: {
    width: 104,
    height: 104,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  donutCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenterValue: {
    color: teacherColors.ink,
    fontSize: 20,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  donutCenterLabel: {
    color: teacherColors.inkMuted,
    fontSize: 10.5,
    fontWeight: '700',
  },
  pulseLegendCol: {
    flex: 1,
    gap: 7,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.borderSubtle,
  },
  legendRowSelected: {
    backgroundColor: teacherColors.primarySoft,
    borderColor: teacherColors.primary,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  legendLabel: {
    flex: 1,
    color: teacherColors.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  legendCount: {
    color: teacherColors.ink,
    fontSize: 12.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  legendPct: {
    color: teacherColors.inkMuted,
    fontSize: 11.5,
    fontWeight: '700',
    minWidth: 32,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  focusSkillsWrap: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: teacherColors.borderSubtle,
    gap: 9,
  },
  focusSkillsHeading: {
    color: teacherColors.inkMuted,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  focusSkillRow: {
    gap: 5,
  },
  focusSkillTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  focusSkillName: {
    flex: 1,
    color: teacherColors.ink,
    fontSize: 12.5,
    fontWeight: '700',
  },
  focusSkillPct: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  studentFilterWrap: {
    gap: 10,
  },
  filterPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  studentFilterPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  studentFilterPillActive: {
    backgroundColor: teacherColors.primary,
    borderColor: teacherColors.primary,
  },
  studentFilterPillText: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  studentFilterPillTextActive: {
    color: '#FFF',
  },
  searchBox: {
    height: 42,
    borderRadius: 12,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: teacherColors.ink,
  },
  emptyCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  studentCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  studentHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  studentAvatar: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studentAvatarText: {
    color: teacherColors.primary,
    fontSize: 14,
    fontWeight: '800',
  },
  studentName: {
    color: teacherColors.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  studentHandle: {
    color: teacherColors.inkMuted,
    fontSize: 12,
    marginTop: 1,
  },
  badgeStack: {
    alignItems: 'flex-end',
    gap: 5,
  },
  metricStrip: {
    marginTop: 14,
    padding: 12,
    borderRadius: 14,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricCell: {
    flex: 1,
    alignItems: 'center',
  },
  metricCellLabel: {
    color: teacherColors.inkMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  metricCellValue: {
    color: teacherColors.ink,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 3,
  },
  metricDivider: {
    width: 1,
    height: 28,
    backgroundColor: teacherColors.border,
  },
  studentFooterRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  studentMetaText: {
    color: teacherColors.inkMuted,
    fontSize: 12,
    flex: 1,
    minWidth: 180,
  },
  expandChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  expandChipText: {
    color: teacherColors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  expandedDrawer: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: teacherColors.border,
    gap: 10,
  },
  timestampGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  timestampItem: {
    flex: 1,
    minWidth: 140,
    padding: 10,
    borderRadius: 10,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  timestampLabel: {
    color: teacherColors.inkMuted,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  timestampValue: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 3,
  },
  sectionHeading: {
    color: teacherColors.ink,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 6,
  },
  skillCard: {
    padding: 12,
    borderRadius: 13,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 8,
  },
  skillHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  skillName: {
    color: teacherColors.ink,
    fontSize: 13,
    fontWeight: '800',
    flex: 1,
  },
  skillSubText: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
  },
  assignmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 11,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  assignmentTitle: {
    color: teacherColors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  assignmentSub: {
    color: teacherColors.inkMuted,
    fontSize: 11,
    marginTop: 2,
  },
  remediationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 11,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
  },
  remediationRowText: {
    color: teacherColors.ink,
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  assignPracticeBtn: {
    marginTop: 6,
    height: 44,
    borderRadius: 12,
    backgroundColor: teacherColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  assignPracticeBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
  },
  definitionsCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  definitionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  definitionsTitle: {
    color: teacherColors.ink,
    fontSize: 14,
    fontWeight: '800',
  },
  definitionsList: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: teacherColors.surfaceSubtle,
    gap: 10,
  },
  definitionItem: {
    gap: 2,
  },
  definitionKey: {
    color: teacherColors.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});

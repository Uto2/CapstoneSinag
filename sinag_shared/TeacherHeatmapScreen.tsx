import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MobileChoiceSheet, type ChoiceOption } from './MobileChoiceSheet';
import { MobileScreen, SheetBackdrop } from './mobileUI';
import { TeacherBottomNav } from './ui/TeacherBottomNav';
import { teacherColors as c } from './teacherTheme';
import { TeacherHost } from './teacherNavigation';

type Cell = {
  student_id: string;
  skill_id: string;
  p_l: number | null;
  is_mastered: boolean;
  difficulty: string;
  independent_count: number;
  independent_correct?: number;
  needs_help?: boolean;
  struggle_trigger?: string | null;
  struggle_status?: string | null;
};
type StudentSummary = { id: string; first_name: string; last_name: string; username: string };
type SkillSummary = { id: string; name: string; display_name?: string; term_number?: number; week_label?: string };
type Analytics = { mastery_threshold: number; students: StudentSummary[]; skills: SkillSummary[]; heatmap: Cell[] };
type ClassRow = { id: string; name: string; grade_level?: number; student_count?: number };
type CellDetail = {
  student_id: string;
  skill_id: string;
  mastery_threshold: number;
  remediation_state: string;
  micro_skills: { id: string; code: string; name: string; p_l: number | null; observations: number; is_mastered: boolean }[];
};
type SelectedCell = {
  student: StudentSummary;
  skill: SkillSummary;
  cell?: Cell;
  status: keyof typeof tones;
  pct: number | null;
};

const tones = {
  'Needs help': '#EFA8B8',
  'Needs review': '#F7D1D9',
  Learning: '#FCDF98',
  Mastered: '#B7E5D1',
  'Not assessed': '#EEEAE5',
};
const toneText: Record<keyof typeof tones, string> = {
  'Needs help': '#7F1D1D',
  'Needs review': '#881337',
  Learning: '#78350F',
  Mastered: '#14532D',
  'Not assessed': '#64748B',
};
const toneKeys = Object.keys(tones) as (keyof typeof tones)[];
const toneValues = Object.values(tones);

function status(cell?: Cell): keyof typeof tones {
  if (!cell || cell.p_l === null) return 'Not assessed';
  if (cell.is_mastered) return 'Mastered';
  if (cell.needs_help) return 'Needs help';
  return cell.difficulty === 'review_suggested' ? 'Needs review' : 'Learning';
}

function progressOf(cell: Cell | undefined, threshold: number): number | null {
  if (!cell || cell.p_l == null) return null;
  if (cell.is_mastered) return 100;
  return Math.min(99, Math.max(0, Math.floor((cell.p_l / threshold) * 100)));
}

function nameOf(student: StudentSummary): string {
  return [student.first_name, student.last_name].filter(Boolean).join(' ') || student.username;
}

function shortStudentName(student: StudentSummary): string {
  const first = (student.first_name || '').trim();
  const last = (student.last_name || '').trim();
  if (last && first) return `${last}, ${first[0]}.`;
  return first || last || student.username;
}

function skillLabel(skill: SkillSummary): string {
  return skill.display_name || skill.name;
}

function skillMeta(skill: SkillSummary): string {
  return [skill.term_number ? `Term ${skill.term_number}` : null, skill.week_label || null].filter(Boolean).join(' · ');
}

function shortColTag(skill: SkillSummary): string {
  const t = skill.term_number ? `T${skill.term_number}` : '';
  const w = (skill.week_label || '').replace(/^Week\s*/i, 'W');
  return [t, w].filter(Boolean).join(' · ') || 'Topic';
}

function avgTone(avg: number | null, hasNeedsHelp: boolean): keyof typeof tones {
  if (avg === null) return 'Not assessed';
  if (avg >= 95 && !hasNeedsHelp) return 'Mastered';
  if (hasNeedsHelp && avg < 70) return 'Needs help';
  if (avg < 70) return 'Needs review';
  return 'Learning';
}

function remediationLabel(state?: string): string {
  if (state === 'awaiting_teacher') return 'Remedial draft awaiting teacher approval';
  if (state === 'practice_ready') return 'Remedial practice assigned to student';
  if (state === 'followup_ready') return 'Remedial follow-up quiz ready';
  if (state === 'followup_complete') return 'Remedial completed';
  return '';
}

function sortClassesList(list: ClassRow[]): ClassRow[] {
  return [...list].sort(
    (a, b) =>
      Number(a.grade_level ?? 99) - Number(b.grade_level ?? 99) ||
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }),
  );
}

export default function TeacherHeatmapScreen({
  api,
  host,
  readGet,
  readsCache,
}: {
  api: { get: (url: string, config?: any) => Promise<{ data: any }> };
  host: TeacherHost;
  readGet?: <T = any>(url: string, options?: any) => Promise<{ data: T }>;
  readsCache?: { peek: <T = any>(url: string, options?: any) => { data: T } | undefined };
}) {
  const initialClasses = useMemo(() => {
    const cached = readsCache?.peek<any>('/classes/')?.data;
    const list = cached?.results ?? cached;
    return Array.isArray(list) ? sortClassesList(list as ClassRow[]) : [];
  }, [readsCache]);
  const [classes, setClasses] = useState<ClassRow[]>(initialClasses);
  const [classId, setClassId] = useState<string>(() => initialClasses[0]?.id || '');
  const [showClassPicker, setShowClassPicker] = useState(false);
  const [data, setData] = useState<Analytics | null>(() => {
    const firstId = initialClasses[0]?.id;
    return firstId
      ? (readsCache?.peek<Analytics>(`/classes/${firstId}/analytics/`, { params: { view: 'heatmap' } })?.data ?? null)
      : null;
  });
  const [pendingReviews, setPendingReviews] = useState<number>(() => {
    const cachedSummary = readsCache?.peek<any>('/teacher/review-queue/summary/', { params: { counts_only: 1 } })?.data;
    return Number(cachedSummary?.total_pending ?? 0);
  });
  const [loading, setLoading] = useState<boolean>(() => {
    const firstId = initialClasses[0]?.id;
    if (!firstId) return initialClasses.length === 0;
    return !readsCache?.peek<Analytics>(`/classes/${firstId}/analytics/`, { params: { view: 'heatmap' } });
  });
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  const [mode, setMode] = useState<'matrix' | 'topic' | 'student'>('matrix');
  const [termFilter, setTermFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  // Cell drill-down modal state
  const [selectedCell, setSelectedCell] = useState<SelectedCell | null>(null);
  const [cellDetail, setCellDetail] = useState<CellDetail | null>(null);
  const [cellLoading, setCellLoading] = useState(false);

  const router = useRouter();

  useEffect(() => {
    let active = true;
    const force = reload > 0;
    const fetchClasses = readGet
      ? readGet<any>('/classes/', { staleTime: 60000, force })
      : api.get('/classes/');
    if (!classes.length) setLoading(true);
    fetchClasses
      .then(({ data: response }) => {
        if (!active) return;
        const list = sortClassesList((response.results ?? response) as ClassRow[]);
        setClasses(list);
        setClassId((previous) => (list.some((item) => item.id === previous) ? previous : list[0]?.id || ''));
        if (!list.length) setLoading(false);
      })
      .catch(() => {
        if (active && !classes.length) {
          setError('Could not load classes. Try again.');
          setLoading(false);
        }
      });

    const fetchSummary = readGet
      ? readGet<any>('/teacher/review-queue/summary/', { params: { counts_only: 1 }, staleTime: 30000, force })
      : api.get('/teacher/review-queue/summary/', { params: { counts_only: 1 } });
    fetchSummary
      .then(({ data: res }) => {
        if (active) setPendingReviews(Number(res?.total_pending ?? 0));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [api, readGet, reload]);

  useEffect(() => {
    if (!classId) return;
    let active = true;
    const force = reload > 0;
    const cached = readsCache?.peek<Analytics>(`/classes/${classId}/analytics/`, { params: { view: 'heatmap' } })?.data ?? null;
    if (cached) {
      setData(cached);
      setLoading(false);
    } else {
      setData(null);
      setLoading(true);
    }
    setError('');
    const fetchHeatmap = readGet
      ? readGet<Analytics>(`/classes/${classId}/analytics/`, { params: { view: 'heatmap' }, staleTime: 45000, force })
      : api.get(`/classes/${classId}/analytics/`, { params: { view: 'heatmap' } });
    fetchHeatmap
      .then(({ data: response }) => {
        if (!active) return;
        setData(response);
        if (readGet && classes.length > 1) {
          const siblings = classes.filter((item) => item.id !== classId).slice(0, 2);
          for (const sibling of siblings) {
            void readGet(`/classes/${sibling.id}/analytics/`, { params: { view: 'heatmap' }, staleTime: 45000 }).catch(() => null);
          }
        }
      })
      .catch(() => {
        if (active && !cached) setError('Could not load the heatmap. Try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, readGet, readsCache, classId, reload]);

  // Lazy-load micro-skills only when a cell is tapped
  useEffect(() => {
    if (!selectedCell || !classId) {
      setCellDetail(null);
      setCellLoading(false);
      return;
    }
    let active = true;
    setCellDetail(null);
    setCellLoading(true);
    api
      .get(`/classes/${classId}/analytics/cell/`, {
        params: { student_id: selectedCell.student.id, skill_id: selectedCell.skill.id },
      })
      .then(({ data: detail }) => {
        if (active) setCellDetail(detail);
      })
      .catch(() => {
        if (active) setCellDetail(null);
      })
      .finally(() => {
        if (active) setCellLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, classId, selectedCell]);

  const threshold = data?.mastery_threshold || 0.95;

  const filteredSkills = useMemo(() => {
    if (!data) return [];
    if (termFilter === 'all') return data.skills;
    return data.skills.filter((sk) => sk.term_number === termFilter);
  }, [data, termFilter]);

  const cellMap = useMemo(() => {
    if (!data) return new Map<string, Cell>();
    return new Map(data.heatmap.map((cell) => [`${cell.student_id}:${cell.skill_id}`, cell]));
  }, [data]);

  const matrixModel = useMemo(() => {
    if (!data) return { students: [] as { student: StudentSummary; hasHelp: boolean }[], topicAverages: [] as { skill: SkillSummary; avg: number | null; tone: keyof typeof tones }[] };
    const students = data.students
      .map((student) => {
        let helpCount = 0;
        let reviewCount = 0;
        for (const sk of filteredSkills) {
          const st = status(cellMap.get(`${student.id}:${sk.id}`));
          if (st === 'Needs help') helpCount += 1;
          else if (st === 'Needs review') reviewCount += 1;
        }
        return { student, hasHelp: helpCount > 0, helpCount, reviewCount };
      })
      .sort((a, b) => b.helpCount - a.helpCount || b.reviewCount - a.reviewCount || nameOf(a.student).localeCompare(nameOf(b.student)));

    const topicAverages = filteredSkills.map((skill) => {
      let sum = 0;
      let count = 0;
      let hasNeedsHelp = false;
      for (const s of data.students) {
        const cell = cellMap.get(`${s.id}:${skill.id}`);
        const pct = progressOf(cell, threshold);
        if (pct !== null) {
          sum += pct;
          count += 1;
        }
        if (status(cell) === 'Needs help') hasNeedsHelp = true;
      }
      const avg = count ? Math.round(sum / count) : null;
      return { skill, avg, tone: avgTone(avg, hasNeedsHelp) };
    });

    return { students, topicAverages };
  }, [data, filteredSkills, cellMap, threshold]);

  const preparedGroups = useMemo(() => {
    if (!data || mode === 'matrix') return [];
    const rankOf = (st: keyof typeof tones) => (st === 'Needs help' ? 0 : st === 'Needs review' ? 1 : st === 'Learning' ? 2 : st === 'Mastered' ? 3 : 4);

    const raw =
      mode === 'topic'
        ? filteredSkills.map((skill) => ({
            id: skill.id,
            name: skillLabel(skill),
            meta: skillMeta(skill),
            rows: data.students.map((student) => ({
              id: student.id,
              name: nameOf(student),
              meta: '',
              student,
              skill,
              cell: cellMap.get(`${student.id}:${skill.id}`),
            })),
          }))
        : data.students.map((student) => ({
            id: student.id,
            name: nameOf(student),
            meta: '',
            rows: filteredSkills.map((skill) => ({
              id: skill.id,
              name: skillLabel(skill),
              meta: skillMeta(skill),
              student,
              skill,
              cell: cellMap.get(`${student.id}:${skill.id}`),
            })),
          }));

    return raw.map((group) => {
      const counts = [0, 0, 0, 0, 0];
      let sum = 0;
      let assessedCount = 0;
      const enriched = group.rows.map((row) => {
        const st = status(row.cell);
        const pct = progressOf(row.cell, threshold);
        counts[toneKeys.indexOf(st)] += 1;
        if (pct !== null) {
          sum += pct;
          assessedCount += 1;
        }
        return { ...row, st, pct };
      });
      if (mode === 'topic') {
        enriched.sort((a, b) => rankOf(a.st) - rankOf(b.st) || (a.pct ?? 101) - (b.pct ?? 101));
      }
      return {
        ...group,
        counts,
        average: assessedCount ? Math.round(sum / assessedCount) : null,
        rows: enriched,
      };
    });
  }, [data, mode, filteredSkills, cellMap, threshold]);

  const selectedClass = useMemo(
    () => classes.find((item) => item.id === classId) || classes[0] || null,
    [classes, classId],
  );

  const classChoiceOptions = useMemo<ChoiceOption[]>(
    () =>
      classes.map((item) => ({
        id: item.id,
        name: item.name,
        group: item.grade_level != null ? `Grade ${item.grade_level}` : 'Classes',
        badge: item.grade_level != null ? `G${item.grade_level}` : undefined,
        subtitle:
          item.student_count != null
            ? `${item.student_count} ${item.student_count === 1 ? 'learner' : 'learners'}`
            : undefined,
      })),
    [classes],
  );

  const openCellDetail = (student: StudentSummary, skill: SkillSummary, cell?: Cell) => {
    const st = status(cell);
    setSelectedCell({ student, skill, cell, status: st, pct: progressOf(cell, threshold) });
  };

  const openRemediation = (studentId?: string) => {
    setSelectedCell(null);
    router.push({
      pathname: host === 'combined' ? '/teacher/remediation' : '/remediation',
      params: { classId, ...(studentId ? { studentId } : {}) },
    } as any);
  };

  return (
    <MobileScreen edges={['top', 'left', 'right']} style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>Heatmap</Text>
        <Pressable accessibilityRole="button" onPress={() => setReload((value) => value + 1)}>
          <Text style={styles.link}>Refresh</Text>
        </Pressable>
      </View>

      {/* Compact Class Selector Bar */}
      {selectedClass ? (
        <View style={styles.classSelectorWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Active class: ${selectedClass.grade_level != null ? `Grade ${selectedClass.grade_level}, ` : ''}${selectedClass.name}. ${classes.length > 1 ? 'Tap to change class' : ''}`}
            disabled={classes.length <= 1}
            onPress={() => setShowClassPicker(true)}
            style={styles.classSelectorBar}
          >
            <View style={styles.classSelectorLeft}>
              {selectedClass.grade_level != null && (
                <View style={styles.gradeBadge}>
                  <Text style={styles.gradeBadgeText}>G{selectedClass.grade_level}</Text>
                </View>
              )}
              <Text numberOfLines={1} style={styles.classSelectorName}>
                {selectedClass.name}
                {selectedClass.student_count != null ? ` (${selectedClass.student_count})` : ''}
              </Text>
            </View>
            {classes.length > 1 && (
              <View style={styles.classSelectorAction}>
                <Text style={styles.classSelectorActionText}>Change</Text>
                <MaterialIcons name="keyboard-arrow-down" size={18} color={c.primary} />
              </View>
            )}
          </Pressable>
        </View>
      ) : null}

      {/* Term Filter */}
      <View style={styles.termRow}>
        {(['all', 1, 2, 3] as const).map((t) => {
          const active = termFilter === t;
          return (
            <Pressable
              key={String(t)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                setTermFilter(t);
                setExpanded(null);
                setShowAll(false);
              }}
              style={[styles.termPill, active && styles.termPillActive]}
            >
              <Text style={[styles.termPillText, active && styles.termPillTextActive]}>
                {t === 'all' ? 'All Terms' : `Term ${t}`}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* View Switcher */}
      <View style={styles.switcher}>
        {([
          { id: 'matrix', label: 'Matrix' },
          { id: 'topic', label: 'By topic' },
          { id: 'student', label: 'By student' },
        ] as const).map((tab) => (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === tab.id }}
            onPress={() => {
              setMode(tab.id);
              setExpanded(null);
              setShowAll(false);
            }}
            style={[styles.switchTab, mode === tab.id && styles.selectedTab]}
          >
            <Text style={styles.switchText}>{tab.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* Compact Legend */}
      <View style={styles.legend}>
        {Object.entries(tones).map(([label, color]) => (
          <View key={label} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: color }]} />
            <Text style={styles.small}>{label}</Text>
          </View>
        ))}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content}>
        {!!error && (
          <Text accessibilityRole="alert" style={styles.message}>
            {error}
          </Text>
        )}

        {loading ? (
          <ActivityIndicator style={{ margin: 30 }} color={c.primary} />
        ) : !classes.length ? (
          <Text style={styles.message}>Create a class to see student progress.</Text>
        ) : !data || !filteredSkills.length ? (
          <Text style={styles.message}>{error ? '' : 'No topics in this term yet.'}</Text>
        ) : mode === 'matrix' ? (
          !matrixModel.students.length ? (
            <Text style={styles.message}>Enroll students to see the mastery matrix.</Text>
          ) : (
            <>
              <View style={styles.matrixCard}>
                <View style={styles.matrixLayout}>
                  {/* Sticky Left Column: Student Names */}
                  <View style={styles.matrixFixedCol}>
                    <View style={[styles.matrixHeaderCell, styles.matrixFixedHeader]}>
                      <Text style={styles.matrixHeaderLabel}>Student</Text>
                    </View>
                    <View style={[styles.matrixAvgNameCell, styles.matrixRowBorder]}>
                      <Text style={styles.matrixAvgNameText}>Class Avg</Text>
                    </View>
                    {matrixModel.students.map(({ student, hasHelp }) => (
                      <View key={student.id} style={[styles.matrixStudentNameCell, styles.matrixRowBorder]}>
                        {hasHelp && <View style={styles.urgentDot} />}
                        <Text numberOfLines={1} style={styles.matrixStudentNameText}>
                          {shortStudentName(student)}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* Scrollable Topic Columns */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
                    <View>
                      {/* Topic Column Headers */}
                      <View style={styles.matrixRow}>
                        {filteredSkills.map((skill) => (
                          <View key={skill.id} style={styles.matrixHeaderCell}>
                            <Text numberOfLines={1} style={styles.matrixColTag}>
                              {shortColTag(skill)}
                            </Text>
                            <Text numberOfLines={2} style={styles.matrixColTitle}>
                              {skillLabel(skill)}
                            </Text>
                          </View>
                        ))}
                      </View>

                      {/* Pinned Class Avg Row */}
                      <View style={[styles.matrixRow, styles.matrixRowBorder, styles.matrixAvgRowBg]}>
                        {matrixModel.topicAverages.map(({ skill, avg, tone }) => (
                          <View key={skill.id} style={styles.matrixTileWrap}>
                            <View style={[styles.matrixTile, { backgroundColor: tones[tone] }]}>
                              <Text style={[styles.matrixTileText, { color: toneText[tone] }]}>
                                {avg === null ? '—' : `${avg}%`}
                              </Text>
                            </View>
                          </View>
                        ))}
                      </View>

                      {/* Student Rows */}
                      {matrixModel.students.map(({ student }) => (
                        <View key={student.id} style={[styles.matrixRow, styles.matrixRowBorder]}>
                          {filteredSkills.map((skill) => {
                            const cell = cellMap.get(`${student.id}:${skill.id}`);
                            const st = status(cell);
                            const pct = progressOf(cell, threshold);
                            return (
                              <Pressable
                                key={skill.id}
                                accessibilityRole="button"
                                accessibilityLabel={`${nameOf(student)}, ${skillLabel(skill)}: ${st}${pct !== null ? ` ${pct}%` : ''}`}
                                onPress={() => openCellDetail(student, skill, cell)}
                                style={styles.matrixTileWrap}
                              >
                                <View style={[styles.matrixTile, { backgroundColor: tones[st] }]}>
                                  <Text style={[styles.matrixTileText, { color: toneText[st] }]}>
                                    {pct === null ? '—' : `${pct}%`}
                                  </Text>
                                </View>
                              </Pressable>
                            );
                          })}
                        </View>
                      ))}
                    </View>
                  </ScrollView>
                </View>
              </View>
              <Text style={styles.footnote}>Tap any tile to see sub-skills and remedial options.</Text>
            </>
          )
        ) : (
          <>
            {preparedGroups.map((group) => {
              const open = (expanded ?? preparedGroups[0]?.id) === group.id;
              const { counts, average, rows } = group;
              return (
                <View key={group.id} style={[styles.card, open && styles.openCard]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open }}
                    onPress={() => {
                      setExpanded(open ? '' : group.id);
                      setShowAll(false);
                    }}
                  >
                    <View style={styles.heading}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>{group.name}</Text>
                        {!!group.meta && <Text style={styles.cardMeta}>{group.meta}</Text>}
                      </View>
                      <Text style={[styles.percent, average === null && { fontSize: 11, color: c.inkMuted }]}>
                        {average === null ? 'Not assessed' : `${average}%`}
                      </Text>
                    </View>
                    <View style={styles.track}>
                      {counts.map((count, i) =>
                        count > 0 ? <View key={i} style={{ flex: count, backgroundColor: toneValues[i], borderRadius: 4 }} /> : null
                      )}
                    </View>
                    <Text style={styles.summary}>
                      {counts[0]} need help / {counts[1]} need review / {counts[2]} learning / {counts[3]} mastered
                      {counts[4] ? ` / ${counts[4]} not assessed` : ''}
                    </Text>
                  </Pressable>
                  {open && (
                    <>
                      {(showAll ? rows : rows.slice(0, 4)).map((row) => (
                        <Pressable
                          key={row.id}
                          accessibilityRole="button"
                          onPress={() => openCellDetail(row.student, row.skill, row.cell)}
                          style={styles.studentRow}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.studentName}>{row.name}</Text>
                            {!!row.meta && <Text style={styles.rowMeta}>{row.meta}</Text>}
                          </View>
                          <View style={[styles.score, { backgroundColor: tones[row.st] }]}>
                            <Text style={[styles.scoreText, { color: toneText[row.st] }]}>
                              {row.pct === null ? 'Not assessed' : `${row.pct}%`}
                            </Text>
                          </View>
                        </Pressable>
                      ))}
                      {rows.length > 4 && (
                        <Pressable accessibilityRole="button" onPress={() => setShowAll((value) => !value)} style={styles.more}>
                          <Text style={styles.moreText}>{showAll ? 'Show less' : `See ${rows.length - 4} more`}</Text>
                          <Text style={styles.moreText}>{showAll ? '-' : '>'}</Text>
                        </Pressable>
                      )}
                      {counts[0] > 0 && (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => openRemediation(mode === 'student' ? group.id : undefined)}
                          style={styles.action}
                        >
                          <Text style={styles.actionText}>Plan remedial quest</Text>
                        </Pressable>
                      )}
                    </>
                  )}
                </View>
              );
            })}
            <Text style={styles.footnote}>Tap any student or topic row to view sub-skills.</Text>
          </>
        )}
      </ScrollView>

      {/* Minimal Cell Detail Sheet — always mounted for modal stability */}
      <Modal
        animationType="slide"
        transparent
        visible={Boolean(selectedCell)}
        onRequestClose={() => setSelectedCell(null)}
      >
        <SheetBackdrop style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            {selectedCell ? (
              <>
                <View style={styles.sheetHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sheetTitle}>{nameOf(selectedCell.student)}</Text>
                    <Text style={styles.sheetSub}>
                      {skillLabel(selectedCell.skill)}
                      {skillMeta(selectedCell.skill) ? ` · ${skillMeta(selectedCell.skill)}` : ''}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close details"
                    onPress={() => setSelectedCell(null)}
                    style={styles.closeBtn}
                  >
                    <MaterialIcons name="close" size={20} color={c.inkMuted} />
                  </Pressable>
                </View>

                <View style={styles.masteryBox}>
                  <View style={{ flex: 1 }}>
                    <View style={[styles.statusBadge, { backgroundColor: tones[selectedCell.status] }]}>
                      <Text style={[styles.statusBadgeText, { color: toneText[selectedCell.status] }]}>
                        {selectedCell.status}
                      </Text>
                    </View>
                    {selectedCell.cell && selectedCell.cell.independent_count > 0 ? (
                      <Text style={styles.accuracyLine}>
                        {selectedCell.cell.independent_correct != null
                          ? `${selectedCell.cell.independent_correct}/${selectedCell.cell.independent_count} independent answers correct`
                          : `${selectedCell.cell.independent_count} independent answers recorded`}
                      </Text>
                    ) : (
                      <Text style={styles.accuracyLine}>No independent quiz attempts yet</Text>
                    )}
                  </View>
                  <Text style={styles.bigPct}>
                    {selectedCell.pct === null ? '—' : `${selectedCell.pct}%`}
                  </Text>
                </View>

                {!!remediationLabel(cellDetail?.remediation_state) && (
                  <View style={styles.remedyTag}>
                    <MaterialIcons name="healing" size={15} color={c.primary} />
                    <Text style={styles.remedyTagText}>{remediationLabel(cellDetail?.remediation_state)}</Text>
                  </View>
                )}

                <Text style={styles.subSkillHeading}>SUB-SKILLS</Text>
                <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
                  {cellLoading ? (
                    <ActivityIndicator style={{ marginVertical: 16 }} color={c.primary} />
                  ) : cellDetail && cellDetail.micro_skills.length > 0 ? (
                    cellDetail.micro_skills.map((ms) => {
                      const pct =
                        ms.p_l == null
                          ? null
                          : ms.is_mastered
                            ? 100
                            : Math.min(99, Math.max(0, Math.floor((ms.p_l / (cellDetail.mastery_threshold || threshold)) * 100)));
                      const barColor =
                        pct === null ? '#E2DDD8' : ms.is_mastered ? tones.Mastered : pct < 60 ? tones['Needs help'] : tones.Learning;
                      return (
                        <View key={ms.id} style={styles.microRow}>
                          <View style={styles.microTop}>
                            <Text style={styles.microName} numberOfLines={2}>
                              {ms.name}
                            </Text>
                            <Text style={styles.microPct}>{pct === null ? '—' : `${pct}%`}</Text>
                          </View>
                          <View style={styles.microTrack}>
                            <View style={[styles.microFill, { width: `${pct ?? 0}%`, backgroundColor: barColor }]} />
                          </View>
                        </View>
                      );
                    })
                  ) : (
                    <Text style={styles.emptyMicro}>No sub-skill breakdown recorded yet.</Text>
                  )}
                </ScrollView>

                {(selectedCell.status === 'Needs help' || selectedCell.status === 'Needs review') && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => openRemediation(selectedCell.student.id)}
                    style={[styles.action, { marginTop: 14 }]}
                  >
                    <Text style={styles.actionText}>
                      {cellDetail?.remediation_state && cellDetail.remediation_state !== 'none'
                        ? 'Review remedial plan'
                        : 'Plan remedial quest'}
                    </Text>
                  </Pressable>
                )}
              </>
            ) : null}
          </View>
        </SheetBackdrop>
      </Modal>

      <MobileChoiceSheet
        visible={showClassPicker}
        title="Select Class"
        subtitle="Grouped by grade level and sorted A–Z."
        options={classChoiceOptions}
        selectedId={classId}
        searchable={classes.length > 5}
        searchPlaceholder="Search class name…"
        emptyTitle="No classes found"
        emptyMessage="Create a class in the Classes tab first."
        onSelect={(nextId) => {
          setShowClassPicker(false);
          if (nextId !== classId) {
            setClassId(nextId);
            setExpanded(null);
            setShowAll(false);
            setSelectedCell(null);
          }
        }}
        onCancel={() => setShowClassPicker(false)}
      />

      <TeacherBottomNav host={host} activeTab="heatmap" pendingReviewCount={pendingReviews} />
    </MobileScreen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FCF6F1' },
  header: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 25, fontWeight: '800', color: c.ink },
  link: { color: c.primary, fontWeight: '600', paddingVertical: 10, fontSize: 13 },
  classSelectorWrap: { paddingHorizontal: 16, marginBottom: 10 },
  classSelectorBar: {
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: c.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  classSelectorLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  gradeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: c.primarySoft,
    borderWidth: 1,
    borderColor: c.primaryBorder,
  },
  gradeBadgeText: { fontSize: 11, fontWeight: '800', color: c.primary },
  classSelectorName: { flex: 1, fontSize: 14, fontWeight: '700', color: c.ink },
  classSelectorAction: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  classSelectorActionText: { fontSize: 12.5, fontWeight: '700', color: c.primary },
  termRow: { flexDirection: 'row', gap: 6, paddingHorizontal: 16, marginBottom: 10 },
  termPill: { flex: 1, minHeight: 32, borderRadius: 10, borderWidth: 1, borderColor: c.border, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  termPillActive: { backgroundColor: c.primarySoft, borderColor: c.primary },
  termPillText: { fontSize: 11.5, fontWeight: '700', color: c.inkMuted },
  termPillTextActive: { color: c.primary },
  switcher: { marginHorizontal: 16, flexDirection: 'row', backgroundColor: '#F0E7E2', padding: 4, borderRadius: 13 },
  switchTab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 36, borderRadius: 9 },
  selectedTab: { backgroundColor: '#FFFFFF' },
  switchText: { fontSize: 12.5, fontWeight: '700', color: c.primary },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 10, height: 10, borderRadius: 3 },
  small: { color: c.inkSecondary, fontSize: 10 },
  message: { padding: 16, color: c.inkSecondary },
  content: { paddingHorizontal: 16, paddingBottom: 24 },

  // 2D Matrix Grid
  matrixCard: {
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: c.border,
    overflow: 'hidden',
    marginBottom: 8,
  },
  matrixLayout: { flexDirection: 'row' },
  matrixFixedCol: {
    width: 114,
    borderRightWidth: 1,
    borderColor: c.border,
    backgroundColor: '#FFFFFF',
  },
  matrixFixedHeader: { alignItems: 'flex-start', paddingHorizontal: 10 },
  matrixRow: { flexDirection: 'row' },
  matrixRowBorder: { borderTopWidth: 1, borderColor: c.borderSubtle },
  matrixHeaderCell: {
    width: 76,
    height: 54,
    paddingHorizontal: 5,
    paddingVertical: 6,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FAF5F0',
  },
  matrixHeaderLabel: { fontSize: 11, fontWeight: '800', color: c.inkMuted, textTransform: 'uppercase' },
  matrixColTag: { fontSize: 9.5, fontWeight: '800', color: c.primary, marginBottom: 2 },
  matrixColTitle: { fontSize: 10, fontWeight: '600', color: c.ink, textAlign: 'center', lineHeight: 12 },
  matrixAvgNameCell: {
    height: 44,
    paddingHorizontal: 10,
    justifyContent: 'center',
    backgroundColor: '#FAF5F0',
  },
  matrixAvgNameText: { fontSize: 11.5, fontWeight: '800', color: c.primary },
  matrixAvgRowBg: { backgroundColor: '#FAF5F0' },
  matrixStudentNameCell: {
    height: 44,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  urgentDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#DC2626' },
  matrixStudentNameText: { flex: 1, fontSize: 12, fontWeight: '600', color: c.ink },
  matrixTileWrap: {
    width: 76,
    height: 44,
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  matrixTile: {
    width: '100%',
    height: '100%',
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  matrixTileText: { fontSize: 12, fontWeight: '800' },

  // By Topic / By Student cards
  card: { padding: 14, borderRadius: 17, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: c.border, marginBottom: 10 },
  openCard: { borderColor: '#A65B76' },
  heading: { flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: c.ink },
  cardMeta: { fontSize: 11, color: c.inkMuted, marginTop: 2 },
  rowMeta: { fontSize: 10, color: c.inkMuted, marginTop: 1 },
  percent: { fontSize: 19, fontWeight: '800', color: c.primary },
  track: { height: 12, flexDirection: 'row', gap: 2, borderRadius: 4, overflow: 'hidden', backgroundColor: '#EEEAE7' },
  summary: { fontSize: 10, color: c.inkSecondary, marginTop: 7, lineHeight: 15 },
  studentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'space-between', borderTopWidth: 1, borderColor: c.borderSubtle, paddingVertical: 9 },
  studentName: { flex: 1, fontSize: 12.5, color: c.ink, fontWeight: '600' },
  score: { borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4 },
  scoreText: { fontSize: 11, fontWeight: '800' },
  more: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11, borderTopWidth: 1, borderColor: c.borderSubtle },
  moreText: { color: c.primary, fontSize: 12, fontWeight: '600' },
  action: { minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary, borderRadius: 24, marginTop: 6 },
  actionText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  footnote: { fontSize: 10.5, lineHeight: 15, color: c.inkMuted, marginTop: 4, textAlign: 'center' },

  // Minimal Cell Detail Sheet
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(28,25,23,0.48)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 28 },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 14 },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: c.ink },
  sheetSub: { fontSize: 12, color: c.inkMuted, marginTop: 2 },
  closeBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: c.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  masteryBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FAF5F0', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: c.border, marginBottom: 12 },
  statusBadge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, marginBottom: 6 },
  statusBadgeText: { fontSize: 11.5, fontWeight: '800' },
  accuracyLine: { fontSize: 12, color: c.inkSecondary, fontWeight: '600' },
  bigPct: { fontSize: 28, fontWeight: '900', color: c.primary, marginLeft: 12 },
  remedyTag: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.primarySoft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 12 },
  remedyTagText: { fontSize: 12, fontWeight: '700', color: c.primary, flex: 1 },
  subSkillHeading: { fontSize: 10.5, fontWeight: '800', color: c.inkMuted, letterSpacing: 0.8, marginBottom: 8 },
  microRow: { marginBottom: 10 },
  microTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 },
  microName: { flex: 1, fontSize: 12.5, fontWeight: '600', color: c.ink },
  microPct: { fontSize: 12, fontWeight: '800', color: c.primary },
  microTrack: { height: 8, borderRadius: 4, backgroundColor: '#EEEAE7', overflow: 'hidden' },
  microFill: { height: '100%', borderRadius: 4 },
  emptyMicro: { fontSize: 12, color: c.inkMuted, paddingVertical: 8 },
});

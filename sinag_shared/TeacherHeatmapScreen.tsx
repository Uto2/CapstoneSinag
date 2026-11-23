import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MobileScreen } from './mobileUI';
import { TeacherBottomNav } from './ui/TeacherBottomNav';
import { teacherColors as c } from './teacherTheme';
import { TeacherHost } from './teacherNavigation';

type Cell = { student_id: string; skill_id: string; p_l: number | null; is_mastered: boolean; difficulty: string; independent_count: number; needs_help?: boolean; struggle_trigger?: string | null; struggle_status?: string | null };
type SkillSummary = { id: string; name: string; display_name?: string; term_number?: number; week_label?: string };
type Analytics = { mastery_threshold: number; students: { id: string; first_name: string; last_name: string; username: string }[]; skills: SkillSummary[]; heatmap: Cell[] };
const tones = { 'Needs help': '#EFA8B8', 'Needs review': '#F7D1D9', Learning: '#FCDF98', Mastered: '#B7E5D1', 'Not assessed': '#EEEAE5' };
function status(cell?: Cell): keyof typeof tones {
  if (!cell || cell.p_l === null) return 'Not assessed';
  if (cell.is_mastered) return 'Mastered';
  if (cell.needs_help) return 'Needs help';
  return cell.difficulty === 'review_suggested' ? 'Needs review' : 'Learning';
}
export default function TeacherHeatmapScreen({ api, host }: { api: { get: (url: string) => Promise<{ data: any }> }; host: TeacherHost }) {
  const [classes, setClasses] = useState<{ id: string; name: string; grade_level?: number; student_count?: number }[]>([]);
  const [classId, setClassId] = useState('');
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    setError(''); setLoading(true);
    api.get('/classes/').then(({ data: response }) => {
      if (!active) return;
      const list = response.results ?? response;
      setClasses(list);
      setClassId(previous => list.some((item: { id: string }) => item.id === previous) ? previous : list[0]?.id || '');
      if (!list.length) setLoading(false);
    }).catch(() => { if (active) { setError('Could not load classes. Try again.'); setLoading(false); } });
    return () => { active = false; };
  }, [api, reload]);
  useEffect(() => {
    if (!classId) return;
    let active = true;
    setLoading(true); setData(null); setError('');
    api.get(`/classes/${classId}/analytics/`).then(({ data: response }) => { if (active) setData(response); })
      .catch(() => { if (active) setError('Could not load the heatmap. Try again.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [api, classId, reload]);
  const [mode, setMode] = useState<'topic' | 'student'>('topic');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const router = useRouter();
  const cells = new Map(data?.heatmap.map(cell => [`${cell.student_id}:${cell.skill_id}`, cell]) ?? []);
  const progress = (cell?: Cell) => cell?.p_l == null ? null : cell.is_mastered ? 100 : Math.min(99, Math.max(0, Math.floor(cell.p_l / (data?.mastery_threshold || 0.95) * 100)));
  const nameOf = (student: Analytics['students'][number]) => [student.first_name, student.last_name].filter(Boolean).join(' ') || student.username;
  const skillMeta = (skill: SkillSummary) => [skill.term_number ? `Term ${skill.term_number}` : null, skill.week_label || null].filter(Boolean).join(' · ');
  const skillLabel = (skill: SkillSummary) => skill.display_name || skill.name;
  const groups = !data ? [] : mode === 'topic'
    ? data.skills.map(skill => ({ id: skill.id, name: skillLabel(skill), meta: skillMeta(skill), rows: data.students.map(student => ({ id: student.id, name: nameOf(student), meta: '', cell: cells.get(`${student.id}:${skill.id}`) })) }))
    : data.students.map(student => ({ id: student.id, name: nameOf(student), meta: '', rows: data.skills.map(skill => ({ id: skill.id, name: skillLabel(skill), meta: skillMeta(skill), cell: cells.get(`${student.id}:${skill.id}`) })) }));
  return <MobileScreen edges={['top', 'left', 'right']} style={styles.screen}>
    <View style={styles.header}><Text style={styles.title}>Heatmap</Text><Pressable accessibilityRole="button" onPress={() => setReload(value => value + 1)}><Text style={styles.link}>Refresh</Text></Pressable></View>
    <View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.classList}>{classes.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: item.id === classId }} onPress={() => { setClassId(item.id); setExpanded(null); setShowAll(false); }} style={[styles.chip, item.id === classId && styles.activeChip]}><Text style={[styles.chipText, item.id === classId && { color: '#FFFFFF' }]}>{item.name}{item.grade_level != null ? ` · Grade ${item.grade_level}` : ''}{item.student_count != null ? ` (${item.student_count})` : ''}</Text></Pressable>)}</ScrollView></View>
    <View style={styles.switcher}>{(['topic', 'student'] as const).map(value => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: mode === value }} onPress={() => { setMode(value); setExpanded(null); setShowAll(false); }} style={[styles.switchTab, mode === value && styles.selectedTab]}><Text style={styles.switchText}>By {value}</Text></Pressable>)}</View>
    <View style={styles.legend}>{Object.entries(tones).map(([label, color]) => <View key={label} style={styles.legendItem}><View style={[styles.dot, { backgroundColor: color }]} /><Text style={styles.small}>{label}</Text></View>)}</View>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content}>
      {!!error && <Text accessibilityRole="alert" style={styles.message}>{error}</Text>}
      {loading ? <ActivityIndicator style={{ margin: 30 }} color={c.primary} /> : !classes.length ? <Text style={styles.message}>Create a class to see student progress.</Text> : !groups.length ? <Text style={styles.message}>{error ? '' : 'No student topic data yet.'}</Text> : groups.map((group, index) => {
        const open = (expanded ?? groups[0]?.id) === group.id;
        const counts = Object.keys(tones).map(label => group.rows.filter(row => status(row.cell) === label).length);
        const assessed = group.rows.map(row => progress(row.cell)).filter((value): value is number => value !== null);
        const average = assessed.length ? Math.round(assessed.reduce((sum, value) => sum + value, 0) / assessed.length) : null;
        const rows = mode === 'topic'
          ? [...group.rows].sort((a, b) => {
            const rank = (cell?: Cell) => status(cell) === 'Needs help' ? 0 : status(cell) === 'Needs review' ? 1 : status(cell) === 'Learning' ? 2 : status(cell) === 'Mastered' ? 3 : 4;
            return rank(a.cell) - rank(b.cell) || (progress(a.cell) ?? 101) - (progress(b.cell) ?? 101);
          })
          : group.rows;
        return <View key={group.id} style={[styles.card, open && styles.openCard]}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => { setExpanded(open ? '' : group.id); setShowAll(false); }}>
            <View style={styles.heading}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{group.name}</Text>
                {!!group.meta && <Text style={styles.cardMeta}>{group.meta}</Text>}
              </View>
              <Text style={[styles.percent, average === null && { fontSize: 11, color: c.inkMuted }]}>{average === null ? 'Not assessed' : `${average}%`}</Text>
            </View>
            <View style={styles.track}>{counts.map((count, i) => count > 0 ? <View key={i} style={{ flex: count, backgroundColor: Object.values(tones)[i], borderRadius: 4 }} /> : null)}</View>
            <Text style={styles.summary}>{counts[0]} need help / {counts[1]} need review / {counts[2]} learning / {counts[3]} mastered{counts[4] ? ` / ${counts[4]} not assessed` : ''}</Text>
          </Pressable>
          {open && <>
            {(showAll ? rows : rows.slice(0, 2)).map(row => <View key={row.id} style={styles.studentRow}><View style={{ flex: 1 }}><Text style={styles.studentName}>{row.name}</Text>{!!row.meta && <Text style={styles.rowMeta}>{row.meta}</Text>}</View><View style={[styles.score, { backgroundColor: tones[status(row.cell)] }]}><Text style={styles.scoreText}>{status(row.cell) === 'Needs help' ? 'Needs help' : progress(row.cell) === null ? 'Not assessed' : `${progress(row.cell)}%`}</Text></View></View>)}
            {rows.length > 2 && <Pressable accessibilityRole="button" onPress={() => setShowAll(value => !value)} style={styles.more}><Text style={styles.moreText}>{showAll ? 'Show less' : `See ${rows.length - 2} more`}</Text><Text style={styles.moreText}>{showAll ? '-' : '>'}</Text></Pressable>}
            {counts[0] > 0 && <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: host === 'combined' ? '/teacher/remediation' : '/remediation', params: { classId, ...(mode === 'student' ? { studentId: group.id } : {}) } } as any)} style={styles.action}><Text style={styles.actionText}>Plan remedial quest</Text></Pressable>}
          </>}
        </View>;
      })}
      {!loading && !!groups.length && <Text style={styles.footnote}>Needs help means SINAG detected repeated difficulty and opened remedial support. Needs review means the learner made an independent-answer error but has not triggered remediation.</Text>}
    </ScrollView>
    <TeacherBottomNav host={host} activeTab="heatmap" />
  </MobileScreen>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FCF6F1' },
  header: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 25, fontWeight: '800', color: c.ink },
  link: { color: c.primary, fontWeight: '600', paddingVertical: 10, fontSize: 13 },
  classList: { paddingHorizontal: 16, gap: 8, paddingBottom: 12 },
  chip: { paddingHorizontal: 17, minHeight: 40, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: c.border, backgroundColor: '#FFFFFF' },
  chipText: { color: c.primary, fontSize: 12, fontWeight: '600' },
  activeChip: { backgroundColor: c.primary, borderColor: c.primary },
  switcher: { marginHorizontal: 16, flexDirection: 'row', backgroundColor: '#F0E7E2', padding: 4, borderRadius: 13 },
  switchTab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 36, borderRadius: 9 },
  selectedTab: { backgroundColor: '#FFFFFF' },
  switchText: { fontSize: 13, fontWeight: '600', color: c.primary },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 10, height: 10, borderRadius: 3 },
  small: { color: c.inkSecondary, fontSize: 10 },
  message: { padding: 16, color: c.inkSecondary },
  content: { paddingHorizontal: 16, paddingBottom: 20 },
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
  studentName: { flex: 1, fontSize: 12, color: c.ink, fontWeight: '500' },
  score: { borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4 },
  scoreText: { fontSize: 11, color: c.primary, fontWeight: '700' },
  more: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderTopWidth: 1, borderColor: c.borderSubtle },
  moreText: { color: c.primary, fontSize: 12, fontWeight: '600' },
  action: { minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary, borderRadius: 24, marginTop: 4 },
  actionText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  footnote: { fontSize: 10, lineHeight: 15, color: c.inkMuted, marginTop: 4 },
});

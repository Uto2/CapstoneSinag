import { learningStyles } from './mobileUI';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { accuracyText, probabilityText, comparisonText, InsightRequests, ClassInsight } from './insightContract';

type Api = { get: (url: string, options?: any) => Promise<{ data: any }> };
type Props = { api: Api; classId: string; viewerId: string; openPlans: (studentId?: string) => void };
const dateText = (value: string | null) => value ? new Date(value).toLocaleString() : 'Not recorded';

export default function TeacherInsights({ api, classId, viewerId, openPlans }: Props) {
  const [range, setRange] = useState('ALL'); const [dates, setDates] = useState({ start: '', end: '' });
  const [custom, setCustom] = useState<{ start: string; end: string } | null>(null);
  const [record, setRecord] = useState<{ scope: string; data: ClassInsight } | null>(null);
  const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null); const [refresh, setRefresh] = useState(0);
  const [exporting, setExporting] = useState(false);
  const guard = useRef(new InsightRequests());
  const scope = `${viewerId}:${classId}:${range}:${custom?.start || ''}:${custom?.end || ''}`;
  guard.current.setScope(scope);
  const data = record?.scope === scope ? record.data : null;
  const params = custom || { range };
  useEffect(() => {
    setLoading(true); setError(''); setExpanded(null); setExporting(false);
    if (!viewerId) { setLoading(false); return; }
    void guard.current.load(async () => {
      const result = (await api.get(`/classes/${classId}/analytics/`, { params })).data as ClassInsight;
      if (result.class_id !== classId || !Array.isArray(result.students) || !result.definitions) throw new Error('Invalid insights response');
      return result;
    }, result => { setRecord({ scope, data: result }); setLoading(false); }, () => {
      setRecord(null); setLoading(false); setError('Insights unavailable. Check your access, connection and date range, then retry.');
    });
    return () => guard.current.invalidate();
  }, [api, scope, refresh]);
  const exportData = async () => {
    const isCurrent = guard.current.capture(); setExporting(true); setError('');
    try {
      const csv = (await api.get(`/classes/${classId}/analytics/`, { params: { ...params, export: 'csv' }, responseType: 'text' })).data;
      if (!isCurrent()) return;
      if (typeof csv !== 'string' || !csv.includes('BKT probability')) throw new Error('Invalid export response');
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
        const link = document.createElement('a'); link.href = url; link.download = 'sinag-class-insights.csv';
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else await Share.share({ message: csv, title: 'SINAG class insights' });
    } catch { if (isCurrent()) setError('The export could not be loaded. No report was produced.'); }
    finally { if (isCurrent()) setExporting(false); }
  };
  const button = (label: string, action: () => void, disabled = false) => <Pressable key={label} accessibilityRole="button" onPress={action} disabled={disabled} style={[styles.button, disabled && { opacity: .5 }]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
  return <ScrollView contentContainerStyle={styles.container}>
    <Text style={styles.title}>Class Analytics</Text>
    <Text style={styles.copy}>Confirmed performance, current assignments and recorded activity. Missing evidence remains unknown.</Text>
    <View style={styles.actions}>{['ALL', '7D', '30D'].map(value => button(value === 'ALL' ? 'All records' : value === '7D' ? '7 days' : '30 days', () => { setCustom(null); setRange(value); }))}
      {button('Refresh', () => setRefresh(value => value + 1), loading)}{button('Export CSV', () => { void exportData(); }, !data || loading || exporting)}
      {button('Approved practice & follow-up', () => openPlans())}</View>
    <View style={styles.actions}>
      <TextInput accessibilityLabel="Insights start date" placeholder="Start YYYY-MM-DD" value={dates.start} onChangeText={start => setDates({ ...dates, start })} style={styles.input} />
      <TextInput accessibilityLabel="Insights end date" placeholder="End YYYY-MM-DD" value={dates.end} onChangeText={end => setDates({ ...dates, end })} style={styles.input} />
      {button('Apply dates', () => { setRange('CUSTOM'); setCustom({ ...dates }); }, !dates.start || !dates.end)}
    </View>
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {loading && <ActivityIndicator color="#874723" style={{ margin: 24 }} />}
    {data && !loading && <>
      <Text style={styles.copy}>Performance period: {data.period.range} · {data.period.timezone}. Updated {dateText(data.generated_at)}. Assignments and activity recency below are current.</Text>
      <View style={styles.actions}>
        <View style={styles.stat}><Text style={styles.value}>{data.class_stats.homework_completion === null ? 'Unavailable' : `${Math.round(data.class_stats.homework_completion)}%`}</Text><Text style={styles.copy}>Current completion · {data.class_stats.completed_assignment_pairs}/{data.class_stats.assignment_denominator} student assignments</Text></View>
        <View style={styles.stat}><Text style={styles.value}>{data.class_stats.at_risk_count}</Text><Text style={styles.copy}>Check engagement · {data.class_stats.engagement_unknown_count} unknown</Text></View>
        <View style={styles.stat}><Text style={styles.value}>{data.class_stats.review_suggested_count}</Text><Text style={styles.copy}>Review suggested from independent errors</Text></View>
      </View>
      {!data.students.length && <Text style={styles.copy}>No enrolled students in this class.</Text>}
      {data.students.map(student => <View key={student.id} style={styles.card}>
        <Pressable accessibilityRole="button" accessibilityLabel={`View insights for ${student.username}`} onPress={() => setExpanded(expanded === student.id ? null : student.id)}>
          <Text style={styles.heading}>{`${student.first_name} ${student.last_name}`.trim() || student.username} · @{student.username}</Text>
          <Text style={styles.copy}>First assessment answers: {accuracyText(student.first_accuracy)} · Independent: {accuracyText(student.independent_accuracy)}</Text>
          <Text style={styles.copy}>{student.observation_count} confirmed observations · {student.finalized_attempts} finalized runs in period · {student.homeworks_completed}/{student.total_assigned} current assignments</Text>
          <Text style={styles.copy}>{student.engagement.reason} {student.engagement.status === 'check_engagement' ? 'Check engagement.' : student.engagement.status === 'unknown' ? 'Engagement unknown.' : 'Recent recorded activity.'} · Mathematics: {student.difficulty === 'review_suggested' ? 'Review suggested from an independent error' : student.difficulty === 'unknown' ? 'No independent evidence' : 'No independent error observed'}</Text>
          <Text style={styles.link}>{expanded === student.id ? 'Hide details' : 'View skills, assignments and remediation'}</Text>
        </Pressable>
        {expanded === student.id && <>
          <Text style={styles.copy}>Last class activity: {dateText(student.last_activity_at)}</Text><Text style={styles.copy}>Last server answer receipt: {dateText(student.last_received_at)}</Text>
          <Text style={styles.copy}>Last recorded password login: {dateText(student.last_login_at)}. Unuploaded work is unknown.</Text>
          <Text style={styles.heading}>Skill evidence</Text>
          {student.skill_insights.map(skill => <View key={skill.skill_id} style={styles.detail}>
            <Text style={styles.heading}>{skill.skill_name}</Text><Text style={styles.copy}>Current BKT estimate: {probabilityText(skill.p_l)} · {skill.mastery_status.replaceAll('_', ' ')}</Text>
            <Text style={styles.copy}>{skill.observation_count} class observations in period · Independent: {accuracyText(skill.independent_accuracy)} · First responses: {accuracyText(skill.first_accuracy)}</Text>
          </View>)}
          <Text style={styles.heading}>Current assignments</Text>
          {!student.assignments.length && <Text style={styles.copy}>No current assignments.</Text>}
          {student.assignments.map(assignment => <Text key={assignment.id} style={styles.copy}>{assignment.name} · {assignment.mode}{assignment.targeted ? ' · Targeted' : ''} · {assignment.completed ? 'Completed' : 'Not completed'} · Due {dateText(assignment.due_date)}</Text>)}
          <Text style={styles.heading}>Remediation outcomes</Text>
          {!student.remediations.length && <Text style={styles.copy}>No recorded remediation plan.</Text>}
          {student.remediations.map(plan => <Text key={plan.id} style={styles.copy}>{plan.skill_name} · {plan.state.replaceAll('_', ' ')} · {comparisonText(plan)}</Text>)}
          {button('Review or assign approved practice', () => openPlans(student.id))}
        </>}
      </View>)}
      <View style={styles.card}><Text style={styles.heading}>Metric definitions</Text>{Object.entries(data.definitions).map(([name, detail]) => <Text key={name} style={styles.copy}>{name.replaceAll('_', ' ')}: {detail}</Text>)}</View>
    </>}
  </ScrollView>;
}

const styles = learningStyles({ container: { padding: 20, paddingBottom: 44, gap: 12 }, title: { color: '#17212B', fontSize: 24, fontWeight: '800' },
  heading: { color: '#17212B', fontSize: 15, fontWeight: '700', marginVertical: 5 }, copy: { color: '#62717D', fontSize: 13, lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, button: { backgroundColor: '#E7F3FB', padding: 10, borderRadius: 12 },
  buttonText: { color: '#874723', fontWeight: '700', fontSize: 13 }, link: { color: '#874723', marginTop: 8, fontWeight: '700' },
  input: { backgroundColor: '#FFF', borderWidth: 1, borderColor: '#D7E5EC', borderRadius: 10, padding: 10, minWidth: 170, color: '#17212B' },
  card: { backgroundColor: '#FFF', borderRadius: 18, padding: 16, borderWidth: 1, borderColor: '#E3EDF3' }, stat: { backgroundColor: '#FFF', padding: 14, borderRadius: 16, flex: 1, minWidth: 180 },
  value: { color: '#874723', fontSize: 24, fontWeight: '800' }, detail: { backgroundColor: '#F1F8FD', borderRadius: 12, padding: 10, marginBottom: 8 }, error: { color: '#B3261E', padding: 12 } }, 'teacher');

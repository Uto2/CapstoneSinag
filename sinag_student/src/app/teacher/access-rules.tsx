import { MobileScreen, learningStyles, AppAlert as Alert } from '../../../../sinag_shared/mobileUI';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../../lib/api';
import { apiErrorMessage } from '../../lib/availability';

type Choice = { id: string; name: string };
type Edge = { skill_id: string; required_skill_id: string };
type Grant = { id: string; student_id: string; module_id?: string; assignment_id?: string; reason: string; gates: string[]; expires_at: string; revoked_at?: string };
const gates = [
  ['prerequisite_not_mastered', 'Prerequisite skill mastery'], ['prerequisite_incomplete', 'Prerequisite module completion'],
  ['scheduled_release', 'Scheduled module release'], ['term_locked', 'Term release'],
];
const list = (data: any) => Array.isArray(data) ? data : data.results || [];

function Select({ label, value, choices, onChange }: { label: string; value: string; choices: Choice[]; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <Pressable style={styles.select} onPress={() => setOpen(!open)} accessibilityRole="button"><Text>{choices.find(c => c.id === value)?.name || 'Select…'}</Text><MaterialIcons name="expand-more" size={20} color="#66717F" /></Pressable>
    {open && <View style={styles.options}>{choices.map(choice => <Pressable key={choice.id} style={styles.row} onPress={() => { onChange(choice.id); setOpen(false); }}><Text>{choice.name}</Text></Pressable>)}</View>}
  </View>;
}

export default function AccessRulesScreen() {
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const router = useRouter();
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [skills, setSkills] = useState<Choice[]>([]), [students, setStudents] = useState<Choice[]>([]), [modules, setModules] = useState<Choice[]>([]), [assignments, setAssignments] = useState<Choice[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]), [grants, setGrants] = useState<Grant[]>([]);
  const [targetSkill, setTargetSkill] = useState(''), [requiredSkill, setRequiredSkill] = useState('');
  const [studentId, setStudentId] = useState(''), [targetId, setTargetId] = useState(''), [targetType, setTargetType] = useState<'module' | 'assignment'>('module');
  const [reason, setReason] = useState(''), [selectedGates, setSelectedGates] = useState<string[]>(['prerequisite_not_mastered']), [hours, setHours] = useState(168);
  const load = useCallback(async () => {
    if (!classId) { setError('Select a class.'); setLoading(false); return; }
    try {
      const [skillData, roster, moduleData, homework, graph, history] = await Promise.all([
        api.get(`/classes/${classId}/skills/`), api.get(`/classes/${classId}/roster/`), api.get(`/classes/${classId}/curriculum/`),
        api.get(`/classes/${classId}/educational-quests/`), api.get(`/classes/${classId}/skill-prerequisites/`), api.get(`/classes/${classId}/access-overrides/`),
      ]);
      setSkills(list(skillData.data));
      setStudents(list(roster.data).map((row: any) => ({ id: row.student.id, name: `${row.student.first_name || row.student.username} ${row.student.last_name || ''}`.trim() })));
      setModules(list(moduleData.data).filter((row: any) => row.class_ref === classId).map((row: any) => ({ id: row.id, name: row.title })));
      const linked = new Set(list(moduleData.data).flatMap((module: any) => (module.items || []).map((item: any) => item.quest_id).filter(Boolean)));
      setAssignments(homework.data.assigned.filter((row: any) => row.assignment_id && !linked.has(row.id)).map((row: any) => ({ id: row.assignment_id, name: row.name })));
      setEdges(graph.data.edges); setGrants(history.data); setError('');
    } catch (e) { setError(apiErrorMessage(e, 'Access rules could not be loaded.')); }
    finally { setLoading(false); }
  }, [classId]);
  useEffect(() => { void load(); }, [load]);
  const saveEdges = async (next: Edge[]) => {
    if (busy) return;
    setBusy(true);
    try { const res = await api.put(`/classes/${classId}/skill-prerequisites/`, { edges: next }); setEdges(res.data.edges); }
    catch (e: any) { Alert.alert('Rules not saved', apiErrorMessage(e, Array.isArray(e.response?.data) ? e.response.data.join(' ') : 'Check the prerequisites and try again.')); }
    finally { setBusy(false); }
  };
  const grant = async () => {
    if (busy || !studentId || !targetId || reason.trim().length < 8 || !selectedGates.length) return;
    setBusy(true);
    try {
      await api.post(`/classes/${classId}/access-overrides/`, { student_id: studentId, [`${targetType}_id`]: targetId,
        reason: reason.trim(), gates: selectedGates, expires_at: new Date(Date.now() + hours * 3600000).toISOString() });
      setReason(''); await load(); Alert.alert('Access granted', 'The selected gates are overridden for this student until expiry.');
    } catch (e) { Alert.alert('Access not granted', apiErrorMessage(e, 'Check the student, target, reason and expiry.')); }
    finally { setBusy(false); }
  };
  const revoke = async (id: string) => {
    if (busy) return;
    setBusy(true);
    try { await api.post(`/classes/${classId}/access-overrides/${id}/revoke/`); await load(); }
    catch (e) { Alert.alert('Could not revoke access', apiErrorMessage(e, 'Try again.')); }
    finally { setBusy(false); }
  };
  return <MobileScreen style={styles.screen}>
    <View style={styles.header}><Pressable onPress={() => router.back()}><MaterialIcons name="arrow-back" size={25} color="#172B4D" /></Pressable><Text style={styles.title}>Learning access rules</Text></View>
    {loading ? <ActivityIndicator style={{ marginTop: 30 }} /> : error ? <View style={styles.card}><Text>{error}</Text><Pressable style={styles.button} onPress={() => void load()}><Text style={styles.white}>Retry</Text></Pressable></View> : <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.card}><Text style={styles.heading}>Skill prerequisites</Text><Text style={styles.note}>These rules apply only to this class. A skill never requires its own mastery. A prerequisite must reach 95%; module completion is a separate rule.</Text>
        {edges.map((edge, index) => <View key={`${edge.skill_id}:${edge.required_skill_id}`} style={styles.row}><Text style={{ flex: 1 }}>{skills.find(s => s.id === edge.skill_id)?.name || edge.skill_id} requires {skills.find(s => s.id === edge.required_skill_id)?.name || edge.required_skill_id}</Text><Pressable disabled={busy} onPress={() => void saveEdges(edges.filter((_, i) => i !== index))}><MaterialIcons name="close" size={20} color="#B3261E" /></Pressable></View>)}
        {!edges.length && <Text style={styles.note}>No skill prerequisites configured. First-time learning remains accessible under publication and release rules.</Text>}
        <Select label="Target skill" value={targetSkill} choices={skills} onChange={setTargetSkill} /><Select label="Required skill" value={requiredSkill} choices={skills.filter(s => s.id !== targetSkill)} onChange={setRequiredSkill} />
        <Pressable style={styles.button} disabled={busy || !targetSkill || !requiredSkill} onPress={() => void saveEdges([...edges, { skill_id: targetSkill, required_skill_id: requiredSkill }])}><Text style={styles.white}>Add prerequisite</Text></Pressable>
      </View>
      <View style={styles.card}><Text style={styles.heading}>Individual access</Text><Text style={styles.note}>Grant only the gates this student needs. Enrollment, school ownership, publication, assessment deadlines and answer rules remain enforced.</Text>
        <Select label="Student" value={studentId} choices={students} onChange={setStudentId} />
        <View style={styles.row}>{(['module', 'assignment'] as const).map(type => <Pressable key={type} style={styles.chip} onPress={() => { setTargetType(type); setTargetId(''); }}><Text style={{ color: targetType === type ? '#874723' : '#66717F' }}>{type === 'module' ? 'Module' : 'Homework'}</Text></Pressable>)}</View>
        <Select label="Target" value={targetId} choices={targetType === 'module' ? modules : assignments} onChange={setTargetId} />
        {gates.map(([code, label]) => <Pressable key={code} style={styles.row} accessibilityRole="checkbox" accessibilityState={{ checked: selectedGates.includes(code) }} onPress={() => setSelectedGates(current => current.includes(code) ? current.filter(g => g !== code) : [...current, code])}><MaterialIcons name={selectedGates.includes(code) ? 'check-box' : 'check-box-outline-blank'} size={21} color="#874723" /><Text>{label}</Text></Pressable>)}
        <Text style={styles.label}>Reason (at least 8 characters)</Text><TextInput style={styles.input} value={reason} onChangeText={setReason} multiline maxLength={500} placeholder="Explain why this student needs access" />
        <Text style={styles.label}>Expires after</Text><View style={styles.row}>{[1, 24, 168].map(value => <Pressable key={value} style={styles.chip} onPress={() => setHours(value)}><Text style={{ color: hours === value ? '#874723' : '#66717F' }}>{value === 1 ? '1 hour' : value === 24 ? '1 day' : '7 days'}</Text></Pressable>)}</View>
        <Pressable style={styles.button} disabled={busy || !studentId || !targetId || reason.trim().length < 8 || !selectedGates.length} onPress={() => void grant()}><Text style={styles.white}>Grant access</Text></Pressable>
      </View>
      <View style={styles.card}><Text style={styles.heading}>Recorded grants</Text>{!grants.length && <Text style={styles.note}>No grants recorded.</Text>}{grants.map(item => {
        const active = !item.revoked_at && Date.parse(item.expires_at) > Date.now();
        return <View key={item.id} style={styles.history}><Text style={styles.label}>{students.find(s => s.id === item.student_id)?.name || 'Former student'} · {active ? 'Active' : item.revoked_at ? 'Revoked' : 'Expired'}</Text><Text>{(item.module_id ? modules : assignments).find(t => t.id === (item.module_id || item.assignment_id))?.name || 'Learning content'}</Text><Text style={styles.note}>{item.reason} · {item.gates.join(', ')} · Expires {new Date(item.expires_at).toLocaleString()}</Text>{active && <Pressable disabled={busy} onPress={() => void revoke(item.id)}><Text style={{ color: '#B3261E', fontWeight: '700' }}>Revoke access</Text></Pressable>}</View>;
      })}</View>
    </ScrollView>}
  </MobileScreen>;
}
const styles = learningStyles({
  screen: { flex: 1, backgroundColor: '#F3F6FA' }, header: { padding: 20, paddingTop: 16, backgroundColor: '#FFF', flexDirection: 'row', alignItems: 'center', gap: 14 }, title: { fontSize: 20, fontWeight: '800', color: '#172B4D' }, content: { padding: 18, paddingBottom: 45 }, card: { padding: 18, backgroundColor: '#FFF', borderRadius: 18, marginBottom: 16 }, heading: { fontSize: 18, fontWeight: '800', color: '#172B4D', marginBottom: 8 }, note: { color: '#66717F', lineHeight: 21, marginVertical: 8 }, label: { fontWeight: '700', color: '#172B4D', marginVertical: 8 }, row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 }, field: { marginBottom: 8 }, select: { borderWidth: 1, borderColor: '#DDE3EA', borderRadius: 10, padding: 13, flexDirection: 'row', justifyContent: 'space-between' }, options: { padding: 12, backgroundColor: '#F3F6FA', borderRadius: 10 }, input: { borderWidth: 1, borderColor: '#DDE3EA', borderRadius: 10, padding: 14, minHeight: 70 }, button: { backgroundColor: '#874723', padding: 14, borderRadius: 12, alignItems: 'center', marginTop: 12 }, white: { color: '#FFF', fontWeight: '800' }, chip: { padding: 10, backgroundColor: '#F0F5FA', borderRadius: 9 }, history: { borderTopWidth: 1, borderColor: '#E8EDF3', paddingVertical: 12 },
}, 'teacher');

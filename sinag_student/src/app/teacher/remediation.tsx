import { MobileScreen, learningStyles } from '../../../../sinag_shared/mobileUI';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { SvgXml } from 'react-native-svg';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { RemediationPlan, recordedAccuracy, outcomeText } from '../../lib/remediation';

type Candidate = { attempt_id: string; skill_id: string; skill_name: string; student_name: string };
const newQuestion = { quest_name: '', problem_text: '', steps: [{ instruction: 'Enter your answer.', answer_plain: '', step_type: 'text_input', options: [] }], diagram_type: 'none' };

export default function TeacherRemediationScreen() {
  const { classId, studentId } = useLocalSearchParams<{ classId?: string; studentId?: string }>();
  const router = useRouter();
  const { teacher } = useAuth();
  const owner = useRef({ id: teacher?.user_id, epoch: 0 });
  if (owner.current.id !== teacher?.user_id) owner.current = { id: teacher?.user_id, epoch: owner.current.epoch + 1 };
  const [plans, setPlans] = useState<RemediationPlan[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editor, setEditor] = useState<{ planId: string; purpose: 'practice' | 'followup'; queueId?: string; payload: Record<string, any> } | null>(null);
  const [approved, setApproved] = useState<{ planId: string; choices: { id: string; name: string }[] } | null>(null);
  const load = useCallback(async () => {
    const userId = owner.current;
    setLoading(true); setError('');
    try {
      const [p, c] = await Promise.all([api.get('/remediations/', { params: { class_id: classId, student_id: studentId } }), api.get('/remediations/candidates/', { params: { class_id: classId, student_id: studentId } })]);
      if (owner.current !== userId) return;
      setPlans(p.data); setCandidates(c.data);
    } catch (e: any) { if (owner.current === userId) setError(e.response?.data?.detail || e.response?.data?.error || 'Could not load recorded remediation. Connect and refresh.'); }
    finally { if (owner.current === userId) setLoading(false); }
  }, [classId, studentId, teacher?.user_id]);
  useEffect(() => { setPlans([]); setCandidates([]); setEditor(null); setApproved(null); setBusy(false); setMessage(''); load(); }, [load]);
  useEffect(() => () => { owner.current = { id: undefined, epoch: owner.current.epoch + 1 }; }, []);
  const perform = async (work: () => Promise<unknown>, success: string) => {
    const userId = owner.current; setBusy(true); setError(''); setMessage('');
    try { await work(); if (owner.current !== userId) return; setMessage(success); setEditor(null); await load(); }
    catch (e: any) { if (owner.current === userId) setError(typeof e.response?.data?.detail === 'string' ? e.response.data.detail : e.response?.data?.error || JSON.stringify(e.response?.data || e.message)); }
    finally { if (owner.current === userId) setBusy(false); }
  };
  const button = (label: string, action: () => void, secondary = false) => <Pressable accessibilityRole="button" disabled={busy} onPress={action} style={[styles.button, secondary && styles.secondary, busy && { opacity: .5 }]}><Text style={[styles.buttonText, secondary && styles.secondaryText]}>{label}</Text></Pressable>;
  return <MobileScreen style={styles.screen}>
    <View style={styles.header}><Pressable accessibilityLabel="Back to class" onPress={() => router.back()}><MaterialIcons name="arrow-back" size={24} color="#17212B" /></Pressable><Text style={styles.heading}>Targeted practice & follow-up</Text></View>
    <ScrollView contentContainerStyle={styles.body}>
      <Text style={styles.copy}>Plans use recorded assessment gaps. Review the math, answers and skill alignment before approval. Approve both drafts, then release them to the named student. Reading an explanation does not resolve a gap.</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {message ? <Text style={styles.success}>{message}</Text> : null}
      {loading && <ActivityIndicator color="#874723" />}
      {button('Refresh recorded plans', load, true)}
      {!loading && !plans.length && !candidates.length && <Text style={styles.copy}>No confirmed assessment gaps are currently available for this class.</Text>}
      {candidates.map(c => <View style={styles.card} key={`${c.attempt_id}:${c.skill_id}`}><Text style={styles.title}>{c.student_name} · {c.skill_name}</Text><Text style={styles.copy}>A completed assessment recorded a skill needing practice.</Text>{button('Create recorded plan', () => perform(() => api.post('/remediations/', { attempt_id: c.attempt_id, skill_id: c.skill_id }), 'Plan created.'))}</View>)}
      {plans.map(plan => <View key={plan.id} style={styles.card}>
        <Text style={styles.title}>{plan.student_name} · {plan.skill_name}</Text>
        <Text style={styles.copy}>Status: {plan.state.replace(/_/g, ' ')}{plan.released_at ? ' · Released to this student only' : ''}</Text>
        <Text style={styles.copy}>Source independent accuracy: {recordedAccuracy(plan.baseline_independent)}</Text>
        <Text style={styles.copy}>Follow-up independent accuracy: {recordedAccuracy(plan.followup_independent)}</Text>
        <Text style={styles.copy}>{outcomeText(plan)}</Text>
        {plan.explanation ? <Text style={styles.copy} numberOfLines={4}>Advisory explanation: {plan.explanation}</Text> : null}
        {!plan.released_at && <>
          {button('Generate practice + new-question follow-up drafts', () => perform(() => api.post(`/remediations/${plan.id}/generate-drafts/`), 'Drafts are ready for review. Nothing has been assigned yet.'))}
          {button('Choose existing approved practice', () => perform(async () => {
            const requestedOwner = owner.current;
            const response = await api.get('/remediations/approved-practice/', { params: { skill_id: plan.skill_id } });
            if (owner.current !== requestedOwner) return;
            setApproved({ planId: plan.id, choices: response.data.filter((row: any) => !row.class_id || row.class_id === plan.class_id) });
          }, 'Approved practice choices loaded.'), true)}
          {(['practice', 'followup'] as const).map(purpose => {
            const draft = plan.drafts?.[purpose]; const status = plan.draft_status[purpose];
            return <View key={purpose} style={styles.draft}><Text style={styles.title}>{purpose === 'followup' ? 'New-question follow-up assessment' : 'Practice'} · {status || 'No draft'}</Text>
              {draft && <><Text style={styles.copy}>{draft.payload.quest_name}</Text><Text style={styles.copy}>{draft.payload.problem_text}</Text>
                {draft.payload.diagram_type === 'svg' && <View accessibilityLabel={draft.payload.diagram_alt_text} style={{ height: 220 }}><SvgXml xml={draft.payload.diagram_data} width="100%" height="100%" /><Text style={styles.copy}>{draft.payload.diagram_alt_text}</Text></View>}
                {(draft.payload.steps || []).map((step: any, i: number) => <Text key={i} style={styles.copy}>{i+1}. {step.instruction || 'Enter your answer.'} · Expected: {step.answer_plain || step.expected_display || step.regex}{step.options?.length ? ` · Choices: ${step.options.join(', ')}` : ''}</Text>)}
                <Text style={styles.copy}>{draft.generation_metadata?.sources?.length || 0} recorded source chunks · Grade {draft.generation_metadata?.grade ?? 'unavailable'}</Text>
                {status === 'pending' && <>{button(`Approve ${purpose}`, () => perform(() => api.post(`/teacher/review-queue/${draft.queue_id}/approve/`), 'Approved content saved to the private library. Release the plan when both drafts are approved.'))}
                  {button(`Edit ${purpose}`, () => setEditor({ planId: plan.id, purpose, queueId: draft.queue_id, payload: JSON.parse(JSON.stringify(draft.payload)) }), true)}
                  {button(`Reject ${purpose}`, () => perform(() => api.post(`/teacher/review-queue/${draft.queue_id}/reject/`), 'Rejected draft retained in history.'), true)}</>}
              </>}
              {(!draft || status === 'rejected') && button(`Write ${purpose} draft`, () => setEditor({ planId: plan.id, purpose, payload: JSON.parse(JSON.stringify(newQuestion)) }), true)}
            </View>;
          })}
          {plan.draft_status.practice === 'approved' && plan.draft_status.followup === 'approved' && button('Release approved plan to this student', () => perform(() => api.post(`/remediations/${plan.id}/release/`), 'Approved plan released to the named student. Follow-up unlocks after practice completion.'))}
        </>}
      </View>)}
      {approved && <View style={styles.card}><Text style={styles.title}>Choose approved same-skill practice</Text>
        {!approved.choices.length && <Text style={styles.copy}>No approved practice is available. You can write a practice draft without using AI.</Text>}
        {approved.choices.map(choice => button(choice.name, () => perform(() => api.post(`/remediations/${approved.planId}/attach-approved/`, { template_id: choice.id }), 'Previously approved practice selected. Follow-up still requires review.')))}
        {button('Close choices', () => setApproved(null), true)}</View>}
      {editor && <View style={styles.card}><Text style={styles.title}>Review and edit draft content</Text><Text style={styles.copy}>Keep the same skill. Follow-up must use a new problem. Write the exact expected answers in plain text.</Text>
        <Text style={styles.copy}>Title</Text><TextInput accessibilityLabel="Draft title" value={editor.payload.quest_name} onChangeText={quest_name => setEditor({ ...editor, payload: { ...editor.payload, quest_name } })} style={styles.input} />
        <Text style={styles.copy}>Problem</Text><TextInput accessibilityLabel="Draft problem" multiline value={editor.payload.problem_text} onChangeText={problem_text => setEditor({ ...editor, payload: { ...editor.payload, problem_text } })} style={[styles.input, { minHeight: 100 }]} />
        {(editor.payload.steps || []).map((step: any, index: number) => <View key={index} style={styles.draft}>
          <Text style={styles.copy}>Step {index+1} instruction</Text><TextInput accessibilityLabel={`Step ${index+1} instruction`} value={step.instruction || ''} onChangeText={instruction => setEditor({ ...editor, payload: { ...editor.payload, steps: editor.payload.steps.map((row: any, i: number) => i === index ? { ...row, instruction } : row) } })} style={styles.input} />
          <Text style={styles.copy}>Expected answer</Text><TextInput accessibilityLabel={`Step ${index+1} answer`} value={step.answer_plain || step.expected_display || ''} onChangeText={answer_plain => setEditor({ ...editor, payload: { ...editor.payload, steps: editor.payload.steps.map((row: any, i: number) => i === index ? { ...row, answer_plain, answer_latex: '', expected_display: answer_plain } : row) } })} style={styles.input} />
          {step.step_type === 'multiple_choice' && <><Text style={styles.copy}>Choices (one per line)</Text><TextInput accessibilityLabel={`Step ${index+1} choices`} multiline value={(step.options || []).join('\n')} onChangeText={text => setEditor({ ...editor, payload: { ...editor.payload, steps: editor.payload.steps.map((row: any, i: number) => i === index ? { ...row, options: text.split('\n').filter(Boolean) } : row) } })} style={styles.input} /></>}
        </View>)}
        {button('Add answer step', () => setEditor({ ...editor, payload: { ...editor.payload, steps: [...editor.payload.steps, { instruction: '', answer_plain: '', step_type: 'text_input', options: [] }] } }), true)}
        {editor.payload.steps.length > 1 && button('Remove last answer step', () => setEditor({ ...editor, payload: { ...editor.payload, steps: editor.payload.steps.slice(0, -1) } }), true)}
        {button('Save draft for review', () => perform(async () => {
          const payload = editor.payload;
          if (editor.queueId) await api.patch(`/teacher/review-queue/${editor.queueId}/update-content/`, { content_payload: payload });
          else await api.post(`/remediations/${editor.planId}/submit-drafts/`, { [editor.purpose]: payload });
        }, 'Draft saved. Teacher approval is still required.'))}
        {button('Cancel editing', () => setEditor(null), true)}
      </View>}
    </ScrollView>
  </MobileScreen>;
}
const styles = learningStyles({
  screen: { flex: 1, backgroundColor: '#F4F8FB' }, header: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 20, paddingTop: 16, backgroundColor: '#FFFFFF' }, heading: { fontSize: 19, fontWeight: '800', color: '#17212B', flex: 1 },
  body: { padding: 20, paddingBottom: 50, gap: 14 }, card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#E7EDF3', gap: 10 }, draft: { borderTopWidth: 1, borderTopColor: '#E7EDF3', paddingTop: 14, marginTop: 8, gap: 10 },
  title: { fontSize: 16, fontWeight: '800', color: '#17212B' }, copy: { fontSize: 14, lineHeight: 21, color: '#566474' }, button: { backgroundColor: '#874723', borderRadius: 12, padding: 14 }, secondary: { backgroundColor: '#F7EDDD' }, buttonText: { color: '#FFFFFF', fontWeight: '700', textAlign: 'center' }, secondaryText: { color: '#874723' }, error: { color: '#A12B33', backgroundColor: '#FFF0F0', padding: 14, borderRadius: 12 }, success: { color: '#25784B' }, input: { minHeight: 48, textAlignVertical: 'top', padding: 14, backgroundColor: '#F4F8FB', borderRadius: 12, color: '#17212B' },
}, 'teacher');

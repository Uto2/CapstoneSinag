import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { AppAlert as Alert } from './mobileUI';
import { AI_REQUEST_TIMEOUT_MS, type TeacherApi } from './teacherApi';
import TeacherMarkdownPreview, { formatTeacherError } from './TeacherMarkdownPreview';
import { HWButton, HWField, HWSheet, hw, deadlineIn, deadlineISO, localDeadline, type HomeworkQuiz, type HomeworkAssignment, type HomeworkQuestion } from './homeworkUI';

type Section = { id: string; name: string; grade_level: number };
const blankQuestion = (): HomeworkQuestion => ({ prompt: '', choices: ['', '', '', ''], correct_index: 0, explanation: '' });
const empty = (grade: number): HomeworkQuiz => ({ id: '', title: '', instructions: 'Choose the correct answer for each question.', questions: [blankQuestion()], grade_level: grade, ai_generated: false, approved_at: null });

export default function TeacherHomeworkManager({ api, classId, gradeLevel }: { api: TeacherApi; classId: string; gradeLevel: number }) {
  const [drafts, setDrafts] = useState<HomeworkQuiz[]>([]);
  const [assignments, setAssignments] = useState<HomeworkAssignment[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [skills, setSkills] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [all, setAll] = useState(false);
  const [draft, setDraft] = useState<HomeworkQuiz | null>(null);
  const [assigning, setAssigning] = useState<HomeworkQuiz | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [due, setDue] = useState(deadlineIn(7));
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [reviewed, setReviewed] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [skill, setSkill] = useState('');
  const [focus, setFocus] = useState('');
  const [count, setCount] = useState('5');
  const [detail, setDetail] = useState<HomeworkAssignment | null>(null);
  const [editingDue, setEditingDue] = useState('');
  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [d, a, c, s] = await Promise.all([api.get('/homework/'), api.get('/homework-assignments/'), api.get('/classes/'), api.get(`/classes/${classId}/skills/`)]);
      setDrafts(d.data); setAssignments(a.data); setSections(c.data.results ?? c.data); setSkills(s.data);
    } catch (e) { setError(formatTeacherError(e, 'Could not load homework. Please retry.')); }
    finally { setLoading(false); }
  }, [api, classId]);
  useEffect(() => { void refresh(); }, [refresh]);
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await work(); }
    catch (e) { Alert.alert('Homework', e instanceof Error && !('response' in e) ? e.message : formatTeacherError(e, 'Please try again.')); }
    finally { setBusy(false); }
  };
  const openAssign = (value: HomeworkQuiz) => {
    setAssigning(value); setSelected([classId]); setDue(deadlineIn(7)); setOverrides({}); setReviewed(false);
  };
  const save = () => run(async () => {
    if (!draft) return;
    const payload = { title: draft.title, instructions: draft.instructions, questions: draft.questions, grade_level: draft.grade_level };
    const result = draft.id ? await api.patch(`/homework/${draft.id}/`, payload) : await api.post('/homework/', payload);
    setDraft(null); await refresh(); openAssign(result.data);
  });
  const changeQuestion = (index: number, patch: Partial<HomeworkQuestion>) => setDraft(previous => previous ? { ...previous, questions: previous.questions.map((q, i) => i === index ? { ...q, ...patch } : q) } : null);
  const already = (id: string) => assignments.some(a => a.homework_id === assigning?.id && a.class_id === id);
  const targets = selected.filter(id => sections.some(s => s.id === id && s.grade_level === assigning?.grade_level) && !already(id));
  const publish = () => run(async () => {
    if (!assigning || !reviewed || !targets.length) return;
    await api.post(`/homework/${assigning.id}/assign/`, { reviewed, targets: targets.map(id => ({ class_id: id, due_date: deadlineISO(overrides[id] || due) })) });
    setAssigning(null); await refresh();
  });
  const generate = () => run(async () => {
    if (!skill || !/^([1-9]|10)$/.test(count)) throw new Error('Choose a topic and a question count from 1 to 10.');
    const { data } = await api.post('/homework/generate/', { class_id: classId, skill_id: skill, focus, question_count: Number(count) }, { timeout: AI_REQUEST_TIMEOUT_MS });
    setAiOpen(false); setDraft(data); await refresh();
  });
  const openDetail = (id: string) => run(async () => {
    const { data } = await api.get(`/homework-assignments/${id}/`); setDetail(data); setEditingDue(localDeadline(new Date(data.due_date)));
  });
  const updateAssignment = (patch: object) => run(async () => {
    if (!detail) return;
    await api.patch(`/homework-assignments/${detail.id}/`, patch);
    const { data } = await api.get(`/homework-assignments/${detail.id}/`); setDetail(data); await refresh();
  });
  return <ScrollView contentContainerStyle={hw.page}>
    <Text style={hw.title}>Homework</Text>
    <Text style={hw.copy}>Create a quiz or generate one with AI. Answers are graded automatically; homework scores do not change BKT mastery or XP.</Text>
    <View style={hw.row}>
      <HWButton title="Create homework" disabled={busy} onPress={() => setDraft(empty(gradeLevel))} />
      <HWButton title="Generate with AI" disabled={busy} onPress={() => setAiOpen(true)} />
      <HWButton title="Refresh" disabled={busy || loading} onPress={() => void refresh()} />
    </View>
    {(loading || busy) && <ActivityIndicator />}{!!error && <Text accessibilityRole="alert" style={hw.error}>{error}</Text>}
    <View style={hw.row}><Text style={hw.title}>Assigned homework</Text><HWButton title={all ? 'Show this class' : 'Show all my classes'} onPress={() => setAll(!all)} /></View>
    {assignments.filter(a => all || a.class_id === classId).map(a => <View key={a.id} style={hw.card}>
      <Text style={hw.title}>{a.title}</Text><Text style={hw.copy}>{a.class_name} · {a.is_active ? 'Open' : 'Closed'} · Due {new Date(a.due_date).toLocaleString()}</Text>
      <Text style={hw.copy}>{a.completed}/{a.total} completed · {a.question_count} questions</Text><HWButton title="View scores & manage" disabled={busy} onPress={() => void openDetail(a.id)} />
    </View>)}
    {!assignments.some(a => all || a.class_id === classId) && <Text style={hw.copy}>No homework assigned yet.</Text>}
    <Text style={hw.title}>My homework library</Text>
    {drafts.filter(d => all || d.grade_level === gradeLevel).map(d => <View key={d.id} style={hw.card}>
      <Text style={hw.title}>{d.title}</Text><Text style={hw.copy}>Grade {d.grade_level} · {d.questions.length} questions · {d.approved_at ? 'Reviewed' : 'Draft'}{d.ai_generated ? ' · AI-assisted' : ''}</Text>
      <View style={hw.row}>
        {!d.approved_at && <HWButton title="Edit draft" onPress={() => setDraft(d)} disabled={busy} />}
        <HWButton title="Review & assign" onPress={() => openAssign(d)} disabled={busy} />
        <HWButton title="Copy as new draft" onPress={() => setDraft({ ...d, id: '', approved_at: null })} disabled={busy} />
      </View>
    </View>)}
    <HWSheet visible={!!draft} title="Create homework quiz" busy={busy} onClose={() => setDraft(null)}>
      {draft && <>
        <Text style={hw.copy}>Grade {draft.grade_level}. Add four choices per question and select the correct answer.</Text>
        <HWField label="Title" value={draft.title} onChange={title => setDraft({ ...draft, title })} disabled={busy} />
        <HWField label="Instructions" value={draft.instructions} onChange={instructions => setDraft({ ...draft, instructions })} multiline disabled={busy} />
        {draft.questions.map((q, i) => <View key={i} style={hw.card}>
          <HWField label={`Question ${i + 1}`} value={q.prompt} onChange={prompt => changeQuestion(i, { prompt })} multiline disabled={busy} />
          {q.choices.map((choice, j) => <View key={j}>
            <HWField label={`Choice ${String.fromCharCode(65 + j)}`} value={choice} disabled={busy} onChange={value => changeQuestion(i, { choices: q.choices.map((c, k) => k === j ? value : c) })} />
            <Pressable accessibilityRole="radio" accessibilityState={{ checked: q.correct_index === j }} disabled={busy} onPress={() => changeQuestion(i, { correct_index: j })} style={hw.button}><Text style={hw.buttonText}>{q.correct_index === j ? '● Correct answer' : '○ Mark as correct'}</Text></Pressable>
          </View>)}
          <HWField label="Explanation shown after answering (optional)" value={q.explanation || ''} onChange={explanation => changeQuestion(i, { explanation })} multiline disabled={busy} />
          <HWButton title="Remove question" disabled={busy || draft.questions.length <= 1} onPress={() => setDraft({ ...draft, questions: draft.questions.filter((_, index) => index !== i) })} />
        </View>)}
        <HWButton title="Add question" disabled={busy || draft.questions.length >= 20} onPress={() => setDraft({ ...draft, questions: [...draft.questions, blankQuestion()] })} />
        <HWButton title="Save draft & review" onPress={() => void save()} disabled={busy || !draft.title.trim()} />
      </>}
    </HWSheet>
    <HWSheet visible={aiOpen} title="Generate homework with AI" busy={busy} onClose={() => setAiOpen(false)}>
      <Text style={hw.copy}>Choose a topic. AI creates multiple-choice questions and an answer key for you to review before assigning.</Text>
      {skills.map(s => <Pressable key={s.id} accessibilityRole="radio" accessibilityState={{ checked: skill === s.id }} disabled={busy} onPress={() => setSkill(s.id)} style={hw.button}><Text style={hw.buttonText}>{skill === s.id ? '●' : '○'} {s.name}</Text></Pressable>)}
      <HWField label="Number of questions (1–10)" value={count} onChange={setCount} disabled={busy} />
      <HWField label="Teacher preferences (optional)" value={focus} onChange={setFocus} multiline disabled={busy} />
      <HWButton title={busy ? 'Generating draft…' : 'Generate draft'} onPress={() => void generate()} disabled={busy || !skill} />
    </HWSheet>
    <HWSheet visible={!!assigning} title="Review & assign homework" busy={busy} onClose={() => setAssigning(null)}>
      {assigning && <><Text style={hw.title}>{assigning.title}</Text><TeacherMarkdownPreview content={assigning.instructions} />
        {assigning.questions.map((q, i) => <View key={i} style={hw.card}><Text style={hw.label}>Question {i + 1}</Text><TeacherMarkdownPreview content={q.prompt} />
          {q.choices.map((c, j) => <Text key={j} style={hw.copy}>{String.fromCharCode(65 + j)}. {c}{q.correct_index === j ? ' ✓ Correct' : ''}</Text>)}
          {!!q.explanation && <TeacherMarkdownPreview content={q.explanation} />}
        </View>)}
        {sections.filter(s => s.grade_level === assigning.grade_level).map(s => <View key={s.id} style={hw.card}>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: targets.includes(s.id), disabled: already(s.id) || busy }} disabled={already(s.id) || busy}
            onPress={() => setSelected(ids => ids.includes(s.id) ? ids.filter(id => id !== s.id) : [...ids, s.id])}><Text style={hw.buttonText}>{already(s.id) ? 'Already assigned' : targets.includes(s.id) ? '☑' : '☐'} {s.name}</Text></Pressable>
          {targets.includes(s.id) && <HWField label={`Optional deadline for ${s.name} (YYYY-MM-DD HH:mm)`} value={overrides[s.id] || ''} onChange={value => setOverrides(prev => ({ ...prev, [s.id]: value }))} disabled={busy} />}
        </View>)}
        <HWField label="Shared deadline (local YYYY-MM-DD HH:mm)" value={due} onChange={setDue} disabled={busy} />
        <View style={hw.row}>{[1, 3, 7, 14].map(days => <HWButton key={days} title={`In ${days} days`} onPress={() => setDue(deadlineIn(days))} disabled={busy} />)}</View>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: reviewed }} disabled={busy} onPress={() => setReviewed(!reviewed)} style={hw.button}><Text style={hw.buttonText}>{reviewed ? '☑' : '☐'} I checked the questions and correct answers.</Text></Pressable>
        <HWButton title={`Assign to ${targets.length} section(s)`} onPress={() => void publish()} disabled={busy || !reviewed || !targets.length} />
      </>}
    </HWSheet>
    <HWSheet visible={!!detail} title={detail?.title || 'Homework results'} busy={busy} onClose={() => setDetail(null)}>
      {detail && <><Text style={hw.copy}>{detail.class_name} · {detail.is_active ? 'Open' : 'Closed'} · {detail.completed}/{detail.total} completed</Text>
        <HWField label="Deadline (local YYYY-MM-DD HH:mm)" value={editingDue} onChange={setEditingDue} disabled={busy} />
        <HWButton title="Save deadline" disabled={busy} onPress={() => void run(async () => {
          await api.patch(`/homework-assignments/${detail.id}/`, { due_date: deadlineISO(editingDue) });
          const { data } = await api.get(`/homework-assignments/${detail.id}/`); setDetail(data); await refresh();
        })} />
        <HWButton title={detail.is_active ? 'Close homework' : 'Reopen homework'} disabled={busy} onPress={() => Alert.alert(detail.is_active ? 'Close homework?' : 'Reopen homework?', 'Saved answers and scores will be kept.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Confirm', onPress: () => void updateAssignment({ is_active: !detail.is_active }) },
        ])} />
        <Text style={hw.title}>Auto-graded results</Text>
        {detail.results?.map(r => <View key={r.id} style={hw.card}><Text style={hw.label}>{r.student_name}</Text>
          <Text style={hw.copy}>{r.completed_at ? `${r.correct_count}/${r.total} correct · ${r.score}%${r.late ? ' · Late' : ''}` : `In progress · ${r.answers.length}/${r.total} answered`}</Text>
          {r.answers.map(a => <Text key={a.question_index} style={hw.copy}>Q{a.question_index + 1}: {String.fromCharCode(65 + a.choice_index)} · {a.correct ? 'Correct' : 'Incorrect'}</Text>)}
        </View>)}
        <Text style={hw.title}>Not started</Text>{detail.not_started?.map(s => <Text key={s.id} style={hw.copy}>{s.name}</Text>)}
      </>}
    </HWSheet>
  </ScrollView>;
}

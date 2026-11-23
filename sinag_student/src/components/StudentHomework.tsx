import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import api from '../lib/api';
import { HWButton, HWSheet, hw, type HomeworkAssignment } from '../../../sinag_shared/homeworkUI';
import TeacherMarkdownPreview, { formatTeacherError } from '../../../sinag_shared/TeacherMarkdownPreview';
import { AppAlert as Alert } from '../../../sinag_shared/mobileUI';

export default function StudentHomework() {
  const [items, setItems] = useState<HomeworkAssignment[]>([]);
  const [selected, setSelected] = useState<HomeworkAssignment | null>(null);
  const [busy, setBusy] = useState(false);
  const answering = useRef(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try { const { data } = await api.get('/homework-assignments/'); setItems(data); }
    catch (e) { setError(formatTeacherError(e, 'Could not load homework. Connect and retry.')); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const open = async (item: HomeworkAssignment) => {
    if (busy) return;
    setBusy(true);
    try { const { data } = await api.get(`/homework-assignments/${item.id}/`); setSelected(data); }
    catch (e) { Alert.alert('Homework', formatTeacherError(e)); }
    finally { setBusy(false); }
  };
  const answer = async (choice: number) => {
    if (!selected || answering.current) return;
    answering.current = true; setBusy(true);
    try {
      const { data } = await api.post(`/homework-assignments/${selected.id}/answer/`, {
        question_index: selected.result?.answers.length || 0, choice_index: choice,
      }, { _requireOnline: true });
      setSelected(data); setItems(previous => previous.map(row => row.id === data.id ? data : row));
    } catch (e) {
      Alert.alert('Could not record answer', formatTeacherError(e, 'Reconnect and retry. Your previous answers are saved.'));
      // A lost response may already have saved the answer; resume from the server.
      try {
        const { data } = await api.get(`/homework-assignments/${selected.id}/`);
        setSelected(data); setItems(rows => rows.map(row => row.id === data.id ? data : row));
      } catch {}
    } finally { answering.current = false; setBusy(false); }
  };
  const index = selected?.result?.answers.length || 0;
  const question = selected?.questions?.[index];
  const previous = selected?.result?.answers[index - 1];
  return <ScrollView contentContainerStyle={hw.page}>
    <View style={hw.row}><Text style={hw.title}>Homework</Text><HWButton title="Refresh" onPress={() => void refresh()} disabled={busy || loading} /></View>
    <Text style={hw.copy}>Answer your teacher’s quiz. Each answer is checked automatically, and your score is saved when you finish.</Text>
    {(loading || busy) && <ActivityIndicator />}{!!error && <Text accessibilityRole="alert" style={hw.error}>{error}</Text>}
    {!loading && !error && !items.length && <Text style={hw.copy}>No homework assigned yet.</Text>}
    {items.map(item => <View key={item.id} style={hw.card}>
      <Text style={hw.title}>{item.title}</Text><Text style={hw.copy}>{item.class_name} · {item.question_count} questions · Due {new Date(item.due_date).toLocaleString()}</Text>
      <Text style={hw.copy}>{item.result?.completed_at ? `Completed · ${item.result.correct_count}/${item.result.total} correct · ${item.result.score}%` : !item.is_active ? 'Closed' : item.result ? `In progress · ${item.result.answers.length}/${item.question_count} answered` : 'Not started'}</Text>
      <HWButton title={item.result?.completed_at ? 'View score & answers' : item.result ? 'Continue homework' : 'Open homework'} onPress={() => void open(item)} disabled={busy} />
    </View>)}
    <HWSheet visible={!!selected} title={selected?.title || 'Homework'} busy={busy} onClose={() => setSelected(null)}>
      {selected && <>
        <Text style={hw.copy}>{selected.class_name} · Due {new Date(selected.due_date).toLocaleString()}{!selected.is_active ? ' · Closed' : ''}</Text>
        <TeacherMarkdownPreview content={selected.instructions} />
        {selected.result?.completed_at ? <>
          <Text style={hw.title}>Finished! {selected.result.correct_count}/{selected.result.total} correct · {selected.result.score}%</Text>
          <Text style={hw.copy}>Your score was saved automatically. Homework scores are separate from skill mastery.</Text>
          {selected.result.answers.map(a => <View key={a.question_index} style={hw.card}>
            <TeacherMarkdownPreview content={selected.questions?.[a.question_index]?.prompt || ''} />
            <Text style={hw.copy}>Your answer: {selected.questions?.[a.question_index]?.choices[a.choice_index]} · {a.correct ? 'Correct' : 'Incorrect'}</Text>
            {!a.correct && <Text style={hw.copy}>Correct answer: {selected.questions?.[a.question_index]?.choices[a.correct_index]}</Text>}
            {!!a.explanation && <TeacherMarkdownPreview content={a.explanation} />}
          </View>)}
        </> : <>
          {previous && <View style={hw.card}><Text style={hw.label}>Question {index}: {previous.correct ? 'Correct!' : 'Incorrect'}</Text>
            {!previous.correct && <Text style={hw.copy}>Correct answer: {selected.questions?.[index - 1]?.choices[previous.correct_index]}</Text>}
            {!!previous.explanation && <TeacherMarkdownPreview content={previous.explanation} />}
          </View>}
          {question && selected.is_active ? <View key={index} style={hw.card}>
            <Text style={hw.title}>Question {index + 1} of {selected.question_count}</Text>
            <TeacherMarkdownPreview content={question.prompt} />
            <Text style={hw.copy}>Tap your answer to record it and continue. Recorded answers cannot be changed.</Text>
            {question.choices.map((choice, i) => <HWButton key={i} title={`${String.fromCharCode(65 + i)}. ${choice}`} onPress={() => void answer(i)} disabled={busy} />)}
          </View> : <Text style={hw.copy}>Your teacher has closed this homework. Saved answers are kept.</Text>}
        </>}
      </>}
    </HWSheet>
  </ScrollView>;
}

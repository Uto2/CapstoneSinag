import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { FormSheet, SheetBackdrop } from './mobileUI';

export type HomeworkQuestion = { prompt: string; choices: string[]; correct_index?: number; explanation?: string };
export type HomeworkQuiz = { id: string; title: string; instructions: string; questions: HomeworkQuestion[]; grade_level: number; ai_generated: boolean; approved_at: string | null };
export type HomeworkAnswer = { question_index: number; choice_index: number; correct: boolean; correct_index: number; explanation: string };
export type HomeworkResult = { id: string; student_id: string; student_name: string; answers: HomeworkAnswer[]; correct_count: number; total: number; score: number | null; completed_at: string | null; late: boolean };
export type HomeworkAssignment = { id: string; homework_id: string; title: string; instructions: string; questions?: HomeworkQuestion[];
  class_id: string; class_name: string; grade_level: number; due_date: string; is_active: boolean; completed?: number; total?: number; question_count: number;
  results?: HomeworkResult[]; not_started?: { id: string; name: string }[]; result?: HomeworkResult | null };
export const localDeadline = (date: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
export const deadlineIn = (days: number) => { const date = new Date(); date.setDate(date.getDate() + days); return localDeadline(date); };
export function deadlineISO(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) throw new Error('Use YYYY-MM-DD HH:mm for the deadline, in your local time.');
  const [, y, m, d, h, min] = match.map(Number);
  const date = new Date(y, m - 1, d, h, min);
  if (localDeadline(date) !== value.trim()) throw new Error('Enter a valid date and time.');
  return date.toISOString();
}
export function HWButton({ title, onPress, disabled = false }: { title: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[hw.button, disabled && { opacity: 0.45 }]}><Text style={hw.buttonText}>{title}</Text></Pressable>;
}
export function HWField({ label, value, onChange, multiline = false, disabled = false }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean; disabled?: boolean }) {
  return <View><Text style={hw.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} editable={!disabled} multiline={multiline} style={[hw.input, multiline && { minHeight: 130, textAlignVertical: 'top' }]} /></View>;
}
export function HWSheet({ visible, title, onClose, busy = false, children }: { visible: boolean; title: string; onClose: () => void; busy?: boolean; children: React.ReactNode }) {
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={() => { if (!busy) onClose(); }}>
    <SheetBackdrop style={hw.overlay}><FormSheet style={hw.sheet}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
      <View style={hw.row}><Text style={hw.title}>{title}</Text><HWButton title="Close" disabled={busy} onPress={onClose} /></View>{children}
    </ScrollView></FormSheet></SheetBackdrop>
  </Modal>;
}
export const hw = StyleSheet.create({
  page: { padding: 18, gap: 16 }, card: { backgroundColor: '#FFFFFF', borderColor: '#E2D7CB', borderWidth: 1, borderRadius: 14, padding: 16, gap: 12 },
  title: { fontSize: 18, fontWeight: '700', color: '#332C29', flexShrink: 1 }, copy: { fontSize: 14, lineHeight: 21, color: '#655950' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, label: { fontSize: 13, fontWeight: '600', color: '#483D35' },
  button: { backgroundColor: '#F2E9DF', borderRadius: 9, paddingHorizontal: 14, paddingVertical: 12 }, buttonText: { color: '#6B3046', fontWeight: '700' },
  input: { borderColor: '#BDB0A4', borderWidth: 1, borderRadius: 8, padding: 12, color: '#332C29', backgroundColor: '#FFFFFF', marginTop: 6 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }, sheet: { maxHeight: '92%', padding: 22, backgroundColor: '#FFFBF6', borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  error: { color: '#A52626', fontSize: 14 },
});

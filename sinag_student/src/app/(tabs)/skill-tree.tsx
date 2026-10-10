import { LightArt, light } from '../../../../sinag_shared/mobileUI';
import TermStrip, { TermRelease } from '../../components/TermStrip';
import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, TouchableOpacity, RefreshControl } from 'react-native';
import StudentScreen from '../../components/StudentScreen';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import api from '../../lib/api';
import CurriculumPathNode from '../../components/CurriculumPathNode';

type LessonModule = {
  id: string;
  title: string;
  description: string;
  order: number;
  skill_name: string;
  term_number?: number;
  unlock_at: string | null;
  prerequisite_id: string | null;
  is_locked: boolean;
  lock_reason: string | null;
  availability?: import('../../lib/availability').Availability;
  total_items: number;
  completed_items: number;
  is_complete: boolean;
};

type ModuleLibrary = {
  terms?: TermRelease[];
  class_name: string;
  grade_level: number;
  modules: LessonModule[];
};

export default function SkillTreeScreen() {
  const router = useRouter();
  const [selectedTerm, setSelectedTerm] = useState<number | null>(null);
  const [library, setLibrary] = useState<ModuleLibrary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get<ModuleLibrary>('/classes/my-lesson-modules/');
      setLibrary(data);
    } catch (e: any) {
      setError(e.response?.data?.error || 'Unable to load your curriculum path.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    load();
  }, [load]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const modules = library?.modules.filter(m => selectedTerm === null || m.term_number === selectedTerm) ?? [];
  return <StudentScreen edges={['top', 'left', 'right']}>
    <View style={styles.header}><View style={{ flex: 1 }}><Text style={styles.title}>Skill Tree</Text><Text style={styles.subtitle}>{library ? `Grade ${library.grade_level} · ${library.class_name}` : 'Your learning path'}</Text></View><LightArt kind="path" size={80} /></View>
    {loading ? <View style={styles.center}><ActivityIndicator color={light.student} /><Text style={styles.subtitle}>Loading your path…</Text></View> : error ? <View style={styles.center}><Text style={styles.subtitle}>{error}</Text><TouchableOpacity style={styles.retry} onPress={load}><Text style={{ color: '#FFF', fontWeight: '700' }}>Try again</Text></TouchableOpacity></View> : <ScrollView contentContainerStyle={{ paddingBottom: 24 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={light.student} />}>
      <TermStrip terms={library?.terms} selected={selectedTerm} onSelect={setSelectedTerm} />
      <View style={styles.note}><Text style={styles.noteTitle}>Your next steps</Text><Text style={styles.subtitle}>Modules follow your teacher’s curriculum order. Completion and 95% skill mastery are separate; each lock explains the requirements.</Text></View>
      {modules.length ? modules.map((mod, idx) => <CurriculumPathNode key={mod.id} module={mod} index={idx} isLast={idx === modules.length - 1} onPress={() => router.push({ pathname: '/curriculum/module/[moduleId]', params: { moduleId: mod.id } } as any)} />) : <View style={styles.note}><Text style={styles.noteTitle}>No published modules yet</Text><Text style={styles.subtitle}>Your teacher’s modules will appear here when published.</Text></View>}
    </ScrollView>}
  </StudentScreen>;
}
const styles = StyleSheet.create({ header: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4, flexDirection: 'row', alignItems: 'center', gap: 10 }, title: { color: light.ink, fontSize: 24, fontWeight: '700' }, subtitle: { color: light.muted, fontSize: 13, lineHeight: 20, marginTop: 5 }, center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }, retry: { marginTop: 16, backgroundColor: light.student, borderRadius: 14, padding: 14, minHeight: 48 }, note: { margin: 18, marginTop: 4, padding: 16, backgroundColor: light.surface, borderWidth: 1, borderColor: light.border, borderRadius: 18 }, noteTitle: { color: light.ink, fontWeight: '700', fontSize: 16 } });

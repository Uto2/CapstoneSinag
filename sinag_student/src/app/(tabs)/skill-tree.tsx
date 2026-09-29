import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
  unlock_at: string | null;
  prerequisite_id: string | null;
  is_locked: boolean;
  lock_reason: 'date' | 'prerequisite' | null;
  total_items: number;
  completed_items: number;
  is_complete: boolean;
};

type ModuleLibrary = {
  class_name: string;
  grade_level: number;
  modules: LessonModule[];
};

export default function SkillTreeScreen() {
  const router = useRouter();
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

  const total = library?.modules.length ?? 0;
  const completed = library?.modules.filter(m => m.is_complete).length ?? 0;

  return (
    <SafeAreaView style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTitles}>
          <Text style={styles.headerTitle}>Learning Path</Text>
          <Text style={styles.headerSub}>
            {library ? `Grade ${library.grade_level} · ${library.class_name}` : 'Your Curriculum'}
          </Text>
        </View>
        <View style={styles.headerBadge}>
          <MaterialIcons name="local-fire-department" size={16} color="#fbbf24" />
          <Text style={styles.headerBadgeText}>{completed}/{total}</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0061a5" />
          <Text style={styles.loadingText}>Mapping your journey…</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <MaterialIcons name="map" size={64} color="#cbd5e1" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={load}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView 
          style={styles.scrollView} 
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#0061a5" />}
        >
          {library?.modules.map((mod, i) => (
            <CurriculumPathNode
              key={mod.id}
              module={mod as any}
              index={i}
              isLast={i === library.modules.length - 1}
              onPress={() => router.push({ pathname: '/curriculum/module/[moduleId]', params: { moduleId: mod.id } } as any)}
            />
          ))}

          {library?.modules.length === 0 && (
            <View style={styles.center}>
              <MaterialIcons name="flag" size={64} color="#e2e8f0" />
              <Text style={styles.errorText}>No journey mapped out yet.</Text>
            </View>
          )}

          {/* End of Path Goal */}
          {library && library.modules.length > 0 && (
            <View style={styles.endGoal}>
              <MaterialIcons name="emoji-events" size={48} color="#cbd5e1" />
              <Text style={styles.endGoalText}>More adventures coming soon!</Text>
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16,
    backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
    zIndex: 10,
  },
  headerTitles: { flex: 1 },
  headerTitle: { fontSize: 24, fontWeight: '900', color: '#0f172a', letterSpacing: -0.5 },
  headerSub: { fontSize: 13, color: '#64748b', marginTop: 2, fontWeight: '600' },
  headerBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#fffbeb', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8,
    borderWidth: 1, borderColor: '#fde68a',
  },
  headerBadgeText: { fontSize: 13, fontWeight: '800', color: '#b45309' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  loadingText: { marginTop: 12, color: '#64748b', fontSize: 14, fontWeight: '600' },
  errorText: { fontSize: 15, fontWeight: '700', color: '#1e293b', textAlign: 'center', marginTop: 16 },
  retryBtn: { marginTop: 16, backgroundColor: '#0061a5', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999 },
  retryText: { color: '#fff', fontWeight: '800' },

  scrollView: { flex: 1 },
  scrollContent: {
    paddingVertical: 40,
    alignItems: 'center',
    position: 'relative',
  },
  
  // Fake path line down the middle
  pathLine: {
    position: 'absolute',
    top: 40,
    bottom: 80,
    width: 6,
    backgroundColor: '#e2e8f0',
    borderRadius: 3,
    zIndex: -1,
  },

  endGoal: {
    alignItems: 'center',
    marginTop: 40,
    padding: 20,
    opacity: 0.6,
  },
  endGoalText: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '700',
    color: '#94a3b8',
  },
});

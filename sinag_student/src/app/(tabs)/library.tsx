import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator, RefreshControl, ScrollView,
  StyleSheet, Text, TouchableOpacity, View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import api from '../../lib/api';

// ── Types ─────────────────────────────────────────────────────────────────────
type ItemType = 'note' | 'ai_lesson' | 'activity' | 'resource' | 'poll';

type LessonItem = {
  id: string;
  title: string;
  type: ItemType;
  order: number;
  resource_url: string;
  quest_id: string | null;
  is_completed: boolean;
};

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
  items: LessonItem[];
};

type ModuleLibrary = {
  class_id: string;
  class_name: string;
  grade_level: number;
  modules: LessonModule[];
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const ITEM_ICONS: Record<ItemType, { name: string; color: string; bg: string }> = {
  note:      { name: 'menu-book',   color: '#0061a5', bg: '#dbeafe' },
  ai_lesson: { name: 'auto-awesome', color: '#7c3aed', bg: '#ede9fe' },
  activity:  { name: 'sports-esports', color: '#c2410c', bg: '#ffedd5' },
  resource:  { name: 'link',        color: '#047857', bg: '#d1fae5' },
  poll:      { name: 'poll',        color: '#b45309', bg: '#fef3c7' },
};

function ProgressRing({ pct }: { pct: number }) {
  const size = 44;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = circ * Math.min(pct, 1);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {/* Track */}
      <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: stroke, borderColor: '#e2e8f0' }]} />
      {/* Fill — approximated with opacity + solid border */}
      <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: stroke, borderColor: '#0061a5', opacity: pct }]} />
      <Text style={{ fontSize: 10, fontWeight: '900', color: '#0061a5' }}>{Math.round(pct * 100)}%</Text>
    </View>
  );
}

function timeUntil(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  if (diff <= 0) return 'soon';
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  if (days > 0) return `${days}d ${hours}h`;
  return `${hours}h`;
}

// ── Module Card ───────────────────────────────────────────────────────────────
function ModuleCard({ module, onPress }: { module: LessonModule; onPress: () => void }) {
  const pct = module.total_items > 0 ? module.completed_items / module.total_items : 0;

  if (module.is_locked) {
    return (
      <View style={styles.cardLocked}>
        <View style={styles.lockIcon}>
          <MaterialIcons name="lock" size={22} color="#94a3b8" />
        </View>
        <View style={styles.cardBody}>
          <Text style={styles.cardTitle} numberOfLines={1}>{module.title}</Text>
          <Text style={styles.cardSkill}>{module.skill_name}</Text>
          <View style={styles.lockBadge}>
            <MaterialIcons
              name={module.lock_reason === 'date' ? 'schedule' : 'lock-outline'}
              size={12}
              color="#64748b"
            />
            <Text style={styles.lockBadgeText}>
              {module.lock_reason === 'date' && module.unlock_at
                ? `Unlocks in ${timeUntil(module.unlock_at)}`
                : 'Complete previous module first'}
            </Text>
          </View>
        </View>
      </View>
    );
  }

  return (
    <TouchableOpacity style={[styles.card, module.is_complete && styles.cardComplete]} onPress={onPress} activeOpacity={0.85}>
      {module.is_complete ? (
        <View style={[styles.progressArea, { backgroundColor: '#dcfce7' }]}>
          <MaterialIcons name="check-circle" size={28} color="#16a34a" />
        </View>
      ) : (
        <View style={styles.progressArea}>
          <ProgressRing pct={pct} />
        </View>
      )}
      <View style={styles.cardBody}>
        <Text style={styles.cardTitle} numberOfLines={2}>{module.title}</Text>
        <Text style={styles.cardSkill}>{module.skill_name}</Text>
        <View style={styles.itemMeta}>
          <Text style={styles.itemCount}>{module.completed_items}/{module.total_items} items</Text>
          {/* Type badges */}
          <View style={styles.typeBadges}>
            {(['note', 'ai_lesson', 'activity', 'resource', 'poll'] as ItemType[])
              .filter(t => module.items.some(i => i.type === t))
              .map(t => {
                const cfg = ITEM_ICONS[t];
                return (
                  <View key={t} style={[styles.typeBadge, { backgroundColor: cfg.bg }]}>
                    <MaterialIcons name={cfg.name as any} size={10} color={cfg.color} />
                  </View>
                );
              })}
          </View>
        </View>
      </View>
      <MaterialIcons name="chevron-right" size={22} color="#94a3b8" />
    </TouchableOpacity>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────
export default function LibraryScreen() {
  const router = useRouter();
  const [library, setLibrary] = useState<ModuleLibrary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (refresh = false) => {
    refresh ? setRefreshing(true) : setLoading(true);
    setError('');
    try {
      const { data } = await api.get<ModuleLibrary>('/classes/my-lesson-modules/');
      setLibrary(data);
    } catch (e: any) {
      setError(e.response?.data?.error || 'Unable to load your curriculum.');
      setLibrary(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const total = library?.modules.length ?? 0;
  const completed = library?.modules.filter(m => m.is_complete).length ?? 0;

  return (
    <SafeAreaView style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Curriculum</Text>
          <Text style={styles.headerSub}>
            {library ? `Grade ${library.grade_level} · ${library.class_name}` : 'Your assigned modules'}
          </Text>
        </View>
        {library && (
          <View style={styles.overallBadge}>
            <Text style={styles.overallNum}>{completed}/{total}</Text>
            <Text style={styles.overallLabel}>done</Text>
          </View>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0061a5" />
          <Text style={styles.loadingText}>Loading curriculum…</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <MaterialIcons name="menu-book" size={64} color="#cbd5e1" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => load()}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.list}
          contentContainerStyle={{ paddingBottom: 120, paddingTop: 8 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
        >
          {/* Class banner */}
          <View style={styles.banner}>
            <View>
              <Text style={styles.bannerLabel}>YOUR GRADE</Text>
              <Text style={styles.bannerGrade}>Grade {library?.grade_level}</Text>
              <Text style={styles.bannerClass}>{library?.class_name}</Text>
            </View>
            <View style={styles.bannerIcon}>
              <MaterialIcons name="school" size={32} color="#fff" />
            </View>
          </View>

          {library?.modules.length === 0 ? (
            <View style={styles.emptyBox}>
              <MaterialIcons name="hourglass-empty" size={48} color="#cbd5e1" />
              <Text style={styles.emptyTitle}>No modules yet</Text>
              <Text style={styles.emptySub}>Your teacher hasn't published any modules yet.</Text>
            </View>
          ) : (
            <View style={styles.moduleList}>
              {library?.modules.map(mod => (
                <ModuleCard
                  key={mod.id}
                  module={mod}
                  onPress={() => router.push({ pathname: '/curriculum/module/[moduleId]', params: { moduleId: mod.id } } as any)}
                />
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12,
    backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  headerTitle: { fontSize: 26, fontWeight: '900', color: '#0f172a', letterSpacing: -0.5 },
  headerSub: { fontSize: 13, color: '#64748b', marginTop: 2 },
  overallBadge: {
    backgroundColor: '#eff6ff', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8,
    alignItems: 'center', borderWidth: 1, borderColor: '#bfdbfe',
  },
  overallNum: { fontSize: 18, fontWeight: '900', color: '#1d4ed8' },
  overallLabel: { fontSize: 9, fontWeight: '700', color: '#3b82f6', textTransform: 'uppercase' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  loadingText: { marginTop: 12, color: '#64748b', fontSize: 14 },
  errorText: { fontSize: 15, fontWeight: '700', color: '#1e293b', textAlign: 'center', marginTop: 16 },
  retryBtn: { marginTop: 16, backgroundColor: '#0061a5', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999 },
  retryText: { color: '#fff', fontWeight: '700' },

  list: { flex: 1 },

  banner: {
    marginHorizontal: 16, marginBottom: 20, marginTop: 8,
    backgroundColor: '#0061a5', borderRadius: 20, padding: 22,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    shadowColor: '#0061a5', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.25, shadowRadius: 12, elevation: 6,
  },
  bannerLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1 },
  bannerGrade: { color: '#fff', fontSize: 28, fontWeight: '900', marginTop: 2 },
  bannerClass: { color: 'rgba(255,255,255,0.8)', fontSize: 13, marginTop: 2 },
  bannerIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },

  emptyBox: {
    marginHorizontal: 16, backgroundColor: '#fff', borderRadius: 20, padding: 36,
    alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0',
  },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: '#1e293b', marginTop: 16 },
  emptySub: { fontSize: 13, color: '#64748b', textAlign: 'center', marginTop: 6, lineHeight: 20 },

  moduleList: { paddingHorizontal: 16, gap: 12 },

  // Active card
  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 18, padding: 14, borderWidth: 1, borderColor: '#e2e8f0',
    shadowColor: '#0f172a', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  cardComplete: { borderColor: '#86efac', backgroundColor: '#f0fdf4' },
  progressArea: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  cardBody: { flex: 1, marginLeft: 12, marginRight: 6 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  cardSkill: { fontSize: 11, color: '#64748b', marginTop: 2 },
  itemMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 8 },
  itemCount: { fontSize: 11, fontWeight: '700', color: '#0061a5' },
  typeBadges: { flexDirection: 'row', gap: 4 },
  typeBadge: { width: 20, height: 20, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },

  // Locked card
  cardLocked: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc',
    borderRadius: 18, padding: 14, borderWidth: 1, borderColor: '#e2e8f0', opacity: 0.7,
  },
  lockIcon: {
    width: 52, height: 52, borderRadius: 14, backgroundColor: '#f1f5f9',
    alignItems: 'center', justifyContent: 'center',
  },
  lockBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6,
    backgroundColor: '#f1f5f9', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start',
  },
  lockBadgeText: { fontSize: 10, fontWeight: '700', color: '#64748b' },
});

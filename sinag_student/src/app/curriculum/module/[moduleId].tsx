import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator, Linking, ScrollView, StyleSheet,
  Text, TouchableOpacity, View, Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../../lib/api';

// ── Types ─────────────────────────────────────────────────────────────────────
type ItemType = 'note' | 'ai_lesson' | 'activity' | 'resource' | 'poll';
type PollOption = { id: string; label: string };

type LessonItem = {
  id: string;
  title: string;
  type: ItemType;
  order: number;
  resource_url: string;
  quest_id: string | null;
  is_completed: boolean;
  // Only on full detail fetch:
  content?: { text?: string; question?: string; options?: PollOption[] };
};

type ModuleDetail = {
  id: string;
  title: string;
  description: string;
  skill_name: string;
  total_items: number;
  completed_items: number;
  is_complete: boolean;
  items: LessonItem[];
};

// ── Config ────────────────────────────────────────────────────────────────────
const ITEM_CFG: Record<ItemType, { icon: string; label: string; color: string; bg: string }> = {
  note:      { icon: 'menu-book',       label: 'Lecture Note',  color: '#1d4ed8', bg: '#dbeafe' },
  ai_lesson: { icon: 'auto-awesome',    label: 'AI Lesson',     color: '#7c3aed', bg: '#ede9fe' },
  activity:  { icon: 'sports-esports',  label: 'Quest',         color: '#c2410c', bg: '#ffedd5' },
  resource:  { icon: 'link',            label: 'Resource',      color: '#047857', bg: '#d1fae5' },
  poll:      { icon: 'poll',            label: 'Poll',          color: '#b45309', bg: '#fef3c7' },
};

// ── Progress bar ──────────────────────────────────────────────────────────────
function ProgressBar({ value, total }: { value: number; total: number }) {
  const pct = total > 0 ? (value / total) * 100 : 0;
  return (
    <View>
      <View style={styles.pbTrack}>
        <View style={[styles.pbFill, { width: `${pct}%` as any }]} />
      </View>
      <Text style={styles.pbLabel}>{value} of {total} items completed</Text>
    </View>
  );
}

// ── Poll widget (inline) ──────────────────────────────────────────────────────
function PollWidget({ item, onComplete }: { item: LessonItem; onComplete: () => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [tally, setTally] = useState<Record<string, number> | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const rawOptions = Array.isArray(item.content?.options) ? item.content.options : [];
  // Support both array of strings (backend default) and array of objects
  const options: PollOption[] = rawOptions.map((opt: any, idx: number) => {
    if (typeof opt === 'string') {
      return { id: `opt_${idx}`, label: opt };
    }
    return opt;
  });

  const submit = async () => {
    if (!selected || loading) return;
    setLoading(true);
    try {
      const { data } = await api.post(`/items/${item.id}/poll-response/`, { choice: selected });
      setTally(data.tally);
      setTotal(data.total_responses);
      onComplete();
    } catch {
      Alert.alert('Error', 'Could not submit your response. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (tally) {
    return (
      <View style={styles.pollResults}>
        <Text style={styles.pollResultsTitle}>📊 Class Results</Text>
        {options.map(opt => {
          const count = tally[opt.id] ?? 0;
          const pct = total > 0 ? (count / total) * 100 : 0;
          const isYours = opt.id === selected;
          return (
            <View key={opt.id} style={styles.pollResultRow}>
              <View style={styles.pollResultLabel}>
                {isYours && <MaterialIcons name="check-circle" size={14} color="#0061a5" style={{ marginRight: 4 }} />}
                <Text style={[styles.pollResultText, isYours && { color: '#0061a5', fontWeight: '800' }]}>{opt.label}</Text>
              </View>
              <View style={styles.pollBar}>
                <View style={[styles.pollBarFill, { width: `${pct}%` as any, backgroundColor: isYours ? '#0061a5' : '#94a3b8' }]} />
              </View>
              <Text style={styles.pollPct}>{Math.round(pct)}%</Text>
            </View>
          );
        })}
        <Text style={styles.pollTotal}>{total} response{total !== 1 ? 's' : ''}</Text>
      </View>
    );
  }

  return (
    <View>
      <Text style={styles.pollQuestion}>{item.content?.question || item.title}</Text>
      {options.map(opt => (
        <TouchableOpacity
          key={opt.id}
          style={[styles.pollOption, selected === opt.id && styles.pollOptionSelected]}
          onPress={() => setSelected(opt.id)}
        >
          <View style={[styles.pollRadio, selected === opt.id && styles.pollRadioSelected]}>
            {selected === opt.id && <View style={styles.pollRadioDot} />}
          </View>
          <Text style={[styles.pollOptionText, selected === opt.id && { color: '#1d4ed8', fontWeight: '700' }]}>
            {opt.label}
          </Text>
        </TouchableOpacity>
      ))}
      <TouchableOpacity
        style={[styles.submitBtn, !selected && { opacity: 0.4 }]}
        onPress={submit}
        disabled={!selected || loading}
      >
        {loading
          ? <ActivityIndicator color="#fff" size="small" />
          : <Text style={styles.submitBtnText}>Submit Response</Text>}
      </TouchableOpacity>
    </View>
  );
}

// ── Item row card ─────────────────────────────────────────────────────────────
function ItemRow({
  item,
  onPress,
}: {
  item: LessonItem;
  onPress: () => void;
}) {
  const cfg = ITEM_CFG[item.type];
  return (
    <TouchableOpacity style={styles.itemRow} onPress={onPress} activeOpacity={0.8}>
      <View style={[styles.itemIcon, { backgroundColor: cfg.bg }]}>
        <MaterialIcons name={cfg.icon as any} size={20} color={cfg.color} />
      </View>
      <View style={styles.itemBody}>
        <Text style={styles.itemTitle} numberOfLines={2}>{item.title}</Text>
        <Text style={[styles.itemTypeBadge, { color: cfg.color }]}>{cfg.label}</Text>
      </View>
      {item.is_completed ? (
        <MaterialIcons name="check-circle" size={22} color="#16a34a" />
      ) : (
        <MaterialIcons name="chevron-right" size={22} color="#94a3b8" />
      )}
    </TouchableOpacity>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────
export default function ModuleDetailScreen() {
  const { moduleId } = useLocalSearchParams<{ moduleId: string }>();
  const router = useRouter();

  const [module, setModule] = useState<ModuleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedItem, setExpandedItem] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      // Fetch module summary from the library endpoint for progress data,
      // then full items from the item viewset
      const [libRes, itemsRes] = await Promise.all([
        api.get<{ modules: ModuleDetail[] }>('/classes/my-lesson-modules/'),
        api.get<LessonItem[]>(`/items/?module=${moduleId}`),
      ]);

      const mod = libRes.data.modules.find(m => m.id === moduleId);
      if (!mod) throw new Error('Module not found.');

      // Merge full item content into module items
      const itemMap = new Map(itemsRes.data.map(i => [i.id, i]));
      mod.items = mod.items.map(i => ({ ...i, ...(itemMap.get(i.id) ?? {}) }));
      setModule(mod);
    } catch (e: any) {
      setError(e.response?.data?.error || e.message || 'Could not load module.');
    } finally {
      setLoading(false);
    }
  }, [moduleId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const handleItemPress = async (item: LessonItem) => {
    switch (item.type) {
      case 'note':
      case 'ai_lesson':
        router.push({
          pathname: '/quest/lesson',
          params: { itemId: item.id },
        } as any);
        break;

      case 'activity':
        if (item.quest_id) {
          router.push({
            pathname: '/quest/splash',
            params: { questId: item.quest_id, completionItemId: item.id },
          } as any);
        } else {
          Alert.alert('Coming soon', 'This activity has no linked quest yet.');
        }
        break;

      case 'resource':
        if (item.resource_url) {
          await Linking.openURL(item.resource_url);
          // Mark resource as "read" after opening
          markComplete(item.id);
        }
        break;

      case 'poll':
        setExpandedItem(prev => (prev === item.id ? null : item.id));
        break;
    }
  };

  const markComplete = async (itemId: string) => {
    try {
      const { data } = await api.post(`/items/${itemId}/complete/`);
      // Refresh module data to reflect new progress
      load();
      if (data.module_complete) {
        Alert.alert('🎉 Module Complete!', `You've finished this module and earned 50 XP!`);
      }
    } catch {
      // Silently ignore — can retry on next focus
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0061a5" />
          <Text style={{ marginTop: 12, color: '#64748b' }}>Loading module…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !module) {
    return (
      <SafeAreaView style={styles.screen}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={24} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.center}>
          <MaterialIcons name="error-outline" size={64} color="#cbd5e1" />
          <Text style={styles.errorText}>{error || 'Module not found'}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={load}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      {/* Header */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={24} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.topBarTitle} numberOfLines={1}>Module</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Module hero */}
        <View style={styles.hero}>
          <Text style={styles.heroSkill}>{module.skill_name.toUpperCase()}</Text>
          <Text style={styles.heroTitle}>{module.title}</Text>
          {module.description ? (
            <Text style={styles.heroDesc}>{module.description}</Text>
          ) : null}
          <View style={styles.heroProgress}>
            <ProgressBar value={module.completed_items} total={module.total_items} />
          </View>
          {module.is_complete && (
            <View style={styles.completeBanner}>
              <MaterialIcons name="check-circle" size={18} color="#16a34a" />
              <Text style={styles.completeBannerText}>Module completed · 50 XP earned</Text>
            </View>
          )}
        </View>

        {/* Item list */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Content</Text>
          {module.items.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>No content has been published yet.</Text>
            </View>
          ) : (
            <View style={styles.itemList}>
              {module.items.map(item => (
                <View key={item.id}>
                  <ItemRow item={item} onPress={() => handleItemPress(item)} />

                  {/* Inline expanded content */}
                  {expandedItem === item.id && (
                    <View style={styles.expandedCard}>
                      {item.type === 'poll' && (
                        <PollWidget
                          item={item}
                          onComplete={() => {
                            markComplete(item.id);
                          }}
                        />
                      )}
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  errorText: { fontSize: 15, fontWeight: '700', color: '#1e293b', textAlign: 'center', marginTop: 16 },
  retryBtn: { marginTop: 16, backgroundColor: '#0061a5', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999 },
  retryText: { color: '#fff', fontWeight: '700' },

  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12,
    backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  backBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f5f9' },
  topBarTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800', color: '#0f172a' },

  hero: {
    margin: 16, padding: 22, backgroundColor: '#fff',
    borderRadius: 20, borderWidth: 1, borderColor: '#e2e8f0',
    shadowColor: '#0f172a', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  heroSkill: { fontSize: 10, fontWeight: '800', color: '#0061a5', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 4 },
  heroTitle: { fontSize: 22, fontWeight: '900', color: '#0f172a', lineHeight: 28 },
  heroDesc: { fontSize: 13, color: '#64748b', marginTop: 8, lineHeight: 20 },
  heroProgress: { marginTop: 16 },
  completeBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#f0fdf4', borderRadius: 10, padding: 10, marginTop: 12,
    borderWidth: 1, borderColor: '#86efac',
  },
  completeBannerText: { color: '#15803d', fontWeight: '700', fontSize: 13 },

  pbTrack: { height: 8, backgroundColor: '#e2e8f0', borderRadius: 4, overflow: 'hidden' },
  pbFill: { height: '100%', backgroundColor: '#0061a5', borderRadius: 4 },
  pbLabel: { fontSize: 11, color: '#64748b', fontWeight: '600', marginTop: 6 },

  section: { marginHorizontal: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#1e293b', marginBottom: 10 },
  emptyBox: { backgroundColor: '#fff', borderRadius: 16, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0' },
  emptyText: { color: '#94a3b8', fontSize: 13 },

  itemList: { gap: 8 },
  itemRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#e2e8f0',
    shadowColor: '#0f172a', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1,
  },
  itemIcon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  itemBody: { flex: 1, marginLeft: 12, marginRight: 8 },
  itemTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  itemTypeBadge: { fontSize: 11, fontWeight: '600', marginTop: 2 },

  expandedCard: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0',
    borderTopWidth: 0, borderBottomLeftRadius: 16, borderBottomRightRadius: 16,
    padding: 16, marginTop: -8,
  },

  // Poll
  pollQuestion: { fontSize: 15, fontWeight: '800', color: '#0f172a', marginBottom: 12, lineHeight: 22 },
  pollOption: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: '#e2e8f0',
    backgroundColor: '#fff', marginBottom: 8,
  },
  pollOptionSelected: { borderColor: '#3b82f6', backgroundColor: '#eff6ff' },
  pollRadio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#94a3b8', alignItems: 'center', justifyContent: 'center' },
  pollRadioSelected: { borderColor: '#3b82f6' },
  pollRadioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#3b82f6' },
  pollOptionText: { flex: 1, fontSize: 14, color: '#1e293b' },
  submitBtn: {
    backgroundColor: '#0061a5', borderRadius: 12, padding: 12,
    alignItems: 'center', marginTop: 8,
  },
  submitBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  pollResults: { backgroundColor: '#fff', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#e2e8f0' },
  pollResultsTitle: { fontSize: 14, fontWeight: '800', color: '#1e293b', marginBottom: 12 },
  pollResultRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  pollResultLabel: { flexDirection: 'row', alignItems: 'center', width: 120 },
  pollResultText: { fontSize: 12, color: '#334155', flexShrink: 1 },
  pollBar: { flex: 1, height: 8, backgroundColor: '#f1f5f9', borderRadius: 4, overflow: 'hidden' },
  pollBarFill: { height: '100%', borderRadius: 4 },
  pollPct: { width: 32, fontSize: 11, fontWeight: '700', color: '#64748b', textAlign: 'right' },
  pollTotal: { fontSize: 11, color: '#94a3b8', marginTop: 8 },
});

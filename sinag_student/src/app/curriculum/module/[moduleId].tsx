import { learningStyles } from '../../../../../sinag_shared/mobileUI';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator, Linking, ScrollView, StyleSheet,
  Text, TouchableOpacity, View, Alert
} from 'react-native';
import StudentScreen from '../../../components/StudentScreen';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api, { readGet } from '../../../lib/api';
import { studentReads } from '../../../lib/serverReads';
import { useReadRefresh } from '../../../../../sinag_shared/useReadRefresh';
import { apiErrorMessage } from '../../../lib/availability';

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
  is_locked?: boolean;
};

// This cache is already scoped to the signed-in student. Metadata can paint the
// header immediately; item actions wait for the current detail requests.
function cachedHeader(moduleId: string): ModuleDetail | null {
  const direct = studentReads.peek<ModuleDetail>(`/modules/${moduleId}/student-summary/`)?.data;
  const curriculum = studentReads.peek<{ modules: ModuleDetail[] }>('/classes/my-lesson-modules/')?.data;
  const header = direct ?? curriculum?.modules.find(module => module.id === moduleId);
  return header && !header.is_locked ? header : null;
}

// ── Config ────────────────────────────────────────────────────────────────────
const ITEM_CFG: Record<ItemType, { icon: string; label: string; color: string; bg: string }> = {
  note:      { icon: 'menu-book',       label: 'Lecture Note',  color: '#9A4260', bg: '#FFE9CF' },
  ai_lesson: { icon: 'auto-awesome',    label: 'AI Lesson',     color: '#9A4260', bg: '#F8E2E5' },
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
      if (data.completion?.module_complete && data.completion.xp_awarded > 0) {
        Alert.alert('Module complete', `${data.completion.xp_awarded} XP awarded for completing the module.`);
      }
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
                {isYours && <MaterialIcons name="check-circle" size={14} color="#7A304A" style={{ marginRight: 4 }} />}
                <Text style={[styles.pollResultText, isYours && { color: '#7A304A', fontWeight: '800' }]}>{opt.label}</Text>
              </View>
              <View style={styles.pollBar}>
                <View style={[styles.pollBarFill, { width: `${pct}%` as any, backgroundColor: isYours ? '#7A304A' : '#A5755B' }]} />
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
          <Text style={[styles.pollOptionText, selected === opt.id && { color: '#9A4260', fontWeight: '700' }]}>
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
  index,
  onPress,
}: {
  item: LessonItem;
  index: number;
  onPress: () => void;
}) {
  const cfg = ITEM_CFG[item.type];
  return (
    <TouchableOpacity
      style={[styles.itemRow, item.is_completed && { borderColor: '#86efac', backgroundColor: '#f0fdf4' }]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <View style={[styles.itemIcon, { backgroundColor: item.is_completed ? '#dcfce7' : cfg.bg }]}>
        <MaterialIcons
          name={(item.is_completed ? 'check' : cfg.icon) as any}
          size={20}
          color={item.is_completed ? '#16a34a' : cfg.color}
        />
      </View>
      <View style={styles.itemBody}>
        <Text style={styles.itemTitle} numberOfLines={2}>
          {index + 1}. {item.title}
        </Text>
        <Text style={[styles.itemTypeBadge, { color: item.is_completed ? '#15803d' : cfg.color }]}>
          {cfg.label} · {item.is_completed ? 'Completed' : 'Tap to open'}
        </Text>
      </View>
      {item.is_completed ? (
        <MaterialIcons name="check-circle" size={22} color="#16a34a" />
      ) : (
        <MaterialIcons name="chevron-right" size={22} color="#A5755B" />
      )}
    </TouchableOpacity>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────
export default function ModuleDetailScreen() {
  const { moduleId } = useLocalSearchParams<{ moduleId: string }>();
  const router = useRouter();

  const [module, setModule] = useState<ModuleDetail | null>(() => cachedHeader(moduleId));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedItem, setExpandedItem] = useState<string | null>(null);
  const sequence = useRef(0);

  const load = useCallback(async () => {
    const request = ++sequence.current;
    const cachedModule = studentReads.peek<ModuleDetail>(`/modules/${moduleId}/student-summary/`);
    const cachedItems = studentReads.peek<LessonItem[]>(`/items/?module=${moduleId}`);
    if (cachedModule && cachedItems) {
      const itemMap = new Map(cachedItems.data.map(item => [item.id, item]));
      setModule({ ...cachedModule.data, items: cachedModule.data.items.map(item => ({ ...item, ...itemMap.get(item.id) })) });
    } else {
      setModule(cachedHeader(moduleId));
      setExpandedItem(null);
    }
    setLoading(!(cachedModule && cachedItems));
    setError('');
    try {
      const [summaryRes, itemsRes] = await Promise.all([
        readGet<ModuleDetail>(`/modules/${moduleId}/student-summary/`),
        readGet<LessonItem[]>(`/items/?module=${moduleId}`),
      ]);

      const mod = summaryRes.data;
      if (!mod) throw new Error('Module not found.');

      // Merge full item content into module items
      const itemMap = new Map(itemsRes.data.map(i => [i.id, i]));
      if (request === sequence.current) setModule({ ...mod, items: mod.items.map(i => ({ ...i, ...(itemMap.get(i.id) ?? {}) })) });
    } catch (e: any) {
      if (request === sequence.current) setError(apiErrorMessage(e, 'Could not load module.'));
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, [moduleId]);

  useReadRefresh(useCallback(() => { void load(); return () => { sequence.current += 1; }; }, [load]));

  const handleItemPress = async (item: LessonItem) => {
    if (loading || error) return;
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
        Alert.alert('Module complete', `Your participation is recorded. ${data.xp_awarded ?? 0} XP awarded.`);
      }
    } catch {
      Alert.alert('Completion not saved', 'Your participation could not be recorded. Connect and try again.');
    }
  };

  if (loading && !module) {
    return (
      <StudentScreen style={styles.screen}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#7A304A" />
          <Text style={{ marginTop: 12, color: '#8A675C' }}>Loading module…</Text>
        </View>
      </StudentScreen>
    );
  }

  if (error || !module) {
    return (
      <StudentScreen style={styles.screen}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={24} color="#542E43" />
        </TouchableOpacity>
        <View style={styles.center}>
          <MaterialIcons name="error-outline" size={64} color="#EFCB76" />
          <Text style={styles.errorText}>{error || 'Module not found'}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={load}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      </StudentScreen>
    );
  }

  return (
    <StudentScreen style={styles.screen}>
      {/* Header */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={24} color="#542E43" />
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
          {module.is_complete ? (
            <View style={styles.completeBanner}>
              <MaterialIcons name="check-circle" size={18} color="#16a34a" />
              <Text style={styles.completeBannerText}>All published items completed</Text>
            </View>
          ) : (() => {
            if (loading || error) return null;
            const nextItem = module.items.find(i => !i.is_completed);
            if (!nextItem) return null;
            return (
              <TouchableOpacity
                style={[styles.submitBtn, { marginTop: 14, flexDirection: 'row', justifyContent: 'center', gap: 6 }]}
                onPress={() => handleItemPress(nextItem)}
                accessibilityRole="button"
              >
                <MaterialIcons name="play-arrow" size={18} color="#fff" />
                <Text style={styles.submitBtnText}>
                  {module.completed_items > 0 ? `Continue: ${nextItem.title}` : `Start: ${nextItem.title}`}
                </Text>
              </TouchableOpacity>
            );
          })()}
        </View>

        {/* Item list */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Module Path ({module.items.length})</Text>
          {loading ? (
            <View style={styles.emptyBox} accessibilityLabel="Loading module content">
              <ActivityIndicator size="small" color="#7A304A" />
              <Text style={styles.emptyText}>Loading module content…</Text>
            </View>
          ) : module.items.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>No content has been published yet.</Text>
            </View>
          ) : (
            <View style={styles.itemList}>
              {module.items.map((item, idx) => (
                <View key={item.id}>
                  <ItemRow item={item} index={idx} onPress={() => handleItemPress(item)} />

                  {/* Inline expanded content */}
                  {expandedItem === item.id && (
                    <View style={styles.expandedCard}>
                      {item.type === 'poll' && (
                        <PollWidget
                          item={item}
                          onComplete={() => {
                            load();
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
    </StudentScreen>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = learningStyles({
  screen: { flex: 1, backgroundColor: '#FFF4DD' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  errorText: { fontSize: 15, fontWeight: '700', color: '#593848', textAlign: 'center', marginTop: 16 },
  retryBtn: { marginTop: 16, backgroundColor: '#7A304A', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999 },
  retryText: { color: '#fff', fontWeight: '700' },

  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12,
    backgroundColor: 'rgba(255, 250, 231, 0.90)', borderWidth: 1, borderColor: '#E9BC58', borderRadius: 26, marginHorizontal: 14, marginTop: 10, marginBottom: 8, shadowColor: '#A64A25', shadowOffset: { width: 0, height: 7 }, shadowOpacity: 0.13, shadowRadius: 16, elevation: 4,
  },
  backBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFE9CF' },
  topBarTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800', color: '#542E43' },

  hero: {
    margin: 16, padding: 22, backgroundColor: 'rgba(255, 252, 241, 0.94)',
    borderRadius: 20, borderWidth: 1, borderColor: '#EFCB76',
    shadowColor: '#A64A25', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  heroSkill: { fontSize: 10, fontWeight: '800', color: '#7A304A', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 4 },
  heroTitle: { fontSize: 22, fontWeight: '900', color: '#542E43', lineHeight: 28 },
  heroDesc: { fontSize: 13, color: '#8A675C', marginTop: 8, lineHeight: 20 },
  heroProgress: { marginTop: 16 },
  completeBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#f0fdf4', borderRadius: 10, padding: 10, marginTop: 12,
    borderWidth: 1, borderColor: '#86efac',
  },
  completeBannerText: { color: '#15803d', fontWeight: '700', fontSize: 13 },

  pbTrack: { height: 8, backgroundColor: '#EFCB76', borderRadius: 4, overflow: 'hidden' },
  pbFill: { height: '100%', backgroundColor: '#7A304A', borderRadius: 4 },
  pbLabel: { fontSize: 11, color: '#8A675C', fontWeight: '600', marginTop: 6 },

  section: { marginHorizontal: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#593848', marginBottom: 10 },
  emptyBox: { backgroundColor: 'rgba(255, 252, 241, 0.94)', borderRadius: 16, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: '#EFCB76' },
  emptyText: { color: '#A5755B', fontSize: 13 },

  itemList: { gap: 8 },
  itemRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255, 252, 241, 0.94)',
    borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#EFCB76',
    shadowColor: '#A64A25', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 4, elevation: 1,
  },
  itemIcon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  itemBody: { flex: 1, marginLeft: 12, marginRight: 8 },
  itemTitle: { fontSize: 14, fontWeight: '700', color: '#542E43' },
  itemTypeBadge: { fontSize: 11, fontWeight: '600', marginTop: 2 },

  expandedCard: {
    backgroundColor: '#FFF4DD', borderWidth: 1, borderColor: '#EFCB76',
    borderTopWidth: 0, borderBottomLeftRadius: 16, borderBottomRightRadius: 16,
    padding: 16, marginTop: -8,
  },

  // Poll
  pollQuestion: { fontSize: 15, fontWeight: '800', color: '#542E43', marginBottom: 12, lineHeight: 22 },
  pollOption: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: '#EFCB76',
    backgroundColor: 'rgba(255, 252, 241, 0.94)', marginBottom: 8,
  },
  pollOptionSelected: { borderColor: '#9A4260', backgroundColor: '#FFF0DC' },
  pollRadio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#A5755B', alignItems: 'center', justifyContent: 'center' },
  pollRadioSelected: { borderColor: '#9A4260' },
  pollRadioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#9A4260' },
  pollOptionText: { flex: 1, fontSize: 14, color: '#593848' },
  submitBtn: {
    backgroundColor: '#7A304A', borderRadius: 12, padding: 12,
    alignItems: 'center', marginTop: 8,
  },
  submitBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  pollResults: { backgroundColor: 'rgba(255, 252, 241, 0.94)', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#EFCB76' },
  pollResultsTitle: { fontSize: 14, fontWeight: '800', color: '#593848', marginBottom: 12 },
  pollResultRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  pollResultLabel: { flexDirection: 'row', alignItems: 'center', width: 120 },
  pollResultText: { fontSize: 12, color: '#593848', flexShrink: 1 },
  pollBar: { flex: 1, height: 8, backgroundColor: '#FFE9CF', borderRadius: 4, overflow: 'hidden' },
  pollBarFill: { height: '100%', borderRadius: 4 },
  pollPct: { width: 32, fontSize: 11, fontWeight: '700', color: '#8A675C', textAlign: 'right' },
  pollTotal: { fontSize: 11, color: '#A5755B', marginTop: 8 },
});

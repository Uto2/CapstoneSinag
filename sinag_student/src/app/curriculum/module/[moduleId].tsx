import { lessonTitle } from '../../../lib/topicTitle';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api, { readGet } from '../../../lib/api';
import { studentReads } from '../../../lib/serverReads';
import { useReadRefresh } from '../../../../../sinag_shared/useReadRefresh';
import { apiErrorMessage } from '../../../lib/availability';
import {
  AppHeader,
  Card,
  ChunkyButton,
  Screen,
  colors,
  radius,
  shadows,
  space,
  typography,
} from '../../../../../sinag_shared/ui';

// ── Types ─────────────────────────────────────────────────────────────────────
type ItemType = 'note' | 'ai_lesson' | 'activity' | 'resource' | 'poll';
type PollOption = { id: string; label: string };

type LessonItem = {
  id: string;
  title: string;
  type: ItemType;
  order: number;
  resource_url: string;
  has_document?: boolean;
  quest_id: string | null;
  is_completed: boolean;
  content?: { text?: string; question?: string; options?: PollOption[] };
};

type ModuleDetail = {
  id: string;
  title: string;
  description: string;
  skill_name: string;
  skill_id: string;
  total_items: number;
  completed_items: number;
  is_complete: boolean;
  items: LessonItem[];
  is_locked?: boolean;
};

function cachedHeader(moduleId: string): ModuleDetail | null {
  const direct = studentReads.peek<ModuleDetail>(`/modules/${moduleId}/student-summary/`)?.data;
  const curriculum = studentReads.peek<{ modules: ModuleDetail[] }>('/classes/my-lesson-modules/')?.data;
  const header = direct ?? curriculum?.modules.find((module) => module.id === moduleId);
  return header && !header.is_locked ? header : null;
}

const ITEM_CFG: Record<ItemType, { icon: keyof typeof Feather.glyphMap; label: string; color: string; bg: string }> = {
  note: { icon: 'book-open', label: 'Lecture Note', color: colors.brand, bg: colors.brandSoft },
  ai_lesson: { icon: 'cpu', label: 'AI Lesson', color: '#9333EA', bg: '#F3E8FF' },
  activity: { icon: 'play-circle', label: 'Topic questions', color: colors.action, bg: colors.actionSoft },
  resource: { icon: 'link', label: 'Document / resource', color: '#0284C7', bg: '#E0F2FE' },
  poll: { icon: 'check-square', label: 'Class Poll', color: colors.warning, bg: colors.warningSoft },
};

// ── Poll widget (inline) ──────────────────────────────────────────────────────
function PollWidget({ item, onComplete }: { item: LessonItem; onComplete: () => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [tally, setTally] = useState<Record<string, number> | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const rawOptions = Array.isArray(item.content?.options) ? item.content.options : [];
  const options: PollOption[] = rawOptions.map((opt: any, idx: number) => {
    if (typeof opt === 'string') return { id: `opt_${idx}`, label: opt };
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
        <Text style={styles.pollResultsTitle}>Class Poll Results</Text>
        {options.map((opt) => {
          const count = tally[opt.id] ?? 0;
          const pct = total > 0 ? (count / total) * 100 : 0;
          const isYours = opt.id === selected;
          return (
            <View key={opt.id} style={styles.pollResultRow}>
              <View style={styles.pollResultLabel}>
                {isYours && <Feather name="check" size={14} color={colors.brand} style={{ marginRight: 4 }} />}
                <Text numberOfLines={1} style={[styles.pollResultText, isYours && styles.pollResultTextYours]}>
                  {opt.label}
                </Text>
              </View>
              <View style={styles.pollBarTrack}>
                <View style={[styles.pollBarFill, { width: `${pct}%`, backgroundColor: isYours ? colors.brand : colors.lineStrong }]} />
              </View>
              <Text style={styles.pollPct}>{Math.round(pct)}%</Text>
            </View>
          );
        })}
        <Text style={styles.pollTotal}>{total} total response{total !== 1 ? 's' : ''}</Text>
      </View>
    );
  }

  return (
    <View style={styles.pollForm}>
      <Text style={styles.pollQuestion}>{item.content?.question || item.title}</Text>
      {options.map((opt) => {
        const isSelected = selected === opt.id;
        return (
          <TouchableOpacity
            key={opt.id}
            accessibilityRole="button"
            style={[styles.pollOption, isSelected && styles.pollOptionSelected]}
            onPress={() => setSelected(opt.id)}
          >
            <View style={[styles.pollRadio, isSelected && styles.pollRadioSelected]}>
              {isSelected && <View style={styles.pollRadioDot} />}
            </View>
            <Text style={[styles.pollOptionText, isSelected && styles.pollOptionTextSelected]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
      <ChunkyButton
        title={loading ? 'Submitting...' : 'Submit Response'}
        variant="primary"
        size="md"
        disabled={!selected || loading}
        loading={loading}
        onPress={submit}
        style={{ marginTop: space.xs }}
      />
    </View>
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
      const itemMap = new Map(cachedItems.data.map((item) => [item.id, item]));
      setModule({
        ...cachedModule.data,
        items: cachedModule.data.items.map((item) => ({ ...item, ...itemMap.get(item.id) })),
      });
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

      const itemMap = new Map(itemsRes.data.map((i) => [i.id, i]));
      if (request === sequence.current) {
        setModule({ ...mod, items: mod.items.map((i) => ({ ...i, ...(itemMap.get(i.id) ?? {}) })) });
      }
    } catch (e: any) {
      if (request === sequence.current) setError(apiErrorMessage(e, 'Could not load module.'));
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, [moduleId]);

  useReadRefresh(
    useCallback(() => {
      void load();
      return () => {
        sequence.current += 1;
      };
    }, [load]),
  );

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
        if (item.quest_id && module) {
          router.push({
              pathname: '/quest/topic',
              params: { skillId: module.skill_id },
          } as any);
        } else {
          Alert.alert('Coming soon', 'This activity has no linked quest yet.');
        }
        break;

      case 'resource':
        if (item.has_document) {
          try {
            const { data } = await api.get(`/items/${item.id}/document/`);
            await Linking.openURL(data.url);
            markComplete(item.id);
          } catch { Alert.alert('Document unavailable', 'Please reconnect and try again.'); }
          break;
        }
        if (item.resource_url) {
          await Linking.openURL(item.resource_url);
          markComplete(item.id);
        }
        break;

      case 'poll':
        setExpandedItem((prev) => (prev === item.id ? null : item.id));
        break;
    }
  };

  const markComplete = async (itemId: string) => {
    try {
      const { data } = await api.post(`/items/${itemId}/complete/`);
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
      <Screen>
        <AppHeader title="Lesson" onBack={() => router.back()} />
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.loadingText}>Loading module details...</Text>
        </View>
      </Screen>
    );
  }

  if (error || !module) {
    return (
      <Screen>
        <AppHeader title="Lesson" onBack={() => router.back()} />
        <View style={styles.centerBox}>
          <Feather name="alert-circle" size={48} color={colors.gold} />
          <Text style={styles.errorText}>{error || 'Module not found'}</Text>
          <ChunkyButton
            title="Try Again"
            variant="brand"
            size="md"
            onPress={load}
            style={{ marginTop: space.md }}
          />
        </View>
      </Screen>
    );
  }

  const pct = module.total_items > 0 ? Math.round((module.completed_items / module.total_items) * 100) : 0;
  const nextItem = module.items.find((i) => !i.is_completed);

  return (
    <Screen refreshing={loading} onRefresh={load}>
      {/* App Header with Back button */}
      <AppHeader
        title="Lesson overview"
        subtitle={module.skill_name || 'Mathematics'}
        onBack={() => router.back()}
      />

      {/* Hero Module Status Card */}
      <Card variant="elevated" style={styles.heroCard}>
        <View style={styles.heroTop}>
          <Text style={styles.heroSkillBadge}>
            {module.skill_name?.toUpperCase() || 'CURRICULUM'}
          </Text>
          <Text style={styles.heroTitle}>
            {lessonTitle(module.title)}
          </Text>
          {module.description ? (
            <Text style={styles.heroDesc}>
              {module.description}
            </Text>
          ) : null}
        </View>

        <Text style={styles.heroDesc}>Activity completion is separate from skill mastery.</Text>

        {/* Progress bar */}
        <View style={styles.heroProgress}>
          <View style={styles.pbTrack}>
            <View style={[styles.pbFill, { width: `${pct}%` }]} />
          </View>
          <View style={styles.pbLabelRow}>
            <Text style={styles.pbLabel}>
              {module.completed_items} of {module.total_items} activities completed
            </Text>
            <Text style={styles.pbPctText}>{pct}%</Text>
          </View>
        </View>

        {module.is_complete ? (
          <View style={styles.completeBanner}>
            <Feather name="check-circle" size={18} color={colors.success} />
            <Text style={styles.completeBannerText}>All lesson activities completed!</Text>
          </View>
        ) : nextItem ? (
          <ChunkyButton
            title={nextItem.type === 'activity' ? 'Start quiz' : nextItem.type === 'note' || nextItem.type === 'ai_lesson' ? 'Read lesson' : 'Continue activity'}
            variant="primary"
            size="lg"
            icon="play"
            fullWidth
            onPress={() => handleItemPress(nextItem)}
            style={{ marginTop: space.md }}
          />
        ) : null}
      </Card>

      {/* Module Items Section */}
      <View style={styles.sectionWrap}>
        <Text style={styles.sectionTitle}>
          Activities in this lesson ({module.items.length})
        </Text>

        <View style={styles.itemList}>
          {module.items.map((item, idx) => {
            const cfg = ITEM_CFG[item.type];
            const isCompleted = item.is_completed;
            const isExpanded = expandedItem === item.id;

            return (
              <View key={item.id}>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => handleItemPress(item)}
                  style={[
                    styles.itemCard,
                    isCompleted && styles.itemCardCompleted,
                  ]}
                >
                  <View
                    style={[
                      styles.itemIconCircle,
                      { backgroundColor: isCompleted ? colors.successSoft : cfg.bg },
                    ]}
                  >
                    <Feather
                      name={isCompleted ? 'check' : cfg.icon}
                      size={20}
                      color={isCompleted ? colors.success : cfg.color}
                    />
                  </View>

                  <View style={styles.itemTextBox}>
                    <Text numberOfLines={2} style={styles.itemTitle}>
                      {idx + 1}. {item.type === 'note' ? 'Read the lesson guide' : item.type === 'activity' ? 'Answer the quiz' : item.type === 'ai_lesson' ? 'Explore the lesson' : item.title}
                    </Text>
                    <Text
                      style={[
                        styles.itemTypeBadge,
                        { color: isCompleted ? colors.success : cfg.color },
                      ]}
                    >
                      {cfg.label} · {isCompleted ? (item.type === 'activity' ? 'Completed · View Results' : 'Completed') : 'Tap to open'}
                    </Text>
                  </View>

                  <View style={styles.itemActionIndicator}>
                    {isCompleted ? (
                      <Feather name="check-circle" size={20} color={colors.success} />
                    ) : (
                      <Feather name="chevron-right" size={20} color={colors.muted} />
                    )}
                  </View>
                </TouchableOpacity>

                {/* Inline Expanded Content for Poll */}
                {isExpanded && item.type === 'poll' && (
                  <View style={styles.expandedBox}>
                    <PollWidget item={item} onComplete={load} />
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerBox: {
    paddingVertical: space.huge,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  loadingText: {
    ...typography.bodySm,
    color: colors.muted,
  },
  errorText: {
    ...typography.label,
    color: colors.ink,
    textAlign: 'center',
    marginTop: space.xs,
  },
  heroCard: {
    backgroundColor: colors.surface,
    padding: space.md,
    marginTop: space.xs,
  },
  heroTop: {
    gap: 4,
  },
  heroSkillBadge: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.brand,
    letterSpacing: 0.8,
  },
  heroTitle: {
    ...typography.title,
    fontSize: 20,
    color: colors.ink,
  },
  heroDesc: {
    ...typography.bodySm,
    color: colors.inkSecondary,
    marginTop: 2,
    lineHeight: 20,
  },
  heroProgress: {
    marginTop: space.md,
    gap: 6,
  },
  pbTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EFE7D8',
    overflow: 'hidden',
  },
  pbFill: {
    height: '100%',
    backgroundColor: colors.brand,
    borderRadius: 4,
  },
  pbLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pbLabel: {
    ...typography.caption,
    color: colors.muted,
  },
  pbPctText: {
    ...typography.caption,
    fontWeight: '800',
    color: colors.brand,
    ...typography.tabular,
  },
  completeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: radius.md,
    padding: space.sm,
    marginTop: space.md,
  },
  completeBannerText: {
    ...typography.label,
    fontSize: 13,
    color: colors.success,
  },
  sectionWrap: {
    marginTop: space.lg,
  },
  sectionTitle: {
    ...typography.heading,
    fontSize: 17,
    color: colors.ink,
    marginBottom: space.xs + 2,
  },
  itemList: {
    gap: space.xs + 2,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderBottomWidth: 3,
    borderBottomColor: colors.lineStrong,
    padding: space.sm,
    gap: space.sm,
  },
  itemCardCompleted: {
    backgroundColor: '#F3FAF5',
    borderColor: '#A7F3D0',
    borderBottomColor: '#6EE7B7',
  },
  itemIconCircle: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  itemTextBox: {
    flex: 1,
    minWidth: 0,
  },
  itemTitle: {
    ...typography.label,
    fontSize: 14,
    color: colors.ink,
  },
  itemTypeBadge: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  itemActionIndicator: {
    flexShrink: 0,
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandedBox: {
    backgroundColor: colors.surfaceWhite,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    padding: space.md,
    marginTop: 2,
    marginBottom: space.xs,
  },
  pollForm: {
    gap: space.xs,
  },
  pollQuestion: {
    ...typography.heading,
    fontSize: 16,
    color: colors.ink,
    marginBottom: space.xs,
  },
  pollOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: space.sm,
    minHeight: 46,
  },
  pollOptionSelected: {
    backgroundColor: colors.brandSoft,
    borderColor: colors.brand,
  },
  pollRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pollRadioSelected: {
    borderColor: colors.brand,
  },
  pollRadioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.brand,
  },
  pollOptionText: {
    ...typography.bodySm,
    color: colors.ink,
    flex: 1,
  },
  pollOptionTextSelected: {
    color: colors.brand,
    fontWeight: '800',
  },
  pollResults: {
    gap: space.xs,
  },
  pollResultsTitle: {
    ...typography.heading,
    fontSize: 15,
    color: colors.ink,
    marginBottom: space.xs,
  },
  pollResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginBottom: 6,
  },
  pollResultLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 120,
    flexShrink: 0,
  },
  pollResultText: {
    ...typography.caption,
    color: colors.ink,
  },
  pollResultTextYours: {
    color: colors.brand,
    fontWeight: '800',
  },
  pollBarTrack: {
    flex: 1,
    height: 8,
    backgroundColor: '#EFE7D8',
    borderRadius: 4,
    overflow: 'hidden',
  },
  pollBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  pollPct: {
    ...typography.caption,
    fontWeight: '800',
    color: colors.muted,
    width: 36,
    textAlign: 'right',
    ...typography.tabular,
  },
  pollTotal: {
    ...typography.caption,
    color: colors.muted,
    marginTop: space.xs,
  },
});

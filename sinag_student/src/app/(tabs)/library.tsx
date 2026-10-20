import { learningStyles, LightArt, AppAlert as Alert } from '../../../../sinag_shared/mobileUI';
import TermStrip, { TermRelease } from '../../components/TermStrip';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, TouchableOpacity, View
} from 'react-native';
import StudentScreen from '../../components/StudentScreen';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../lib/api';
import * as WebBrowser from 'expo-web-browser';
import Svg, { Circle } from 'react-native-svg';
import { Availability, availabilityMessage } from '../../lib/availability';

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
  term_number?: number;
  unlock_at: string | null;
  prerequisite_id: string | null;
  is_locked: boolean;
  lock_reason: string | null;
  availability?: Availability;
  total_items: number;
  completed_items: number;
  is_complete: boolean;
  items: LessonItem[];
};

type ModuleLibrary = {
  pdf_modules?: { id: string; title: string; filename: string; quarter: number; is_locked: boolean }[];
  terms?: TermRelease[];
  class_id: string;
  class_name: string;
  grade_level: number;
  modules: LessonModule[];
};

type Homework = {
  id: string; name: string; skill_name: string; due_date: string | null;
  completion_item_id: string | null;
  assignment_id?: string;
  availability?: Availability;
  progress: { status: 'pending' | 'overdue' | 'completed' }[];
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const ITEM_ICONS: Record<ItemType, { name: string; color: string; bg: string }> = {
  note:      { name: 'menu-book',   color: '#7A304A', bg: '#FFE9CF' },
  ai_lesson: { name: 'auto-awesome', color: '#9A4260', bg: '#F8E2E5' },
  activity:  { name: 'sports-esports', color: '#c2410c', bg: '#ffedd5' },
  resource:  { name: 'link',        color: '#047857', bg: '#d1fae5' },
  poll:      { name: 'poll',        color: '#b45309', bg: '#fef3c7' },
};

function ProgressRing({ pct }: { pct: number }) {
  const size = 44;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const progress = Math.max(0, Math.min(pct, 1));
  return (
    <View accessible accessibilityLabel={`${Math.round(progress * 100)} percent complete`} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EBDDCC" strokeWidth={stroke} />
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#7A304A" strokeWidth={stroke} strokeDasharray={`${circ} ${circ}`} strokeDashoffset={circ * (1 - progress)} rotation={-90} origin={`${size / 2}, ${size / 2}`} />
      </Svg>
      <Text style={{ fontSize: 10, fontWeight: '900', color: '#7A304A' }}>{Math.round(progress * 100)}%</Text>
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
          <MaterialIcons name="lock" size={22} color="#A5755B" />
        </View>
        <View style={styles.cardBody}>
          <Text style={styles.cardTitle} numberOfLines={1}>{module.title}</Text>
          <Text style={styles.cardSkill}>{module.skill_name}</Text>
          <View style={styles.lockBadge}>
            <MaterialIcons
              name={module.lock_reason === 'scheduled_release' ? 'schedule' : 'lock-outline'}
              size={12}
              color="#8A675C"
            />
            <Text style={styles.lockBadgeText}>
              {availabilityMessage(module.availability)}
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
          <Text style={styles.itemCount}>{module.total_items ? `${module.completed_items}/${module.total_items} activities` : 'No published activities'}</Text>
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
      <MaterialIcons name="chevron-right" size={22} color="#A5755B" />
    </TouchableOpacity>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────
export default function LibraryScreen() {
  const router = useRouter();
  const [selectedTerm, setSelectedTerm] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [openingFile, setOpeningFile] = useState<string | null>(null);
  const { term } = useLocalSearchParams<{ term?: string }>();
  useEffect(() => { setSelectedTerm(['1', '2', '3'].includes(term ?? '') ? Number(term) : null); }, [term]);
  const [library, setLibrary] = useState<ModuleLibrary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [homework, setHomework] = useState<Homework[]>([]);
  const [homeworkError, setHomeworkError] = useState('');

  const load = useCallback(async (refresh = false) => {
    refresh ? setRefreshing(true) : setLoading(true);
    setError('');
    setHomeworkError('');
    try {
      const [curriculum, assignments] = await Promise.allSettled([
        api.get<ModuleLibrary>('/classes/my-lesson-modules/'),
        api.get<{ modules: Homework[] }>('/classes/my-modules/'),
      ]);
      if (curriculum.status === 'rejected') throw curriculum.reason;
      setLibrary(curriculum.value.data);
      if (assignments.status === 'fulfilled') setHomework(assignments.value.data.modules);
      else { setHomework([]); setHomeworkError('Homework could not be loaded. Pull down to retry.'); }
    } catch (e: any) {
      const response = e.response?.data;
      setError(response?.code === 'school_mismatch'
        ? 'Your account and enrolled class belong to different schools. Ask your school administrator to correct your school or class enrollment.'
        : typeof response?.error === 'string' ? response.error
        : typeof response?.detail === 'string' ? response.detail
        : 'Unable to load your curriculum.');
      setLibrary(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const total = library?.modules.length ?? 0;
  const completed = library?.modules.filter(m => m.is_complete).length ?? 0;
  const readyFiles = library?.pdf_modules?.filter(file => !file.is_locked).length ?? 0;
  const pendingHomework = homework.filter(item => item.progress[0]?.status !== 'completed').length;

  return (
    <StudentScreen style={styles.screen} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.bannerLabel}>YOUR STUDY SPACE</Text>
          <Text style={styles.headerTitle}>Learn</Text>
          <Text style={styles.headerSub}>
            {library ? `Grade ${library.grade_level} · ${library.class_name}` : 'Your assigned modules'}
          </Text>
        </View>
        {library && total > 0 && (
          <View style={styles.overallBadge}>
            <Text style={styles.overallNum}>{completed}/{total}</Text>
            <Text style={styles.overallLabel}>done</Text>
          </View>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#7A304A" />
          <Text style={styles.loadingText}>Loading curriculum…</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <MaterialIcons name="menu-book" size={64} color="#EFCB76" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => load()}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={styles.list}
          contentContainerStyle={{ paddingBottom: 24, paddingTop: 8, paddingHorizontal: 18 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
        >
          {/* Class banner */}
          <View style={styles.banner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerLabel}>YOUR LEARNING SHELF</Text>
              <Text style={styles.bannerGrade}>A little learning.{'\n'}A brighter you.</Text>
              <Text style={styles.bannerClass}>Explore a worksheet, practice a skill, and keep growing.</Text>
            </View>
            <LightArt size={88} />
          </View>

          <View style={styles.summaryRow}>
            {[{ value: readyFiles, label: 'Ready to read' }, { value: pendingHomework, label: 'Homework to do' }, { value: completed, label: 'Modules done' }].map(stat => (
              <View key={stat.label} style={styles.summaryItem}><Text style={styles.summaryValue}>{stat.value}</Text><Text style={styles.summaryLabel}>{stat.label}</Text></View>
            ))}
          </View>
          <TouchableOpacity accessibilityRole="button" onPress={() => router.push('/offline' as any)} style={styles.offlineCard}>
            <View style={styles.offlineIcon}><MaterialIcons name="offline-pin" size={24} color="#7A304A" /></View>
            <View style={{ flex: 1 }}><Text style={styles.cardTitle}>Learning on the go</Text><Text style={styles.cardSkill}>Offline lessons and saved work</Text></View>
            <MaterialIcons name="chevron-right" size={22} color="#7A304A" />
          </TouchableOpacity>

          <Text style={styles.resourceHeading}>Find your next lesson</Text>

          <View style={styles.searchBox}>
            <MaterialIcons name="search" size={22} color="#8A675C" />
            <TextInput value={search} onChangeText={setSearch} placeholder="Find a lesson or worksheet" placeholderTextColor="#8A675C" accessibilityLabel="Search PDF modules" style={styles.searchInput} />
            {search.length > 0 && <TouchableOpacity accessibilityLabel="Clear search" onPress={() => setSearch('')}><MaterialIcons name="close" size={20} color="#8A675C" /></TouchableOpacity>}
          </View>
          <TermStrip quarters terms={library?.terms} selected={selectedTerm} onSelect={setSelectedTerm} />
          {[1, 2, 3].filter(quarter => selectedTerm === null || selectedTerm === quarter).map(quarter => {
            const quarterFiles = library?.pdf_modules?.filter(file => file.quarter === quarter) ?? [];
            const files = quarterFiles.filter(file => file.title.toLowerCase().includes(search.trim().toLowerCase()));
            const locked = library?.terms?.find(term => term.term_number === quarter)?.is_locked;
            return <View key={quarter} style={styles.quarterSection}>
              <View style={styles.quarterHeading}>
                <View style={styles.quarterNumber}><Text style={styles.quarterNumberText}>0{quarter}</Text></View>
                <View style={{ flex: 1 }}><Text style={styles.sectionTitle}>Quarter {quarter}</Text><Text style={styles.cardSkill}>{quarterFiles.length} learning resources</Text></View>
                <View style={[styles.statusBadge, locked && styles.statusLocked]}><MaterialIcons name={locked ? 'lock-outline' : 'check-circle-outline'} size={13} color={locked ? '#8A675C' : '#31654B'} /><Text style={[styles.statusText, locked && { color: '#8A675C' }]}>{locked ? 'Locked' : 'Available'}</Text></View>
              </View>
              {locked ? <View style={styles.lockPanel}><View style={styles.lockCircle}><MaterialIcons name="lock-outline" size={26} color="#8A675C" /></View><Text style={styles.lockTitle}>More learning ahead</Text><Text style={styles.lockCopy}>Your teacher will unlock these resources when your class is ready.</Text></View> : files.length === 0 ?
                <Text style={styles.cardSkill}>{search.trim() ? 'No matching PDFs in this quarter.' : 'New resources will appear here soon.'}</Text> : files.map((file, index) =>
                <TouchableOpacity key={file.id} style={styles.pdfCard} disabled={openingFile !== null} accessibilityRole="button" accessibilityLabel={`View ${file.title}`}
                  onPress={async () => {
                    setOpeningFile(file.id);
                    try {
                      const { data } = await api.post<{ url: string }>(`/library/${library!.class_id}/${file.id}/open/`, {}, { _requireOnline: true });
                      await WebBrowser.openBrowserAsync(data.url);
                    } catch { Alert.alert('Module unavailable', 'The quarter may be locked or your connection was interrupted. Refresh the library and try again.'); }
                    finally { setOpeningFile(null); }
                  }}>
                  <View style={styles.pdfIcon}><MaterialIcons name="picture-as-pdf" size={25} color="#9A4260" /></View>
                  <View style={styles.cardBody}><Text style={styles.pdfEyebrow}>WORKSHEET {String(index + 1).padStart(2, '0')} / PDF</Text><Text style={styles.pdfTitle}>{file.title}</Text><Text style={styles.pdfAction}>Read worksheet</Text></View>
                  {openingFile === file.id ? <ActivityIndicator color="#7A304A" /> : <View style={styles.openIcon}><MaterialIcons name="arrow-forward" size={19} color="#7A304A" /></View>}
                </TouchableOpacity>)}
            </View>;
          })}
          <Text style={[styles.cardTitle, { marginBottom: 12 }]}>Assigned homework</Text>
          {homeworkError ? <Text style={styles.errorText}>{homeworkError}</Text> : homework.length === 0 ? (
            <Text style={[styles.cardSkill, { marginBottom: 18 }]}>No released homework for this class.</Text>
          ) : homework.map(quest => {
            const status = quest.progress[0]?.status || 'pending';
            return (
              <TouchableOpacity key={quest.id} style={styles.card} accessibilityLabel={`Open homework: ${quest.name}`}
                onPress={() => quest.availability?.available === false ? Alert.alert('Homework locked', availabilityMessage(quest.availability)) : router.push({ pathname: '/quest/splash', params: {
                  questId: quest.id, assignmentId: quest.assignment_id, ...(quest.completion_item_id ? { completionItemId: quest.completion_item_id } : {}),
                } } as any)}>
                <MaterialIcons name={status === 'completed' ? 'assignment-turned-in' : 'assignment'} size={26} color="#7A304A" />
                <View style={styles.cardBody}>
                  <Text style={styles.cardTitle}>{quest.name}</Text>
                  <Text style={styles.cardSkill}>{quest.skill_name}</Text>
                  {quest.availability?.available === false && <Text style={styles.cardSkill}>{availabilityMessage(quest.availability)}</Text>}
                  <Text style={styles.itemCount}>{status === 'completed' ? 'Submitted' : status === 'overdue' ? 'Overdue · late submissions accepted' : 'Not submitted'}</Text>
                  {quest.due_date && <Text style={styles.cardSkill}>Due {new Date(quest.due_date).toLocaleString()}</Text>}
                </View>
                <MaterialIcons name="chevron-right" size={22} color="#A5755B" />
              </TouchableOpacity>
            );
          })}
          <Text style={[styles.cardTitle, { marginVertical: 12 }]}>Learning modules{selectedTerm ? ` · Trimester ${selectedTerm}` : ''}</Text>
          {selectedTerm !== null && !library?.modules.some(mod => mod.term_number === selectedTerm) && <Text style={styles.cardSkill}>No published modules in this trimester.</Text>}
          {library?.modules.length === 0 ? (
            <View style={styles.emptyBox}>
              <MaterialIcons name="hourglass-empty" size={48} color="#EFCB76" />
              <Text style={styles.emptyTitle}>No modules yet</Text>
              <Text style={styles.emptySub}>Your teacher hasn't published any modules yet.</Text>
            </View>
          ) : (
            <View style={styles.moduleList}>
              {library?.modules.filter(mod => selectedTerm === null || mod.term_number === selectedTerm).map(mod => (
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
    </StudentScreen>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = learningStyles({
  summaryRow: { flexDirection: 'row', backgroundColor: '#FFFEF9', borderRadius: 18, borderWidth: 1, borderColor: '#EBDDCC', paddingVertical: 18, marginBottom: 14 },
  summaryItem: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  summaryValue: { color: '#7A304A', fontSize: 24, fontWeight: '800' },
  summaryLabel: { color: '#77675F', fontSize: 12, textAlign: 'center', marginTop: 4 },
  offlineCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: '#F7EDDD', marginBottom: 24 },
  offlineIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#FFFEF9', justifyContent: 'center', alignItems: 'center' },
  resourceHeading: { color: '#3F2B32', fontSize: 19, fontWeight: '700', marginBottom: 12 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFCF5', borderWidth: 1, borderColor: '#E9D9BF', borderRadius: 18, paddingHorizontal: 15, minHeight: 52 },
  searchInput: { flex: 1, minWidth: 0, color: '#542E43', fontSize: 14, paddingVertical: 14 },
  quarterSection: { marginBottom: 26, gap: 10 },
  quarterHeading: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 4 },
  quarterNumber: { width: 43, height: 43, borderRadius: 14, backgroundColor: '#F0DFBD', alignItems: 'center', justifyContent: 'center' },
  quarterNumberText: { fontSize: 17, fontWeight: '900', color: '#7A304A' },
  sectionTitle: { fontSize: 18, fontWeight: '900', color: '#542E43' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20, backgroundColor: '#E7F0E6' },
  statusLocked: { backgroundColor: '#EFE5D5' },
  statusText: { fontSize: 10, fontWeight: '800', color: '#31654B' },
  pdfCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFCF5', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: '#E9D9BF', shadowColor: '#7A304A', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.04, shadowRadius: 10, elevation: 1 },
  pdfIcon: { width: 46, height: 56, borderRadius: 13, backgroundColor: '#F6E7E9', alignItems: 'center', justifyContent: 'center' },
  pdfEyebrow: { fontSize: 9, fontWeight: '800', letterSpacing: 1, color: '#937A6F', marginBottom: 5 },
  pdfTitle: { fontSize: 14, fontWeight: '800', color: '#542E43', lineHeight: 21 },
  pdfAction: { fontSize: 11, fontWeight: '700', color: '#9A4260', marginTop: 7 },
  openIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#F8EEDC', alignItems: 'center', justifyContent: 'center' },
  lockPanel: { alignItems: 'center', backgroundColor: '#F4EAD8', borderWidth: 1, borderStyle: 'dashed', borderColor: '#D8C5A7', borderRadius: 20, padding: 24 },
  lockCircle: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#EBDFC9', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  lockTitle: { color: '#6E564C', fontSize: 15, fontWeight: '800' },
  lockCopy: { color: '#8A675C', fontSize: 12, lineHeight: 19, textAlign: 'center', maxWidth: 260, marginTop: 6 },
  screen: { flex: 1, backgroundColor: '#FFF4DD' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 18, paddingBottom: 14, gap: 12,
  },
  headerTitle: { fontSize: 32, fontWeight: '900', color: '#542E43', letterSpacing: -1, marginTop: 4 },
  headerSub: { fontSize: 13, color: '#8A675C', marginTop: 2 },
  overallBadge: {
    backgroundColor: '#FFF0DC', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8,
    alignItems: 'center', borderWidth: 1, borderColor: '#E9BC58',
  },
  overallNum: { fontSize: 18, fontWeight: '900', color: '#9A4260' },
  overallLabel: { fontSize: 9, fontWeight: '700', color: '#9A4260', textTransform: 'uppercase' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  loadingText: { marginTop: 12, color: '#8A675C', fontSize: 14 },
  errorText: { fontSize: 15, fontWeight: '700', color: '#593848', textAlign: 'center', marginTop: 16 },
  retryBtn: { marginTop: 16, backgroundColor: '#7A304A', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999 },
  retryText: { color: '#fff', fontWeight: '700' },

  list: { flex: 1 },

  banner: {
    marginHorizontal: 0, marginBottom: 20, marginTop: 8,
    backgroundColor: 'rgba(255, 250, 231, 0.94)', borderWidth: 1, borderColor: '#E9BC58', borderRadius: 18, padding: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    shadowColor: '#7A304A', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.25, shadowRadius: 12, elevation: 6,
  },
  bannerLabel: { color: '#A5755B', fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1 },
  bannerGrade: { color: '#542E43', fontSize: 20, fontWeight: '900', marginTop: 2 },
  bannerClass: { color: '#8A675C', fontSize: 13, marginTop: 2 },
  bannerIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#FFE9CF', alignItems: 'center', justifyContent: 'center' },

  emptyBox: {
    marginHorizontal: 0, backgroundColor: 'rgba(255, 252, 241, 0.94)', borderRadius: 20, padding: 36,
    alignItems: 'center', borderWidth: 1, borderColor: '#EFCB76',
  },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: '#593848', marginTop: 16 },
  emptySub: { fontSize: 13, color: '#8A675C', textAlign: 'center', marginTop: 6, lineHeight: 20 },

  moduleList: { paddingHorizontal: 0, gap: 12 },

  // Active card
  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255, 252, 241, 0.94)',
    borderRadius: 18, padding: 16, borderWidth: 1, borderColor: '#EFCB76',
    shadowColor: '#A64A25', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  cardComplete: { borderColor: '#86efac', backgroundColor: '#f0fdf4' },
  progressArea: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  cardBody: { flex: 1, marginLeft: 12, marginRight: 6 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#542E43' },
  cardSkill: { fontSize: 13, color: '#8A675C', marginTop: 2 },
  itemMeta: { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 8 },
  itemCount: { fontSize: 11, fontWeight: '700', color: '#7A304A' },
  typeBadges: { flexDirection: 'row', gap: 4 },
  typeBadge: { width: 20, height: 20, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },

  // Locked card
  cardLocked: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF4DD',
    borderRadius: 18, padding: 16, borderWidth: 1, borderColor: '#EFCB76', opacity: 0.7,
  },
  lockIcon: {
    width: 52, height: 52, borderRadius: 14, backgroundColor: '#FFE9CF',
    alignItems: 'center', justifyContent: 'center',
  },
  lockBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6,
    backgroundColor: '#FFE9CF', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start',
  },
  lockBadgeText: { fontSize: 10, fontWeight: '700', color: '#8A675C', flexShrink: 1 },
});

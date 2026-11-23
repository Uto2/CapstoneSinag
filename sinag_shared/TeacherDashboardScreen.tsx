import TeacherStruggleAlerts from './TeacherStruggleAlerts';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  type ImageSourcePropType,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  AppAlert as Alert,
  MobileScreen as SafeAreaView,
} from './mobileUI';
import { useReadRefresh } from './useReadRefresh';
import { teacherColors } from './teacherTheme';
import { teacherTabRoute, type TeacherHost } from './teacherNavigation';
import { TeacherBottomNav } from './ui/TeacherBottomNav';

export type Classroom = {
  id: string;
  name: string;
  grade_level: number;
  invite_code: string;
  student_count: number;
  current_quest?: string | null;
  quest_progress?: number | null;
  term1_locked: boolean;
  term2_locked: boolean;
  term3_locked: boolean;
};

type TeacherIdentity = {
  username?: string;
  first_name?: string;
  last_name?: string;
  school_code?: string | null;
} | null;

type Props = {
  host: TeacherHost;
  api: {
    get: (url: string, config?: any) => Promise<{ data: any }>;
    patch: (url: string, data?: any) => Promise<{ data: any }>;
    post: (url: string, data?: any, config?: any) => Promise<{ data: any }>;
  };
  readGet: (url: string, options?: any) => Promise<{ data: any }>;
  readsCache: {
    peek: <T = any>(url: string) => { data: T } | undefined;
  };
  teacher: TeacherIdentity;
  classRoutePrefix: string;
  brandLogoSource?: ImageSourcePropType;
};

export default function TeacherDashboardScreen({
  host,
  api,
  readGet,
  readsCache,
  teacher,
  classRoutePrefix,
  brandLogoSource,
}: Props) {
  const router = useRouter();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [dashboardTab, setDashboardTab] = useState<'today' | 'classes'>(
    tab === 'classes' ? 'classes' : 'today',
  );
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [pendingReviews, setPendingReviews] = useState(0);
  const [, setReviewCounts] = useState({ quizzes: 0, lessons: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [gradeFilter, setGradeFilter] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    if (tab === 'classes' || tab === 'today') {
      setDashboardTab(tab);
    }
  }, [tab]);

  const [showOpenTerm, setShowOpenTerm] = useState(false);
  const [openingTerm, setOpeningTerm] = useState(false);
  const [batchTerm, setBatchTerm] = useState<1 | 2 | 3>(1);
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [batchError, setBatchError] = useState('');
  const openSelectedTerm = async () => {
    if (openingTerm || !selectedClasses.length) return;
    setOpeningTerm(true); setBatchError('');
    const results = await Promise.allSettled(selectedClasses.map(id =>
      api.patch(`/classes/${id}/curriculum-terms/`, { term_number: batchTerm, locked: false })));
    const failed = selectedClasses.filter((_, index) => results[index].status === 'rejected');
    setClasses(previous => previous.map(item => selectedClasses.includes(item.id) && !failed.includes(item.id)
      ? { ...item, [`term${batchTerm}_locked`]: false } : item));
    setOpeningTerm(false);
    if (failed.length) {
      setSelectedClasses(failed);
      setBatchError(`${failed.length} classes could not be updated. Retry the remaining classes.`);
    } else { setShowOpenTerm(false); setSelectedClasses([]); }
  };
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('');
  const [saving, setSaving] = useState(false);
  const sequence = useRef(0);

  const loadClasses = useCallback(
    async (quiet = false) => {
      const request = ++sequence.current;
      const cached = readsCache.peek<Classroom[] | { results: Classroom[] }>('/classes/');
      if (cached) {
        setClasses(Array.isArray(cached.data) ? cached.data : cached.data.results);
      }
      if (!quiet) setLoading(!cached);
      api
        .get('/teacher/review-queue/summary/')
        .then((res) => {
          if (request === sequence.current) {
            setPendingReviews(Number(res.data?.total_pending ?? 0));
            setReviewCounts({ quizzes: Number(res.data?.pending_quizzes ?? 0), lessons: Number(res.data?.pending_lessons ?? 0) });
          }
        })
        .catch(() => {});
      try {
        const response = await readGet('/classes/', { force: quiet, staleTime: 60000 });
        if (request === sequence.current) {
          setClasses(response.data.results ?? response.data);
        }
      } catch (error: any) {
        if (request !== sequence.current) return;
        if ([401, 403, 404].includes(error.response?.status)) setClasses([]);
        if (error.response?.status !== 401) {
          Alert.alert(
            'Could not load classes',
            error.response?.data?.detail ?? 'Check that the SINAG backend is running.',
          );
        }
      } finally {
        if (request === sequence.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [api, readGet, readsCache],
  );

  useReadRefresh(
    useCallback(() => {
      void loadClasses();
      return () => {
        sequence.current += 1;
      };
    }, [loadClasses]),
  );

  const createClass = async () => {
    const gradeNumber = Number(grade);
    if (!name.trim() || ![7, 8, 9, 10].includes(gradeNumber)) {
      Alert.alert('Invalid class', 'Enter a class name and choose a grade level from 7 to 10.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/classes/', { name: name.trim(), grade_level: gradeNumber });
      setName('');
      setGrade('');
      setShowCreate(false);
      await loadClasses(true);
    } catch (error: any) {
      Alert.alert(
        'Could not create class',
        error.response?.data?.detail ?? 'Please check the class details.',
      );
    } finally {
      setSaving(false);
    }
  };

  const shareInviteCode = async (item: Classroom) => {
    const code = item.invite_code || '';
    if (!code) return;
    setCopiedCode(code);
    setTimeout(() => {
      setCopiedCode((current) => (current === code ? null : current));
    }, 2200);
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(code);
        return;
      } catch {}
    }
    try {
      await Share.share({
        message: `Join ${item.name} (Grade ${item.grade_level} Mathematics) on SINAG with invite code: ${code}`,
        title: `${item.name} Invite Code`,
      });
    } catch {}
  };

  const firstName = teacher?.first_name || teacher?.username || 'Teacher';
  const lastName = teacher?.last_name || '';
  const initials = `${firstName.charAt(0)}${lastName.charAt(0) || firstName.charAt(1) || ''}`.toUpperCase();

  const totalLearners = useMemo(
    () => classes.reduce((sum, c) => sum + Number(c.student_count ?? 0), 0),
    [classes],
  );

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classes.filter((item) => {
      if (gradeFilter !== 'all' && Number(item.grade_level) !== gradeFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        String(item.invite_code || '').toLowerCase().includes(q) ||
        `grade ${item.grade_level}`.includes(q)
      );
    });
  }, [classes, gradeFilter, searchQuery]);

  const displayedClasses = useMemo(() => {
    if (dashboardTab === 'today') {
      return classes.slice(0, 3);
    }
    return filteredClasses;
  }, [classes, dashboardTab, filteredClasses]);

  const openReview = () => router.replace(teacherTabRoute(host, 'review'));
  const listHeader = (
    <>
      <View style={styles.topBar}>
        <View style={styles.row}>
          <Image
            source={brandLogoSource ?? require('./assets/sinag-symbol.png')}
            style={{ width: 42, height: 42, borderRadius: 10 }}
            resizeMode="contain"
            accessibilityLabel="SINAG Learning"
          />
          <Text style={styles.brand}>SINAG</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Open profile" onPress={() => router.replace(teacherTabRoute(host, 'profile'))} style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></Pressable>
      </View>
      {dashboardTab === 'today' ? <>
        <View style={styles.greeting}>
          <Text style={styles.meta}>{teacher?.school_code ? `School ${teacher.school_code}` : 'Teacher'}</Text>
          <Text style={styles.title}>Kumusta, {firstName} {lastName}</Text>
        </View>
        <View style={styles.reviewHero}>
          <Text style={styles.reviewEyebrow}>NEEDS YOUR REVIEW</Text>
          <Text style={styles.reviewHeroTitle}>{pendingReviews ? `${pendingReviews} ${pendingReviews === 1 ? 'draft' : 'drafts'}` : 'All caught up'}</Text>
          <Text style={styles.reviewHeroCopy}>{pendingReviews ? 'Review drafts before students see them.' : 'Published content is ready for your classes.'}</Text>
          <Pressable onPress={openReview} accessibilityRole="button" style={styles.reviewHeroButton}><Text style={styles.buttonText}>Review drafts ›</Text></Pressable>
        </View>
        <View style={styles.stats}>
          {[{ label: 'Classes', value: classes.length, action: () => setDashboardTab('classes') }, { label: 'Learners', value: totalLearners, action: () => setDashboardTab('classes') }, { label: 'AI queue', value: pendingReviews, action: openReview }].map((stat, i) => (
            <Pressable key={stat.label} accessibilityRole="button" onPress={stat.action} style={[styles.stat, i > 0 && styles.statDivider]}><Text style={styles.statNumber}>{stat.value}</Text><Text style={styles.meta}>{stat.label}</Text></Pressable>
          ))}
        </View>
      </> : null}
      <View style={styles.section}>
        <Text style={dashboardTab === 'classes' ? styles.title : styles.sectionLabel}>{dashboardTab === 'classes' ? 'Classes' : 'Your classes'}{dashboardTab === 'classes' ? `  ${classes.length}` : ''}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={dashboardTab === 'classes' ? 'Create class' : 'See all classes'} onPress={() => dashboardTab === 'classes' ? setShowCreate(true) : setDashboardTab('classes')} style={dashboardTab === 'classes' ? styles.newButton : undefined}>
          {dashboardTab === 'today' ? <Text style={styles.seeAll}>See all ›</Text> : <MaterialIcons name="add" size={18} color="#FFFFFF" />}
          {dashboardTab === 'classes' && <Text style={styles.primaryText}>New</Text>}
        </Pressable>
      </View>
      {dashboardTab === 'classes' && <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {(['all', 7, 8, 9, 10] as const).map(level => <Pressable key={level} accessibilityRole="button" accessibilityState={{ selected: gradeFilter === level }} onPress={() => setGradeFilter(level)} style={[styles.filter, gradeFilter === level && styles.filterActive]}><Text style={[styles.filterText, gradeFilter === level && { color: '#FFFFFF' }]}>{level === 'all' ? 'All' : `Grade ${level}`}</Text></Pressable>)}
        </ScrollView>
        <View style={styles.search}><MaterialIcons name="search" size={19} color={teacherColors.inkMuted} /><TextInput value={searchQuery} onChangeText={setSearchQuery} placeholder="Search class name or code" placeholderTextColor={teacherColors.inkMuted} style={styles.searchInput} />{searchQuery ? <Pressable accessibilityLabel="Clear search" onPress={() => setSearchQuery('')}><MaterialIcons name="close" size={18} color={teacherColors.inkMuted} /></Pressable> : null}</View>
        <Pressable onPress={() => { setBatchError(''); setSelectedClasses(classes.map(item => item.id)); setShowOpenTerm(true); }} style={styles.batchTrigger}>
          <MaterialIcons name="lock-open" size={18} color={teacherColors.primary} /><Text style={styles.buttonText}>Open term</Text>
        </Pressable>
      </>}
    </>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <FlatList
        data={displayedClasses}
        keyExtractor={item => item.id}
        ListHeaderComponent={listHeader}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={teacherColors.primary} onRefresh={() => { setRefreshing(true); void loadClasses(true); }} />}
        ListEmptyComponent={loading ? <ActivityIndicator style={{ padding: 32 }} color={teacherColors.primary} /> : <Text style={styles.emptyReview}>{classes.length ? 'No matching classes' : 'Create your first class to get started.'}</Text>}
        ListFooterComponent={dashboardTab === 'today' ? <>
          <Pressable onPress={() => setShowCreate(true)} style={styles.createOutline}><Text style={styles.buttonText}>+ Create class</Text></Pressable>
          <TeacherStruggleAlerts api={api} viewerId={teacher?.username ? `${teacher?.school_code || ''}:${teacher.username}` : ''} onReview={openReview} />
        </> : undefined}
        renderItem={({ item, index }) => (
          <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.name}`} onPress={() => router.push(`${classRoutePrefix}/${item.id}` as any)}
            style={({ pressed }) => [styles.classCard, dashboardTab === 'today' && styles.todayCard, dashboardTab === 'today' && index === 0 && styles.firstRow, dashboardTab === 'today' && index === displayedClasses.length - 1 && styles.lastRow, pressed && { opacity: 0.7 }]}>
            <View style={styles.row}>
              <View style={styles.initial}><Text style={styles.initialText}>{item.name.slice(0, 1).toUpperCase()}</Text></View>
              <View style={{ flex: 1 }}><Text style={styles.className}>{item.name}</Text><Text style={styles.meta}>Grade {item.grade_level} / {item.student_count ?? 0} {item.student_count === 1 ? 'learner' : 'learners'}</Text></View>
              {dashboardTab === 'today' && (() => {
                const openTerm = [3, 2, 1].find(term => !(item as any)[`term${term}_locked`]);
                return <View style={styles.termStatus}><View style={[styles.termDot, !openTerm && { backgroundColor: teacherColors.inkMuted }]} /><Text style={[styles.termStatusText, !openTerm && { color: teacherColors.inkMuted }]}>{openTerm ? `Term ${openTerm} open` : 'Terms locked'}</Text></View>;
              })()}
              <MaterialIcons name="chevron-right" size={20} color={teacherColors.inkMuted} />
            </View>
            {dashboardTab === 'classes' && <>
              <View style={styles.joinPanel}><View><Text style={styles.joinLabel}>JOIN CODE</Text><Text style={styles.code}>{item.invite_code}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={`Share invite code for ${item.name}`} onPress={event => { event.stopPropagation(); void shareInviteCode(item); }} style={styles.sharePill}><MaterialIcons name="ios-share" size={16} color={teacherColors.primary} /><Text style={styles.shareLabel}>{copiedCode === item.invite_code ? 'Copied' : 'Share'}</Text></Pressable></View>
            </>}
          </Pressable>
        )}
      />
      {showOpenTerm && <Modal transparent animationType="none" visible onRequestClose={() => { if (!openingTerm) setShowOpenTerm(false); }}>
        <View style={styles.modalBackdrop}><View style={[styles.sheet, { maxHeight: '85%' }]}>
          <View style={[styles.row, { justifyContent: 'space-between' }]}><Text style={styles.title}>Open term</Text><Pressable disabled={openingTerm} onPress={() => setShowOpenTerm(false)} accessibilityLabel="Close"><MaterialIcons name="close" size={24} color={teacherColors.primary} /></Pressable></View>
          <View style={[styles.row, { marginVertical: 16 }]}>{([1, 2, 3] as const).map(term => <Pressable key={term} disabled={openingTerm} onPress={() => setBatchTerm(term)} style={[styles.filter, batchTerm === term && styles.filterActive]}><Text style={[styles.filterText, batchTerm === term && { color: '#FFFFFF' }]}>Term {term}</Text></Pressable>)}</View>
          <Pressable disabled={openingTerm || !classes.length} style={styles.batchSelect} onPress={() => setSelectedClasses(selectedClasses.length === classes.length ? [] : classes.map(item => item.id))}><Text style={styles.buttonText}>{selectedClasses.length === classes.length && classes.length ? 'Deselect all' : 'Select all classes'}</Text><Text style={styles.meta}>{selectedClasses.length} selected</Text></Pressable>
          <ScrollView>{classes.map(item => <Pressable key={item.id} disabled={openingTerm} onPress={() => setSelectedClasses(previous => previous.includes(item.id) ? previous.filter(id => id !== item.id) : [...previous, item.id])} style={styles.batchSelect}>
            <MaterialIcons name={selectedClasses.includes(item.id) ? 'check-box' : 'check-box-outline-blank'} size={24} color={teacherColors.primary} />
            <View style={{ flex: 1 }}><Text style={styles.className}>{item.name}</Text><Text style={styles.meta}>Grade {item.grade_level}</Text></View>
            <Text style={styles.meta}>{(item as any)[`term${batchTerm}_locked`] ? 'Locked' : 'Already open'}</Text>
          </Pressable>)}</ScrollView>
          {!!batchError && <Text accessibilityRole="alert" style={{ color: '#B91C1C', marginVertical: 10 }}>{batchError}</Text>}
          <Pressable disabled={openingTerm || !selectedClasses.length} onPress={() => void openSelectedTerm()} style={[styles.primaryButton, { marginTop: 16, opacity: !selectedClasses.length || openingTerm ? 0.5 : 1 }]}>{openingTerm ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>Open Term {batchTerm} · {selectedClasses.length} classes</Text>}</Pressable>
        </View></View>
      </Modal>}
      <TeacherBottomNav activeTab={dashboardTab} host={host} pendingReviewCount={pendingReviews} />
      <Modal visible={showCreate} transparent animationType="slide" onRequestClose={() => setShowCreate(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close create class" onPress={() => !saving && setShowCreate(false)} />
          <View style={styles.sheet}>
            <View style={[styles.row, { justifyContent: 'space-between' }]}><Text style={styles.title}>Create class</Text><Pressable accessibilityLabel="Close" disabled={saving} onPress={() => setShowCreate(false)} style={styles.shareButton}><MaterialIcons name="close" size={22} color={teacherColors.primary} /></Pressable></View>
            <Text style={styles.fieldLabel}>Class name</Text><TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Rizal" editable={!saving} />
            <Text style={styles.fieldLabel}>Grade level</Text><View style={styles.row}>{[7, 8, 9, 10].map(level => <Pressable key={level} accessibilityRole="button" accessibilityState={{ selected: grade === String(level) }} onPress={() => setGrade(String(level))} style={[styles.filter, { flex: 1 }, grade === String(level) && styles.filterActive]}><Text style={[styles.filterText, grade === String(level) && { color: '#FFFFFF' }]}>G{level}</Text></Pressable>)}</View>
            <Pressable accessibilityRole="button" disabled={saving} onPress={createClass} style={[styles.primaryButton, { marginTop: 24 }]}>{saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>Create class</Text>}</Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  reviewHero: { marginHorizontal: 16, marginTop: 12, padding: 18, borderRadius: 18, backgroundColor: teacherColors.primary, gap: 5 },
  reviewEyebrow: { color: '#FFE3A8', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  reviewHeroTitle: { color: '#FFFFFF', fontSize: 25, fontWeight: '800' },
  reviewHeroCopy: { color: '#FBEAF0', fontSize: 12, lineHeight: 17 },
  reviewHeroButton: { alignSelf: 'flex-start', backgroundColor: '#FFF7EB', paddingHorizontal: 15, minHeight: 42, justifyContent: 'center', borderRadius: 24, marginTop: 8 },
  createOutline: { marginHorizontal: 16, marginTop: 4, minHeight: 46, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: teacherColors.border, alignItems: 'center', justifyContent: 'center' },
  batchTrigger: { marginHorizontal: 16, marginBottom: 12, padding: 12, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: teacherColors.border, minHeight: 46, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 8 },
  batchSelect: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderBottomWidth: 1, borderBottomColor: teacherColors.borderSubtle },
  screen: { flex: 1, backgroundColor: '#FCF6ED' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topBar: { paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: teacherColors.primary, alignItems: 'center', justifyContent: 'center' },
  brand: { fontSize: 15, fontWeight: '800', letterSpacing: 2, color: teacherColors.ink },
  avatar: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: teacherColors.border, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 12, fontWeight: '700', color: teacherColors.primary },
  greeting: { paddingHorizontal: 16, paddingTop: 10 },
  title: { fontSize: 22, fontWeight: '800', color: teacherColors.ink, letterSpacing: -0.6 },
  meta: { fontSize: 12, lineHeight: 17, color: teacherColors.inkMuted },
  primaryButton: { minHeight: 46, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: teacherColors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  buttonText: { color: teacherColors.primary, fontSize: 14, fontWeight: '700' },
  aiButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: teacherColors.border, borderRadius: 12 },
  count: { color: '#FFFFFF', backgroundColor: teacherColors.primary, borderRadius: 5, paddingHorizontal: 5, fontSize: 12, fontWeight: '700' },
  stats: { marginHorizontal: 16, marginTop: 16, flexDirection: 'row', borderWidth: 1, borderColor: teacherColors.border, borderRadius: 14, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  stat: { flex: 1, paddingVertical: 10, paddingHorizontal: 14 },
  statDivider: { borderLeftWidth: 1, borderLeftColor: teacherColors.borderSubtle },
  statNumber: { color: teacherColors.ink, fontSize: 23, fontWeight: '700', marginBottom: 2 },
  section: { marginHorizontal: 16, marginTop: 18, marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { fontSize: 19, fontWeight: '700', color: teacherColors.ink },
  seeAll: { color: teacherColors.primary, fontSize: 14, fontWeight: '600', paddingVertical: 10 },
  termStatus: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  termDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: teacherColors.success },
  termStatusText: { fontSize: 12, fontWeight: '600', color: teacherColors.success },
  reviewBox: { marginHorizontal: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: teacherColors.border, borderRadius: 14, overflow: 'hidden' },
  reviewRow: { minHeight: 60, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: teacherColors.border },
  smallIcon: { width: 34, height: 34, borderRadius: 8, backgroundColor: teacherColors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  reviewLabel: { flex: 1, color: teacherColors.ink, fontSize: 14, fontWeight: '600' },
  pendingDot: { width: 6, height: 6, backgroundColor: '#E99B25', borderRadius: 3 },
  emptyReview: { padding: 20, fontSize: 13, color: teacherColors.inkMuted },
  newButton: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: teacherColors.primary, borderRadius: 10, paddingHorizontal: 13, minHeight: 42 },
  filters: { paddingHorizontal: 16, gap: 7, paddingBottom: 14 },
  filter: { minHeight: 42, paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: teacherColors.border, alignItems: 'center', justifyContent: 'center' },
  filterActive: { backgroundColor: teacherColors.primary, borderColor: teacherColors.primary },
  filterText: { fontSize: 12, fontWeight: '600', color: teacherColors.ink },
  search: { marginHorizontal: 16, marginBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: teacherColors.border, borderRadius: 12, backgroundColor: '#FFFFFF', paddingHorizontal: 12 },
  searchInput: { flex: 1, minHeight: 44, color: teacherColors.ink, fontSize: 14 },
  classCard: { marginHorizontal: 16, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: teacherColors.border, borderRadius: 14, backgroundColor: '#FFFFFF' },
  todayCard: { marginBottom: 12, borderRadius: 20, borderBottomWidth: 1, paddingVertical: 16 },
  firstRow: {},
  lastRow: {},
  initial: { width: 42, height: 42, borderRadius: 9, backgroundColor: teacherColors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  initialText: { color: teacherColors.primary, fontSize: 16, fontWeight: '700' },
  className: { color: teacherColors.ink, fontSize: 16, fontWeight: '700', marginBottom: 2 },
  terms: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: teacherColors.borderSubtle, paddingVertical: 8, marginVertical: 10 },
  term: { flex: 1, paddingHorizontal: 8, gap: 4 },
  termTitle: { color: teacherColors.ink, fontSize: 12, fontWeight: '700' },
  joinPanel: { marginTop: 14, paddingVertical: 9, paddingHorizontal: 12, backgroundColor: '#FBF5EF', borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  joinLabel: { fontSize: 9, letterSpacing: 1.4, color: teacherColors.inkMuted, marginBottom: 3 },
  sharePill: { minHeight: 42, paddingHorizontal: 13, borderRadius: 11, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E9CDD6', flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  shareLabel: { color: teacherColors.primary, fontSize: 12, fontWeight: '700' },
  code: { fontSize: 13, fontWeight: '800', letterSpacing: 1, color: teacherColors.ink },
  shareButton: { width: 42, height: 42, borderWidth: 1, borderColor: teacherColors.border, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(32,18,26,0.4)' },
  sheet: { padding: 24, paddingBottom: 36, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#FCF6ED' },
  fieldLabel: { fontSize: 13, color: teacherColors.inkSecondary, fontWeight: '600', marginTop: 20, marginBottom: 8 },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: teacherColors.border, borderRadius: 10, padding: 12, fontSize: 16, color: teacherColors.ink },
});

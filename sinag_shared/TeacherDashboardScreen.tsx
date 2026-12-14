import TeacherStruggleAlerts from './TeacherStruggleAlerts';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  type ImageSourcePropType,
  Keyboard,
  KeyboardAvoidingView,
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
    delete: (url: string, config?: any) => Promise<{ data?: any }>;
  };
  readGet: (url: string, options?: any) => Promise<{ data: any }>;
  readsCache: {
    peek: <T = any>(url: string, options?: any) => { data: T } | undefined;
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
  const [classes, setClasses] = useState<Classroom[]>(() => {
    const cached = readsCache.peek<Classroom[] | { results: Classroom[] }>('/classes/')?.data;
    return cached ? (Array.isArray(cached) ? cached : cached.results ?? []) : [];
  });
  const [pendingReviews, setPendingReviews] = useState<number>(() => {
    const cachedSummary = readsCache.peek<any>('/teacher/review-queue/summary/', { params: { counts_only: 1 } })?.data;
    if (!cachedSummary) return 0;
    return cachedSummary.pending_remedials !== undefined || cachedSummary.pending_quizzes !== undefined || cachedSummary.pending_lessons !== undefined
      ? Number(cachedSummary.pending_remedials ?? 0) + Number(cachedSummary.pending_quizzes ?? 0) + Number(cachedSummary.pending_lessons ?? 0)
      : Number(cachedSummary.total_pending ?? 0);
  });
  const [, setReviewCounts] = useState({ quizzes: 0, lessons: 0 });
  const [loading, setLoading] = useState(() => !readsCache.peek('/classes/'));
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
  const [createError, setCreateError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Classroom | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const sequence = useRef(0);

  const openCreateModal = () => {
    setCreateError('');
    setShowCreate(true);
  };

  const openDeleteModal = (item: Classroom) => {
    setDeleteTarget(item);
    setDeleteConfirmText('');
    setDeleteError('');
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    Keyboard.dismiss();
    setDeleteTarget(null);
    setDeleteConfirmText('');
    setDeleteError('');
  };

  const loadClasses = useCallback(
    async (quiet = false) => {
      const request = ++sequence.current;
      const cached = readsCache.peek<Classroom[] | { results: Classroom[] }>('/classes/');
      if (cached) {
        setClasses(Array.isArray(cached.data) ? cached.data : cached.data.results);
      }
      if (!quiet) setLoading(!cached);
      readGet('/teacher/review-queue/summary/', { params: { counts_only: 1 }, force: quiet, staleTime: 30000 })
        .then((res) => {
          if (request === sequence.current) {
            const d = res.data || {};
            const count =
              d.pending_remedials !== undefined || d.pending_quizzes !== undefined || d.pending_lessons !== undefined
                ? Number(d.pending_remedials ?? 0) + Number(d.pending_quizzes ?? 0) + Number(d.pending_lessons ?? 0)
                : Number(d.total_pending ?? 0);
            setPendingReviews(count);
            setReviewCounts({ quizzes: Number(d.pending_quizzes ?? 0), lessons: Number(d.pending_lessons ?? 0) });
          }
        })
        .catch(() => {});
      try {
        const response = await readGet('/classes/', { force: quiet, staleTime: 60000 });
        if (request === sequence.current) {
          const list: Classroom[] = response.data.results ?? response.data;
          setClasses(list);
          // Silently warm the first class heatmap so tapping Heatmap is instant.
          if (list.length > 0 && list[0]?.id) {
            void readGet(`/classes/${list[0].id}/analytics/`, {
              params: { view: 'heatmap' },
              staleTime: 45000,
            }).catch(() => null);
          }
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
    if (saving) return;
    const gradeNumber = Number(grade);
    if (!name.trim() || ![7, 8, 9, 10].includes(gradeNumber)) {
      setCreateError('Enter a class name and choose a grade level from 7 to 10.');
      return;
    }
    setCreateError('');
    setSaving(true);
    try {
      await api.post(
        '/classes/',
        { name: name.trim(), grade_level: gradeNumber },
        { timeout: 45000 },
      );
      setName('');
      setGrade('');
      setCreateError('');
      setShowCreate(false);
      await loadClasses(true);
    } catch (error: any) {
      const data = error?.response?.data;
      const msg =
        error?.code === 'ECONNABORTED'
          ? 'Creating the class timed out. Pull down to refresh in case it finished, or try again.'
          : data?.detail ||
            data?.error ||
            (Array.isArray(data?.name) ? data.name[0] : null) ||
            (Array.isArray(data?.grade_level) ? data.grade_level[0] : null) ||
            'Could not create class. Please check the class details and try again.';
      setCreateError(String(msg));
    } finally {
      setSaving(false);
    }
  };

  const isDeleteConfirmed =
    !!deleteTarget &&
    deleteConfirmText.trim().toLowerCase() === deleteTarget.name.trim().toLowerCase();

  const confirmDeleteClass = async () => {
    if (!deleteTarget || deleting || !isDeleteConfirmed) return;
    Keyboard.dismiss();
    setDeleteError('');
    setDeleting(true);
    const targetId = deleteTarget.id;
    try {
      await api.delete(`/classes/${targetId}/`, { timeout: 30000 });
      setClasses((prev) => prev.filter((item) => item.id !== targetId));
      setDeleteTarget(null);
      setDeleteConfirmText('');
      setDeleteError('');
      await loadClasses(true);
    } catch (error: any) {
      const data = error?.response?.data;
      const msg =
        data?.error ||
        data?.detail ||
        (error?.code === 'ECONNABORTED'
          ? 'Deleting the class timed out. Pull down to refresh and check your classes list.'
          : 'Could not delete class. Please try again.');
      setDeleteError(String(msg));
    } finally {
      setDeleting(false);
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

  const sortedClasses = useMemo(
    () =>
      [...classes].sort(
        (a, b) =>
          Number(a.grade_level ?? 99) - Number(b.grade_level ?? 99) ||
          a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }),
      ),
    [classes],
  );

  const availableGrades = useMemo(() => {
    const grades = new Set<number>();
    for (const item of sortedClasses) {
      const g = Number(item.grade_level);
      if (Number.isFinite(g) && g > 0) grades.add(g);
    }
    return Array.from(grades).sort((a, b) => a - b);
  }, [sortedClasses]);

  useEffect(() => {
    if (gradeFilter !== 'all' && !availableGrades.includes(gradeFilter)) {
      setGradeFilter('all');
    }
  }, [gradeFilter, availableGrades]);

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedClasses.filter((item) => {
      if (gradeFilter !== 'all' && Number(item.grade_level) !== gradeFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        String(item.invite_code || '').toLowerCase().includes(q) ||
        `grade ${item.grade_level}`.includes(q)
      );
    });
  }, [sortedClasses, gradeFilter, searchQuery]);

  type ClassListRow =
    | { kind: 'header'; key: string; grade: number; count: number }
    | { kind: 'class'; key: string; item: Classroom };

  const displayedRows = useMemo<ClassListRow[]>(() => {
    if (dashboardTab === 'today') {
      return sortedClasses.slice(0, 3).map((item) => ({ kind: 'class', key: item.id, item }));
    }
    const rows: ClassListRow[] = [];
    const grouped = new Map<number, Classroom[]>();
    for (const item of filteredClasses) {
      const g = Number(item.grade_level) || 0;
      const bucket = grouped.get(g) ?? [];
      bucket.push(item);
      grouped.set(g, bucket);
    }
    const sortedGrades = Array.from(grouped.keys()).sort((a, b) => a - b);
    for (const g of sortedGrades) {
      const items = grouped.get(g) ?? [];
      rows.push({ kind: 'header', key: `grade-header-${g}`, grade: g, count: items.length });
      for (const item of items) {
        rows.push({ kind: 'class', key: item.id, item });
      }
    }
    return rows;
  }, [sortedClasses, dashboardTab, filteredClasses]);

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
        <Pressable accessibilityRole="button" accessibilityLabel={dashboardTab === 'classes' ? 'Create class' : 'See all classes'} onPress={() => dashboardTab === 'classes' ? openCreateModal() : setDashboardTab('classes')} style={dashboardTab === 'classes' ? styles.newButton : undefined}>
          {dashboardTab === 'today' ? <Text style={styles.seeAll}>See all ›</Text> : <MaterialIcons name="add" size={18} color="#FFFFFF" />}
          {dashboardTab === 'classes' && <Text style={styles.primaryText}>New</Text>}
        </Pressable>
      </View>
      {dashboardTab === 'classes' && <>
        {availableGrades.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {(['all', ...availableGrades] as const).map(level => {
              const count = level === 'all'
                ? sortedClasses.length
                : sortedClasses.filter(item => Number(item.grade_level) === level).length;
              return (
                <Pressable
                  key={String(level)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: gradeFilter === level }}
                  onPress={() => setGradeFilter(level)}
                  style={[styles.filter, gradeFilter === level && styles.filterActive]}
                >
                  <Text style={[styles.filterText, gradeFilter === level && { color: '#FFFFFF' }]}>
                    {level === 'all' ? `All (${count})` : `G${level} (${count})`}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
        <View style={styles.search}><MaterialIcons name="search" size={19} color={teacherColors.inkMuted} /><TextInput value={searchQuery} onChangeText={setSearchQuery} placeholder="Search class name or code" placeholderTextColor={teacherColors.inkMuted} style={styles.searchInput} />{searchQuery ? <Pressable accessibilityLabel="Clear search" onPress={() => setSearchQuery('')}><MaterialIcons name="close" size={18} color={teacherColors.inkMuted} /></Pressable> : null}</View>
        <Pressable onPress={() => { setBatchError(''); setSelectedClasses(sortedClasses.map(item => item.id)); setShowOpenTerm(true); }} style={styles.batchTrigger}>
          <MaterialIcons name="lock-open" size={18} color={teacherColors.primary} /><Text style={styles.buttonText}>Open term</Text>
        </Pressable>
      </>}
    </>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <FlatList
        data={displayedRows}
        keyExtractor={row => row.key}
        ListHeaderComponent={listHeader}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={teacherColors.primary} onRefresh={() => { setRefreshing(true); void loadClasses(true); }} />}
        ListEmptyComponent={loading ? <ActivityIndicator style={{ padding: 32 }} color={teacherColors.primary} /> : <Text style={styles.emptyReview}>{classes.length ? 'No matching classes' : 'Create your first class to get started.'}</Text>}
        ListFooterComponent={dashboardTab === 'today' ? <>
          <Pressable onPress={openCreateModal} style={styles.createOutline}><Text style={styles.buttonText}>+ Create class</Text></Pressable>
          <TeacherStruggleAlerts
            api={api}
            readGet={readGet}
            readsCache={readsCache}
            viewerId={teacher?.username ? `${teacher?.school_code || ''}:${teacher.username}` : ''}
            onReview={openReview}
          />
        </> : undefined}
        renderItem={({ item: row, index }) => {
          if (row.kind === 'header') {
            return (
              <View style={[styles.gradeSectionHeader, index > 0 && { marginTop: 6 }]}>
                <Text style={styles.gradeSectionTitle}>Grade {row.grade}</Text>
                <Text style={styles.gradeSectionCount}>
                  {row.count} {row.count === 1 ? 'class' : 'classes'}
                </Text>
              </View>
            );
          }
          const item = row.item;
          return (
          <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.name}`} onPress={() => router.push(`${classRoutePrefix}/${item.id}` as any)}
            style={({ pressed }) => [styles.classCard, dashboardTab === 'today' && styles.todayCard, dashboardTab === 'today' && index === 0 && styles.firstRow, dashboardTab === 'today' && index === displayedRows.length - 1 && styles.lastRow, pressed && { opacity: 0.7 }]}>
            <View style={styles.row}>
              <View style={styles.initial}><Text style={styles.initialText}>{item.name.slice(0, 1).toUpperCase()}</Text></View>
              <View style={{ flex: 1 }}><Text style={styles.className}>{item.name}</Text><Text style={styles.meta}>Grade {item.grade_level} / {item.student_count ?? 0} {item.student_count === 1 ? 'learner' : 'learners'}</Text></View>
              {dashboardTab === 'today' && (() => {
                const openTerm = [3, 2, 1].find(term => !(item as any)[`term${term}_locked`]);
                return <View style={styles.termStatus}><View style={[styles.termDot, !openTerm && { backgroundColor: teacherColors.inkMuted }]} /><Text style={[styles.termStatusText, !openTerm && { color: teacherColors.inkMuted }]}>{openTerm ? `Term ${openTerm} open` : 'Terms locked'}</Text></View>;
              })()}
              {dashboardTab === 'today' && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete class ${item.name}`}
                  hitSlop={6}
                  onPress={event => { event.stopPropagation(); openDeleteModal(item); }}
                  style={styles.todayDeleteBtn}
                >
                  <MaterialIcons name="delete-outline" size={18} color="#B91C1C" />
                </Pressable>
              )}
              <MaterialIcons name="chevron-right" size={20} color={teacherColors.inkMuted} />
            </View>
            {dashboardTab === 'classes' && <>
              <View style={styles.joinPanel}>
                <View style={{ flexShrink: 1 }}>
                  <Text style={styles.joinLabel}>JOIN CODE</Text>
                  <Text style={styles.code}>{item.invite_code}</Text>
                </View>
                <View style={styles.cardActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Share invite code for ${item.name}`}
                    onPress={event => { event.stopPropagation(); void shareInviteCode(item); }}
                    style={styles.sharePill}
                  >
                    <MaterialIcons name="ios-share" size={16} color={teacherColors.primary} />
                    <Text style={styles.shareLabel}>{copiedCode === item.invite_code ? 'Copied' : 'Share'}</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete class ${item.name}`}
                    onPress={event => { event.stopPropagation(); openDeleteModal(item); }}
                    style={styles.deletePill}
                  >
                    <MaterialIcons name="delete-outline" size={16} color="#B91C1C" />
                    <Text style={styles.deletePillLabel}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            </>}
          </Pressable>
          );
        }}
      />
      {showOpenTerm && <Modal transparent animationType="none" visible onRequestClose={() => { if (!openingTerm) setShowOpenTerm(false); }}>
        <View style={styles.modalBackdrop}><View style={[styles.sheet, { maxHeight: '85%' }]}>
          <View style={[styles.row, { justifyContent: 'space-between' }]}><Text style={styles.title}>Open term</Text><Pressable disabled={openingTerm} onPress={() => setShowOpenTerm(false)} accessibilityLabel="Close"><MaterialIcons name="close" size={24} color={teacherColors.primary} /></Pressable></View>
          <View style={[styles.row, { marginVertical: 16 }]}>{([1, 2, 3] as const).map(term => <Pressable key={term} disabled={openingTerm} onPress={() => setBatchTerm(term)} style={[styles.filter, batchTerm === term && styles.filterActive]}><Text style={[styles.filterText, batchTerm === term && { color: '#FFFFFF' }]}>Term {term}</Text></Pressable>)}</View>
          <Pressable disabled={openingTerm || !sortedClasses.length} style={styles.batchSelect} onPress={() => setSelectedClasses(selectedClasses.length === sortedClasses.length ? [] : sortedClasses.map(item => item.id))}><Text style={styles.buttonText}>{selectedClasses.length === sortedClasses.length && sortedClasses.length ? 'Deselect all' : 'Select all classes'}</Text><Text style={styles.meta}>{selectedClasses.length} selected</Text></Pressable>
          <ScrollView>{sortedClasses.map(item => <Pressable key={item.id} disabled={openingTerm} onPress={() => setSelectedClasses(previous => previous.includes(item.id) ? previous.filter(id => id !== item.id) : [...previous, item.id])} style={styles.batchSelect}>
            <MaterialIcons name={selectedClasses.includes(item.id) ? 'check-box' : 'check-box-outline-blank'} size={24} color={teacherColors.primary} />
            <View style={{ flex: 1 }}><Text style={styles.className}>{item.name}</Text><Text style={styles.meta}>Grade {item.grade_level}</Text></View>
            <Text style={styles.meta}>{(item as any)[`term${batchTerm}_locked`] ? 'Locked' : 'Already open'}</Text>
          </Pressable>)}</ScrollView>
          {!!batchError && <Text accessibilityRole="alert" style={{ color: '#B91C1C', marginVertical: 10 }}>{batchError}</Text>}
          <Pressable disabled={openingTerm || !selectedClasses.length} onPress={() => void openSelectedTerm()} style={[styles.primaryButton, { marginTop: 16, opacity: !selectedClasses.length || openingTerm ? 0.5 : 1 }]}>{openingTerm ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>Open Term {batchTerm} · {selectedClasses.length} classes</Text>}</Pressable>
        </View></View>
      </Modal>}
      <TeacherBottomNav activeTab={dashboardTab} host={host} pendingReviewCount={pendingReviews} />
      {showCreate && (
        <Modal
          visible
          transparent
          statusBarTranslucent
          animationType="none"
          onRequestClose={() => { if (!saving) setShowCreate(false); }}
        >
          <View style={styles.modalBackdrop}>
            <KeyboardAvoidingView
              behavior="padding"
              style={styles.modalKeyboardAvoid}
            >
              <Pressable
                style={StyleSheet.absoluteFill}
                accessibilityLabel="Close create class"
                onPress={() => {
                  Keyboard.dismiss();
                  if (!saving) setShowCreate(false);
                }}
              />
              <ScrollView
                style={styles.createSheetScroll}
                contentContainerStyle={styles.createSheetContent}
                keyboardShouldPersistTaps="handled"
                bounces={false}
                showsVerticalScrollIndicator={false}
              >
                <View style={[styles.row, { justifyContent: 'space-between' }]}>
                  <Text style={styles.title}>Create class</Text>
                  <Pressable
                    accessibilityLabel="Close"
                    disabled={saving}
                    onPress={() => {
                      Keyboard.dismiss();
                      setShowCreate(false);
                    }}
                    style={styles.shareButton}
                  >
                    <MaterialIcons name="close" size={22} color={teacherColors.primary} />
                  </Pressable>
                </View>
                <Text style={styles.fieldLabel}>Class name</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={(value) => { setName(value); if (createError) setCreateError(''); }}
                  placeholder="e.g. Rizal"
                  placeholderTextColor={teacherColors.inkMuted}
                  returnKeyType="done"
                  onSubmitEditing={() => Keyboard.dismiss()}
                  editable={!saving}
                />
                <Text style={styles.fieldLabel}>Grade level</Text>
                <View style={styles.row}>
                  {[7, 8, 9, 10].map(level => (
                    <Pressable
                      key={level}
                      disabled={saving}
                      accessibilityRole="button"
                      accessibilityState={{ selected: grade === String(level) }}
                      onPress={() => {
                        Keyboard.dismiss();
                        setGrade(String(level));
                        if (createError) setCreateError('');
                      }}
                      style={[styles.filter, { flex: 1 }, grade === String(level) && styles.filterActive]}
                    >
                      <Text style={[styles.filterText, grade === String(level) && { color: '#FFFFFF' }]}>G{level}</Text>
                    </Pressable>
                  ))}
                </View>
                {!!createError && (
                  <Text accessibilityRole="alert" style={styles.createError}>{createError}</Text>
                )}
                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  onPress={() => {
                    Keyboard.dismiss();
                    void createClass();
                  }}
                  style={[styles.primaryButton, { marginTop: 20, opacity: saving ? 0.75 : 1 }]}
                >
                  {saving ? (
                    <>
                      <ActivityIndicator color="#FFFFFF" />
                      <Text style={styles.primaryText}>Setting up DepEd modules...</Text>
                    </>
                  ) : (
                    <Text style={styles.primaryText}>Create class</Text>
                  )}
                </Pressable>
              </ScrollView>
            </KeyboardAvoidingView>
          </View>
        </Modal>
      )}
      {deleteTarget && (
        <Modal
          visible
          transparent
          statusBarTranslucent
          animationType="none"
          onRequestClose={closeDeleteModal}
        >
          <View style={styles.modalBackdrop}>
            <KeyboardAvoidingView
              behavior="padding"
              style={styles.modalKeyboardAvoid}
            >
              <Pressable
                style={StyleSheet.absoluteFill}
                accessibilityLabel="Cancel delete class"
                onPress={closeDeleteModal}
              />
              <ScrollView
                style={styles.createSheetScroll}
                contentContainerStyle={styles.createSheetContent}
                keyboardShouldPersistTaps="handled"
                bounces={false}
                showsVerticalScrollIndicator={false}
              >
                <View style={[styles.row, { justifyContent: 'space-between' }]}>
                  <View style={styles.row}>
                    <View style={styles.dangerIconBadge}>
                      <MaterialIcons name="warning-amber" size={20} color="#B91C1C" />
                    </View>
                    <Text style={styles.title}>Delete class?</Text>
                  </View>
                  <Pressable
                    accessibilityLabel="Close"
                    disabled={deleting}
                    onPress={closeDeleteModal}
                    style={styles.shareButton}
                  >
                    <MaterialIcons name="close" size={22} color={teacherColors.primary} />
                  </Pressable>
                </View>

                <View style={styles.dangerSummaryBox}>
                  <Text style={styles.dangerSummaryTitle}>
                    {deleteTarget.name} · Grade {deleteTarget.grade_level}
                  </Text>
                  <Text style={styles.dangerSummaryCopy}>
                    This permanently removes this class, its modules, and {deleteTarget.student_count ?? 0}{' '}
                    {deleteTarget.student_count === 1 ? 'learner enrollment' : 'learner enrollments'}. Classes with recorded student quiz runs are protected and cannot be deleted.
                  </Text>
                </View>

                <Text style={styles.fieldLabel}>
                  Type <Text style={styles.confirmToken}>"{deleteTarget.name}"</Text> to confirm deletion
                </Text>
                <TextInput
                  style={styles.input}
                  value={deleteConfirmText}
                  onChangeText={(value) => {
                    setDeleteConfirmText(value);
                    if (deleteError) setDeleteError('');
                  }}
                  placeholder={deleteTarget.name}
                  placeholderTextColor={teacherColors.inkMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={() => Keyboard.dismiss()}
                  editable={!deleting}
                />

                {!!deleteError && (
                  <Text accessibilityRole="alert" style={styles.createError}>{deleteError}</Text>
                )}

                <View style={styles.deleteActionRow}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={deleting}
                    onPress={closeDeleteModal}
                    style={[styles.cancelSheetButton, deleting && { opacity: 0.6 }]}
                  >
                    <Text style={styles.cancelSheetText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !isDeleteConfirmed || deleting }}
                    disabled={!isDeleteConfirmed || deleting}
                    onPress={() => void confirmDeleteClass()}
                    style={[
                      styles.dangerConfirmButton,
                      (!isDeleteConfirmed || deleting) && { opacity: 0.4 },
                    ]}
                  >
                    {deleting ? (
                      <>
                        <ActivityIndicator color="#FFFFFF" />
                        <Text style={styles.primaryText}>Deleting...</Text>
                      </>
                    ) : (
                      <>
                        <MaterialIcons name="delete-forever" size={18} color="#FFFFFF" />
                        <Text style={styles.primaryText}>Delete class</Text>
                      </>
                    )}
                  </Pressable>
                </View>
              </ScrollView>
            </KeyboardAvoidingView>
          </View>
        </Modal>
      )}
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
  gradeSectionHeader: { marginHorizontal: 16, marginBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gradeSectionTitle: { fontSize: 12.5, fontWeight: '800', color: teacherColors.primary, letterSpacing: 0.6, textTransform: 'uppercase' },
  gradeSectionCount: { fontSize: 11.5, fontWeight: '600', color: teacherColors.inkMuted },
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
  joinPanel: { marginTop: 14, paddingVertical: 9, paddingHorizontal: 12, backgroundColor: '#FBF5EF', borderRadius: 13, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  joinLabel: { fontSize: 9, letterSpacing: 1.4, color: teacherColors.inkMuted, marginBottom: 3 },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  todayDeleteBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#FFF5F5', borderWidth: 1, borderColor: '#F5C2C7', alignItems: 'center', justifyContent: 'center' },
  sharePill: { minHeight: 42, paddingHorizontal: 13, borderRadius: 11, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E9CDD6', flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  shareLabel: { color: teacherColors.primary, fontSize: 12, fontWeight: '700' },
  deletePill: { minHeight: 42, paddingHorizontal: 12, borderRadius: 11, backgroundColor: '#FFF5F5', borderWidth: 1, borderColor: '#F5C2C7', flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center' },
  deletePillLabel: { color: '#B91C1C', fontSize: 12, fontWeight: '700' },
  code: { fontSize: 13, fontWeight: '800', letterSpacing: 1, color: teacherColors.ink },
  shareButton: { width: 42, height: 42, borderWidth: 1, borderColor: teacherColors.border, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(32,18,26,0.4)' },
  modalKeyboardAvoid: { flex: 1, justifyContent: 'flex-end' },
  sheet: { padding: 24, paddingBottom: 36, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#FCF6ED' },
  createSheetScroll: { flexGrow: 0, maxHeight: '88%', borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#FCF6ED' },
  createSheetContent: { padding: 24, paddingBottom: 36 },
  fieldLabel: { fontSize: 13, color: teacherColors.inkSecondary, fontWeight: '600', marginTop: 20, marginBottom: 8 },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: teacherColors.border, borderRadius: 10, padding: 12, fontSize: 16, color: teacherColors.ink },
  createError: { color: '#B91C1C', fontSize: 13, fontWeight: '600', marginTop: 14, lineHeight: 18 },
  dangerIconBadge: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#FEE2E2', alignItems: 'center', justifyContent: 'center' },
  dangerSummaryBox: { marginTop: 16, padding: 14, borderRadius: 12, backgroundColor: '#FFF5F5', borderWidth: 1, borderColor: '#FECACA', gap: 4 },
  dangerSummaryTitle: { fontSize: 14, fontWeight: '800', color: '#991B1B' },
  dangerSummaryCopy: { fontSize: 12.5, lineHeight: 18, color: '#7F1D1D' },
  confirmToken: { fontWeight: '800', color: teacherColors.ink },
  deleteActionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 20 },
  cancelSheetButton: { flex: 1, minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: teacherColors.border, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  cancelSheetText: { color: teacherColors.ink, fontSize: 14, fontWeight: '700' },
  dangerConfirmButton: { flex: 1.4, minHeight: 46, borderRadius: 12, backgroundColor: '#B91C1C', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 14 },
});

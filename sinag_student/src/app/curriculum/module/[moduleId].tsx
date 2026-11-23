import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import PdfMaterialReader from '../../../components/PdfMaterialReader';
import {
  LibraryModule,
  ModuleReadingProgress,
  StudentModuleLibraryResponse,
  getLocalReadingProgress,
  syncReadingProgress,
} from '../../../lib/pdfLibrary';
import {
  AppHeader,
  Card,
  ChunkyButton,
  Screen,
  colors,
  radius,
  space,
  typography,
} from '../../../../../sinag_shared/ui';

type ClassModuleItem = {
  id: string;
  title: string;
  type: string;
  order: number;
  quest_id: string | null;
  is_completed: boolean;
  is_locked?: boolean;
};

type ClassModuleSummary = {
  id: string;
  title: string;
  description?: string;
  skill_id?: string;
  skill_name: string;
  term_number?: number;
  is_locked: boolean;
  lock_reason?: string | null;
  availability?: { available: boolean; detail?: string | null };
  total_items: number;
  completed_items: number;
  is_complete: boolean;
  items?: ClassModuleItem[];
  locked_items?: ClassModuleItem[];
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cachedClassModule(identifier: string): ClassModuleSummary | null {
  const direct = studentReads.peek<ClassModuleSummary>(`/modules/${encodeURIComponent(identifier)}/student-summary/`)?.data;
  if (direct) return direct;
  const list = studentReads.peek<{ modules?: ClassModuleSummary[] }>('/classes/my-lesson-modules/')?.data?.modules;
  return list?.find((m) => m.id === identifier) ?? null;
}

function cachedOverview(identifier: string): LibraryModule | null {
  const direct = studentReads.peek<LibraryModule>(`/library/modules/${encodeURIComponent(identifier)}/`)?.data;
  if (direct) return direct;
  const catalog = studentReads.peek<StudentModuleLibraryResponse>('/library/modules/')?.data;
  return (
    catalog?.modules.find(
      (mod) => mod.package_id === identifier || mod.module_id === identifier,
    ) ?? null
  );
}

export default function ModuleDetailScreen() {
  const { moduleId } = useLocalSearchParams<{ moduleId: string }>();
  const router = useRouter();
  const identifier = String(moduleId || '');

  const [moduleData, setModuleData] = useState<LibraryModule | null>(() =>
    identifier ? cachedOverview(identifier) : null,
  );
  const [classModule, setClassModule] = useState<ClassModuleSummary | null>(() =>
    identifier ? cachedClassModule(identifier) : null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingRead, setSavingRead] = useState(false);
  const [readingProgress, setReadingProgress] = useState<ModuleReadingProgress | null>(
    () => moduleData?.reading_progress ?? null,
  );

  const sequence = useRef(0);
  const pageSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    if (!identifier) {
      setError('Lesson not found.');
      setLoading(false);
      return;
    }
    const request = ++sequence.current;
    const cached = cachedOverview(identifier);
    const cachedClass = cachedClassModule(identifier);
    if (cached) {
      setModuleData(cached);
      setReadingProgress(cached.reading_progress);
    }
    if (cachedClass) {
      setClassModule(cachedClass);
    }
    setLoading(!cached && !cachedClass);
    setError('');

    try {
      const isUuid = UUID_RE.test(identifier);
      const [libOutcome, summaryOutcome] = await Promise.allSettled([
        readGet<LibraryModule>(`/library/modules/${encodeURIComponent(identifier)}/`, { force: true }),
        isUuid
          ? readGet<ClassModuleSummary>(`/modules/${encodeURIComponent(identifier)}/student-summary/`, { force: true })
          : Promise.resolve(null),
      ]);
      if (request !== sequence.current) return;

      let resolvedLib: LibraryModule | null = null;
      let resolvedClass: ClassModuleSummary | null = null;

      if (libOutcome.status === 'fulfilled' && libOutcome.value?.data) {
        resolvedLib = libOutcome.value.data;
        const local = await getLocalReadingProgress(resolvedLib.package_id);
        if (request !== sequence.current) return;
        const mergedProgress: ModuleReadingProgress = {
          ...resolvedLib.reading_progress,
          last_page:
            local?.last_page && !resolvedLib.reading_progress.has_started
              ? local.last_page
              : resolvedLib.reading_progress.last_page,
          is_read: resolvedLib.reading_progress.is_read || Boolean(local?.is_read),
        };
        setModuleData(resolvedLib);
        setReadingProgress(mergedProgress);
      }

      if (summaryOutcome.status === 'fulfilled' && summaryOutcome.value?.data) {
        resolvedClass = summaryOutcome.value.data;
        setClassModule(resolvedClass);
      } else if (!isUuid && resolvedLib?.module_id) {
        try {
          const { data } = await readGet<ClassModuleSummary>(
            `/modules/${encodeURIComponent(resolvedLib.module_id)}/student-summary/`,
            { force: true },
          );
          if (request === sequence.current) {
            resolvedClass = data;
            setClassModule(data);
          }
        } catch {
          // DepEd PDF still renders even if the linked module is locked or unavailable
        }
      }

      if (!resolvedLib && !resolvedClass) {
        const firstErr =
          summaryOutcome.status === 'rejected'
            ? summaryOutcome.reason
            : libOutcome.status === 'rejected'
              ? libOutcome.reason
              : null;
        setError(apiErrorMessage(firstErr, 'Could not load this lesson overview.'));
      }
    } finally {
      if (request === sequence.current) {
        setLoading(false);
      }
    }
  }, [identifier]);

  useReadRefresh(
    useCallback(() => {
      void load();
      return () => {
        sequence.current += 1;
        if (pageSaveTimer.current) {
          clearTimeout(pageSaveTimer.current);
          pageSaveTimer.current = null;
        }
      };
    }, [load]),
  );

  useEffect(() => {
    return () => {
      if (pageSaveTimer.current) clearTimeout(pageSaveTimer.current);
    };
  }, []);

  // Persist last-read page as the student navigates — NEVER auto-marks lesson finished.
  const handlePageChange = useCallback(
    (page: number) => {
      if (!moduleData) return;
      const totalPages = moduleData.pdf.page_count || 0;
      setReadingProgress((prev) => ({
        last_page: page,
        max_page_reached: Math.max(prev?.max_page_reached || page, page),
        total_pages: totalPages || prev?.total_pages || 0,
        is_read: Boolean(prev?.is_read),
        read_completed_at: prev?.read_completed_at ?? null,
        last_opened_at: new Date().toISOString(),
        has_started: true,
      }));

      if (pageSaveTimer.current) clearTimeout(pageSaveTimer.current);
      pageSaveTimer.current = setTimeout(() => {
        void syncReadingProgress(api, moduleData.package_id, {
          last_page: page,
          total_pages: totalPages || undefined,
        }).then((updated) => {
          if (updated) setReadingProgress(updated);
        });
      }, 350);
    },
    [moduleData],
  );

  // Explicit Mark as Read / Unmark action — completely independent of hidden quizzes.
  const handleToggleRead = async () => {
    if (!moduleData || savingRead) return;
    const nextIsRead = !Boolean(readingProgress?.is_read);
    const currentPage = readingProgress?.last_page || moduleData.pdf.start_page || 1;
    setSavingRead(true);
    try {
      const updated = await syncReadingProgress(api, moduleData.package_id, {
        last_page: currentPage,
        total_pages: moduleData.pdf.page_count || undefined,
        is_read: nextIsRead,
      });
      if (updated) {
        setReadingProgress(updated);
      } else {
        setReadingProgress((prev) => ({
          last_page: currentPage,
          max_page_reached: Math.max(prev?.max_page_reached || currentPage, currentPage),
          total_pages: moduleData.pdf.page_count || prev?.total_pages || 0,
          is_read: nextIsRead,
          read_completed_at: nextIsRead ? new Date().toISOString() : null,
          last_opened_at: new Date().toISOString(),
          has_started: true,
        }));
      }
    } finally {
      setSavingRead(false);
    }
  };

  if (loading && !moduleData && !classModule) {
    return (
      <Screen>
        <AppHeader title="Lesson Overview" onBack={() => router.back()} />
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.loadingText}>Loading lesson overview…</Text>
        </View>
      </Screen>
    );
  }

  if (error && !moduleData && !classModule) {
    return (
      <Screen>
        <AppHeader title="Lesson Overview" onBack={() => router.back()} />
        <View style={styles.centerBox}>
          <Feather name="alert-circle" size={48} color={colors.gold} />
          <Text style={styles.errorText}>{error}</Text>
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

  if (!moduleData && !classModule) return null;

  const classItems = [...(classModule?.items ?? [])]
    .filter((item) => item.type === 'ai_lesson' || item.type === 'note' || (item.type === 'activity' && item.quest_id))
    .sort((a, b) => a.order - b.order);

  const renderClassItemsSection = () => {
    if (!classModule || classItems.length === 0) return null;
    return (
      <Card variant="elevated" style={styles.classItemsCard}>
        <View style={styles.classItemsHeader}>
          <MaterialIcons name="auto-awesome" size={18} color="#6D28D9" />
          <Text style={styles.classItemsHeading}>Module Lessons & Quizzes ({classItems.length})</Text>
        </View>
        {classItems.map((item) => {
          const isQuiz = item.type === 'activity';
          return (
            <TouchableOpacity
              key={item.id}
              accessibilityRole="button"
              activeOpacity={0.85}
              onPress={() => {
                if (isQuiz && item.quest_id) {
                  router.push({
                    pathname: '/quest/quiz',
                    params: { questId: item.quest_id, completionItemId: item.id },
                  } as any);
                } else {
                  router.push({ pathname: '/quest/lesson', params: { itemId: item.id } } as any);
                }
              }}
              style={[styles.classItemRow, item.is_completed && styles.classItemRowDone]}
            >
              <View
                style={[
                  styles.classItemIcon,
                  item.is_completed
                    ? { backgroundColor: '#DCFCE7' }
                    : isQuiz
                      ? { backgroundColor: '#FFE9CF' }
                      : { backgroundColor: '#F3E8FF' },
                ]}
              >
                <MaterialIcons
                  name={
                    item.is_completed
                      ? 'check-circle'
                      : isQuiz
                        ? 'quiz'
                        : item.type === 'ai_lesson'
                          ? 'auto-awesome'
                          : 'description'
                  }
                  size={20}
                  color={item.is_completed ? '#15803D' : isQuiz ? '#7A304A' : '#6D28D9'}
                />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.classItemTitle} numberOfLines={2}>{item.title}</Text>
                <Text style={[styles.classItemMeta, item.is_completed && { color: '#15803D' }]}>
                  {isQuiz ? 'Quiz' : item.type === 'ai_lesson' ? 'AI Lesson' : 'Lesson Note'}
                  {item.is_completed ? ' · Completed' : ' · Tap to open'}
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color="#7A304A" />
            </TouchableOpacity>
          );
        })}
      </Card>
    );
  };

  // Custom teacher module without a static DepEd PDF inventory match
  if (!moduleData && classModule) {
    const pct = classModule.total_items > 0
      ? Math.round((classModule.completed_items / classModule.total_items) * 100)
      : 0;
    return (
      <Screen refreshing={loading} onRefresh={load}>
        <AppHeader
          title="Module Overview"
          subtitle={classModule.term_number ? `Term ${classModule.term_number} · ${classModule.skill_name}` : classModule.skill_name}
          onBack={() => router.back()}
        />
        <Card variant="elevated" style={styles.heroCard}>
          <View style={styles.badgesRow}>
            <View style={styles.gradeTermBadge}>
              <Text style={styles.gradeTermText}>{classModule.skill_name}</Text>
            </View>
          </View>
          <Text style={styles.heroTitle}>{classModule.title}</Text>
          {Boolean(classModule.description) && (
            <Text style={styles.attributionMeta}>{classModule.description}</Text>
          )}
          <View style={styles.readingBarBox}>
            <View style={styles.readingBarHeader}>
              <Text style={styles.readingBarLabel}>
                {classModule.completed_items} of {classModule.total_items} items completed
              </Text>
              <Text style={styles.readingBarPct}>{pct}%</Text>
            </View>
            <View style={styles.pbTrack}>
              <View
                style={[
                  styles.pbFill,
                  { width: `${pct}%`, backgroundColor: pct >= 100 ? '#16A34A' : '#7A304A' },
                ]}
              />
            </View>
          </View>
        </Card>
        {renderClassItemsSection() || (
          <Card style={styles.missingPdfCard}>
            <Text style={styles.missingPdfTitle}>No published items yet</Text>
            <Text style={styles.missingPdfBody}>
              Your teacher has not published lessons or quizzes inside this module yet.
            </Text>
          </Card>
        )}
      </Screen>
    );
  }

  if (!moduleData) return null;

  const isPdfReady = Boolean(moduleData.pdf?.available);
  const isReview = moduleData.placement_status === 'needs_review';
  const progress = readingProgress || moduleData.reading_progress;
  const isRead = Boolean(progress?.is_read);
  const currentPage = progress?.last_page || moduleData.pdf.start_page || 1;
  const totalPages = moduleData.pdf.page_count || progress?.total_pages || 0;
  const pagePct =
    totalPages > 0 ? Math.min(100, Math.round(((progress?.max_page_reached || currentPage) / totalPages) * 100)) : 0;

  const attr = moduleData.attribution;
  const sourceGradeQuarter = [
    attr.original_grade ? `Grade ${attr.original_grade}` : null,
    attr.original_quarter || null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen refreshing={loading} onRefresh={load}>
      <AppHeader
        title="Lesson Overview"
        subtitle={`Grade ${moduleData.sinag_grade} · ${moduleData.term_label}`}
        onBack={() => router.back()}
      />

      {error ? (
        <View style={styles.inlineWarning}>
          <Feather name="alert-circle" size={14} color="#B45309" />
          <Text style={styles.inlineWarningText}>{error}</Text>
        </View>
      ) : null}

      {renderClassItemsSection()}

      {/* Lesson Identity & Curriculum Placement Card */}
      <Card variant="elevated" style={styles.heroCard}>
        <View style={styles.badgesRow}>
          <View style={styles.gradeTermBadge}>
            <Text style={styles.gradeTermText}>
              Grade {moduleData.sinag_grade} · {moduleData.term_label}
            </Text>
          </View>
          <View style={[styles.weekBadge, isReview && styles.weekBadgeReview]}>
            <Feather
              name={isReview ? 'alert-triangle' : 'calendar'}
              size={12}
              color={isReview ? '#B45309' : '#7A304A'}
            />
            <Text style={[styles.weekBadgeText, isReview && styles.weekBadgeTextReview]}>
              {moduleData.week_label}
            </Text>
          </View>
        </View>

        <Text style={styles.heroTitle}>{moduleData.title}</Text>

        <View style={styles.materialTagRow}>
          <MaterialIcons name="menu-book" size={15} color="#7A304A" />
          <Text style={styles.materialTagText}>{moduleData.material_label}</Text>
        </View>

        {isReview && moduleData.placement_review_note ? (
          <View style={styles.reviewBanner}>
            <Feather name="info" size={14} color="#B45309" />
            <Text style={styles.reviewBannerText}>{moduleData.placement_review_note}</Text>
          </View>
        ) : null}

        {/* DepEd Source Attribution */}
        <View style={styles.attributionCard}>
          <Text style={styles.attributionHeading}>ORIGINAL SOURCE & DEPED ATTRIBUTION</Text>
          <Text style={styles.attributionTitle}>{attr.original_title}</Text>
          {sourceGradeQuarter ? (
            <Text style={styles.attributionMeta}>Original Placement: {sourceGradeQuarter}</Text>
          ) : null}
          {attr.original_edition ? (
            <Text style={styles.attributionMeta}>{attr.original_edition}</Text>
          ) : null}
          {attr.issuer ? <Text style={styles.attributionMeta}>{attr.issuer}</Text> : null}
        </View>

        {/* Independent Reading Progress Row */}
        {isPdfReady ? (
          <View style={styles.readingBarBox}>
            <View style={styles.readingBarHeader}>
              <Text style={styles.readingBarLabel}>
                {isRead
                  ? 'Marked as read'
                  : progress?.has_started
                    ? `Reading progress · Page ${currentPage} of ${totalPages}`
                    : `Ready to read · ${totalPages} pages`}
              </Text>
              <Text style={styles.readingBarPct}>{pagePct}%</Text>
            </View>
            <View style={styles.pbTrack}>
              <View
                style={[
                  styles.pbFill,
                  {
                    width: `${isRead ? 100 : pagePct}%`,
                    backgroundColor: isRead ? '#16A34A' : '#7A304A',
                  },
                ]}
              />
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={isRead ? 'Marked as read' : 'Mark lesson as read'}
              disabled={savingRead}
              onPress={handleToggleRead}
              style={[styles.readToggleBtn, isRead && styles.readToggleBtnDone]}
            >
              {savingRead ? (
                <ActivityIndicator size="small" color={isRead ? '#15803D' : '#FFFFFF'} />
              ) : (
                <Feather
                  name={isRead ? 'check-circle' : 'book-open'}
                  size={15}
                  color={isRead ? '#15803D' : '#FFFFFF'}
                />
              )}
              <Text style={[styles.readToggleText, isRead && styles.readToggleTextDone]}>
                {isRead ? 'Marked as Read (Tap to undo)' : 'Mark as Read'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </Card>

      {/* PDF Pop-Up Launcher & Modal Reader OR Honest Unavailable Notice (Never Substitutes Lecture Notes) */}
      <View style={styles.readerSection}>
        {isPdfReady ? (
          <PdfMaterialReader
            packageId={moduleData.package_id}
            title={moduleData.title}
            pdf={moduleData.pdf}
            initialPage={currentPage}
            onPageChange={handlePageChange}
            moduleData={moduleData}
            isRead={isRead}
            savingRead={savingRead}
            onToggleRead={handleToggleRead}
          />
        ) : (
          <Card style={styles.missingPdfCard}>
            <View style={styles.missingPdfIcon}>
              <MaterialIcons name="picture-as-pdf" size={34} color="#8A675C" />
            </View>
            <Text style={styles.missingPdfTitle}>PDF not yet available.</Text>
            <Text style={styles.missingPdfBody}>
              A verified Unified Supplementary Learning Material PDF has not been attached to this
              inventory lesson yet. Once the official source PDF is verified and added, it will open
              directly here for reading and offline download.
            </Text>
          </Card>
        )}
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
  inlineWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: space.xs,
  },
  inlineWarningText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
    flex: 1,
  },
  heroCard: {
    backgroundColor: colors.surface,
    padding: space.md,
    marginTop: space.xs,
    gap: 10,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  gradeTermBadge: {
    backgroundColor: '#F8E2E5',
    borderWidth: 1,
    borderColor: '#DDA7B5',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  gradeTermText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#7A304A',
  },
  weekBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFE9CF',
    borderWidth: 1,
    borderColor: '#E9BC58',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  weekBadgeReview: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  weekBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#7A304A',
  },
  weekBadgeTextReview: {
    color: '#B45309',
  },
  heroTitle: {
    ...typography.title,
    fontSize: 21,
    color: colors.ink,
    lineHeight: 27,
  },
  materialTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  materialTagText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#7A304A',
  },
  reviewBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 12,
    padding: 10,
  },
  reviewBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
    lineHeight: 17,
  },
  attributionCard: {
    backgroundColor: '#FFF9EC',
    borderWidth: 1,
    borderColor: '#EED9AC',
    borderRadius: radius.md,
    padding: 12,
    gap: 3,
  },
  attributionHeading: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: '#8A675C',
    marginBottom: 2,
  },
  attributionTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#3D2230',
  },
  attributionMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6E5A4F',
    lineHeight: 17,
  },
  readingBarBox: {
    gap: 8,
    marginTop: 2,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EFE0BE',
  },
  readingBarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  readingBarLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#542E43',
  },
  readingBarPct: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#7A304A',
  },
  pbTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EFE7D8',
    overflow: 'hidden',
  },
  pbFill: {
    height: '100%',
    borderRadius: 4,
  },
  readToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#7A304A',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  readToggleBtnDone: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  readToggleText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  readToggleTextDone: {
    color: '#15803D',
  },
  readerSection: {
    marginTop: space.md,
    marginBottom: space.lg,
  },
  missingPdfCard: {
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  missingPdfIcon: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: '#F5E8D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  missingPdfTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#3D2230',
    textAlign: 'center',
  },
  missingPdfBody: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6E5A4F',
    textAlign: 'center',
    lineHeight: 19,
  },
  classItemsCard: {
    backgroundColor: '#FAF5FF',
    borderWidth: 1.5,
    borderColor: '#D8B4FE',
    padding: space.md,
    marginTop: space.xs,
    marginBottom: space.xs,
    gap: 10,
  },
  classItemsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  classItemsHeading: {
    fontSize: 14,
    fontWeight: '900',
    color: '#5B21B6',
  },
  classItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E9D5FF',
    borderRadius: 14,
    padding: 12,
  },
  classItemRowDone: {
    backgroundColor: '#F7FEF9',
    borderColor: '#86EFAC',
  },
  classItemIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  classItemTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#3D2230',
  },
  classItemMeta: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#6B21A8',
    marginTop: 2,
  },
});

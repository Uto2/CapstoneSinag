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
    if (cached) {
      setModuleData(cached);
      setReadingProgress(cached.reading_progress);
    }
    setLoading(!cached);
    setError('');

    try {
      const { data } = await readGet<LibraryModule>(
        `/library/modules/${encodeURIComponent(identifier)}/`,
        { force: true },
      );
      if (request !== sequence.current) return;

      // Merge local saved page if newer/higher when offline changes occurred
      const local = await getLocalReadingProgress(data.package_id);
      if (request !== sequence.current) return;

      const mergedProgress: ModuleReadingProgress = {
        ...data.reading_progress,
        last_page:
          local?.last_page && !data.reading_progress.has_started
            ? local.last_page
            : data.reading_progress.last_page,
        is_read: data.reading_progress.is_read || Boolean(local?.is_read),
      };

      setModuleData(data);
      setReadingProgress(mergedProgress);
    } catch (e: any) {
      if (request === sequence.current) {
        setError(apiErrorMessage(e, 'Could not load this lesson overview.'));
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

  if (loading && !moduleData) {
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

  if (error && !moduleData) {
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
});

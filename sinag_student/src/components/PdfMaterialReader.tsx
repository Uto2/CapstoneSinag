import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import PdfPageCanvas from './PdfPageCanvas';
import {
  LibraryModule,
  ModulePdfInfo,
  OfflinePdfRecord,
  downloadPdfForOffline,
  formatBytes,
  getCachedPdfBlobUrlOnWeb,
  getOfflinePdfRecord,
  removeOfflinePdf,
} from '../lib/pdfLibrary';

export type ModulePdfPopupModalProps = {
  visible: boolean;
  module: LibraryModule | null;
  loadingDetail?: boolean;
  isRead: boolean;
  savingRead?: boolean;
  onToggleRead: () => void;
  onClose: () => void;
  onPdfOpened?: (startPage: number) => void;
};

/**
 * Clean, distraction-free Pop-Up / Full-Screen PDF Reader Modal.
 * - Centered floating modal on desktop/tablet with a 1-click Full Screen toggle.
 * - Full-screen sheet on mobile.
 * - No cluttered custom zoom or page-number toolbars — lets the PDF breathe.
 */
export function ModulePdfPopupModal({
  visible,
  module,
  loadingDetail = false,
  isRead,
  savingRead = false,
  onToggleRead,
  onClose,
  onPdfOpened,
}: ModulePdfPopupModalProps) {
  const { width, height } = useWindowDimensions();
  const isShortScreen = height < 500;
  const isCompact = width < 768 || isShortScreen;
  const isNarrow = width < 360;

  const [currentPage, setCurrentPage] = useState(1);
  const [renderedPageCount, setRenderedPageCount] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showInfo, setShowInfo] = useState<boolean>(false);

  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [nativeUri, setNativeUri] = useState<string | null>(null);
  const [loadingPdf, setLoadingPdf] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>('');
  const [readingOffline, setReadingOffline] = useState<boolean>(false);

  const [offlineRecord, setOfflineRecord] = useState<OfflinePdfRecord | null>(null);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string>('');

  const createdBlobUrlRef = useRef<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openedNotifiedRef = useRef<string | null>(null);

  const pdf = module?.pdf;
  const packageId = module?.package_id || '';
  const startPage = Math.max(
    1,
    module?.reading_progress?.has_started
      ? module.reading_progress.last_page || pdf?.start_page || 1
      : pdf?.start_page || 1,
  );

  const totalPages = renderedPageCount || pdf?.page_count || 0;
  useEffect(() => {
    if (visible) {
      setRenderedPageCount(0);
      setCurrentPage(Math.min(startPage, pdf?.page_count || startPage));
      openedNotifiedRef.current = null;
    }
  }, [visible, packageId]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 3200);
  }, []);

  // Reset UI toggles when modal closes or module changes
  useEffect(() => {
    if (!visible) {
      setShowInfo(false);
      setIsFullscreen(false);
      setToastMsg('');
      openedNotifiedRef.current = null;
    }
  }, [visible, packageId]);

  // Escape key closes modal on web
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  const loadPdfSource = useCallback(async () => {
    if (!visible || !module) return;
    if (!pdf?.available || !pdf.document_id) {
      setLoadingPdf(false);
      setLoadError('');
      setBlobUrl(null);
      setNativeUri(null);
      return;
    }

    setLoadingPdf(true);
    setLoadError('');

    const saved = await getOfflinePdfRecord(pdf.document_id);
    setOfflineRecord(saved);

    if (Platform.OS === 'web') {
      const cachedBlobUrl = await getCachedPdfBlobUrlOnWeb(pdf.document_id);
      if (cachedBlobUrl) {
        if (createdBlobUrlRef.current && createdBlobUrlRef.current !== cachedBlobUrl) {
          URL.revokeObjectURL(createdBlobUrlRef.current);
        }
        createdBlobUrlRef.current = cachedBlobUrl;
        setBlobUrl(cachedBlobUrl);
        setReadingOffline(true);
        setLoadingPdf(false);
        return;
      }

      if (!pdf.view_url) {
        if (!loadingDetail) {
          setLoadError('PDF link is unavailable. Reopen this module while connected.');
        }
        setLoadingPdf(loadingDetail);
        return;
      }

      try {
        const res = await fetch(pdf.view_url);
        if (!res.ok) throw new Error('Could not load the PDF document.');
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        if (createdBlobUrlRef.current) {
          URL.revokeObjectURL(createdBlobUrlRef.current);
        }
        createdBlobUrlRef.current = objectUrl;
        setBlobUrl(objectUrl);
        setReadingOffline(false);
      } catch {
        setLoadError(
          'Unable to load the PDF right now. Check your connection or download it when online.',
        );
      } finally {
        setLoadingPdf(false);
      }
      return;
    }

    // Native (Android / iOS)
    if (saved?.local_uri) {
      setNativeUri(saved.local_uri);
      setReadingOffline(true);
      setLoadingPdf(false);
      return;
    }
    if (pdf.view_url) {
      setNativeUri(pdf.view_url);
      setReadingOffline(false);
      setLoadingPdf(false);
    } else if (!loadingDetail) {
      setLoadError('PDF link is unavailable. Connect to open or download this material.');
      setLoadingPdf(false);
    }
  }, [visible, packageId, pdf?.available, pdf?.document_id, pdf?.view_url, loadingDetail]);

  useEffect(() => {
    void loadPdfSource();
    return () => {
      if (createdBlobUrlRef.current && Platform.OS === 'web') {
        URL.revokeObjectURL(createdBlobUrlRef.current);
        createdBlobUrlRef.current = null;
      }
    };
  }, [loadPdfSource]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleDownload = async () => {
    if (!pdf?.document_id || (!pdf.download_url && !pdf.view_url) || downloading) return;
    setDownloading(true);
    try {
      const record = await downloadPdfForOffline({
        documentId: pdf.document_id,
        packageId,
        filename: pdf.filename || `${packageId}.pdf`,
        downloadUrl: pdf.download_url || pdf.view_url || '',
        triggerBrowserSave: true,
      });
      setOfflineRecord(record);
      showToast('Saved for offline reading');
      if (Platform.OS !== 'web' && record.local_uri) {
        setNativeUri(record.local_uri);
        setReadingOffline(true);
      }
    } catch (e: any) {
      showToast(e?.message || 'Could not download this PDF right now.');
    } finally {
      setDownloading(false);
    }
  };

  const handleRemoveOffline = async () => {
    if (!pdf?.document_id) return;
    await removeOfflinePdf(pdf.document_id);
    setOfflineRecord(null);
    setReadingOffline(false);
    showToast('Offline copy removed');
    void loadPdfSource();
  };

  if (!module) return null;

  const isPdfReady = Boolean(pdf?.available);
  const isReview = module.placement_status === 'needs_review';
  const attr = module.attribution;
  const sourceGradeQuarter = [
    attr?.original_grade ? `Grade ${attr.original_grade}` : null,
    attr?.original_quarter || null,
  ]
    .filter(Boolean)
    .join(' · ');

  const effectiveFullscreen = isCompact || isFullscreen;

  const renderPdfBody = () => {
    if (!isPdfReady) {
      return (
        <View style={styles.unavailableWrap}>
          <View style={styles.unavailableCard}>
            <View style={styles.unavailableIcon}>
              <MaterialIcons name="picture-as-pdf" size={34} color="#8A675C" />
            </View>
            <Text style={styles.unavailableTitle}>PDF not yet available.</Text>
            <Text style={styles.unavailableBody}>
              This lesson does not have a PDF yet.
            </Text>
            {attr?.original_title ? (
              <View style={styles.unavailableAttr}>
                <Text style={styles.unavailableAttrLabel}>DEPED CURRICULUM REFERENCE</Text>
                <Text style={styles.unavailableAttrTitle}>{attr.original_title}</Text>
                {sourceGradeQuarter ? (
                  <Text style={styles.unavailableAttrMeta}>{sourceGradeQuarter}</Text>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      );
    }

    if (loadingPdf || (loadingDetail && !blobUrl && !nativeUri)) {
      return (
        <View style={styles.canvasCenter}>
          <ActivityIndicator size="large" color="#E9BC58" />
          <Text style={styles.canvasStatusText}>
            Opening PDF...
          </Text>
        </View>
      );
    }

    if (loadError) {
      return (
        <View style={styles.canvasCenter}>
          <Feather name="wifi-off" size={32} color="#E9BC58" />
          <Text style={styles.canvasErrorText}>{loadError}</Text>
          <TouchableOpacity onPress={loadPdfSource} style={styles.retryBtn}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      );
    }

    const source = Platform.OS === 'web' ? blobUrl : nativeUri;
    return (
      <View style={styles.canvasFill}>
        {source ? <PdfPageCanvas
          uri={source}
          page={currentPage}
          onRendered={(page, total) => {
            setRenderedPageCount(total);
            if (currentPage > total) setCurrentPage(total);
            const key = packageId + ':' + page;
            if (openedNotifiedRef.current !== key) {
              openedNotifiedRef.current = key;
              onPdfOpened?.(page);
            }
          }}
        /> : null}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <View
        style={[
          styles.backdrop,
          effectiveFullscreen && styles.backdropFullscreen,
          Platform.OS === 'web' && ({ height: '100dvh', maxHeight: '100dvh', flex: 'none' } as any),
          Platform.OS === 'web' && !effectiveFullscreen
            ? ({ backdropFilter: 'blur(6px)' } as any)
            : null,
        ]}
      >
        {/* Clicking dimmed backdrop outside pop-up closes it on desktop/tablet */}
        {!effectiveFullscreen ? (
          <Pressable
            accessibilityLabel="Close PDF reader"
            onPress={onClose}
            style={StyleSheet.absoluteFill}
          />
        ) : null}

        <SafeAreaView
          edges={effectiveFullscreen ? ['top', 'bottom', 'left', 'right'] : []}
          style={[
            styles.dialog,
            effectiveFullscreen ? styles.dialogFullscreen : styles.dialogFloating,
            Platform.OS === 'web' && effectiveFullscreen && ({
              paddingTop: 'env(safe-area-inset-top, 0px)',
              paddingBottom: 'env(safe-area-inset-bottom, 0px)',
              paddingLeft: 'env(safe-area-inset-left, 0px)',
              paddingRight: 'env(safe-area-inset-right, 0px)',
            } as any),
          ]}
        >
          <View style={[styles.readerHeader, isShortScreen && styles.headerShort, isNarrow && styles.headerNarrow]}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close reader" onPress={onClose} style={styles.controlButton}>
              <Feather name="x" size={20} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Document source and attribution info" onPress={() => setShowInfo(prev => !prev)} style={styles.headerLeft}>
              <Text style={styles.readerMeta} numberOfLines={1}>Grade {module.sinag_grade}{' \u00b7 '}{module.week_label}</Text>
              <Text style={styles.readerTitle} numberOfLines={1}>{module.title}</Text>
            </TouchableOpacity>
            <View style={styles.pageBadge}><Text style={styles.pageBadgeText}>{currentPage}/{totalPages || '\u2014'}</Text></View>
            {!isCompact ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={isFullscreen ? 'Exit full screen' : 'Full screen'} onPress={() => setIsFullscreen(prev => !prev)} style={styles.controlButton}><Feather name={isFullscreen ? 'minimize-2' : 'maximize-2'} size={18} color="#FFFFFF" /></TouchableOpacity> : null}
          </View>
          <View style={styles.progressTrack} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: totalPages || 1, now: totalPages ? currentPage : 0 }}>
            <View style={[styles.progressFill, { width: totalPages ? `${currentPage / totalPages * 100}%` : '0%' }]} />
          </View>

          {/* Subtle toast feedback */}
          {toastMsg ? (
            <View style={styles.toastBar}>
              <Feather name="check-circle" size={13} color="#15803D" />
              <Text style={styles.toastText}>{toastMsg}</Text>
            </View>
          ) : null}

          {/* Collapsible DepEd Attribution & Offline Drawer */}
          {showInfo ? (
            <ScrollView style={styles.infoScroll} contentContainerStyle={styles.infoDrawer}>
              <View style={styles.infoDrawerBody}>
                <Text style={styles.infoHeading}>ORIGINAL SOURCE & DEPED ATTRIBUTION</Text>
                <Text style={styles.infoTitle}>{attr?.original_title || module.title}</Text>
                {attr?.explanation_summary ? (
                  <Text style={styles.infoMeta}>{attr.explanation_summary}</Text>
                ) : null}
                {sourceGradeQuarter ? (
                  <Text style={styles.infoMeta}>Original Placement: {sourceGradeQuarter}</Text>
                ) : null}
                {attr?.exact_pages ? (
                  <Text style={styles.infoMeta}>Relevant Pages: {attr.exact_pages}</Text>
                ) : null}
                {attr?.original_edition ? (
                  <Text style={styles.infoMeta}>{attr.original_edition}</Text>
                ) : null}
                {attr?.issuer ? <Text style={styles.infoMeta}>{attr.issuer}</Text> : null}
                {isReview && module.placement_review_note ? (
                  <Text style={styles.infoReviewNote}>{module.placement_review_note}</Text>
                ) : null}
              </View>
              {offlineRecord ? (
                <TouchableOpacity onPress={handleRemoveOffline} style={styles.removeOfflineBtn}>
                  <Feather name="trash-2" size={13} color="#B91C1C" />
                  <Text style={styles.removeOfflineText}>Remove offline copy</Text>
                </TouchableOpacity>
              ) : null}
            </ScrollView>
          ) : null}

          {/* Full-height PDF Canvas */}
          <View style={[styles.bodyWrap, isShortScreen && styles.bodyShort]}>{renderPdfBody()}</View>

          {isPdfReady ? (
            <View style={[styles.readerControls, isShortScreen && styles.controlsShort, isNarrow && styles.controlsNarrow]}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Previous page" disabled={currentPage <= 1 || loadingPdf || !!loadError} onPress={() => setCurrentPage(page => Math.max(1, page - 1))} style={[styles.controlButton, currentPage <= 1 && styles.controlDisabled]}><Feather name="chevron-left" size={20} color="#FFFFFF" /></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={isRead ? 'Marked as read' : 'Mark as read'} disabled={savingRead} onPress={onToggleRead} style={[styles.markReadButton, isRead && styles.markReadDone]}>
                {savingRead ? <ActivityIndicator size="small" color="#24131D" /> : <Text style={styles.markReadText}>{isRead ? 'Marked as read' : 'Mark as read'}</Text>}
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Next page" disabled={!totalPages || currentPage >= totalPages || loadingPdf || !!loadError} onPress={() => setCurrentPage(page => Math.min(totalPages, page + 1))} style={[styles.controlButton, (!totalPages || currentPage >= totalPages) && styles.controlDisabled]}><Feather name="chevron-right" size={20} color="#FFFFFF" /></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Download PDF" disabled={downloading} onPress={handleDownload} style={styles.controlButton}>
                {downloading ? <ActivityIndicator size="small" color="#E9BC58" /> : <Feather name={offlineRecord ? 'check' : 'download'} size={18} color={offlineRecord ? '#86EFAC' : '#FFFFFF'} />}
              </TouchableOpacity>
            </View>
          ) : null}
        </SafeAreaView>
      </View>
      </SafeAreaProvider>
    </Modal>
  );
}

type PdfMaterialReaderProps = {
  packageId: string;
  title: string;
  pdf: ModulePdfInfo;
  initialPage: number;
  onPageChange: (page: number) => void;
  moduleData?: LibraryModule;
  isRead?: boolean;
  savingRead?: boolean;
  onToggleRead?: () => void;
  autoOpen?: boolean;
};

/**
 * Clean PDF Launcher Card for Lesson Overview that opens the Pop-Up PDF Reader Modal.
 */
export default function PdfMaterialReader({
  packageId,
  title,
  pdf,
  initialPage,
  onPageChange,
  moduleData,
  isRead = false,
  savingRead = false,
  onToggleRead,
  autoOpen = false,
}: PdfMaterialReaderProps) {
  const [popupOpen, setPopupOpen] = useState<boolean>(autoOpen);
  const [offlineRecord, setOfflineRecord] = useState<OfflinePdfRecord | null>(null);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string>('');

  useEffect(() => {
    if (!pdf.document_id) return;
    void getOfflinePdfRecord(pdf.document_id).then(setOfflineRecord);
  }, [pdf.document_id, popupOpen]);

  const handleDownload = async () => {
    if (!pdf.document_id || (!pdf.download_url && !pdf.view_url) || downloading) return;
    setDownloading(true);
    setFeedback('');
    try {
      const record = await downloadPdfForOffline({
        documentId: pdf.document_id,
        packageId,
        filename: pdf.filename || `${packageId}.pdf`,
        downloadUrl: pdf.download_url || pdf.view_url || '',
        triggerBrowserSave: true,
      });
      setOfflineRecord(record);
      setFeedback('Saved for offline reading.');
    } catch (e: any) {
      setFeedback(e?.message || 'Could not download this PDF right now.');
    } finally {
      setDownloading(false);
    }
  };

  const fallbackModule: LibraryModule = moduleData || {
    package_id: packageId,
    module_id: null,
    deped_code: '',
    title,
    topic: title,
    competency: '',
    slot_number: 1,
    sinag_grade: 7,
    sinag_term: 1,
    term_label: 'First Term',
    week_start: null,
    week_end: null,
    week_label: '',
    competency_order: 1,
    related_module_order: 1,
    domain: '',
    placement_status: 'matched',
    placement_review_note: '',
    material_label: 'Unified Supplementary Learning Material',
    attribution: {
      original_title: title,
      original_grade: null,
      original_quarter: '',
      original_edition: '',
      issuer: '',
    },
    pdf,
    reading_progress: {
      last_page: initialPage || pdf.start_page || 1,
      max_page_reached: initialPage || pdf.start_page || 1,
      total_pages: pdf.page_count || 0,
      is_read: isRead,
      read_completed_at: null,
      last_opened_at: null,
      has_started: (initialPage || 1) > 1,
    },
  };

  return (
    <View style={styles.launcherCard}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Open PDF reader for ${title}`}
        activeOpacity={0.9}
        onPress={() => setPopupOpen(true)}
        style={styles.launcherPreview}
      >
        <View style={styles.launcherIconBox}>
          <MaterialIcons name="picture-as-pdf" size={32} color="#FFFFFF" />
        </View>
        <View style={styles.launcherCopy}>
          <Text style={styles.launcherTag}>UNIFIED SUPPLEMENTARY LEARNING MATERIAL</Text>
          <Text style={styles.launcherTitle} numberOfLines={2}>
            {fallbackModule.attribution?.original_title || pdf.filename || title}
          </Text>
          <View style={styles.launcherMetaRow}>
            {pdf.page_count > 0 ? (
              <Text style={styles.launcherMeta}>{pdf.page_count} pages</Text>
            ) : null}
            {pdf.size_bytes > 0 ? (
              <Text style={styles.launcherMeta}>· {formatBytes(pdf.size_bytes)}</Text>
            ) : null}
            {offlineRecord ? (
              <View style={styles.launcherSavedBadge}>
                <Feather name="check-circle" size={11} color="#15803D" />
                <Text style={styles.launcherSavedText}>Saved offline</Text>
              </View>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>

      {feedback ? <Text style={styles.launcherFeedback}>{feedback}</Text> : null}

      <View style={styles.launcherActions}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Open PDF in reader pop-up"
          activeOpacity={0.85}
          onPress={() => setPopupOpen(true)}
          style={styles.launcherPrimaryBtn}
        >
          <Feather name="maximize-2" size={15} color="#FFFFFF" />
          <Text style={styles.launcherPrimaryText}>
            {initialPage > 1 && !isRead ? 'Resume PDF' : 'Read PDF'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Download PDF"
          disabled={downloading}
          onPress={handleDownload}
          style={[styles.launcherSecondaryBtn, offlineRecord && styles.launcherSecondaryBtnSaved]}
        >
          {downloading ? (
            <ActivityIndicator size="small" color="#7A304A" />
          ) : (
            <Feather
              name={offlineRecord ? 'check-circle' : 'download'}
              size={15}
              color={offlineRecord ? '#15803D' : '#7A304A'}
            />
          )}
          <Text
            style={[
              styles.launcherSecondaryText,
              offlineRecord && { color: '#15803D' },
            ]}
          >
            {downloading ? 'Saving…' : offlineRecord ? 'Saved Offline' : 'Download'}
          </Text>
        </TouchableOpacity>
      </View>

      <ModulePdfPopupModal
        visible={popupOpen}
        module={fallbackModule}
        isRead={isRead}
        savingRead={savingRead}
        onToggleRead={() => onToggleRead?.()}
        onClose={() => setPopupOpen(false)}
        onPdfOpened={onPageChange}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  headerShort: { paddingTop: 6, paddingBottom: 6 },
  headerNarrow: { gap: 6, paddingHorizontal: 8 },
  controlsShort: { paddingVertical: 6 },
  controlsNarrow: { gap: 6, paddingHorizontal: 8 },
  bodyShort: { marginTop: 6, marginBottom: 6 },
  infoScroll: { maxHeight: '30%', flexShrink: 1 },
  readerHeader: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 18, paddingBottom: 12, backgroundColor: '#24131D' },
  readerMeta: { color: '#E9BC58', fontSize: 11, fontWeight: '800' },
  readerTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  pageBadge: { backgroundColor: '#4A293B', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  pageBadgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  progressTrack: { height: 3, marginHorizontal: 14, backgroundColor: '#573348', borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#E9BC58', borderRadius: 3 },
  readerControls: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: '#301B27' },
  controlButton: { flexShrink: 0, width: 44, height: 44, borderRadius: 14, backgroundColor: '#3D1D2C', borderWidth: 1, borderColor: '#694052', alignItems: 'center', justifyContent: 'center' },
  controlDisabled: { opacity: 0.4 },
  markReadButton: { flex: 1, minWidth: 0, maxWidth: 320, minHeight: 44, borderRadius: 14, backgroundColor: '#E9BC58', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  markReadDone: { backgroundColor: '#86EFAC' },
  markReadText: { color: '#24131D', fontSize: 12, fontWeight: '800', textAlign: 'center' },
  // --- Pop-Up Modal ---
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 10, 15, 0.76)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  backdropFullscreen: {
    padding: 0,
    backgroundColor: '#24131D',
  },
  dialog: {
    minHeight: 0,
    maxHeight: '100%',
    backgroundColor: '#24131D',
    overflow: 'hidden',
    flexDirection: 'column',
  },
  dialogFloating: {
    width: '94%',
    maxWidth: 1180,
    height: '92%',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(233, 188, 88, 0.35)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.45,
    shadowRadius: 36,
    elevation: 20,
  },
  dialogFullscreen: {
    width: '100%',
    height: '100%',
    borderRadius: 0,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#3D1D2C',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(233, 188, 88, 0.25)',
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  headerPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  gradePill: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  gradePillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FDE68A',
  },
  weekPill: {
    backgroundColor: 'rgba(233, 188, 88, 0.22)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  weekPillReview: {
    backgroundColor: 'rgba(245, 158, 11, 0.28)',
  },
  weekPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFF4DD',
  },
  weekPillTextReview: {
    color: '#FDE68A',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: 'rgba(255, 244, 221, 0.78)',
  },

  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#7A304A',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  headerPillBtnRead: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  headerPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFDF8',
  },
  headerPillTextRead: {
    color: '#15803D',
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconBtnSaved: {
    backgroundColor: 'rgba(34, 197, 94, 0.2)',
  },
  headerIconBtnActive: {
    backgroundColor: '#FDE68A',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  toastBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 14,
    backgroundColor: '#DCFCE7',
  },
  toastText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#15803D',
  },

  infoDrawer: {
    backgroundColor: '#FFF9EC',
    borderBottomWidth: 1,
    borderBottomColor: '#E9BC58',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  infoDrawerBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  infoHeading: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: '#8A675C',
  },
  infoTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#3D2230',
  },
  infoMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6E5A4F',
  },
  infoReviewNote: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#B45309',
    marginTop: 4,
  },
  removeOfflineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FEE2E2',
  },
  removeOfflineText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#B91C1C',
  },

  bodyWrap: {
    flex: 1,
    minHeight: 0,
    marginHorizontal: 14,
    marginTop: 14,
    marginBottom: 12,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#24131D',
  },
  canvasFill: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    width: '100%',
    backgroundColor: '#24131D',
  },
  canvasCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 12,
    backgroundColor: '#24131D',
  },
  canvasStatusText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#F3EAD8',
    textAlign: 'center',
  },
  canvasErrorText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FDE68A',
    textAlign: 'center',
    maxWidth: 360,
  },
  retryBtn: {
    marginTop: 4,
    backgroundColor: '#7A304A',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },

  androidBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: '#2B2429',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  androidBarText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#E7DDD3',
    flex: 1,
  },
  androidBarBtn: {
    backgroundColor: '#7A304A',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  androidBarBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },

  unavailableWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#2A1D24',
  },
  unavailableCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#FFFDF8',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  unavailableIcon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: '#F5E8D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unavailableTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#3D2230',
    textAlign: 'center',
  },
  unavailableBody: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6E5A4F',
    textAlign: 'center',
    lineHeight: 19,
  },
  unavailableAttr: {
    width: '100%',
    marginTop: 6,
    backgroundColor: '#FFF8EA',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EED9AC',
    padding: 12,
    gap: 2,
  },
  unavailableAttrLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: '#8A675C',
  },
  unavailableAttrTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#3D2230',
  },
  unavailableAttrMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6E5A4F',
  },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#291721',
    borderTopWidth: 1,
    borderTopColor: 'rgba(233, 188, 88, 0.18)',
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  footerText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: 'rgba(255, 244, 221, 0.85)',
    flex: 1,
  },
  footerOfflineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(34, 197, 94, 0.16)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  footerOfflineText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#86EFAC',
  },

  // --- Lesson Overview Launcher Card ---
  launcherCard: {
    backgroundColor: '#FFFDF8',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    padding: 16,
    gap: 14,
    shadowColor: '#8C4A27',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  launcherPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  launcherIconBox: {
    width: 60,
    height: 74,
    borderRadius: 14,
    backgroundColor: '#7A304A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#E9BC58',
  },
  launcherCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  launcherTag: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: '#8A675C',
  },
  launcherTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#3D2230',
    lineHeight: 20,
  },
  launcherMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  launcherMeta: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6E5A4F',
  },
  launcherSavedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  launcherSavedText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#15803D',
  },
  launcherFeedback: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
  launcherActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  launcherPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#7A304A',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  launcherPrimaryText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  launcherSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFE9CF',
    borderWidth: 1,
    borderColor: '#E9BC58',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  launcherSecondaryBtnSaved: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  launcherSecondaryText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#7A304A',
  },
});

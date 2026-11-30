import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { sessionScope } from './sessionScope';

export type PdfSection = {
  title: string;
  page: number;
};

export type ModuleAttribution = {
  original_title: string;
  original_grade: number | null;
  original_quarter: string;
  original_edition: string;
  issuer: string;
  exact_pages?: string;
  source_url?: string;
  explanation_summary?: string;
  permitted_reuse?: string;
  cross_grade_reference?: Record<string, any> | null;
};

export type ModulePdfInfo = {
  available: boolean;
  status_label: string;
  document_id: string | null;
  filename: string | null;
  page_count: number;
  start_page: number;
  end_page: number;
  size_bytes: number;
  sections?: PdfSection[];
  view_url?: string | null;
  download_url?: string | null;
};

export type ModuleReadingProgress = {
  last_page: number;
  max_page_reached: number;
  total_pages: number;
  is_read: boolean;
  read_completed_at: string | null;
  last_opened_at: string | null;
  has_started: boolean;
};

export type LibraryModule = {
  package_id: string;
  module_id: string | null;
  deped_code: string;
  title: string;
  topic: string;
  competency: string;
  slot_number: number;
  sinag_grade: number;
  sinag_term: number;
  term_label: string;
  week_start: number | null;
  week_end: number | null;
  week_label: string;
  competency_order: number;
  related_module_order: number;
  domain: string;
  placement_status: 'matched' | 'needs_review';
  placement_review_note: string;
  material_label: string;
  attribution: ModuleAttribution;
  pdf: ModulePdfInfo;
  reading_progress: ModuleReadingProgress;
  is_locked?: boolean;
  lock_reason?: string | null;
  availability?: {
    available: boolean;
    code?: string | null;
    detail?: string | null;
    next_action?: string | null;
  };
};

export type LibraryTermSummary = {
  term_number: number;
  label: string;
  module_count: number;
  is_locked?: boolean;
};

export type StudentModuleLibraryResponse = {
  class_id: string;
  class_name: string;
  grade_level: number;
  subject: string;
  terms: LibraryTermSummary[];
  total_modules: number;
  read_modules: number;
  pdf_available_modules: number;
  modules: LibraryModule[];
};

export type LibraryQuizRemedial = {
  id: string;
  status:
    | 'preparing'
    | 'generation_failed'
    | 'awaiting_teacher'
    | 'ready'
    | 'in_progress'
    | 'completed'
    | 'optional'
    | 'recommended_practice';
  item_count: number;
  explanation_available: boolean;
  explanation?: string;
  assignment_id: string | null;
  quest_id: string | null;
  attempt_id: string | null;
  score_correct: number | null;
  score_total: number | null;
  score_percent: number | null;
  recommended_skill_name: string | null;
  can_retry: boolean;
};

export type LibraryQuizItem = {
  kind: 'teacher_quiz' | 'predefined';
  id: string;
  quest_id: string;
  assignment_id: string | null;
  module_id: string | null;
  name: string;
  problem_count: number;
  passing_score_percent: number | null;
  withdrawn: boolean;
  status: 'not_started' | 'in_progress' | 'completed';
  attempt_id: string | null;
  score_correct: number | null;
  score_total: number | null;
  score_percent: number | null;
  passed: boolean | null;
  remedial: LibraryQuizRemedial | null;
};

export type LibraryQuizTopic = {
  skill_id: string;
  deped_code: string;
  topic_name: string;
  display_name: string;
  term_number: number;
  term_label: string;
  week_label: string;
  week_start: number | null;
  domain: string;
  is_locked: boolean;
  lock_reason: string | null;
  availability?: {
    available: boolean;
    code?: string | null;
    detail?: string | null;
    next_action?: string | null;
  };
  quizzes: LibraryQuizItem[];
};

export type LibraryQuizTermSummary = {
  term_number: number;
  label: string;
  quiz_count: number;
  is_locked?: boolean;
};

export type StudentQuizzesLibraryResponse = {
  class_id: string;
  class_name: string;
  grade_level: number;
  terms: LibraryQuizTermSummary[];
  total_quizzes: number;
  topics: LibraryQuizTopic[];
};

const WEB_PDF_CACHE_NAME = 'sinag-pdf-materials-v1';

function ownerKey(): string {
  return sessionScope().owner || 'anonymous';
}

function readingStorageKey(packageId: string): string {
  return `@sinag:${ownerKey()}:pdf_reading:${packageId}`;
}

function offlinePdfMetaKey(documentId: string): string {
  return `@sinag:${ownerKey()}:pdf_offline:${documentId}`;
}

function webCacheRequestKey(documentId: string): string {
  return `/__sinag_offline_pdf__/${encodeURIComponent(documentId)}.pdf`;
}

export async function getLocalReadingProgress(packageId: string): Promise<Partial<ModuleReadingProgress> | null> {
  try {
    const raw = await AsyncStorage.getItem(readingStorageKey(packageId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function persistLocalReadingProgress(
  packageId: string,
  progress: Partial<ModuleReadingProgress>,
): Promise<void> {
  try {
    const prev = (await getLocalReadingProgress(packageId)) ?? {};
    await AsyncStorage.setItem(
      readingStorageKey(packageId),
      JSON.stringify({
        ...prev,
        ...progress,
        last_opened_at: new Date().toISOString(),
        has_started: true,
      }),
    );
  } catch {
    // Non-fatal local storage error
  }
}

export async function syncReadingProgress(
  apiClient: { post: (url: string, data?: any) => Promise<{ data: any }> },
  packageId: string,
  payload: { last_page?: number; total_pages?: number; is_read?: boolean },
): Promise<ModuleReadingProgress | null> {
  await persistLocalReadingProgress(packageId, payload);
  try {
    const { data } = await apiClient.post(
      `/library/modules/${encodeURIComponent(packageId)}/reading-progress/`,
      payload,
    );
    if (data?.reading_progress) {
      await persistLocalReadingProgress(packageId, data.reading_progress);
      return data.reading_progress as ModuleReadingProgress;
    }
    return null;
  } catch {
    return null;
  }
}

export type OfflinePdfRecord = {
  document_id: string;
  package_id: string;
  filename: string;
  saved_at: string;
  local_uri?: string;
  size_bytes?: number;
};

export async function getOfflinePdfRecord(documentId: string): Promise<OfflinePdfRecord | null> {
  if (!documentId) return null;
  try {
    const raw = await AsyncStorage.getItem(offlinePdfMetaKey(documentId));
    if (!raw) return null;
    const record = JSON.parse(raw) as OfflinePdfRecord;
    if (Platform.OS === 'web') {
      if (typeof caches !== 'undefined') {
        const cache = await caches.open(WEB_PDF_CACHE_NAME);
        const match = await cache.match(webCacheRequestKey(documentId));
        return match ? record : null;
      }
      return null;
    }
    if (record.local_uri) {
      const { File } = await import('expo-file-system');
      const file = new File(record.local_uri);
      return file.exists ? record : null;
    }
    return null;
  } catch {
    return null;
  }
}

export async function getCachedPdfBlobUrlOnWeb(documentId: string): Promise<string | null> {
  if (Platform.OS !== 'web' || typeof caches === 'undefined' || !documentId) return null;
  try {
    const cache = await caches.open(WEB_PDF_CACHE_NAME);
    const match = await cache.match(webCacheRequestKey(documentId));
    if (!match) return null;
    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function downloadPdfForOffline(params: {
  documentId: string;
  packageId: string;
  filename: string;
  downloadUrl: string;
  triggerBrowserSave?: boolean;
}): Promise<OfflinePdfRecord> {
  const { documentId, packageId, filename, downloadUrl, triggerBrowserSave = true } = params;
  const safeName = filename || `${packageId}.pdf`;

  if (Platform.OS === 'web') {
    const response = await fetch(downloadUrl);
    if (!response.ok) {
      throw new Error('Could not download the PDF file. Please check your connection and try again.');
    }
    const blob = await response.blob();
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(WEB_PDF_CACHE_NAME);
        await cache.put(
          webCacheRequestKey(documentId),
          new Response(blob, {
            headers: { 'Content-Type': 'application/pdf' },
          }),
        );
      } catch {
        // Cache Storage might be disabled in private browsing; still allow file download.
      }
    }
    if (triggerBrowserSave && typeof document !== 'undefined') {
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = safeName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
    }
    const record: OfflinePdfRecord = {
      document_id: documentId,
      package_id: packageId,
      filename: safeName,
      saved_at: new Date().toISOString(),
      size_bytes: blob.size,
    };
    await AsyncStorage.setItem(offlinePdfMetaKey(documentId), JSON.stringify(record));
    return record;
  }

  // Native (Android / iOS) via Expo SDK 58 expo-file-system
  const { Directory, File, Paths } = await import('expo-file-system');
  const dir = new Directory(Paths.document, 'sinag_pdfs');
  if (!dir.exists) {
    dir.create({ idempotent: true, intermediates: true });
  }
  const targetFile = new File(dir, `${documentId}.pdf`);
  const downloaded = await File.downloadFileAsync(downloadUrl, targetFile, { idempotent: true });
  const record: OfflinePdfRecord = {
    document_id: documentId,
    package_id: packageId,
    filename: safeName,
    saved_at: new Date().toISOString(),
    local_uri: downloaded.uri,
    size_bytes: downloaded.size,
  };
  await AsyncStorage.setItem(offlinePdfMetaKey(documentId), JSON.stringify(record));
  return record;
}

export async function removeOfflinePdf(documentId: string): Promise<void> {
  if (!documentId) return;
  try {
    const raw = await AsyncStorage.getItem(offlinePdfMetaKey(documentId));
    const record = raw ? (JSON.parse(raw) as OfflinePdfRecord) : null;
    if (Platform.OS === 'web' && typeof caches !== 'undefined') {
      const cache = await caches.open(WEB_PDF_CACHE_NAME);
      await cache.delete(webCacheRequestKey(documentId));
    } else if (record?.local_uri) {
      const { File } = await import('expo-file-system');
      const file = new File(record.local_uri);
      if (file.exists) {
        file.delete();
      }
    }
    await AsyncStorage.removeItem(offlinePdfMetaKey(documentId));
  } catch {
    // Ignore cleanup errors
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

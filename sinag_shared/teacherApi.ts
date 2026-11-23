export const AI_REQUEST_TIMEOUT_MS = 120000;

export function parseIsoDate(iso?: string | null): Date | null {
  if (!iso) return null;
  const raw = String(iso).trim();
  if (!raw) return null;
  // Normalize 6-digit Django microseconds (e.g. .256798+08:00) to 3-digit ms for all JS engines
  const normalized = raw.replace(/(\.\d{3})\d+/, '$1');
  const date = new Date(normalized);
  if (!Number.isNaN(date.getTime())) return date;
  const fallback = new Date(raw);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

export function formatCreatedAt(iso?: string | null): string {
  const date = parseIsoDate(iso);
  if (!date) return '';
  try {
    const datePart = date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const timePart = date.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    return `${datePart} · ${timePart}`;
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export type RelativeAge = {
  label: string;
  isRecent: boolean;
  isToday: boolean;
};

export function formatRelativeAge(iso?: string | null, nowMs = Date.now()): RelativeAge | null {
  const date = parseIsoDate(iso);
  if (!date) return null;
  const diffMs = Math.max(0, nowMs - date.getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return { label: 'Just now', isRecent: true, isToday: true };
  if (mins < 60) return { label: `${mins}m ago`, isRecent: true, isToday: true };
  const hours = Math.floor(mins / 60);
  if (hours < 24) return { label: `${hours}h ago`, isRecent: hours <= 3, isToday: true };
  const days = Math.floor(hours / 24);
  if (days === 1) return { label: 'Yesterday', isRecent: false, isToday: false };
  if (days < 30) return { label: `${days}d ago`, isRecent: false, isToday: false };
  const months = Math.floor(days / 30);
  if (months < 12) return { label: `${months}mo ago`, isRecent: false, isToday: false };
  const years = Math.floor(days / 365);
  return { label: `${years}y ago`, isRecent: false, isToday: false };
}

export type TeacherApi = {
  readGet?: (url: string, options?: { force?: boolean; staleTime?: number; params?: Record<string, unknown> }) => Promise<{ data: any }>;
  get: (url: string, config?: any) => Promise<{ data: any }>;
  post: (url: string, data?: any, config?: any) => Promise<{ data: any }>;
  patch: (url: string, data?: any, config?: any) => Promise<{ data: any }>;
  delete: (url: string, config?: any) => Promise<{ data: any }>;
};
export type TeacherClassroom = {
  id: string; name: string; grade_level: number; invite_code: string; student_count: number;
  calculator_enabled?: boolean;
  current_quest?: string | null; quest_progress?: number | null;
  term1_locked: boolean; term2_locked: boolean; term3_locked: boolean;
};

export type TeacherApi = {
  readGet?: (url: string, options?: { force?: boolean; staleTime?: number }) => Promise<{ data: any }>;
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

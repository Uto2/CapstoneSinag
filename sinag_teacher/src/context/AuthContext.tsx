import * as SecureStore from '../lib/authStorage';
import { jwtDecode } from 'jwt-decode';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { logoutTeacherSession, readGet, refreshTeacherAccess, setTeacherSessionExpiredHandler } from '../lib/api';
import { setTeacherReadOwner } from '../lib/serverReads';

function prefetchTeacherAccount(decoded: Teacher): Promise<void> {
  if (decoded.role !== 'teacher' || decoded.is_first_login) return Promise.resolve();
  const classesTask = readGet<any>('/classes/', { staleTime: 60000 })
    .then((res) => {
      const list = res?.data?.results ?? res?.data;
      if (Array.isArray(list) && list.length > 0 && list[0]?.id) {
        void readGet(`/classes/${list[0].id}/analytics/`, {
          params: { view: 'heatmap' },
          staleTime: 45000,
        }).catch(() => null);
      }
      return res;
    })
    .catch(() => null);
  const summaryTask = readGet('/teacher/review-queue/summary/', {
    params: { counts_only: 1 },
    staleTime: 30000,
  }).catch(() => null);
  return Promise.allSettled([classesTask, summaryTask]).then(() => {
    void readGet('/teacher/review-queue/', { params: { status: 'pending' }, staleTime: 30000 }).catch(() => null);
    void readGet('/teacher/review-queue/summary/', { params: { lesson_status: 'pending_review', remedial_status: 'pending', bank_status: 'pending' }, staleTime: 30000 }).catch(() => null);
    void readGet('/struggle-events/', { staleTime: 45000 }).catch(() => null);
    void readGet('/auth/profile/', { staleTime: 60000 }).catch(() => null);
  });
}

export type Teacher = {
  user_id: string;
  role: string;
  first_name: string;
  last_name: string;
  school_code: string | null;
  is_first_login: boolean;
  username?: string;
  exp?: number;
};

type AuthContextValue = {
  teacher: Teacher | null;
  isLoading: boolean;
  isHydrating: boolean;
  login: (accessToken: string, refreshToken: string) => Promise<Teacher>;
  logout: () => Promise<void>;
  updateTeacher: (changes: Partial<Teacher>) => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isHydrating, setIsHydrating] = useState(false);

  const logout = async () => {
    setIsHydrating(false);
    await logoutTeacherSession();
    setTeacher(null);
  };

  useEffect(() => {
    setTeacherSessionExpiredHandler(() => {
      setIsHydrating(false);
      setTeacher(null);
    });
    const restoreSession = async () => {
      try {
        const token = await SecureStore.getItemAsync('teacher_access_token');
        const refresh = await SecureStore.getItemAsync('teacher_refresh_token');
        if (!token && !refresh) return;
        let activeToken = token;
        if (!token || (jwtDecode<Teacher>(token).exp ?? 0) * 1000 <= Date.now()) {
          if (!refresh) { await logout(); return; }
          try {
            activeToken = await refreshTeacherAccess();
          } catch {
            if (!await SecureStore.getItemAsync('teacher_refresh_token')) return;
          }
        }
        if (activeToken) {
          const decoded = jwtDecode<Teacher>(activeToken);
          if (decoded.role === 'teacher') {
            setTeacherReadOwner(`${decoded.user_id}:${decoded.role}:${decoded.school_code}`);
            setIsHydrating(!decoded.is_first_login);
            setTeacher(decoded);
            await prefetchTeacherAccount(decoded);
          }
          else await logout();
        }
      } catch {
        await logout();
      } finally {
        setIsHydrating(false);
        setIsLoading(false);
      }
    };

    restoreSession();
    return () => setTeacherSessionExpiredHandler(null);
  }, []);

  const login = async (accessToken: string, refreshToken: string) => {
    const decoded = jwtDecode<Teacher>(accessToken);
    if (decoded.role !== 'teacher') throw new Error('This account is not a teacher account.');
    const shouldHydrate = !decoded.is_first_login;
    setTeacherReadOwner(null);
    if (shouldHydrate) setIsHydrating(true);
    try {
      await Promise.all([
        SecureStore.setItemAsync('teacher_access_token', accessToken),
        SecureStore.setItemAsync('teacher_refresh_token', refreshToken),
      ]);
      setTeacherReadOwner(`${decoded.user_id}:${decoded.role}:${decoded.school_code}`);
      setTeacher(decoded);
      if (shouldHydrate) {
        await prefetchTeacherAccount(decoded);
      }
      return decoded;
    } finally {
      setIsHydrating(false);
    }
  };

  const updateTeacher = (changes: Partial<Teacher>) => {
    setTeacher((current) => current ? { ...current, ...changes } : current);
  };

  return (
    <AuthContext.Provider value={{ teacher, isLoading, isHydrating, login, logout, updateTeacher }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}

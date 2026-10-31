import * as SecureStore from '../lib/authStorage';
import { jwtDecode } from 'jwt-decode';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { logoutTeacherSession, refreshTeacherAccess, setTeacherSessionExpiredHandler } from '../lib/api';
import { setTeacherReadOwner } from '../lib/serverReads';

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
  login: (accessToken: string, refreshToken: string) => Promise<Teacher>;
  logout: () => Promise<void>;
  updateTeacher: (changes: Partial<Teacher>) => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const logout = async () => {
    await logoutTeacherSession();
    setTeacher(null);
  };

  useEffect(() => {
    setTeacherSessionExpiredHandler(() => setTeacher(null));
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
          if (decoded.role === 'teacher') { setTeacherReadOwner(`${decoded.user_id}:${decoded.role}:${decoded.school_code}`); setTeacher(decoded); }
          else await logout();
        }
      } catch {
        await logout();
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
    return () => setTeacherSessionExpiredHandler(null);
  }, []);

  const login = async (accessToken: string, refreshToken: string) => {
    const decoded = jwtDecode<Teacher>(accessToken);
    if (decoded.role !== 'teacher') throw new Error('This account is not a teacher account.');
    setTeacherReadOwner(null);
    await Promise.all([
      SecureStore.setItemAsync('teacher_access_token', accessToken),
      SecureStore.setItemAsync('teacher_refresh_token', refreshToken),
    ]);
    setTeacherReadOwner(`${decoded.user_id}:${decoded.role}:${decoded.school_code}`);
    setTeacher(decoded);
    return decoded;
  };

  const updateTeacher = (changes: Partial<Teacher>) => {
    setTeacher((current) => current ? { ...current, ...changes } : current);
  };

  return (
    <AuthContext.Provider value={{ teacher, isLoading, login, logout, updateTeacher }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}

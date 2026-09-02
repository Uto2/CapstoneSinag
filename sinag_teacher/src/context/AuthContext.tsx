import * as SecureStore from 'expo-secure-store';
import { jwtDecode } from 'jwt-decode';
import React, { createContext, useContext, useEffect, useState } from 'react';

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
    await Promise.all([
      SecureStore.deleteItemAsync('teacher_access_token'),
      SecureStore.deleteItemAsync('teacher_refresh_token'),
    ]);
    setTeacher(null);
  };

  useEffect(() => {
    const restoreSession = async () => {
      try {
        const token = await SecureStore.getItemAsync('teacher_access_token');
        if (!token) return;

        const decoded = jwtDecode<Teacher>(token);
        const expired = decoded.exp && Date.now() >= decoded.exp * 1000;
        if (decoded.role !== 'teacher' || expired) await logout();
        else setTeacher(decoded);
      } catch {
        await logout();
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, []);

  const login = async (accessToken: string, refreshToken: string) => {
    const decoded = jwtDecode<Teacher>(accessToken);
    if (decoded.role !== 'teacher') throw new Error('This account is not a teacher account.');

    await Promise.all([
      SecureStore.setItemAsync('teacher_access_token', accessToken),
      SecureStore.setItemAsync('teacher_refresh_token', refreshToken),
    ]);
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

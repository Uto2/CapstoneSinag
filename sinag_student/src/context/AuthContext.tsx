import React, { createContext, useState, useEffect, useContext } from 'react';
import * as SecureStore from '../lib/authStorage';
import { jwtDecode } from 'jwt-decode';
import { logoutStoredSession, isTokenValid, refreshAccessToken, setSessionExpiredHandler } from '../lib/api';
import { setSessionOwner } from '../lib/sessionScope';

export type UserData = {
  user_id: string;
  role: string;
  first_name: string;
  last_name: string;
  school_code: string | null;
  has_class?: boolean;
  is_first_login?: boolean;
  username?: string;
  exp?: number;
};

type AuthContextType = {
  user: UserData | null;
  teacher: UserData | null;
  isLoading: boolean;
  login: (token: string, refreshToken: string) => Promise<UserData>;
  logout: () => Promise<void>;
  updateTeacher: (changes: Partial<UserData>) => void;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null));
    loadToken();
    return () => setSessionExpiredHandler(null);
  }, []);

  const loadToken = async () => {
    try {
      const token = await SecureStore.getItemAsync('access_token');
      const refresh = await SecureStore.getItemAsync('refresh_token');
      if (!token && !refresh) return;
      if (!isTokenValid(token) && !refresh) {
        await logout();
        return;
      }
      let activeToken = token;
      if (!isTokenValid(token)) {
        try {
          activeToken = await refreshAccessToken();
        } catch {
          // Keep the saved login during a network outage and retry on the next request.
          if (!(await SecureStore.getItemAsync('refresh_token'))) return;
        }
      }
      if (activeToken) {
        if (await SecureStore.getItemAsync('access_token') !== activeToken) return;
        const decoded = jwtDecode<UserData>(activeToken);
        if (decoded.role === 'student' || decoded.role === 'teacher') { setSessionOwner(decoded.user_id); setUser(decoded); }
        else await logout();
      }
    } catch (e) {
      console.error('Failed to load token', e);
      await logout();
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (token: string, refreshToken: string) => {
    const decoded = jwtDecode<UserData>(token);
    if (decoded.role !== 'student' && decoded.role !== 'teacher') throw new Error('A Student or Teacher account is required.');
    setSessionOwner(null);
    await SecureStore.setItemAsync('access_token', token);
    await SecureStore.setItemAsync('refresh_token', refreshToken);
    setSessionOwner(decoded.user_id);
    setUser(decoded);
    return decoded;
  };

  const logout = async () => {
    try {
      await logoutStoredSession();
    } catch (e) {
      console.warn("Error deleting tokens", e);
    }
    setUser(null);
  };

  const updateTeacher = (changes: Partial<UserData>) => setUser((current) => current ? { ...current, ...changes } : current);

  return (
    <AuthContext.Provider value={{ user, teacher: user?.role === 'teacher' ? user : null, isLoading, login, logout, updateTeacher }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

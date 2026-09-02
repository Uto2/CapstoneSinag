import React, { createContext, useState, useEffect, useContext } from 'react';
import * as SecureStore from 'expo-secure-store';
import { jwtDecode } from 'jwt-decode';
import api from '../lib/api';

type UserData = {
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
  isLoading: boolean;
  login: (token: string, refreshToken: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadToken();
  }, []);

  const loadToken = async () => {
    try {
      const token = await SecureStore.getItemAsync('access_token');
      if (token) {
        const decoded = jwtDecode<UserData>(token);
        
        // Basic expiry check
        if (decoded.exp && Date.now() >= decoded.exp * 1000) {
          // Token expired
          await logout();
        } else {
          setUser(decoded);
        }
      }
    } catch (e) {
      console.error('Failed to load token', e);
      await logout();
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (token: string, refreshToken: string) => {
    await SecureStore.setItemAsync('access_token', token);
    await SecureStore.setItemAsync('refresh_token', refreshToken);
    const decoded = jwtDecode<UserData>(token);
    setUser(decoded);
  };

  const logout = async () => {
    try {
      await SecureStore.deleteItemAsync('access_token');
      await SecureStore.deleteItemAsync('refresh_token');
    } catch (e) {
      console.warn("Error deleting tokens", e);
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

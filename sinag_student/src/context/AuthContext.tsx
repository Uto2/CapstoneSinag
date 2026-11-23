import React, { createContext, useState, useEffect, useContext } from 'react';
import { Image } from 'react-native';
import * as SecureStore from '../lib/authStorage';
import { jwtDecode } from 'jwt-decode';
import { logoutStoredSession, isTokenValid, readGet, refreshAccessToken, setSessionExpiredHandler } from '../lib/api';
import { setSessionOwner } from '../lib/sessionScope';
import { prefetchIslandAssets } from '../lib/topicIslands';
import { NAV_ARTWORK_SOURCE } from '../components/NavigationArtwork';

const CORE_UI_ART = [
  NAV_ARTWORK_SOURCE,
  require('../../assets/images/shop-frame-rounded-sign.png'),
  require('../../assets/images/rankings/leaderboard-panel-v1.png'),
  require('../../assets/images/rankings/medal-gold-v1.png'),
  require('../../assets/images/rankings/medal-silver-v1.png'),
  require('../../assets/images/rankings/medal-bronze-v1.png'),
];

function prefetchCoreUiArt(): Promise<void> {
  if (typeof Image.resolveAssetSource !== 'function' || typeof Image.prefetch !== 'function') {
    return Promise.resolve();
  }
  const tasks = CORE_UI_ART.map((asset) => {
    const uri = Image.resolveAssetSource(asset)?.uri;
    return uri ? Image.prefetch(uri).catch(() => null) : Promise.resolve(null);
  });
  return Promise.allSettled(tasks).then(() => undefined);
}

function prefetchTeacherAccount(decoded: UserData): Promise<void> {
  if (decoded.role !== 'teacher' || decoded.is_first_login) return Promise.resolve();
  const classesTask = readGet<any>('/classes/', { staleTime: 60000 })
    .then((res) => {
      const list = res?.data?.results ?? res?.data;
      if (Array.isArray(list) && list.length > 0 && list[0]?.id) {
        // Warm the default class heatmap immediately in the background so switching to Heatmap is instant.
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
    void readGet('/teacher/review-queue/summary/', { params: { lesson_status: 'pending_review' }, staleTime: 30000 }).catch(() => null);
    void readGet('/struggle-events/', { staleTime: 45000 }).catch(() => null);
    void readGet('/auth/profile/', { staleTime: 60000 }).catch(() => null);
  });
}

function prefetchStudentAccount(decoded: UserData): Promise<void> {
  if (decoded.role === 'teacher') return prefetchTeacherAccount(decoded);
  if (decoded.role !== 'student' || decoded.is_first_login) return Promise.resolve();
  const splashReads: Promise<unknown>[] = [
    prefetchCoreUiArt(),
    readGet('/auth/profile/').catch(() => null),
    readGet('/my-achievements/').catch(() => null),
    readGet('/achievements/').catch(() => null),
    readGet('/inventory/').catch(() => null),
    readGet('/shop/').catch(() => null),
  ];
  let gradeOffset = 0;
  if (decoded.has_class === true) {
    splashReads.push(
      readGet<{ grade_level?: number }>('/classes/my-lesson-modules/')
        .then((res) => {
          gradeOffset = Math.max(0, (res?.data?.grade_level ?? 7) - 7) * 7;
          return prefetchIslandAssets([gradeOffset, gradeOffset + 1, gradeOffset + 2]);
        })
        .catch(() => null),
      readGet('/library/modules/').catch(() => null),
      readGet('/classes/my-leaderboard/', { params: { scope: 'class' } }).catch(() => null),
    );
  }
  return Promise.allSettled(splashReads).then(() => {
    if (decoded.has_class === true) {
      void prefetchIslandAssets(Array.from({ length: 10 }, (_, i) => gradeOffset + i));
      void readGet('/classes/my-modules/?summary=1').catch(() => null);
      void readGet('/remediations/').catch(() => null);
    }
  });
}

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
  isHydrating: boolean;
  login: (token: string, refreshToken: string) => Promise<UserData>;
  logout: () => Promise<void>;
  updateTeacher: (changes: Partial<UserData>) => void;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isHydrating, setIsHydrating] = useState(false);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setIsHydrating(false);
      setUser(null);
    });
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
      let offlineStartup = false;
      if (refresh) {
        try {
          activeToken = await refreshAccessToken();
        } catch {
          // Keep the saved login during a network outage and retry on the next request.
          if (!(await SecureStore.getItemAsync('refresh_token'))) return;
          offlineStartup = true;
        }
      }
      if (activeToken) {
        if (await SecureStore.getItemAsync('access_token') !== activeToken) return;
        const decoded = jwtDecode<UserData>(activeToken);
        if (decoded.role === 'student' || decoded.role === 'teacher') {
          setSessionOwner(decoded.user_id);
          setIsHydrating(!offlineStartup && (decoded.role === 'student' || decoded.role === 'teacher') && !decoded.is_first_login);
          setUser(decoded);
          if (offlineStartup) {
            await prefetchCoreUiArt();
          } else {
            await prefetchStudentAccount(decoded);
          }
        }
        else await logout();
      }
    } catch (e) {
      console.error('Failed to load token', e);
      await logout();
    } finally {
      setIsHydrating(false);
      setIsLoading(false);
    }
  };

  const login = async (token: string, refreshToken: string) => {
    const decoded = jwtDecode<UserData>(token);
    if (decoded.role !== 'student' && decoded.role !== 'teacher') throw new Error('A Student or Teacher account is required.');
    const shouldHydrate = !decoded.is_first_login && (decoded.role === 'student' || decoded.role === 'teacher');
    setSessionOwner(null);
    if (shouldHydrate) setIsHydrating(true);
    try {
      await SecureStore.setItemAsync('access_token', token);
      await SecureStore.setItemAsync('refresh_token', refreshToken);
      setSessionOwner(decoded.user_id);
      setUser(decoded);
      if (shouldHydrate) {
        await prefetchStudentAccount(decoded);
      }
      return decoded;
    } finally {
      setIsHydrating(false);
    }
  };

  const logout = async () => {
    setIsHydrating(false);
    try {
      await logoutStoredSession();
    } catch (e) {
      console.warn("Error deleting tokens", e);
    }
    setUser(null);
  };

  const updateTeacher = (changes: Partial<UserData>) => setUser((current) => current ? { ...current, ...changes } : current);

  return (
    <AuthContext.Provider value={{ user, teacher: user?.role === 'teacher' ? user : null, isLoading, isHydrating, login, logout, updateTeacher }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

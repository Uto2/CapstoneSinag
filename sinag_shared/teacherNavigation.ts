import type { Href } from 'expo-router';

export type TeacherHost = 'combined' | 'standalone';
export type TeacherTabKey = 'today' | 'classes' | 'review' | 'heatmap' | 'profile';

const routes = {
  combined: { dashboard: '/teacher/dashboard', review: '/teacher/review-queue', heatmap: '/teacher/heatmap', profile: '/teacher/profile' },
  standalone: { dashboard: '/dashboard', review: '/review-queue', heatmap: '/heatmap', profile: '/profile' },
} as const;

export function teacherTabRoute(host: TeacherHost, tab: TeacherTabKey) {
  const route = routes[host];
  // Expo generates a different Href union for each app. Each entry screen
  // supplies its own host; the route test checks both maps against the files.
  return (tab === 'today' || tab === 'classes'
    ? { pathname: route.dashboard, params: { tab } }
    : { pathname: route[tab] }) as Href;
}


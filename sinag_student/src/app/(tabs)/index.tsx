import { learningStyles, LightArt, Entrance } from '../../../../sinag_shared/mobileUI';
import TermStrip, { TermRelease } from '../../components/TermStrip';
import StudentScreen from '../../components/StudentScreen';
import React, { useCallback, useState } from 'react';
import { Image, ImageBackground, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import api from '../../lib/api';
import { homeLearning, type HomeModule } from '../../lib/homeLearning';

type Achievement = { id: string; achievement: { badge_name: string; description: string }; awarded_at: string };
type ModuleLibrary = { class_name: string; grade_level: number; terms?: TermRelease[]; modules: HomeModule[] };

const STREAK_MILESTONES = [10, 20, 30, 40, 50, 60] as const;
const FLAME_SIZE = 40;
function StreakFlame({ days }: { days: number }) {
  const unlockedTier = Math.min(Math.floor(days / 10), STREAK_MILESTONES.length);
  const tierIndex = Math.max(0, unlockedTier - 1);
  return (
    <View style={styles.flameFrame} accessibilityLabel={unlockedTier ? `${STREAK_MILESTONES[tierIndex]} day streak flame` : '10 day streak flame locked'}>
      <Image source={require('../../../assets/images/streak-flames.png')} style={{ width: FLAME_SIZE * 3, height: FLAME_SIZE * 2, position: 'absolute', left: -(tierIndex % 3) * FLAME_SIZE, top: -Math.floor(tierIndex / 3) * FLAME_SIZE, opacity: unlockedTier ? 1 : 0.5 }} />
    </View>
  );
}

export default function HomeDashboardScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [streak, setStreak] = useState<number | null>(null);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [library, setLibrary] = useState<ModuleLibrary | null>(null);
  const [libraryStatus, setLibraryStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reload, setReload] = useState(0);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const streakDays = Math.max(0, streak ?? 0);
  const nextMilestone = STREAK_MILESTONES.find((days) => streakDays < days);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLibrary(null); setLibraryStatus('loading'); setStreak(null); setAchievements([]);
    api.get<{ login_streak: number }>('/auth/profile/').then(({ data }) => {
      if (active) setStreak(data.login_streak);
    }).catch(() => { if (active) setStreak(null); });
    api.get<Achievement[] | { results: Achievement[] }>('/my-achievements/').then(({ data }) => {
      if (active) setAchievements(Array.isArray(data) ? data : data.results);
    }).catch(() => { if (active) setAchievements([]); });
    api.get<any>('/classes/my-lesson-modules/').then(({ data }) => {
      if (active) { setLibrary(data); setLibraryStatus('ready'); }
    }).catch(() => { if (active) { setLibrary(null); setLibraryStatus('error'); } });
    return () => { active = false; };
  }, [user?.user_id, reload]));

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try { await logout(); router.replace('/sign-in'); }
    finally { setIsLoggingOut(false); }
  };

  return (
    <StudentScreen edges={['top', 'left', 'right']}>
    <View style={styles.screen}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <Entrance><View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.avatar}><MaterialIcons name="school" size={27} color="#9A4260" /></View>
            <View style={styles.headerTitle}><Text style={styles.hello}>Hi, {user?.first_name || 'Explorer'}!</Text><Text style={styles.headerSub}>A little progress, a brighter day.</Text></View>
            <TouchableOpacity style={styles.giftButton} onPress={() => router.push('/(tabs)/shop')} accessibilityLabel="Open reward shop" accessibilityRole="button"><MaterialIcons name="card-giftcard" size={25} color="#9A4260" /></TouchableOpacity>
          </View>
          <View style={[styles.statsRow, { flexWrap: 'wrap' }]}>
            <View style={styles.statPill}><StreakFlame days={streakDays} /><View><Text style={styles.statValue}>{streak === null ? '--' : `${streak} ${streak === 1 ? 'day' : 'days'}`}</Text><Text style={styles.statLabel}>STREAK</Text></View></View>
            <View style={styles.statPill}><MaterialIcons name="emoji-events" size={27} color="#E2A437" /><View><Text style={styles.statValue}>{achievements.length}</Text><Text style={styles.statLabel}>BADGES</Text></View></View>
            <TouchableOpacity style={styles.headerMenuButton} onPress={handleLogout} disabled={isLoggingOut} accessibilityLabel="Log out" accessibilityRole="button"><MaterialIcons name="logout" size={20} color="#7A304A" /></TouchableOpacity>
          </View>
          <Text style={styles.milestoneText}>{streak === null ? 'Loading your streak...' : nextMilestone ? `${nextMilestone - streakDays} more days until your ${nextMilestone}-day flame` : 'Your 60-day flame is unlocked!'}</Text>
        </View>

        </Entrance>
        <View style={{ paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', marginTop: 16 }}><View style={{ flex: 1 }}><Text style={styles.moduleEyebrow}>SINAG · A RAY OF LIGHT</Text><Text style={styles.moduleTitle}>Make room for discovery.</Text><Text style={styles.moduleSubtitle}>Your next lesson is a step forward.</Text></View><LightArt size={96} /></View>
        <TermStrip terms={libraryStatus === 'ready' ? library?.terms : undefined} selected={null} onSelect={term => router.push({ pathname: '/(tabs)/library', params: { term: term ?? '' } } as any)} />
        <View style={styles.content}>
          <Text style={styles.sectionTitle}>Continue Learning</Text>
          {(() => {
            const learning = homeLearning(library?.modules, libraryStatus);
            const nextModule = learning.module;
            if (!nextModule) {
              return (
                <View style={styles.moduleCard}>
                   <View style={styles.moduleCopy}>
                     <Text style={styles.moduleTitle}>{learning.title}</Text>
                     <Text style={styles.moduleSubtitle}>{learning.detail}</Text>
                     {libraryStatus === 'error' && <TouchableOpacity onPress={() => setReload(value => value + 1)} accessibilityRole="button" accessibilityLabel="Retry loading modules"><Text style={styles.moduleSubtitle}>Retry</Text></TouchableOpacity>}
                   </View>
                </View>
              );
            }
            return (
              <TouchableOpacity 
                style={styles.moduleCard} 
                onPress={() => router.push({ pathname: '/curriculum/module/[moduleId]', params: { moduleId: nextModule.id } } as any)} 
                accessibilityRole="button"
              >
                <View style={styles.moduleIcon}><MaterialIcons name="play-arrow" size={28} color="#7A304A" /></View>
                <View style={styles.moduleCopy}>
                  <Text style={styles.moduleEyebrow}>{library ? `${library.class_name} · Grade ${library.grade_level}` : 'CURRICULUM'}</Text>
                  <Text style={styles.moduleTitle}>{nextModule.title || 'Explore your modules'}</Text>
                  <Text style={styles.moduleSubtitle}>
                    {learning.detail}
                  </Text>
                </View>
                <MaterialIcons name="chevron-right" size={25} color="#7A304A" />
              </TouchableOpacity>
            );
          })()}

          <Text style={styles.sectionTitle}>Quick access</Text>
          <View style={styles.quickGrid}>
            <TouchableOpacity style={styles.quickCard} onPress={() => router.push('/(tabs)/library')}><View style={[styles.quickIcon, styles.libraryIcon]}><MaterialIcons name="menu-book" size={24} color="#BA6535" /></View><Text style={styles.quickTitle}>Library</Text></TouchableOpacity>
            <TouchableOpacity style={styles.quickCard} onPress={() => router.push('/(tabs)/skill-tree')}><View style={[styles.quickIcon, styles.skillIcon]}><MaterialIcons name="account-tree" size={24} color="#7A304A" /></View><Text style={styles.quickTitle}>Skills</Text></TouchableOpacity>
            <TouchableOpacity style={styles.quickCard} onPress={() => router.push('/(tabs)/leaderboard')}><View style={[styles.quickIcon, styles.rankIcon]}><MaterialIcons name="leaderboard" size={24} color="#D86631" /></View><Text style={styles.quickTitle}>Rankings</Text></TouchableOpacity>
            <TouchableOpacity style={styles.quickCard} onPress={() => router.push('/(tabs)/shop')}><View style={[styles.quickIcon, styles.shopIcon]}><MaterialIcons name="storefront" size={24} color="#C98531" /></View><Text style={styles.quickTitle}>Shop</Text></TouchableOpacity>
          </View>

          <Text style={styles.sectionTitle}>Recent achievements</Text>
          <View style={styles.achievementCard}>
            {achievements.length ? achievements.slice(0, 2).map((item) => (
              <View key={item.id} style={styles.achievementRow}><MaterialIcons name="emoji-events" size={22} color="#E2A437" /><View style={styles.achievementCopy}><Text style={styles.achievementTitle}>{item.achievement.badge_name}</Text><Text style={styles.achievementDetail}>{item.achievement.description}</Text></View></View>
            )) : <Text style={styles.emptyAchievement}>Your first badge will appear here when you earn it.</Text>}
          </View>
        </View>
      </ScrollView>
    </View>
    </StudentScreen>
  );
}

const styles = learningStyles({
  background: { flex: 1, backgroundColor: '#FFD65A' },
  screen: { flex: 1, backgroundColor: 'transparent' },
  scrollContent: { paddingBottom: 24 },
  header: { marginHorizontal: 14, marginTop: 10, paddingHorizontal: 17, paddingTop: 17, paddingBottom: 18, backgroundColor: 'rgba(255, 250, 231, 0.90)', borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.80)', shadowColor: '#A64A25', shadowOffset: { width: 0, height: 7 }, shadowOpacity: 0.13, shadowRadius: 16, elevation: 4 },
  headerTop: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 49, height: 49, borderRadius: 14, backgroundColor: '#FFE9CF', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  headerTitle: { flex: 1, marginLeft: 12 },
  hello: { color: '#522C4C', fontSize: 20, fontWeight: '900' },
  headerSub: { color: '#8A675C', fontSize: 12, marginTop: 2 },
  giftButton: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#FFE5AF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#F5C65D' },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 17 },
  statPill: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 9, minHeight: 47, borderRadius: 14, backgroundColor: 'rgba(255, 255, 255, 0.82)', borderWidth: 1, borderColor: '#EFCB76' },
  statValue: { color: '#513451', fontSize: 13, fontWeight: '900' },
  statLabel: { color: '#9A9E95', fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  headerMenuButton: { width: 48, height: 48, marginLeft: 'auto', borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFE8D2', borderWidth: 1, borderColor: '#F2C293' },
  flameFrame: { width: FLAME_SIZE, height: FLAME_SIZE, overflow: 'hidden' },
  milestoneText: { marginTop: 9, color: '#8A513B', fontSize: 11, fontWeight: '700' },
  content: { paddingHorizontal: 20 },
  sectionTitle: { color: '#5A1832', fontSize: 18, fontWeight: '900', marginTop: 25, marginBottom: 12 },
  moduleCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255, 252, 241, 0.94)', borderColor: '#EAB94A', borderWidth: 1, borderRadius: 18, padding: 16, shadowColor: '#9A5B3D', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.11, shadowRadius: 12, elevation: 3 },
  moduleIcon: { width: 54, height: 54, borderRadius: 16, backgroundColor: '#FFF0DC', alignItems: 'center', justifyContent: 'center' },
  moduleCopy: { flex: 1, marginLeft: 13 },
  moduleEyebrow: { color: '#A5755B', fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  moduleTitle: { color: '#542E43', fontSize: 16, fontWeight: '900', marginTop: 3 },
  moduleSubtitle: { color: '#8A7772', fontSize: 12, marginTop: 3 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  quickCard: { width: '48.5%', flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 18, backgroundColor: 'rgba(255, 252, 241, 0.94)', borderWidth: 1, borderColor: '#E9BC58', shadowColor: '#A64A25', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 2 },
  quickIcon: { width: 39, height: 39, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  libraryIcon: { backgroundColor: '#FFF0DC' },
  skillIcon: { backgroundColor: '#F8E2E5' },
  rankIcon: { backgroundColor: '#FFE8CC' },
  shopIcon: { backgroundColor: '#FFF4DD' },
  quickTitle: { color: '#593848', fontSize: 13, fontWeight: '800', marginLeft: 9 },
  achievementCard: { backgroundColor: 'rgba(255, 252, 241, 0.94)', borderWidth: 1, borderColor: '#E9BC58', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 7, shadowColor: '#A64A25', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 2 },
  achievementRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  achievementCopy: { flex: 1, marginLeft: 10 },
  achievementTitle: { color: '#593848', fontSize: 13, fontWeight: '800' },
  achievementDetail: { color: '#8A7772', fontSize: 11, marginTop: 2 },
  emptyAchievement: { color: '#8A7772', fontSize: 13, paddingVertical: 15 },
});

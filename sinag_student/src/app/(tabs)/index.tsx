import { LightArt, Entrance } from '../../../../sinag_shared/mobileUI';
import TermStrip, { TermRelease } from '../../components/TermStrip';
import StudentScreen from '../../components/StudentScreen';
import React, { useCallback, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { readGet } from '../../lib/api';
import { studentReads } from '../../lib/serverReads';
import { useReadRefresh } from '../../../../sinag_shared/useReadRefresh';
import { homeLearning, type HomeModule } from '../../lib/homeLearning';
import AvatarWithBorder, { frameKeys } from '../../components/AvatarWithBorder';
import RecommendationCard from '../../components/RecommendationCard';

type Achievement = {
  id: string;
  achievement: { badge_name: string; description: string };
  awarded_at: string;
};

type SkillSummary = {
  id: string;
  name: string;
  is_mastered: boolean;
  is_locked: boolean;
  mastery_p: number | null;
};

type ModuleLibrary = {
  class_name: string;
  grade_level: number;
  terms?: TermRelease[];
  modules: HomeModule[];
  skills?: SkillSummary[];
};

type ProfileData = {
  login_streak: number;
  avatar_id?: number;
  level?: number;
  current_xp?: number;
  first_name?: string;
  last_name?: string;
};

type InventoryEntry = {
  id: string;
  is_equipped: boolean;
  item: { asset_key: string; name: string };
};

const STREAK_MILESTONES = [10, 20, 30, 40, 50, 60] as const;
const FLAME_SIZE = 40;

function StreakFlame({ days }: { days: number }) {
  const unlockedTier = Math.min(Math.floor(days / 10), STREAK_MILESTONES.length);
  const tierIndex = Math.max(0, unlockedTier - 1);
  return (
    <View
      style={styles.flameFrame}
      accessibilityLabel={
        unlockedTier
          ? `${STREAK_MILESTONES[tierIndex]} day streak flame`
          : '10 day streak flame locked'
      }
    >
      <Image
        source={require('../../../assets/images/streak-flames.png')}
        style={{
          width: FLAME_SIZE * 3,
          height: FLAME_SIZE * 2,
          position: 'absolute',
          left: -(tierIndex % 3) * FLAME_SIZE,
          top: -Math.floor(tierIndex / 3) * FLAME_SIZE,
          opacity: unlockedTier ? 1 : 0.5,
        }}
      />
    </View>
  );
}

export default function HomeDashboardScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [equippedFrame, setEquippedFrame] = useState<string | null>(null);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [library, setLibrary] = useState<ModuleLibrary | null>(
    () => studentReads.peek<ModuleLibrary>('/classes/my-lesson-modules/')?.data ?? null,
  );
  const [libraryStatus, setLibraryStatus] = useState<'loading' | 'ready' | 'error'>(() =>
    studentReads.peek('/classes/my-lesson-modules/') ? 'ready' : 'loading',
  );
  const [reload, setReload] = useState(0);
  const lastReload = useRef(0);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const streak = profile?.login_streak ?? null;
  const streakDays = Math.max(0, streak ?? 0);
  const nextMilestone = STREAK_MILESTONES.find(days => streakDays < days);

  useReadRefresh(
    useCallback(() => {
      let active = true;
      const force = reload !== lastReload.current;
      lastReload.current = reload;
      const cached = studentReads.peek<ModuleLibrary>('/classes/my-lesson-modules/');
      if (cached) {
        setLibrary(cached.data);
        setLibraryStatus('ready');
      } else {
        setLibraryStatus('loading');
      }

      readGet<ProfileData>('/auth/profile/', { force })
        .then(({ data }) => {
          if (active) setProfile(data);
        })
        .catch(() => {
          if (active) setProfile(null);
        });

      readGet<InventoryEntry[] | { results: InventoryEntry[] }>('/inventory/', { force })
        .then(({ data }) => {
          if (!active) return;
          const items = Array.isArray(data) ? data : data.results || [];
          const frame = items.find(
            entry => entry.is_equipped && frameKeys.includes(entry.item.asset_key),
          );
          setEquippedFrame(frame?.item.asset_key || null);
        })
        .catch(() => {});

      readGet<Achievement[] | { results: Achievement[] }>('/my-achievements/', { force })
        .then(({ data }) => {
          if (active) setAchievements(Array.isArray(data) ? data : data.results);
        })
        .catch(() => {
          if (active) setAchievements([]);
        });

      readGet<ModuleLibrary>('/classes/my-lesson-modules/', { force })
        .then(({ data }) => {
          if (active) {
            setLibrary(data);
            setLibraryStatus('ready');
          }
        })
        .catch(() => {
          if (active) {
            setLibrary(null);
            setLibraryStatus('error');
          }
        });

      return () => {
        active = false;
      };
    }, [user?.user_id, reload]),
  );

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logout();
      router.replace('/sign-in');
    } finally {
      setIsLoggingOut(false);
    }
  };

  const displayName =
    profile?.first_name || user?.first_name || 'Explorer';
  const playerLevel = profile?.level ?? 1;
  const playerXp = profile?.current_xp ?? 0;
  const xpInLevel = playerXp % 100;
  const masteredSkills = library?.skills?.filter(s => s.is_mastered).length ?? 0;
  const totalSkills = library?.skills?.length ?? 0;

  return (
    <StudentScreen edges={['top', 'left', 'right']}>
      <View style={styles.screen}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <RecommendationCard />
          <Entrance>
            <View style={styles.header}>
              <View style={styles.headerTop}>
                <TouchableOpacity
                  onPress={() => router.push('/(tabs)/profile')}
                  accessibilityRole="button"
                  accessibilityLabel="Open profile"
                  style={styles.avatarWrap}
                >
                  <AvatarWithBorder
                    avatarId={profile?.avatar_id ?? 0}
                    borderAssetKey={equippedFrame}
                    name={displayName}
                    size={54}
                  />
                </TouchableOpacity>
                <View style={styles.headerTitle}>
                  <Text style={styles.hello}>Hi, {displayName}!</Text>
                  <Text style={styles.headerSub}>
                    {library
                      ? `Grade ${library.grade_level} · ${library.class_name}`
                      : 'A little progress, a brighter day.'}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.giftButton}
                  onPress={() => router.push('/(tabs)/shop')}
                  accessibilityLabel="Open reward shop"
                  accessibilityRole="button"
                >
                  <MaterialIcons name="card-giftcard" size={24} color="#7A304A" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.headerMenuButton}
                  onPress={handleLogout}
                  disabled={isLoggingOut}
                  accessibilityLabel="Log out"
                  accessibilityRole="button"
                >
                  <MaterialIcons name="logout" size={19} color="#7A304A" />
                </TouchableOpacity>
              </View>

              {/* Player Level & XP Bar */}
              <View style={styles.xpStrip}>
                <View style={styles.xpStripTop}>
                  <View style={styles.levelBadge}>
                    <MaterialIcons name="stars" size={15} color="#D97706" />
                    <Text style={styles.levelBadgeText}>LEVEL {playerLevel}</Text>
                  </View>
                  <View style={styles.xpValueRow}>
                    <MaterialIcons name="bolt" size={15} color="#D97706" />
                    <Text style={styles.xpValueText}>{playerXp.toLocaleString()} XP</Text>
                  </View>
                </View>
                <View style={styles.xpTrack}>
                  <View style={[styles.xpFill, { width: `${Math.max(8, xpInLevel)}%` }]} />
                </View>
              </View>

              {/* Streak & Badges Row */}
              <View style={[styles.statsRow, { flexWrap: 'wrap' }]}>
                <View style={styles.statPill}>
                  <StreakFlame days={streakDays} />
                  <View>
                    <Text style={styles.statValue}>
                      {streak === null ? '--' : `${streak} ${streak === 1 ? 'day' : 'days'}`}
                    </Text>
                    <Text style={styles.statLabel}>STREAK</Text>
                  </View>
                </View>

                <View style={styles.statPill}>
                  <MaterialIcons name="emoji-events" size={26} color="#E2A437" />
                  <View>
                    <Text style={styles.statValue}>{achievements.length}</Text>
                    <Text style={styles.statLabel}>BADGES</Text>
                  </View>
                </View>

                {totalSkills > 0 && (
                  <TouchableOpacity
                    style={styles.statPill}
                    onPress={() => router.push('/(tabs)/skill-tree')}
                    accessibilityRole="button"
                  >
                    <MaterialIcons name="account-tree" size={23} color="#7A304A" />
                    <View>
                      <Text style={styles.statValue}>
                        {masteredSkills}/{totalSkills}
                      </Text>
                      <Text style={styles.statLabel}>SKILLS</Text>
                    </View>
                  </TouchableOpacity>
                )}
              </View>

              <Text style={styles.milestoneText}>
                {streak === null
                  ? 'Loading your streak...'
                  : nextMilestone
                    ? `${nextMilestone - streakDays} more days until your ${nextMilestone}-day flame`
                    : 'Your 60-day flame is unlocked!'}
              </Text>
            </View>
          </Entrance>

          <View style={styles.bannerStrip}>
            <View style={{ flex: 1 }}>
              <Text style={styles.moduleEyebrow}>SINAG · A RAY OF LIGHT</Text>
              <Text style={styles.bannerHeadline}>Make room for discovery.</Text>
              <Text style={styles.moduleSubtitle}>
                Every quest builds your skill mastery and unlocks new paths.
              </Text>
            </View>
            <LightArt size={90} />
          </View>

          <TermStrip
            terms={libraryStatus === 'ready' ? library?.terms : undefined}
            selected={null}
            onSelect={term =>
              router.push({ pathname: '/(tabs)/library', params: { term: term ?? '' } } as any)
            }
          />

          <View style={styles.content}>
            <Text style={styles.sectionTitle}>Continue Learning</Text>
            {(() => {
              const learning = homeLearning(library?.modules, libraryStatus);
              const nextModule = learning.module;
              if (!nextModule) {
                return (
                  <View style={styles.moduleCard}>
                    <View style={styles.moduleIcon}>
                      <MaterialIcons name="check-circle" size={28} color="#16A34A" />
                    </View>
                    <View style={styles.moduleCopy}>
                      <Text style={styles.moduleTitle}>{learning.title}</Text>
                      <Text style={styles.moduleSubtitle}>{learning.detail}</Text>
                      {libraryStatus === 'error' && (
                        <TouchableOpacity
                          onPress={() => setReload(value => value + 1)}
                          accessibilityRole="button"
                          accessibilityLabel="Retry loading modules"
                          style={{ marginTop: 8 }}
                        >
                          <Text style={[styles.moduleEyebrow, { color: '#7A304A' }]}>Retry</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              }
              const modPct =
                nextModule.total_items > 0
                  ? Math.round((nextModule.completed_items / nextModule.total_items) * 100)
                  : 0;
              return (
                <TouchableOpacity
                  style={styles.moduleCard}
                  onPress={() =>
                    router.push({
                      pathname: '/curriculum/module/[moduleId]',
                      params: { moduleId: nextModule.id },
                    } as any)
                  }
                  accessibilityRole="button"
                >
                  <View style={styles.moduleIcon}>
                    <MaterialIcons name="play-arrow" size={30} color="#7A304A" />
                  </View>
                  <View style={styles.moduleCopy}>
                    <Text style={styles.moduleEyebrow}>
                      {nextModule.skill_name ||
                        (library ? `${library.class_name} · Grade ${library.grade_level}` : 'CURRICULUM')}
                    </Text>
                    <Text style={styles.moduleTitle}>
                      {nextModule.title || 'Explore your modules'}
                    </Text>
                    <Text style={styles.moduleSubtitle}>{learning.detail}</Text>
                    {nextModule.total_items > 0 && (
                      <View style={styles.moduleBarTrack}>
                        <View style={[styles.moduleBarFill, { width: `${modPct}%` }]} />
                      </View>
                    )}
                  </View>
                  <MaterialIcons name="chevron-right" size={25} color="#7A304A" />
                </TouchableOpacity>
              );
            })()}

            {/* Branching Skill Tree Adventure Callout */}
            <TouchableOpacity
              style={styles.skillTreeCallout}
              onPress={() => router.push('/(tabs)/skill-tree')}
              accessibilityRole="button"
            >
              <View style={styles.skillTreeCalloutIcon}>
                <MaterialIcons name="account-tree" size={24} color="#B45309" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.skillTreeCalloutEyebrow}>BRANCHING TOPIC PATH</Text>
                <Text style={styles.skillTreeCalloutTitle}>Explore Your Skill Tree</Text>
                <Text style={styles.skillTreeCalloutSub}>
                  {totalSkills > 0
                    ? `${masteredSkills} of ${totalSkills} grade-level topics mastered (95% BKT goal)`
                    : 'View your branching topics and unlock advanced quests'}
                </Text>
              </View>
              <MaterialIcons name="arrow-forward" size={20} color="#8C4A27" />
            </TouchableOpacity>

            <Text style={styles.sectionTitle}>Quick Access</Text>
            <View style={styles.quickGrid}>
              <TouchableOpacity
                style={styles.quickCard}
                onPress={() => router.push('/(tabs)/library')}
              >
                <View style={[styles.quickIcon, styles.libraryIcon]}>
                  <MaterialIcons name="menu-book" size={24} color="#BA6535" />
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.quickTitle}>Library</Text>
                  <Text style={styles.quickSub}>Modules & Quests</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickCard}
                onPress={() => router.push('/(tabs)/skill-tree')}
              >
                <View style={[styles.quickIcon, styles.skillIcon]}>
                  <MaterialIcons name="account-tree" size={24} color="#7A304A" />
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.quickTitle}>Skill Tree</Text>
                  <Text style={styles.quickSub}>Branching Path</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickCard}
                onPress={() => router.push('/(tabs)/leaderboard')}
              >
                <View style={[styles.quickIcon, styles.rankIcon]}>
                  <MaterialIcons name="leaderboard" size={24} color="#D86631" />
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.quickTitle}>Rankings</Text>
                  <Text style={styles.quickSub}>Class & School</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickCard}
                onPress={() => router.push('/(tabs)/shop')}
              >
                <View style={[styles.quickIcon, styles.shopIcon]}>
                  <MaterialIcons name="storefront" size={24} color="#C98531" />
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.quickTitle}>Shop</Text>
                  <Text style={styles.quickSub}>Frames & Banners</Text>
                </View>
              </TouchableOpacity>
            </View>

            <Text style={styles.sectionTitle}>Recent Achievements</Text>
            <View style={styles.achievementCard}>
              {achievements.length ? (
                achievements.slice(0, 3).map(item => (
                  <View key={item.id} style={styles.achievementRow}>
                    <View style={styles.achievementBadgeCircle}>
                      <MaterialIcons name="emoji-events" size={20} color="#D97706" />
                    </View>
                    <View style={styles.achievementCopy}>
                      <Text style={styles.achievementTitle}>{item.achievement.badge_name}</Text>
                      <Text style={styles.achievementDetail}>{item.achievement.description}</Text>
                    </View>
                  </View>
                ))
              ) : (
                <Text style={styles.emptyAchievement}>
                  Your first badge will appear here when you earn it.
                </Text>
              )}
            </View>
          </View>
        </ScrollView>
      </View>
    </StudentScreen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF4DD' },
  scrollContent: { paddingBottom: 28 },
  header: {
    marginHorizontal: 14,
    marginTop: 10,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 16,
    backgroundColor: 'rgba(255, 250, 235, 0.96)',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    shadowColor: '#8C4A27',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 4,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatarWrap: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, marginLeft: 4 },
  hello: { color: '#3D2230', fontSize: 20, fontWeight: '900' },
  headerSub: { color: '#6E5A4F', fontSize: 12, marginTop: 2, fontWeight: '600' },
  giftButton: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#FFE5AF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E9BC58',
  },
  headerMenuButton: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFE8D2',
    borderWidth: 1,
    borderColor: '#F2C293',
  },

  // XP & Level Strip
  xpStrip: {
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFDF8',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EAD7B7',
  },
  xpStripTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  levelBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  levelBadgeText: { color: '#78350F', fontSize: 10.5, fontWeight: '900', letterSpacing: 0.5 },
  xpValueRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  xpValueText: { color: '#7A304A', fontSize: 12, fontWeight: '900' },
  xpTrack: {
    height: 7,
    backgroundColor: '#F2E5CE',
    borderRadius: 4,
    overflow: 'hidden',
  },
  xpFill: { height: '100%', backgroundColor: '#F59E0B', borderRadius: 4 },

  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  statPill: {
    flex: 1,
    minWidth: 96,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: '#FFFDF8',
    borderWidth: 1,
    borderColor: '#E9BC58',
  },
  statValue: { color: '#3D2230', fontSize: 13, fontWeight: '900' },
  statLabel: { color: '#785A46', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.4 },
  flameFrame: { width: FLAME_SIZE, height: FLAME_SIZE, overflow: 'hidden' },
  milestoneText: { marginTop: 10, color: '#8C4A27', fontSize: 11.5, fontWeight: '700' },

  bannerStrip: {
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
  },
  bannerHeadline: { color: '#3D2230', fontSize: 18, fontWeight: '900', marginTop: 3 },

  content: { paddingHorizontal: 18 },
  sectionTitle: {
    color: '#3D2230',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 20,
    marginBottom: 10,
  },

  moduleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFDF8',
    borderColor: '#E9BC58',
    borderWidth: 1.5,
    borderRadius: 18,
    padding: 15,
    shadowColor: '#8C4A27',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
  },
  moduleIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#FFE9CF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleCopy: { flex: 1, marginLeft: 13, marginRight: 6 },
  moduleEyebrow: { color: '#8C4A27', fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  moduleTitle: { color: '#3D2230', fontSize: 15.5, fontWeight: '900', marginTop: 2 },
  moduleSubtitle: { color: '#6E5A4F', fontSize: 12, marginTop: 3 },
  moduleBarTrack: {
    height: 6,
    backgroundColor: '#F2E5CE',
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 8,
  },
  moduleBarFill: { height: '100%', backgroundColor: '#7A304A', borderRadius: 3 },

  // Skill Tree Callout
  skillTreeCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    padding: 14,
    backgroundColor: '#FFF6E5',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
  },
  skillTreeCalloutIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skillTreeCalloutEyebrow: { color: '#B45309', fontSize: 9.5, fontWeight: '900', letterSpacing: 0.6 },
  skillTreeCalloutTitle: { color: '#3D2230', fontSize: 14.5, fontWeight: '900', marginTop: 1 },
  skillTreeCalloutSub: { color: '#6E5A4F', fontSize: 11.5, marginTop: 2 },

  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  quickCard: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    shadowColor: '#8C4A27',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  quickIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  libraryIcon: { backgroundColor: '#FFF0DC' },
  skillIcon: { backgroundColor: '#F8E2E5' },
  rankIcon: { backgroundColor: '#FFE8CC' },
  shopIcon: { backgroundColor: '#FEF3C7' },
  quickTitle: { color: '#3D2230', fontSize: 13.5, fontWeight: '800' },
  quickSub: { color: '#6E5A4F', fontSize: 10.5, fontWeight: '600', marginTop: 1 },

  achievementCard: {
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  achievementRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  achievementBadgeCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  achievementCopy: { flex: 1, marginLeft: 10 },
  achievementTitle: { color: '#3D2230', fontSize: 13.5, fontWeight: '800' },
  achievementDetail: { color: '#6E5A4F', fontSize: 11.5, marginTop: 2 },
  emptyAchievement: { color: '#6E5A4F', fontSize: 13, paddingVertical: 15 },
});

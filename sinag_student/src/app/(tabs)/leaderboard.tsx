import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, ImageBackground, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { readGet } from '../../lib/api';
import { studentReads } from '../../lib/serverReads';
import { useReadRefresh } from '../../../../sinag_shared/useReadRefresh';
import AvatarWithBorder from '../../components/AvatarWithBorder';
import ProfileBannerImage from '../../components/ProfileBannerImage';

type Scope = 'class' | 'school';
type RankEntry = { user_id: string; rank: number; first_name: string; last_name: string; username: string; xp: number; level: number; avatar_id: number; border_asset_key: string | null; profile_banner: string; is_me: boolean };
type LeaderboardResponse = { class_name: string; school_name: string | null; rankings: RankEntry[] };
const nameOf = (student: RankEntry) => [student.first_name, student.last_name].filter(Boolean).join(' ') || student.username;

function RankBadge({ rank }: { rank: number }) {
  const color = rank === 1 ? '#F4B51D' : rank === 2 ? '#AAB7C4' : rank === 3 ? '#C9824B' : '#8D7967';
  return <View style={[styles.badge, { backgroundColor: color }]}> 
    <Text style={styles.badgeText}>{rank <= 50 ? rank : '50+'}</Text>
  </View>;
}

function RankingRow({ student }: { student: RankEntry }) {
  const rankLabel = student.rank === 1 ? '👑 Champion' : student.rank === 2 ? '🥈 2nd Place' : student.rank === 3 ? '🥉 3rd Place' : null;
  return <View style={[styles.rankRow, student.rank === 1 && styles.firstRow, student.rank === 2 && styles.secondRow, student.rank === 3 && styles.thirdRow, student.is_me && styles.myRow]}>
    <ProfileBannerImage assetKey={`profile-banner-${student.profile_banner}`} style={StyleSheet.absoluteFill} />
    <RankBadge rank={student.rank} />
    <View style={styles.avatar}><AvatarWithBorder avatarId={student.avatar_id} borderAssetKey={student.border_asset_key} name={nameOf(student)} size={50} /></View>
    <View style={styles.identityPill}>
      <Text numberOfLines={1} ellipsizeMode="tail" style={styles.name}>{nameOf(student)}{student.is_me ? ' (You)' : ''}</Text>
      {rankLabel && <Text numberOfLines={1} style={styles.rankSub}>{rankLabel}</Text>}
    </View>
    <View style={styles.statsPill}><View style={styles.stat}><MaterialIcons name="stars" size={16} color="#D89900" /><Text style={styles.level}>Lv.{student.level}</Text></View><View style={styles.stat}><MaterialIcons name="bolt" size={17} color="#E67D22" /><Text style={styles.xp}>{student.xp.toLocaleString()}</Text></View></View>
  </View>;
}

export default function LeaderboardScreen() {
  const [scope, setScope] = useState<Scope>('class');
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true); const [refreshing, setRefreshing] = useState(false); const [error, setError] = useState('');
  const sequence = useRef(0);
  const load = useCallback(async (next: Scope, refresh = false) => {
    const request = ++sequence.current;
    const cached = studentReads.peek<LeaderboardResponse>('/classes/my-leaderboard/', { params: { scope: next } });
    if (cached) setData(cached.data);
    refresh ? setRefreshing(true) : setLoading(!cached); setError('');
    try { const response = await readGet<LeaderboardResponse>('/classes/my-leaderboard/', { params: { scope: next }, force: refresh }); if (request === sequence.current) setData(response.data); }
    catch (requestError: any) { if (request === sequence.current) { setData(null); setError(requestError.response?.data?.error || 'Could not load the leaderboard.'); } }
    finally { if (request === sequence.current) { setLoading(false); setRefreshing(false); } }
  }, []);
  useReadRefresh(useCallback(() => { void load(scope); return () => { sequence.current += 1; }; }, [load, scope]));
  const select = (next: Scope) => { if (next !== scope) { setData(null); setScope(next); } };
  const rankings = data?.rankings ?? [];

  return <ImageBackground source={require('../../../assets/images/leaderboard-frame-v3.png')} resizeMode="contain" style={styles.background}>
  <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
    <View style={styles.titleSpace} />

    {loading ? <View style={styles.center}><ActivityIndicator size="large" color="#D99B0B" /><Text style={styles.centerText}>Loading rankings...</Text></View>
      : error ? <View style={styles.center}><MaterialIcons name="leaderboard" size={50} color="#F3B51D" /><Text style={styles.centerText}>{error}</Text><TouchableOpacity style={styles.retry} onPress={() => load(scope)}><Text style={styles.retryText}>Try again</Text></TouchableOpacity></View>
      : <View style={styles.board}>
        <View style={styles.tabs} accessibilityRole="tablist">
          <TouchableOpacity activeOpacity={0.82} accessibilityRole="tab" accessibilityState={{ selected: scope === 'class' }} onPress={() => select('class')} style={[styles.tab, scope === 'class' ? styles.tabActive : styles.tabInactive]}>
            <View pointerEvents="none" style={[styles.tabHighlight, scope !== 'class' && styles.tabHighlightInactive]} />
            <MaterialIcons name="groups" size={17} color={scope === 'class' ? '#FFFFFF' : '#955A28'} />
            <Text style={[styles.tabText, scope === 'class' && styles.tabTextActive]}>My Class</Text>
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.82} accessibilityRole="tab" accessibilityState={{ selected: scope === 'school' }} onPress={() => select('school')} style={[styles.tab, scope === 'school' ? styles.tabActive : styles.tabInactive]}>
            <View pointerEvents="none" style={[styles.tabHighlight, scope !== 'school' && styles.tabHighlightInactive]} />
            <MaterialIcons name="school" size={17} color={scope === 'school' ? '#FFFFFF' : '#955A28'} />
            <Text style={[styles.tabText, scope === 'school' && styles.tabTextActive]}>Whole School</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.boardHeader}>
          <View><Text style={styles.boardEyebrow}>{scope === 'class' ? 'CLASS STANDINGS' : 'SCHOOL STANDINGS'}</Text><Text style={styles.boardTitle}>{scope === 'class' ? (data?.class_name || 'Top learners') : (data?.school_name || 'Top learners')}</Text></View>
          <View style={styles.studentCount}><MaterialIcons name="people" size={15} color="#9A6C12" /><Text style={styles.studentCountText}>{rankings.length}</Text></View>
        </View>
        {(() => {
          const me = rankings.find(r => r.is_me);
          if (!me) return null;
          return (
            <View style={styles.myStandingBar}>
              <View style={styles.myStandingLeft}>
                <MaterialIcons name="emoji-events" size={16} color="#FFE082" />
                <Text style={styles.myStandingText}>Your Standing: #{me.rank}</Text>
              </View>
              <Text style={styles.myStandingStats}>Lv.{me.level} · {me.xp.toLocaleString()} XP</Text>
            </View>
          );
        })()}
        <View style={styles.columnHeader}><Text style={styles.rankColumn}>Rank</Text><Text style={styles.learnerColumn}>Learner</Text><Text style={styles.scoreColumn}>Level / XP</Text></View>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(scope, true)} tintColor="#9A6C12" />}>
          {rankings.map(student => <RankingRow key={student.user_id} student={student} />)}
          {!rankings.length && <View style={styles.center}><MaterialIcons name="people-outline" size={48} color="#72A89E" /><Text style={styles.emptyText}>No students are ranked yet.</Text></View>}
        </ScrollView>
      </View>}
  </SafeAreaView>
  </ImageBackground>;
}

const styles = StyleSheet.create({
  background: { flex: 1, marginVertical: 8, backgroundColor: '#FFC36F' },
  screen: { flex: 1, backgroundColor: 'transparent', paddingHorizontal: 20 },
  titleSpace: { height: 116 },
  pageHeader: { marginHorizontal: 12, marginTop: 8, minHeight: 78, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', backgroundColor: '#7A304A', borderRadius: 22, borderWidth: 3, borderColor: '#E2A937', shadowColor: '#773D20', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.18, shadowRadius: 8, elevation: 4 },
  titleIcon: { width: 47, height: 47, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#5C2037', borderWidth: 1, borderColor: '#B86A72' },
  titleCopy: { flex: 1, marginLeft: 12 },
  pageTitle: { color: '#FFF6D6', fontSize: 23, fontWeight: '900', letterSpacing: 0.3 },
  pageSubtitle: { color: '#F3CA89', fontSize: 11, fontWeight: '800', marginTop: 2 },
  ribbon: { position: 'absolute', top: 5, left: 44, right: 44, zIndex: 5, height: 52, borderRadius: 25, backgroundColor: '#F25528', borderWidth: 4, borderColor: '#FFC72C', alignItems: 'center', justifyContent: 'center', elevation: 8 },
  ribbonText: { color: '#FFF1A8', fontSize: 25, fontWeight: '900', letterSpacing: 1, textShadowColor: '#8E2E16', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 1 },
  ribbonTailLeft: { position: 'absolute', left: -29, bottom: -10, width: 42, height: 32, backgroundColor: '#D84120', borderRadius: 8, transform: [{ rotate: '-12deg' }], zIndex: -1 },
  ribbonTailRight: { position: 'absolute', right: -29, bottom: -10, width: 42, height: 32, backgroundColor: '#D84120', borderRadius: 8, transform: [{ rotate: '12deg' }], zIndex: -1 },
  curtain: { height: 126, paddingTop: 31, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  curtainLeft: { position: 'absolute', left: -25, top: 18, width: 100, height: 120, borderBottomRightRadius: 85, backgroundColor: '#8B38C4', transform: [{ rotate: '8deg' }] },
  curtainRight: { position: 'absolute', right: -25, top: 18, width: 100, height: 120, borderBottomLeftRadius: 85, backgroundColor: '#8B38C4', transform: [{ rotate: '-8deg' }] },
  stageTitle: { color: '#FFF9D8', fontSize: 17, fontWeight: '900', textShadowColor: '#056A89', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 1 }, stageSub: { color: '#E7FBFF', fontSize: 12, fontWeight: '800', marginTop: 4, maxWidth: 175 },
  grass: { height: 37, backgroundColor: '#36B43E', borderTopWidth: 7, borderTopColor: '#68DB4E', borderBottomWidth: 5, borderBottomColor: '#22862D', alignItems: 'center', justifyContent: 'center' }, grassText: { color: '#FFF7B8', fontSize: 11, fontWeight: '900', textShadowColor: '#296921', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  tabs: { flexDirection: 'row', gap: 7, marginHorizontal: 14, marginTop: 13, padding: 6, borderRadius: 21, backgroundColor: '#D69A48', borderWidth: 2, borderColor: '#B87525', shadowColor: '#7D4719', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.28, shadowRadius: 4, elevation: 4 },
  tab: { flex: 1, minHeight: 48, borderRadius: 15, borderWidth: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tabInactive: { backgroundColor: '#F4D79E', borderColor: '#FFE7B9', borderBottomColor: '#C48A3A', borderBottomWidth: 4, shadowColor: '#7D4719', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.18, shadowRadius: 2, elevation: 2 },
  tabActive: { backgroundColor: '#F5A514', borderColor: '#FFD96B', borderBottomColor: '#C66E0A', borderBottomWidth: 5, shadowColor: '#7D3C08', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.38, shadowRadius: 4, elevation: 5 },
  tabHighlight: { position: 'absolute', top: 2, left: 10, right: 10, height: 2, borderRadius: 2, backgroundColor: '#FFE685' },
  tabHighlightInactive: { backgroundColor: '#FFF0C8' },
  tabText: { color: '#8A572D', fontSize: 13, fontWeight: '900', textShadowColor: '#FFF1C8', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  tabTextActive: { color: '#FFFFFF', textShadowColor: '#9D5712', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 2 },
  board: { flex: 1, marginTop: 9, marginBottom: 20, backgroundColor: 'transparent', borderRadius: 18, overflow: 'hidden' },
  boardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 13, paddingBottom: 9 },
  boardEyebrow: { color: '#8A6417', fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  boardTitle: { color: '#553A18', fontSize: 18, fontWeight: '900', marginTop: 2 },
  studentCount: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 50, height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: '#FFF8DD' },
  studentCountText: { color: '#9A6C12', fontSize: 12, fontWeight: '900' },
  columnHeader: { height: 34, marginHorizontal: 11, marginBottom: 7, paddingHorizontal: 10, borderRadius: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: '#A86429' },
  rankColumn: { width: 45, color: '#FFF5D5', fontSize: 11, fontWeight: '900' },
  learnerColumn: { flex: 1, color: '#FFF5D5', fontSize: 11, fontWeight: '900' },
  scoreColumn: { width: 70, textAlign: 'center', color: '#FFF5D5', fontSize: 11, fontWeight: '900' },
  list: { paddingHorizontal: 11, paddingBottom: 24 },
  rankRow: { minHeight: 66, marginBottom: 8, paddingHorizontal: 7, borderRadius: 14, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8EAC8', shadowColor: '#6D4A13', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.16, shadowRadius: 3, elevation: 2 },
  firstRow: { backgroundColor: '#FFD34F' },
  secondRow: { backgroundColor: '#CDEAFF' },
  thirdRow: { backgroundColor: '#F7BF91' },
  myRow: { shadowOpacity: 0.28, elevation: 5, borderWidth: 2, borderColor: '#FFE082' },
  myStandingBar: { marginHorizontal: 11, marginBottom: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: '#7A304A', borderWidth: 1, borderColor: '#F3CA89', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  myStandingLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  myStandingText: { color: '#FFF6D6', fontSize: 12, fontWeight: '900' },
  myStandingStats: { color: '#FFE082', fontSize: 11, fontWeight: '900' },
  badge: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFF4CB', zIndex: 3 }, badgeText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900', textShadowColor: '#67502D', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  avatar: { width: 55, marginLeft: 1, alignItems: 'center', justifyContent: 'center', zIndex: 3 }, identityPill: { flex: 1, minWidth: 0, zIndex: 2, marginHorizontal: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, backgroundColor: 'rgba(42, 18, 28, 0.56)', borderWidth: 1, borderColor: 'rgba(255, 244, 203, 0.32)' }, name: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '900', textShadowColor: '#32151ECC', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 }, rankSub: { color: '#FFE599', fontSize: 10, fontWeight: '800', marginTop: 1 }, statsPill: { zIndex: 2, width: 72, marginLeft: 4, backgroundColor: '#FFF6DDE8', borderRadius: 11, paddingHorizontal: 6, paddingVertical: 5, gap: 2 }, stat: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 }, level: { color: '#6D421B', fontSize: 10, fontWeight: '900' }, xp: { color: '#9D5D12', fontSize: 9, fontWeight: '900' },
  center: { flex: 1, minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }, centerText: { color: '#49645D', fontSize: 15, fontWeight: '800', textAlign: 'center' }, emptyText: { color: '#49645D', fontSize: 15, fontWeight: '800', textAlign: 'center' }, retry: { backgroundColor: '#7A304A', borderRadius: 18, paddingHorizontal: 20, paddingVertical: 10 }, retryText: { color: '#FFFFFF', fontWeight: '900' },
});

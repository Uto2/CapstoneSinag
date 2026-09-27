import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ImageBackground, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import api from '../lib/api';
import AvatarWithBorder from '../components/AvatarWithBorder';

type Ranking = { user_id: string; rank: number; first_name: string; last_name: string; username: string; xp: number; avatar_id: number; border_asset_key: string | null; is_me: boolean };
type LeaderboardResponse = { class_id: string; class_name: string; rankings: Ranking[] };

const studentName = (student: Ranking) => [student.first_name, student.last_name].filter(Boolean).join(' ') || student.username;

function PodiumPlace({ student, place }: { student?: Ranking; place: 1 | 2 | 3 }) {
  return <View style={styles.podiumColumn}>
    <View style={styles.podiumIdentity}>
      {student && <>
        {place === 1 && <MaterialIcons name="workspace-premium" size={27} color="#FFD64D" />}
        <AvatarWithBorder avatarId={student.avatar_id} borderAssetKey={student.border_asset_key} name={studentName(student)} size={place === 1 ? 72 : 62} />
        <View style={styles.scorePill}><Text style={styles.scoreText}>{student.xp} XP</Text></View>
        <Text numberOfLines={2} style={styles.podiumName}>{studentName(student)}{student.is_me ? ' (You)' : ''}</Text>
      </>}
    </View>
    <View style={[styles.podiumBlock, { height: place === 1 ? 142 : place === 2 ? 108 : 90, backgroundColor: place === 1 ? '#F2B74A' : place === 2 ? '#88B8BD' : '#C98561' }]}>
      <Text style={[styles.placeNumber, place === 1 && styles.firstNumber]}>{place}</Text>
    </View>
  </View>;
}

export default function LeaderboardScreen() {
  const router = useRouter();
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadLeaderboard = useCallback(async (refresh = false) => {
    refresh ? setRefreshing(true) : setLoading(true);
    setError('');
    try {
      const response = await api.get<LeaderboardResponse>('/classes/my-leaderboard/');
      setLeaderboard(response.data);
    } catch (requestError: any) {
      setLeaderboard(null);
      setError(requestError.response?.data?.error || 'Unable to load your class ranking.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { loadLeaderboard(); }, [loadLeaderboard]));
  const rankings = leaderboard?.rankings || [];

  return <SafeAreaView style={styles.screen} edges={['top']}>
    <ImageBackground source={require('../../assets/images/leaderboard-trophies-ribbon.png')} resizeMode="cover" style={styles.banner} imageStyle={styles.bannerImage}>
      <TouchableOpacity onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Go back"><MaterialIcons name="arrow-back-ios-new" size={20} color="#FFF7E5" /></TouchableOpacity>
      {!loading && !error && <View style={styles.classPill}><MaterialIcons name="groups" size={15} color="#0D645F" /><Text numberOfLines={1} style={styles.classPillText}>{leaderboard?.class_name || 'Your Class'} · All-time XP</Text></View>}
    </ImageBackground>
    {loading ? <View style={styles.center}><ActivityIndicator size="large" color="#0D756E" /><Text style={styles.centerText}>Loading classmates...</Text></View>
      : error ? <View style={styles.center}>
        <MaterialIcons name="groups" size={54} color="#77BEB2" />
        <Text style={styles.centerText}>{error}</Text>
        <TouchableOpacity onPress={() => loadLeaderboard()} style={styles.retryButton}><Text style={styles.retryText}>Try Again</Text></TouchableOpacity>
      </View> : <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadLeaderboard(true)} tintColor="#0D756E" />}>
        <View style={styles.podium}>
          <PodiumPlace student={rankings[1]} place={2} />
          <PodiumPlace student={rankings[0]} place={1} />
          <PodiumPlace student={rankings[2]} place={3} />
        </View>
        <View style={styles.listSection}>
          <View style={styles.handle} />
          {rankings.length === 0 ? <Text style={styles.emptyText}>No students are ranked yet.</Text> : rankings.slice(3).map(student => <View key={student.user_id} style={[styles.row, student.is_me && styles.myRow]}>
            <Text style={[styles.rowRank, student.is_me && styles.myText]}>{student.rank}</Text>
            <AvatarWithBorder avatarId={student.avatar_id} borderAssetKey={student.border_asset_key} name={studentName(student)} />
            <View style={styles.rowIdentity}>
              <Text numberOfLines={1} style={[styles.rowName, student.is_me && styles.myText]}>{studentName(student)}{student.is_me ? ' (You)' : ''}</Text>
              <Text numberOfLines={1} style={[styles.username, student.is_me && styles.mySubtext]}>@{student.username}</Text>
            </View>
            <Text style={[styles.rowScore, student.is_me && styles.myText]}>{student.xp} XP</Text>
          </View>)}
          {rankings.length > 0 && rankings.length <= 3 && <Text style={styles.emptyText}>All classmates are on the podium.</Text>}
        </View>
      </ScrollView>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F2E8' },
  banner: { height: 244, justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 13 },
  bannerImage: { borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  backButton: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(4,50,62,0.76)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  classPill: { alignSelf: 'center', maxWidth: '88%', minHeight: 35, paddingHorizontal: 13, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,248,230,0.94)' },
  classPillText: { color: '#174F4E', fontSize: 12, fontWeight: '800' },
  scroll: { flex: 1 }, scrollContent: { flexGrow: 1, paddingTop: 10 },
  podium: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 18, marginTop: 5 },
  podiumColumn: { flex: 1, alignItems: 'stretch', minWidth: 0 },
  podiumIdentity: { height: 153, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 12, paddingHorizontal: 3 },
  scorePill: { backgroundColor: '#0D756E', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3, marginTop: -7 },
  scoreText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  podiumName: { color: '#174F4E', fontSize: 13, fontWeight: '800', textAlign: 'center', marginTop: 7, minHeight: 32 },
  podiumBlock: { alignItems: 'center', justifyContent: 'center', borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  placeNumber: { color: '#FFF9EA', fontSize: 46, fontWeight: '900' }, firstNumber: { fontSize: 64 },
  listSection: { flexGrow: 1, backgroundColor: '#EEF5F1', borderTopLeftRadius: 28, borderTopRightRadius: 28, marginTop: -1, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 40 },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: '#72A89E', alignSelf: 'center', marginBottom: 20 },
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFCF5', borderRadius: 18, paddingHorizontal: 12, marginBottom: 11, borderWidth: 1, borderColor: '#DCE9E3' },
  myRow: { backgroundColor: '#0D756E', borderColor: '#0D756E' },
  rowRank: { width: 27, color: '#393640', fontWeight: '700', textAlign: 'center' },
  rowIdentity: { flex: 1, marginLeft: 10, minWidth: 0 },
  rowName: { color: '#24222C', fontSize: 14, fontWeight: '700' },
  username: { color: '#797381', fontSize: 11, marginTop: 2 },
  rowScore: { color: '#B45F31', fontSize: 12, fontWeight: '900', marginLeft: 6 },
  myText: { color: '#FFFFFF' }, mySubtext: { color: '#D2F0EA' },
  emptyText: { color: '#687C75', textAlign: 'center', marginTop: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  centerText: { color: '#365F59', fontSize: 16, fontWeight: '700', textAlign: 'center', marginTop: 14 },
  retryButton: { backgroundColor: '#0D756E', borderRadius: 20, paddingHorizontal: 22, paddingVertical: 10, marginTop: 20 },
  retryText: { color: '#FFFFFF', fontWeight: '700' },
});

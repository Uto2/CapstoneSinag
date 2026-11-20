import React, { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { MaterialIcons } from '@expo/vector-icons';
import AvatarWithBorder from '../AvatarWithBorder';
import ProfileBannerImage, { bannerKeys } from '../ProfileBannerImage';

export type RankEntry = { user_id: string; rank: number; first_name: string; last_name: string; username: string; xp: number; level: number; avatar_id: number; border_asset_key: string | null; profile_banner: string; name_color?: string | null; is_me: boolean };
export type RankScope = 'class' | 'school';
const panel = require('../../../assets/images/rankings/leaderboard-panel-v1.png');
const medals = [
  require('../../../assets/images/rankings/medal-gold-v1.png'),
  require('../../../assets/images/rankings/medal-silver-v1.png'),
  require('../../../assets/images/rankings/medal-bronze-v1.png'),
];

export function RankMedal({ rank }: { rank: number }) {
  return rank >= 1 && rank <= 3
    ? <Image source={medals[rank - 1]} style={styles.medal} contentFit="contain" cachePolicy="memory-disk" transition={0} accessible accessibilityLabel={`${rank === 1 ? 'First' : rank === 2 ? 'Second' : 'Third'} place medal`} />
    : <View style={styles.rankNumber}><Text style={styles.rankText} accessibilityLabel={`Rank ${rank}`}>{rank}</Text></View>;
}

function RankingRow({ student }: { student: RankEntry }) {
  const name = [student.first_name, student.last_name].filter(Boolean).join(' ') || student.username;
  const bannerKey = `profile-banner-${student.profile_banner}`;
  const hasBanner = bannerKeys.includes(bannerKey);
  return <View style={[styles.row, student.rank === 1 && styles.goldRow, student.rank === 2 && styles.silverRow, student.rank === 3 && styles.bronzeRow, student.is_me && styles.myRow]}>
    {hasBanner && <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <ProfileBannerImage assetKey={bannerKey} style={styles.rowBanner} />
      <View style={styles.bannerWash} />
    </View>}
    <RankMedal rank={student.rank} />
    <View style={styles.avatar}><AvatarWithBorder avatarId={student.avatar_id} borderAssetKey={student.border_asset_key} name={name} size={34} /></View>
    <View style={styles.identity}>
      <Text numberOfLines={2} style={[styles.name, hasBanner && styles.bannerText, student.name_color ? { color: student.name_color, backgroundColor: '#FFF7E8', borderRadius: 4, paddingHorizontal: 3 } : null]}>{name}</Text>
      <Text style={[styles.level, hasBanner && styles.bannerText]}>{student.is_me ? 'You · ' : ''}Level {student.level}</Text>
    </View>
    <View style={styles.score}><Text numberOfLines={1} adjustsFontSizeToFit style={styles.xp}>{student.xp.toLocaleString()}</Text><Text style={styles.xpLabel}>XP</Text></View>
  </View>;
}

type Props = {
  scope: RankScope; select: (scope: RankScope) => void; rankings: RankEntry[];
  title: string | null | undefined; loading: boolean; refreshing: boolean; error: string;
  refresh: () => void; retry: () => void;
};

export default function RankingsBoard({ scope, select, rankings, title, loading, refreshing, error, refresh, retry }: Props) {
  const [height, setHeight] = useState(560);
  const myRank = rankings.find(student => student.is_me);
  return <View style={styles.board} onLayout={event => setHeight(event.nativeEvent.layout.height)}>
    <View style={StyleSheet.absoluteFill} pointerEvents="none"><Image source={panel} style={styles.rowBanner} contentFit="fill" cachePolicy="memory-disk" transition={0} priority="high" accessible={false} /></View>
    <View style={[styles.ribbon, { height: height * 0.15, paddingBottom: height * 0.025 }]}>
      <Text style={styles.ribbonTitle} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">RANKINGS</Text>
    </View>
    <View style={styles.interior}>
      <ScrollView testID="ranking-list" style={styles.scroll} contentContainerStyle={styles.list} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} nestedScrollEnabled showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#A64A25" />}>
        {loading ? <View style={styles.message}><ActivityIndicator color="#C56C2E" size="large" /><Text style={styles.messageText}>Loading rankings…</Text></View>
          : error ? <View style={styles.message}><MaterialIcons name="cloud-off" size={34} color="#A64A25" /><Text style={styles.messageText}>{error}</Text><TouchableOpacity accessibilityRole="button" onPress={retry} style={styles.retry}><Text style={styles.retryText}>Try again</Text></TouchableOpacity></View>
          : <>
            <View style={styles.listHeader}>
              <View style={styles.headerMeta}>
                <View style={styles.scopeLabel}><MaterialIcons name={scope === 'class' ? 'groups' : 'school'} size={20} color="#A15F38" /><Text style={styles.eyebrow}>{scope === 'class' ? 'My Class' : 'Whole School'}</Text></View>
                <View style={styles.countBadge}><MaterialIcons name="people" size={16} color="#98532C" /><Text style={styles.countText}>{rankings.length}</Text></View>
              </View>
              <Text style={styles.className} accessibilityRole="header" numberOfLines={2}>{title || 'Top learners'}</Text>
            </View>
            {rankings.map(student => <RankingRow key={student.user_id} student={student} />)}
            {!rankings.length && <View style={styles.message}><MaterialIcons name="emoji-events" size={42} color="#C98934" /><Text style={styles.messageText}>No rankings yet. Your learning journey starts here.</Text></View>}
          </>}
      </ScrollView>
      {!loading && !error && <View style={styles.standing}><Text style={styles.standingValue}>{myRank ? `You: #${myRank.rank}  ·  ${myRank.xp.toLocaleString()} XP` : 'Complete quests to join the rankings'}</Text></View>}
    </View>
    <View style={[styles.footer, { height: height * 0.13, paddingBottom: height * 0.025 }]} accessibilityRole="tablist">
      {([{ value: 'class', label: 'My Class', icon: 'groups' }, { value: 'school', label: 'Whole School', icon: 'school' }] as const).map(tab => <TouchableOpacity key={tab.value} accessibilityRole="tab" accessibilityState={{ selected: scope === tab.value }} onPress={() => select(tab.value)} style={[styles.tab, scope === tab.value && styles.selectedTab]}>
        <MaterialIcons name={tab.icon} size={20} color={scope === tab.value ? '#7B381F' : '#FFF2DB'} /><Text style={[styles.tabText, scope === tab.value && styles.selectedText]}>{tab.label}</Text>
      </TouchableOpacity>)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  board: { flex: 1, overflow: 'hidden', borderRadius: 22 },
  ribbon: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: '19%' },
  ribbonTitle: { fontSize: 26, fontWeight: '900', color: '#FFF6CF', letterSpacing: 1, textShadowColor: '#9C3028', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 2 },
  interior: { flex: 1, minHeight: 0, marginHorizontal: '5.5%', paddingTop: 4, paddingBottom: 7 },
  scroll: { flex: 1, minHeight: 0 }, list: { flexGrow: 1, paddingHorizontal: 2, paddingBottom: 8 },
  listHeader: { paddingHorizontal: 5, paddingTop: 3, paddingBottom: 14 },
  headerMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  scopeLabel: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  eyebrow: { color: '#A15F38', fontSize: 14, fontWeight: '800' },
  className: { color: '#733B26', fontSize: 22, lineHeight: 27, fontWeight: '900', marginTop: 6 },
  countBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, backgroundColor: '#FBE3B4' },
  countText: { color: '#98532C', fontSize: 13, fontWeight: '800' },
  row: { minHeight: 66, flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 5, marginBottom: 8, borderRadius: 14, backgroundColor: '#FFF8E8', borderWidth: 1, borderBottomWidth: 3, borderColor: '#E89A54', overflow: 'hidden' },
  goldRow: { backgroundColor: '#FFE69D', borderColor: '#E6AE36' },
  silverRow: { backgroundColor: '#BAEFF3', borderColor: '#61BDCF' },
  bronzeRow: { backgroundColor: '#FFCCB1', borderColor: '#E29063' },
  myRow: { borderWidth: 2, borderBottomWidth: 3, borderColor: '#BA6C23' },
  medal: { width: 38, height: 42, flexShrink: 0 },
  rankNumber: { width: 38, minHeight: 38, alignItems: 'center', justifyContent: 'center' },
  rankText: { color: '#9D4628', fontSize: 21, fontWeight: '900' },
  rowBanner: { width: '100%', height: '100%' },
  bannerWash: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(255,249,237,0.22)' },
  avatar: { width: 42, alignItems: 'center', marginLeft: 9 },
  identity: { flex: 1, minWidth: 0, paddingHorizontal: 5 },
  name: { color: '#643821', fontSize: 13, lineHeight: 18, fontWeight: '800' },
  level: { color: '#865B3B', fontSize: 10, marginTop: 4 },
  bannerText: { textShadowColor: '#FFF8E8', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  score: { width: 60, paddingHorizontal: 4, paddingVertical: 5, borderRadius: 14, alignItems: 'center', backgroundColor: 'rgba(255,249,223,0.80)' },
  xp: { color: '#88451F', fontSize: 15, fontWeight: '900' }, xpLabel: { color: '#9E683B', fontSize: 9, fontWeight: '800', marginTop: 2 },
  standing: { alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, marginTop: 3 },
  standingValue: { color: '#875039', fontSize: 12, fontWeight: '800', textAlign: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: '7%' },
  tab: { flex: 1, minHeight: 44, paddingVertical: 7, paddingHorizontal: 5, borderRadius: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: 'rgba(177,67,42,0.66)' },
  selectedTab: { backgroundColor: '#FFF0B8', borderWidth: 1, borderColor: '#FFE2A0' },
  tabText: { color: '#FFF2DB', fontSize: 12, fontWeight: '900', flexShrink: 1 }, selectedText: { color: '#7B381F' },
  message: { flex: 1, minHeight: 140, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16 },
  messageText: { color: '#875039', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  retry: { backgroundColor: '#B65339', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 20 }, retryText: { color: '#FFF5DC', fontWeight: '800' },
});

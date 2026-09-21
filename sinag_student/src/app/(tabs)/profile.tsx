import React, { useCallback, useState } from 'react';
import { Alert, ImageBackground, View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useFocusEffect, useRouter } from 'expo-router';
import api from '../../lib/api';
import AvatarWithBorder from '../../components/AvatarWithBorder';

type EarnedAchievement = { id: string; achievement: { badge_name: string; description: string }; awarded_at: string };

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [avatarId, setAvatarId] = useState(0);
  const [level, setLevel] = useState(1);
  const [borderAssetKey, setBorderAssetKey] = useState<string | null>(null);
  const [achievements, setAchievements] = useState<EarnedAchievement[]>([]);
  const [achievementsError, setAchievementsError] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    api.get<{ avatar_id: number; level: number }>('/auth/profile/').then(({ data }) => {
      if (active) {
        setAvatarId(data.avatar_id || 0);
        setLevel(data.level || 1);
      }
    }).catch(() => {});
    api.get<{ results?: { is_equipped: boolean; item: { asset_key: string } }[] } | { is_equipped: boolean; item: { asset_key: string } }[]>('/inventory/').then(({ data }) => {
      const inventory = Array.isArray(data) ? data : data.results || [];
      if (active) setBorderAssetKey(inventory.find(entry => entry.is_equipped && entry.item.asset_key.startsWith('avatar-border-'))?.item.asset_key || null);
    }).catch(() => { if (active) setBorderAssetKey(null); });
    api.get<EarnedAchievement[] | { results: EarnedAchievement[] }>('/my-achievements/').then(({ data }) => {
      if (active) {
        const earned = Array.isArray(data) ? data : data.results;
        setAchievements(Array.isArray(earned) ? earned : []);
        setAchievementsError(false);
      }
    }).catch(() => { if (active) setAchievementsError(true); });
    return () => { active = false; };
  }, []));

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

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ImageBackground source={require('../../../assets/images/sinag-splash-background.png')} resizeMode="cover" imageStyle={styles.bannerImage} style={styles.banner}>
          <View style={styles.bannerTop}>
            <View style={styles.bannerLabel}><MaterialIcons name="auto-awesome" size={16} color="#FFE4A1" /><Text style={styles.bannerLabelText}>PLAYER PROFILE</Text></View>
            <View style={styles.levelBadge}><MaterialIcons name="military-tech" size={18} color="#FFE4A1" /><Text style={styles.levelBadgeText}>LVL {level}</Text></View>
          </View>
          <MaterialIcons name="auto-awesome" size={30} color="#FFF0BD" style={styles.bannerStarLeft} />
          <MaterialIcons name="stars" size={42} color="#FFF0BD" style={styles.bannerStarRight} />
          <Text style={styles.bannerTitle}>Your Adventure</Text>
          <Text style={styles.bannerSubtitle}>Every achievement tells part of your story</Text>
        </ImageBackground>

        <View style={styles.playerCard}>
          <View style={styles.avatarRing}>
            <AvatarWithBorder avatarId={avatarId} borderAssetKey={borderAssetKey} name={[user?.first_name, user?.last_name].filter(Boolean).join(' ')} size={126} />
          </View>
          <Text style={styles.playerName}>{user?.first_name || 'Juan'} {user?.last_name || 'Dela Cruz'}</Text>
          <Text style={styles.playerRank}>LEVEL {level} EXPLORER</Text>
          <TouchableOpacity style={styles.customizeButton} onPress={() => router.push('/avatar-creator')}>
            <MaterialIcons name="brush" size={18} color="#5B3440" />
            <Text style={styles.customizeText}>Customize Avatar</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.achievementsPanel}>
          <View style={styles.sectionHeading}>
            <View>
              <Text style={styles.sectionEyebrow}>YOUR COLLECTION</Text>
              <Text style={styles.sectionTitle}>Achievements</Text>
            </View>
            <View style={styles.achievementCount}><MaterialIcons name="emoji-events" size={17} color="#FFD768" /><Text style={styles.achievementCountText}>{achievements.length}</Text></View>
          </View>
          {achievementsError ? <View style={styles.emptyAchievements}><MaterialIcons name="refresh" size={30} color="#E8BB79" /><Text style={styles.emptyText}>Could not load achievements.</Text></View>
            : achievements.length === 0 ? <View style={styles.emptyAchievements}><MaterialIcons name="emoji-events" size={34} color="#E8BB79" /><Text style={styles.emptyText}>Earn a badge to start your collection!</Text></View>
            : <View style={styles.achievementGrid}>
              {achievements.map(item => <TouchableOpacity key={item.id} style={styles.achievementCard} onPress={() => Alert.alert(item.achievement.badge_name, item.achievement.description)} accessibilityLabel={`Achievement: ${item.achievement.badge_name}`}>
                <View style={styles.achievementIcon}><MaterialIcons name="workspace-premium" size={28} color="#B86A3B" /></View>
                <Text numberOfLines={2} style={styles.achievementName}>{item.achievement.badge_name}</Text>
                <Text numberOfLines={2} style={styles.achievementDescription}>{item.achievement.description}</Text>
              </TouchableOpacity>)}
            </View>}
        </View>

        <View style={styles.questCard}>
          <MaterialIcons name="auto-stories" size={25} color="#9F5B3D" />
          <View style={styles.questCopy}><Text style={styles.questTitle}>Quest Log</Text><Text style={styles.questText}>On a quest to conquer the Math Realms. Geometry is my sword, Algebra is my shield.</Text></View>
        </View>
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} disabled={isLoggingOut}>
          <MaterialIcons name="logout" size={18} color="#EACCB5" />
          <Text style={styles.logoutText}>{isLoggingOut ? 'Logging Out...' : 'Log Out'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#2C2130' },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 110 },
  banner: { height: 185, borderRadius: 23, overflow: 'hidden', padding: 16, borderWidth: 3, borderColor: '#F2CD82', backgroundColor: '#F8B963' },
  bannerImage: { borderRadius: 20 },
  bannerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bannerLabel: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: '#6A3D45' },
  bannerLabelText: { color: '#FFF0CE', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  levelBadge: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: '#6A3D45' },
  levelBadgeText: { color: '#FFF0CE', fontSize: 11, fontWeight: '900' },
  bannerTitle: { color: '#683944', fontSize: 26, fontWeight: '900', marginTop: 32, textShadowColor: '#FFF3C4', textShadowRadius: 5 },
  bannerSubtitle: { color: '#774F4C', fontSize: 11, fontWeight: '700', marginTop: 3 },
  bannerStarLeft: { position: 'absolute', left: 20, bottom: 15, opacity: 0.65 },
  bannerStarRight: { position: 'absolute', right: 23, bottom: 17, opacity: 0.65 },
  playerCard: { marginTop: -38, marginHorizontal: 18, paddingTop: 10, paddingHorizontal: 16, paddingBottom: 18, borderRadius: 21, backgroundColor: '#FFF8E9', borderWidth: 3, borderColor: '#EBC997', alignItems: 'center', elevation: 5, shadowColor: '#1B111E', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.25, shadowRadius: 8 },
  avatarRing: { width: 140, height: 140, borderRadius: 70, backgroundColor: '#FFF3D4', borderWidth: 4, borderColor: '#E6B66E', alignItems: 'center', justifyContent: 'center' },
  playerName: { color: '#5B3440', fontSize: 23, fontWeight: '900', textAlign: 'center', marginTop: 7 },
  playerRank: { color: '#A1664A', fontSize: 11, fontWeight: '900', letterSpacing: 1.5, marginTop: 3 },
  customizeButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 16, minHeight: 42, alignSelf: 'stretch', borderRadius: 12, backgroundColor: '#FFD784', borderWidth: 2, borderColor: '#EAB968' },
  customizeText: { color: '#5B3440', fontSize: 14, fontWeight: '900' },
  achievementsPanel: { marginTop: 20, padding: 13, borderRadius: 20, backgroundColor: '#704449', borderWidth: 3, borderColor: '#BD8258' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  sectionEyebrow: { color: '#EBC194', fontSize: 9, fontWeight: '900', letterSpacing: 1.3 },
  sectionTitle: { color: '#FFF4DC', fontSize: 22, fontWeight: '900', marginTop: 1 },
  achievementCount: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 12, backgroundColor: '#59383F' },
  achievementCountText: { color: '#FFF0D3', fontSize: 13, fontWeight: '900' },
  achievementGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 9 },
  achievementCard: { width: '31.5%', minHeight: 135, paddingHorizontal: 5, paddingTop: 10, paddingBottom: 7, borderRadius: 13, backgroundColor: '#FFF8EA', borderWidth: 2, borderColor: '#F4DBB4', alignItems: 'center' },
  achievementIcon: { width: 49, height: 49, borderRadius: 25, backgroundColor: '#FFE4AF', borderWidth: 2, borderColor: '#EFC782', alignItems: 'center', justifyContent: 'center', marginBottom: 7 },
  achievementName: { color: '#633D44', fontSize: 10, lineHeight: 12, fontWeight: '900', textAlign: 'center' },
  achievementDescription: { color: '#977F77', fontSize: 9, lineHeight: 11, textAlign: 'center', marginTop: 4 },
  emptyAchievements: { minHeight: 120, borderRadius: 13, backgroundColor: '#5E3C43', alignItems: 'center', justifyContent: 'center', padding: 20 },
  emptyText: { color: '#FFF0D3', fontSize: 12, fontWeight: '700', textAlign: 'center', marginTop: 7 },
  questCard: { flexDirection: 'row', gap: 12, marginTop: 18, padding: 16, borderRadius: 16, backgroundColor: '#FFF6E7', borderWidth: 2, borderColor: '#E7C99F' },
  questCopy: { flex: 1 },
  questTitle: { color: '#623D42', fontSize: 14, fontWeight: '900' },
  questText: { color: '#8C6D63', fontSize: 12, lineHeight: 18, marginTop: 3 },
  logoutButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 18, minHeight: 43, borderRadius: 12, borderWidth: 1, borderColor: '#826066' },
  logoutText: { color: '#EACCB5', fontSize: 13, fontWeight: '800' },
});

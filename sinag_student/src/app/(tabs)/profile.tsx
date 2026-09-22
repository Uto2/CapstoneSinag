import React, { useCallback, useRef, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import api from '../../lib/api';
import AvatarWithBorder, { AvatarBorderPreview, frameKeys } from '../../components/AvatarWithBorder';
import ProfileBannerImage, { bannerKeys } from '../../components/ProfileBannerImage';

type Profile = { username: string; first_name: string; last_name: string; avatar_id: number; level: number; profile_bio: string; profile_banner: string };
type Inventory = { id: string; is_equipped: boolean; item: { asset_key: string; name: string } };
type Badge = { id: string; achievement: { badge_name: string; description: string } };

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [badgesError, setBadgesError] = useState(false);
  const [editor, setEditor] = useState<'profile' | 'banner' | 'frame' | null>(null);
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [bannerError, setBannerError] = useState('');
  const [selectedBanner, setSelectedBanner] = useState('midnight');
  const profileRevision = useRef(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    const revision = profileRevision.current;
    api.get<Profile>('/auth/profile/').then(({ data }) => { if (active && revision === profileRevision.current) { setProfile(data); setBio(data.profile_bio || ''); } }).catch(() => {});
    api.get<Inventory[] | { results: Inventory[] }>('/inventory/').then(({ data }) => { if (active) setInventory(Array.isArray(data) ? data : data.results || []); }).catch(() => {});
    api.get<Badge[] | { results: Badge[] }>('/my-achievements/').then(({ data }) => { if (active) { setBadges(Array.isArray(data) ? data : data.results || []); setBadgesError(false); } }).catch(() => { if (active) setBadgesError(true); });
    return () => { active = false; };
  }, []));

  const saveProfile = async (changes: Partial<Profile>) => {
    if (saving) return;
    profileRevision.current += 1;
    setSaving(true);
    try { const { data } = await api.patch<Profile>('/auth/profile/', changes); setProfile(data); setEditor(null); }
    catch { Alert.alert('Could not save profile', 'Please try again.'); }
    finally { setSaving(false); }
  };
  const applyBanner = async (entry: Inventory | null) => {
    if (saving) return;
    profileRevision.current += 1;
    setSaving(true);
    setBannerError('');
    try {
      const expected = entry ? entry.item.asset_key.replace('profile-banner-', '') : 'midnight';
      const { data } = await api.patch<Profile>('/auth/profile/', { profile_banner: expected });
      const savedBanner = data.profile_banner;
      if (savedBanner !== expected) throw new Error('The backend has not loaded banner support. Restart the Django server and reload the app.');
      setProfile(current => current ? { ...current, profile_banner: savedBanner } : current);
      setEditor(null);
    } catch (error: any) {
      const detail = error.response?.data?.error || error.response?.data?.detail || error.response?.data?.profile_banner?.[0];
      setBannerError(detail || error.message || 'Could not apply banner. Please try again.');
    } finally {
      setSaving(false);
    }
  };
  const equipFrame = async (entry: Inventory) => {
    if (saving) return;
    setSaving(true);
    try { await api.post(`/inventory/${entry.id}/equip/`); setInventory(current => current.map(item => ({ ...item, is_equipped: item.id === entry.id }))); setEditor(null); }
    catch { Alert.alert('Could not equip frame', 'Please try again.'); }
    finally { setSaving(false); }
  };

  const frames = inventory.filter(entry => frameKeys.includes(entry.item.asset_key));
  const equipped = frames.find(entry => entry.is_equipped)?.item.asset_key || null;
  const ownedBanners = inventory.filter(entry => bannerKeys.includes(entry.item.asset_key));
  const bannerKey = `profile-banner-${profile?.profile_banner || 'midnight'}`;
  const saveSelectedBanner = () => {
    const entry = selectedBanner === 'midnight' ? null : ownedBanners.find(item => item.item.asset_key === `profile-banner-${selectedBanner}`);
    if (selectedBanner !== 'midnight' && !entry) {
      setBannerError('Buy this banner in the Shop first.');
      return;
    }
    applyBanner(entry || null);
  };
  const name = [profile?.first_name || user?.first_name, profile?.last_name || user?.last_name].filter(Boolean).join(' ') || 'Student';

  return <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.profileCard}>
      <View style={styles.banner}><ProfileBannerImage assetKey={bannerKey} style={styles.bannerImage} /><TouchableOpacity style={styles.bannerEdit} onPress={() => { setSelectedBanner(profile?.profile_banner || 'midnight'); setBannerError(''); setEditor('banner'); }} accessibilityLabel="Change banner"><MaterialIcons name="edit" size={19} color="#FFFFFF" /></TouchableOpacity></View>
      <View style={styles.identity}>
        <TouchableOpacity style={styles.avatar} onPress={() => router.push('/avatar-creator')} accessibilityLabel="Change avatar"><AvatarWithBorder avatarId={profile?.avatar_id || 0} borderAssetKey={equipped} name={name} size={116} /><View style={styles.avatarEdit}><MaterialIcons name="edit" size={15} color="#FFFFFF" /></View></TouchableOpacity>
        <TouchableOpacity style={styles.frameLink} onPress={() => setEditor('frame')}><MaterialIcons name="filter-frames" size={17} color="#D9DDF1" /><Text style={styles.muted}>Change frame</Text></TouchableOpacity>
        <Text style={styles.name}>{name}</Text><Text style={styles.muted}>@{profile?.username || user?.username || 'student'}  ·  Level {profile?.level || 1}</Text>
        <TouchableOpacity style={styles.editButton} onPress={() => { setBio(profile?.profile_bio || ''); setEditor('profile'); }}><MaterialIcons name="edit" size={16} color="#E5E8F3" /><Text style={styles.buttonText}>Edit profile</Text></TouchableOpacity>
      </View>
      </View>
      <View style={styles.section}><Text style={styles.label}>ABOUT ME</Text><Text style={profile?.profile_bio ? styles.body : styles.muted}>{profile?.profile_bio || 'Add a little about yourself...'}</Text></View>
      <View style={styles.section}><View style={styles.heading}><View><Text style={styles.label}>YOUR COLLECTION</Text><Text style={styles.title}>Badges</Text></View><Text style={styles.count}>{badges.length}</Text></View>
        {badgesError ? <Text style={styles.muted}>Could not load badges.</Text> : badges.length === 0 ? <View style={styles.empty}><MaterialIcons name="workspace-premium" size={34} color="#DFBB79" /><Text style={styles.muted}>Earn a badge to start your collection!</Text></View> : <View style={styles.grid}>{badges.map(item => <TouchableOpacity key={item.id} style={styles.badge} onPress={() => Alert.alert(item.achievement.badge_name, item.achievement.description)}><View style={styles.badgeIcon}><MaterialIcons name="workspace-premium" size={29} color="#F2C66D" /></View><Text style={styles.badgeName} numberOfLines={2}>{item.achievement.badge_name}</Text></TouchableOpacity>)}</View>}
      </View>
      <TouchableOpacity style={styles.logout} onPress={async () => { await logout(); router.replace('/sign-in'); }}><MaterialIcons name="logout" size={18} color="#AEB4C7" /><Text style={styles.muted}>Log out</Text></TouchableOpacity>
    </ScrollView>
    <Modal visible={editor !== null} transparent animationType="slide" onRequestClose={() => setEditor(null)}><View style={styles.shade}><View style={styles.sheet}><View style={styles.heading}><Text style={styles.title}>{editor === 'banner' ? 'Choose banner' : editor === 'frame' ? 'Choose frame' : 'Edit profile'}</Text><TouchableOpacity onPress={() => setEditor(null)}><MaterialIcons name="close" size={24} color="#EEF0F7" /></TouchableOpacity></View>
      {editor === 'profile' && <><Text style={styles.label}>BIO</Text><TextInput style={styles.input} value={bio} onChangeText={setBio} maxLength={160} multiline placeholder="Tell your story" placeholderTextColor="#858A9B" /><Text style={styles.limit}>{bio.length}/160</Text><TouchableOpacity style={styles.save} onPress={() => saveProfile({ profile_bio: bio.trim() })} disabled={saving}><Text style={styles.buttonText}>{saving ? 'Saving...' : 'Save profile'}</Text></TouchableOpacity></>}
      {editor === 'banner' && <><ScrollView style={styles.frameList}><TouchableOpacity style={[styles.bannerOption, { backgroundColor: '#6E4A35' }, selectedBanner === 'midnight' && styles.selected]} onPress={() => { setSelectedBanner('midnight'); setBannerError(''); }} disabled={saving}><View pointerEvents="none" style={styles.optionOverlay}><Text style={styles.buttonText}>Solid color</Text><Text style={styles.optionStatus}>{profile?.profile_banner === 'midnight' ? 'In use' : 'Default banner'}</Text></View>{selectedBanner === 'midnight' && <MaterialIcons name="check-circle" size={25} color="#FFF5D6" style={styles.optionCheck} pointerEvents="none" />}</TouchableOpacity>{bannerKeys.map(key => { const owned = ownedBanners.find(entry => entry.item.asset_key === key); const value = key.replace('profile-banner-', ''); const selected = selectedBanner === value; return <TouchableOpacity key={key} style={[styles.bannerOption, selected && styles.selected]} onPress={() => { if (owned) { setSelectedBanner(value); setBannerError(''); } else Alert.alert('Banner locked', 'Buy this banner in the Shop first.'); }} disabled={saving}><ProfileBannerImage assetKey={key} style={styles.optionImage} /><View pointerEvents="none" style={styles.optionOverlay}><Text style={styles.buttonText}>{owned?.item.name || value.replace(/^./, first => first.toUpperCase()) + ' Banner'}</Text><Text style={styles.optionStatus}>{profile?.profile_banner === value ? 'In use' : owned ? 'Owned' : 'Buy in Shop'}</Text></View>{selected && <MaterialIcons name="check-circle" size={25} color="#FFF5D6" style={styles.optionCheck} pointerEvents="none" />}</TouchableOpacity>; })}</ScrollView>{bannerError ? <Text style={styles.bannerError}>{bannerError}</Text> : null}<TouchableOpacity style={styles.save} onPress={saveSelectedBanner} disabled={saving}><Text style={styles.buttonText}>{saving ? 'Saving banner...' : 'Save banner'}</Text></TouchableOpacity></>}
      {editor === 'frame' && <ScrollView style={styles.frameList}>{frames.length === 0 ? <Text style={styles.muted}>No frames yet. Find one in the Shop.</Text> : frames.map(entry => <TouchableOpacity key={entry.id} style={[styles.frameOption, entry.is_equipped && styles.selected]} onPress={() => equipFrame(entry)} disabled={saving}><AvatarBorderPreview borderAssetKey={entry.item.asset_key} size={52} /><Text style={[styles.buttonText, { flex: 1 }]}>{entry.item.name}</Text>{entry.is_equipped && <MaterialIcons name="check-circle" size={22} color="#EFC77D" />}</TouchableOpacity>)}</ScrollView>}
    </View></View></Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#24252B' }, content: { paddingBottom: 110 }, profileCard: { marginTop: 14, marginHorizontal: 16, borderRadius: 22, backgroundColor: '#24252B', overflow: 'hidden' }, banner: { height: 170, overflow: 'hidden', backgroundColor: '#6E4A35' }, bannerImage: { width: '100%', height: '100%' }, bannerEdit: { position: 'absolute', right: 17, top: 14, width: 38, height: 38, borderRadius: 11, backgroundColor: '#251C1BCC', alignItems: 'center', justifyContent: 'center' },
  identity: { paddingHorizontal: 20, paddingBottom: 22 }, avatar: { marginTop: -65, width: 128, height: 128, borderRadius: 64, borderWidth: 5, borderColor: '#24252B', backgroundColor: '#343741', alignItems: 'center', justifyContent: 'center' }, avatarEdit: { position: 'absolute', right: 2, bottom: 2, width: 28, height: 28, borderRadius: 14, backgroundColor: '#586AC0', alignItems: 'center', justifyContent: 'center' }, frameLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 9 }, name: { color: '#F5F5F8', fontSize: 25, fontWeight: '800', marginTop: 20 }, muted: { color: '#B9BBC5', fontSize: 13, marginTop: 5 }, editButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 22, height: 40, borderRadius: 9, backgroundColor: '#363840' }, buttonText: { color: '#F0F0F4', fontSize: 13, fontWeight: '700' },
  section: { marginHorizontal: 24, paddingVertical: 19, borderTopWidth: 1, borderTopColor: '#383A42' }, label: { color: '#A8ACB9', fontSize: 11, fontWeight: '700', letterSpacing: 1 }, body: { color: '#E7E8EE', fontSize: 14, lineHeight: 21, marginTop: 10 }, heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }, title: { color: '#F3F3F6', fontSize: 21, fontWeight: '800', marginTop: 4 }, count: { color: '#E6C37E', fontWeight: '800', backgroundColor: '#3A3840', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 }, empty: { minHeight: 125, borderRadius: 14, backgroundColor: '#303138', alignItems: 'center', justifyContent: 'center', padding: 18 }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, badge: { width: '31%', minHeight: 108, borderRadius: 12, backgroundColor: '#303138', alignItems: 'center', padding: 9 }, badgeIcon: { width: 57, height: 57, borderRadius: 29, backgroundColor: '#4C423C', alignItems: 'center', justifyContent: 'center' }, badgeName: { color: '#E9E9EE', fontSize: 11, textAlign: 'center', marginTop: 6, fontWeight: '700' }, logout: { flexDirection: 'row', gap: 8, alignItems: 'center', alignSelf: 'center', marginTop: 20, padding: 12 },
  shade: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' }, sheet: { backgroundColor: '#2B2D35', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 22, paddingBottom: 36, maxHeight: '75%' }, input: { minHeight: 90, borderRadius: 10, padding: 12, color: '#FFFFFF', backgroundColor: '#393B44', textAlignVertical: 'top', marginTop: 8 }, limit: { color: '#A8AAB6', textAlign: 'right', marginTop: 5, fontSize: 11 }, save: { backgroundColor: '#6E79C8', borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 18 }, bannerOption: { height: 86, borderRadius: 12, marginBottom: 10, overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 14 }, optionImage: { position: 'absolute', width: '100%', height: '100%' }, optionOverlay: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 7, backgroundColor: '#1B202BCC' }, optionStatus: { color: '#F2D69B', fontSize: 11 }, optionCheck: { position: 'absolute', right: 14, top: 30 }, bannerError: { color: '#FFAD9C', fontSize: 13, marginTop: 10 }, selected: { borderWidth: 2, borderColor: '#F0CB84' }, frameList: { flexShrink: 1, maxHeight: 350 }, frameOption: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 10, padding: 8, marginBottom: 8, backgroundColor: '#383A43' },
});

import { ProfileAlert as Alert } from '../../../../sinag_shared/mobileUI';
// ─── Imports ────────────────────────────────────────────────────────────────
import React, { useCallback, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';           // Auth context for user data & logout
import api, { readGet } from '../../lib/api';
import { useReadRefresh } from '../../../../sinag_shared/useReadRefresh';
import AvatarWithBorder, { AvatarBorderPreview, frameKeys } from '../../components/AvatarWithBorder'; // Avatar with decorative frame
import ProfileBannerImage, { bannerKeys } from '../../components/ProfileBannerImage';                 // Banner image component

// ─── Type Definitions ───────────────────────────────────────────────────────
// Shape of user profile data returned from the API
type Profile = { username: string; first_name: string; last_name: string; avatar_id: number; level: number; current_xp?: number; currency_coins?: number; login_streak?: number; profile_bio: string; profile_banner: string };
// Shape of an inventory item (frames and banners the student owns)
type Inventory = { id: string; is_equipped: boolean; item: { asset_key: string; name: string } };
// Shape of a badge/achievement the student has earned
type Badge = { id: string; achievement: { badge_name: string; description: string } };

// ─── Profile Screen Component ───────────────────────────────────────────────
export default function ProfileScreen() {
  // ── Auth & Navigation ──
  const { user, logout } = useAuth();   // Current user session and logout function
  const router = useRouter();           // Router for navigating to other screens

  // ── State Variables ──
  const [profile, setProfile] = useState<Profile | null>(null);                 // User profile data from API
  const [inventory, setInventory] = useState<Inventory[]>([]);                  // All owned inventory items (frames, banners)
  const [badges, setBadges] = useState<Badge[]>([]);                            // Earned badges/achievements
  const [badgesError, setBadgesError] = useState(false);                        // Whether badges failed to load
  const [editor, setEditor] = useState<'profile' | 'banner' | 'frame' | null>(null); // Which editor modal is open (null = closed)
  const [bio, setBio] = useState('');                                           // Bio text being edited in the modal
  const [saving, setSaving] = useState(false);                                  // Loading state for save operations
  const [bannerError, setBannerError] = useState('');                           // Error message when applying a banner
  const [selectedBanner, setSelectedBanner] = useState('midnight');             // Currently selected banner in the picker
  const profileRevision = useRef(0);                                            // Tracks profile saves to prevent stale fetches from overwriting newer data

  // ── Data Fetching (runs every time the tab gains focus) ──
  useReadRefresh(useCallback(() => {
    let active = true;                        // Cleanup flag to prevent setting state on unmounted component
    const revision = profileRevision.current; // Capture current revision to compare later

    // Fetch profile data; only update state if no new save happened since this fetch started
    readGet<Profile>('/auth/profile/').then(({ data }) => { if (active && revision === profileRevision.current) { setProfile(data); setBio(data.profile_bio || ''); } }).catch(() => { });

    // Fetch inventory (handles both array and paginated { results: [] } responses)
    readGet<Inventory[] | { results: Inventory[] }>('/inventory/').then(({ data }) => { if (active) setInventory(Array.isArray(data) ? data : data.results || []); }).catch(() => { });

    // Fetch achievements/badges
    readGet<Badge[] | { results: Badge[] }>('/my-achievements/').then(({ data }) => { if (active) { setBadges(Array.isArray(data) ? data : data.results || []); setBadgesError(false); } }).catch(() => { if (active) setBadgesError(true); });

    // Cleanup: mark as inactive so pending API calls don't update state
    return () => { active = false; };
  }, []));

  // ── Save Profile (bio changes) ──
  // Patches the profile on the backend and updates local state
  const saveProfile = async (changes: Partial<Profile>) => {
    if (saving) return;                     // Prevent double-submits
    profileRevision.current += 1;           // Bump revision so stale fetches are ignored
    setSaving(true);
    try { const { data } = await api.patch<Profile>('/auth/profile/', changes); setProfile(data); setEditor(null); }
    catch { Alert.alert('Could not save profile', 'Please try again.'); }
    finally { setSaving(false); }
  };

  // ── Apply Banner ──
  // Sends the selected banner key to the backend and verifies it was saved correctly
  const applyBanner = async (entry: Inventory | null) => {
    if (saving) return;
    profileRevision.current += 1;
    setSaving(true);
    setBannerError('');
    try {
      // Strip the "profile-banner-" prefix to get the short key the backend expects
      const expected = entry ? entry.item.asset_key.replace('profile-banner-', '') : 'midnight';
      const { data } = await api.patch<Profile>('/auth/profile/', { profile_banner: expected });
      const savedBanner = data.profile_banner;

      // Verify the backend actually saved the banner (catches missing migration/field issues)
      if (savedBanner !== expected) throw new Error('The backend has not loaded banner support. Restart the Django server and reload the app.');
      setProfile(current => current ? { ...current, profile_banner: savedBanner } : current);
      setEditor(null);
    } catch (error: any) {
      // Try to extract a meaningful error message from the API response
      const detail = error.response?.data?.error || error.response?.data?.detail || error.response?.data?.profile_banner?.[0];
      setBannerError(detail || error.message || 'Could not apply banner. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const equipFrame = async (entry: Inventory) => {
    if (saving) return;
    setSaving(true);
    try {
      await api.post(`/inventory/${entry.id}/equip/`);
      // Mark only this frame as equipped, unequip all others
      setInventory(current => current.map(item => ({ ...item, is_equipped: item.id === entry.id })));
      setEditor(null);
    } catch (error: any) {
      console.error("equipFrame Error:", error.response?.data || error.message);
      const detail = error.response?.data?.detail || error.response?.data?.error || error.message;
      Alert.alert('Could not equip frame', detail || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // ── Derived Values ──
  const frames = inventory.filter(entry => frameKeys.includes(entry.item.asset_key));           // Filter inventory to only avatar frames
  const equipped = frames.find(entry => entry.is_equipped)?.item.asset_key || null;              // Currently equipped frame asset key (or null)
  const ownedBanners = inventory.filter(entry => bannerKeys.includes(entry.item.asset_key));     // Filter inventory to only banners
  const bannerKey = `profile-banner-${profile?.profile_banner || 'midnight'}`;                   // Full asset key for the current banner image

  // Handler for the "Save banner" button in the banner picker modal
  const saveSelectedBanner = () => {
    const entry = selectedBanner === 'midnight' ? null : ownedBanners.find(item => item.item.asset_key === `profile-banner-${selectedBanner}`);
    if (selectedBanner !== 'midnight' && !entry) {
      setBannerError('Buy this banner in the Shop first.');
      return;
    }
    applyBanner(entry || null);
  };

  // Build display name from profile or auth context, fallback to "Student"
  const name = [profile?.first_name || user?.first_name, profile?.last_name || user?.last_name].filter(Boolean).join(' ') || 'Student';

  // ════════════════════════════════════════════════════════════════════════════
  // ─── UI RENDER ─────────────────────────────────────────────────────────────
  // ════════════════════════════════════════════════════════════════════════════
  return <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

      {/* ── Profile Card (banner + identity) ── */}
      <View style={styles.profileCard}>

        {/* Banner image with edit button overlay */}
        <View style={styles.banner}>
          <ProfileBannerImage assetKey={bannerKey} style={styles.bannerImage} />
          <TouchableOpacity style={styles.bannerEdit} onPress={() => { setSelectedBanner(profile?.profile_banner || 'midnight'); setBannerError(''); setEditor('banner'); }} accessibilityLabel="Change banner">
            <MaterialIcons name="edit" size={19} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Identity section: avatar, name, username, level, edit button */}
        <View style={styles.identity}>
          {/* Avatar with decorative frame – tapping opens the avatar creator screen */}
          <TouchableOpacity style={styles.avatar} activeOpacity={1} onPress={() => router.push('/avatar-creator')} accessibilityLabel="Change avatar">
            <AvatarWithBorder avatarId={profile?.avatar_id || 0} borderAssetKey={equipped} name={name} size={100} />
            {/* Small edit icon on the avatar */}
            <View style={styles.avatarEdit}><MaterialIcons name="edit" size={15} color="#FFFFFF" /></View>
          </TouchableOpacity>

          {/* Display name and username/level */}
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.muted}>@{profile?.username || user?.username || 'student'}  ·  Level {profile?.level || 1}</Text>

          {/* Player XP, Coins & Streak Summary Strip */}
          <View style={styles.statsStrip}>
            <View style={styles.statChip}>
              <MaterialIcons name="bolt" size={16} color="#D97706" />
              <Text style={styles.statChipText}>{(profile?.current_xp ?? 0).toLocaleString()} XP</Text>
            </View>
            <View style={styles.statChip}>
              <MaterialIcons name="local-fire-department" size={16} color="#EA580C" />
              <Text style={styles.statChipText}>{profile?.login_streak ?? 0}d Streak</Text>
            </View>
            <View style={styles.statChip}>
              <MaterialIcons name="workspace-premium" size={16} color="#7A304A" />
              <Text style={styles.statChipText}>{badges.length} Badges</Text>
            </View>
          </View>

          {/* Action buttons row: avatar, frame, and profile editors */}
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.actionButton} onPress={() => router.push('/avatar-creator')}>
              <MaterialIcons name="face" size={18} color="#7A304A" />
              <Text style={styles.actionText}>Edit Avatar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={() => setEditor('frame')}>
              <MaterialIcons name="filter-frames" size={18} color="#B45309" />
              <Text style={styles.actionText}>Change Frame</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={() => { setBio(profile?.profile_bio || ''); setEditor('profile'); }}>
              <MaterialIcons name="edit" size={18} color="#7A304A" />
              <Text style={styles.actionText}>Edit Profile</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* ── About Me Section ── */}
      <View style={styles.section}>
        <Text style={styles.label}>ABOUT ME</Text>
        <Text style={profile?.profile_bio ? styles.body : styles.muted}>{profile?.profile_bio || 'Add a little about yourself...'}</Text>
      </View>

      {/* ── Badges Collection Section ── */}
      <View style={styles.section}>
        {/* Section header with badge count */}
        <View style={styles.heading}>
          <View><Text style={styles.label}>YOUR COLLECTION</Text><Text style={styles.title}>Badges</Text></View>
          <Text style={styles.count}>{badges.length}</Text>
        </View>
        {/* Conditionally render: error state, empty state, or badges grid */}
        {badgesError
          ? <Text style={styles.muted}>Could not load badges.</Text>
          : badges.length === 0
            ? <View style={styles.empty}><MaterialIcons name="workspace-premium" size={34} color="#DFBB79" /><Text style={styles.muted}>Earn a badge to start your collection!</Text></View>
            : <View style={styles.grid}>
              {badges.map(item =>
                <TouchableOpacity key={item.id} style={styles.badge} onPress={() => Alert.alert(item.achievement.badge_name, item.achievement.description)}>
                  <View style={styles.badgeIcon}><MaterialIcons name="workspace-premium" size={29} color="#F2C66D" /></View>
                  <Text style={styles.badgeName} numberOfLines={2}>{item.achievement.badge_name}</Text>
                </TouchableOpacity>
              )}
            </View>
        }
      </View>

      {/* ── Logout Button ── */}
      <TouchableOpacity style={styles.logout} onPress={async () => { await logout(); router.replace('/sign-in'); }}>
        <MaterialIcons name="logout" size={18} color="#7A304A" />
        <Text style={[styles.muted, { color: '#7A304A', fontWeight: '800', marginTop: 0 }]}>Log out</Text>
      </TouchableOpacity>

    </ScrollView>

    {/* ════════════════════════════════════════════════════════════════════════ */}
    {/* ─── EDITOR MODAL (profile bio / banner picker / frame picker) ──────── */}
    {/* ════════════════════════════════════════════════════════════════════════ */}
    <Modal visible={editor !== null} transparent animationType="slide" onRequestClose={() => setEditor(null)}>
      <KeyboardAvoidingView style={styles.shade} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ width: '100%', maxHeight: '100%' }}>
        <ScrollView style={[styles.sheet, { flexGrow: 0 }]} keyboardShouldPersistTaps="handled" nestedScrollEnabled contentContainerStyle={{ paddingBottom: 8 }}>
          {/* Modal header with dynamic title and close button */}
          <View style={styles.heading}>
            <Text style={styles.title}>{editor === 'banner' ? 'Choose banner' : editor === 'frame' ? 'Choose frame' : 'Edit profile'}</Text>
            <TouchableOpacity accessibilityLabel="Close editor" accessibilityRole="button" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }} onPress={() => setEditor(null)}><MaterialIcons name="close" size={24} color="#3D2230" /></TouchableOpacity>
          </View>

          {/* ── Profile Bio Editor ── */}
          {editor === 'profile' && <>
            <Text style={styles.label}>BIO</Text>
            <TextInput style={styles.input} value={bio} onChangeText={setBio} maxLength={160} multiline placeholder="Tell your story" placeholderTextColor="#858A9B" />
            <Text style={styles.limit}>{bio.length}/160</Text>
            <TouchableOpacity style={styles.save} onPress={() => saveProfile({ profile_bio: bio.trim() })} disabled={saving}>
              <Text style={styles.buttonText}>{saving ? 'Saving...' : 'Save profile'}</Text>
            </TouchableOpacity>
          </>}

          {/* ── Banner Picker ── */}
          {editor === 'banner' && <>
            <ScrollView nestedScrollEnabled style={styles.frameList}>
              {/* Default "Solid color" banner option */}
              <TouchableOpacity style={[styles.bannerOption, { backgroundColor: '#6E4A35' }, selectedBanner === 'midnight' && styles.selected]} onPress={() => { setSelectedBanner('midnight'); setBannerError(''); }} disabled={saving}>
                <View pointerEvents="none" style={styles.optionOverlay}>
                  <Text style={styles.buttonText}>Solid color</Text>
                  <Text style={styles.optionStatus}>{profile?.profile_banner === 'midnight' ? 'In use' : 'Default banner'}</Text>
                </View>
                {selectedBanner === 'midnight' && <MaterialIcons name="check-circle" size={25} color="#FFF5D6" style={styles.optionCheck} pointerEvents="none" />}
              </TouchableOpacity>

              {/* List all available banner options from assets */}
              {bannerKeys.map(key => {
                const owned = ownedBanners.find(entry => entry.item.asset_key === key);      // Check if the student owns this banner
                const value = key.replace('profile-banner-', '');                             // Short key for comparison
                const selected = selectedBanner === value;                                    // Is this the currently selected one?
                return <TouchableOpacity key={key} style={[styles.bannerOption, selected && styles.selected]} onPress={() => { if (owned) { setSelectedBanner(value); setBannerError(''); } else Alert.alert('Banner locked', 'Buy this banner in the Shop first.'); }} disabled={saving}>
                  <ProfileBannerImage assetKey={key} style={styles.optionImage} />
                  <View pointerEvents="none" style={styles.optionOverlay}>
                    <Text style={styles.buttonText}>{owned?.item.name || value.replace(/^./, first => first.toUpperCase()) + ' Banner'}</Text>
                    <Text style={styles.optionStatus}>{profile?.profile_banner === value ? 'In use' : owned ? 'Owned' : 'Buy in Shop'}</Text>
                  </View>
                  {selected && <MaterialIcons name="check-circle" size={25} color="#FFF5D6" style={styles.optionCheck} pointerEvents="none" />}
                </TouchableOpacity>;
              })}
            </ScrollView>
            {/* Show banner error if any */}
            {bannerError ? <Text style={styles.bannerError}>{bannerError}</Text> : null}
            {/* Save banner button */}
            <TouchableOpacity style={styles.save} onPress={saveSelectedBanner} disabled={saving}>
              <Text style={styles.buttonText}>{saving ? 'Saving banner...' : 'Save banner'}</Text>
            </TouchableOpacity>
          </>}

          {/* ── Frame Picker ── */}
          {editor === 'frame' && <ScrollView nestedScrollEnabled style={styles.frameList}>
            {frames.length === 0
              ? <Text style={styles.muted}>No frames yet. Find one in the Shop.</Text>
              : frames.map(entry =>
                <TouchableOpacity key={entry.id} style={[styles.frameOption, entry.is_equipped && styles.selected]} onPress={() => equipFrame(entry)} disabled={saving}>
                  <AvatarBorderPreview borderAssetKey={entry.item.asset_key} size={52} />
                  <Text style={[styles.buttonText, { flex: 1 }]}>{entry.item.name}</Text>
                  {entry.is_equipped && <MaterialIcons name="check-circle" size={22} color="#EFC77D" />}
                </TouchableOpacity>
              )
            }
          </ScrollView>}

        </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  </SafeAreaView>;
}

// ─── Styles ─────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  // Screen & layout
  screen: { flex: 1, backgroundColor: '#FFF4DD' },                // Warm SINAG sunlit background
  content: { paddingBottom: 28 },                                 // Bottom padding so content doesn't hide behind tab bar

  // Profile card (wraps banner + identity)
  profileCard: { marginTop: 12, marginHorizontal: 16, borderRadius: 22, backgroundColor: '#FFFDF8', borderWidth: 1.5, borderColor: '#E9BC58', overflow: 'hidden', shadowColor: '#8C4A27', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 3 },

  // Banner area at top of profile card
  banner: { height: 170, overflow: 'hidden', backgroundColor: '#6E4A35' },  // Banner container with fallback brown background
  bannerImage: { width: '100%', height: '100%' },                           // Banner image fills the container
  bannerEdit: { minWidth: 48, minHeight: 48, position: 'absolute', right: 17, top: 14, width: 38, height: 38, borderRadius: 11, backgroundColor: '#251C1BCC', alignItems: 'center', justifyContent: 'center' }, // Edit icon overlay on banner

  // Identity section (below banner)
  identity: { paddingHorizontal: 20, paddingBottom: 22, alignItems: 'flex-start' },
  avatar: { marginTop: -65, width: 130, height: 130, alignItems: 'center', justifyContent: 'center' },  // Negative margin pulls avatar up to overlap banner
  avatarEdit: { minWidth: 40, minHeight: 40, position: 'absolute', right: 8, bottom: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: '#7A304A', alignItems: 'center', justifyContent: 'center', zIndex: 2 }, // SINAG maroon edit circle on avatar
  name: { color: '#3D2230', fontSize: 24, fontWeight: '900', marginTop: 10 },           // Student display name
  muted: { color: '#6E5A4F', fontSize: 13, marginTop: 5, fontWeight: '600' },           // Muted/secondary text (username, level, placeholders)
  statsStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  statChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#FFF6E5', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: '#E9BC58' },
  statChipText: { color: '#3D2230', fontSize: 12, fontWeight: '800' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 16, alignSelf: 'stretch' },      // Row of action buttons
  actionButton: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 12, backgroundColor: '#FFE9CF', borderWidth: 1, borderColor: '#E9BC58' }, // Individual action button
  actionText: { flexShrink: 1, textAlign: 'center', color: '#3D2230', fontSize: 12, fontWeight: '800' },                     // Action button label
  buttonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },                     // Shared button text style

  // Content sections (About Me, Badges)
  section: { marginHorizontal: 16, marginTop: 14, padding: 18, borderRadius: 20, backgroundColor: '#FFFDF8', borderWidth: 1.5, borderColor: '#E9BC58' },  // Card section
  label: { color: '#8C4A27', fontSize: 11, fontWeight: '800', letterSpacing: 1 },                        // Section label (e.g., "ABOUT ME")
  body: { color: '#3D2230', fontSize: 14, lineHeight: 21, marginTop: 10 },                               // Body text for bio content
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }, // Section heading row (title + count)
  title: { color: '#3D2230', fontSize: 20, fontWeight: '900', marginTop: 4 },                            // Section title (e.g., "Badges")
  count: { color: '#78350F', fontWeight: '900', backgroundColor: '#FEF3C7', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, borderWidth: 1, borderColor: '#F59E0B' }, // Badge count pill

  // Badges grid
  empty: { minHeight: 120, borderRadius: 14, backgroundColor: '#FFF6E5', borderWidth: 1, borderColor: '#EAD7B7', alignItems: 'center', justifyContent: 'center', padding: 18 },  // Empty state container
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },                                              // Grid layout for badge cards
  badge: { width: '31%', minHeight: 108, borderRadius: 14, backgroundColor: '#FFF6E5', borderWidth: 1, borderColor: '#E9BC58', alignItems: 'center', padding: 9 },               // Individual badge card
  badgeIcon: { width: 54, height: 54, borderRadius: 27, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' },    // Badge icon circle
  badgeName: { color: '#3D2230', fontSize: 11, textAlign: 'center', marginTop: 6, fontWeight: '800' },    // Badge name text

  // Logout button
  logout: { flexDirection: 'row', gap: 8, alignItems: 'center', alignSelf: 'center', marginTop: 18, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 999, backgroundColor: '#FFE9CF', borderWidth: 1, borderColor: '#E9BC58' },

  // Modal (shared by profile editor, banner picker, frame picker)
  shade: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(28, 25, 23, 0.5)' },                                // Dark overlay behind the modal
  sheet: { backgroundColor: '#FFFDF8', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingBottom: 36, maxHeight: '75%', borderTopWidth: 2, borderColor: '#E9BC58' }, // Bottom sheet container
  input: { minHeight: 90, borderRadius: 12, padding: 12, color: '#3D2230', backgroundColor: '#FFF6E5', borderWidth: 1, borderColor: '#E9BC58', textAlignVertical: 'top', marginTop: 8 }, // Bio text input
  limit: { color: '#6E5A4F', textAlign: 'right', marginTop: 5, fontSize: 11 },                             // Character count (e.g., "42/160")
  save: { backgroundColor: '#7A304A', borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 18 }, // Save button (SINAG Maroon)

  // Banner picker options
  bannerOption: { height: 86, borderRadius: 12, marginBottom: 10, overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 14 },  // Each banner option row
  optionImage: { position: 'absolute', width: '100%', height: '100%' },                                     // Banner preview image (fills the option)
  optionOverlay: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 7, backgroundColor: '#1B202BCC' },   // Semi-transparent label overlay
  optionStatus: { color: '#F2D69B', fontSize: 11 },                                                         // Status text (e.g., "In use", "Owned")
  optionCheck: { position: 'absolute', right: 14, top: 30 },                                                // Checkmark icon position
  bannerError: { color: '#B91C1C', fontSize: 13, marginTop: 10, fontWeight: '700' },                        // Error text for banner issues
  selected: { borderWidth: 2.5, borderColor: '#F59E0B' },                                                   // Gold border for selected option

  // Frame picker options
  frameList: { flexShrink: 1, maxHeight: 350 },                                                              // Scrollable list container
  frameOption: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, padding: 10, marginBottom: 8, backgroundColor: '#3D2230' }, // Each frame option row
});

import React, { useCallback, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import api, { readGet } from '../../lib/api';
import { useReadRefresh } from '../../../../sinag_shared/useReadRefresh';
import AvatarWithBorder, { AvatarBorderPreview, frameKeys } from '../../components/AvatarWithBorder';
import ProfileBannerImage, { bannerKeys } from '../../components/ProfileBannerImage';
import {
  AppHeader,
  Card,
  ChunkyButton,
  Screen,
  StatTile,
  colors,
  radius,
  shadows,
  space,
  typography,
} from '../../../../sinag_shared/ui';

type Profile = {
  username: string;
  first_name: string;
  last_name: string;
  avatar_id: number;
  level: number;
  current_xp?: number;
  currency_coins?: number;
  login_streak?: number;
  profile_bio: string;
  profile_banner: string;
};

type Inventory = {
  id: string;
  is_equipped: boolean;
  item: { asset_key: string; name: string };
};

type Badge = {
  id: string;
  achievement: { badge_name: string; description: string };
};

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

  useReadRefresh(
    useCallback(() => {
      let active = true;
      const revision = profileRevision.current;

      readGet<Profile>('/auth/profile/')
        .then(({ data }) => {
          if (active && revision === profileRevision.current) {
            setProfile(data);
            setBio(data.profile_bio || '');
          }
        })
        .catch(() => {});

      readGet<Inventory[] | { results: Inventory[] }>('/inventory/')
        .then(({ data }) => {
          if (active) setInventory(Array.isArray(data) ? data : data.results || []);
        })
        .catch(() => {});

      readGet<Badge[] | { results: Badge[] }>('/my-achievements/')
        .then(({ data }) => {
          if (active) {
            setBadges(Array.isArray(data) ? data : data.results || []);
            setBadgesError(false);
          }
        })
        .catch(() => {
          if (active) setBadgesError(true);
        });

      return () => {
        active = false;
      };
    }, []),
  );

  const saveProfile = async (changes: Partial<Profile>) => {
    if (saving) return;
    profileRevision.current += 1;
    setSaving(true);
    try {
      const { data } = await api.patch<Profile>('/auth/profile/', changes);
      setProfile(data);
      setEditor(null);
    } catch {
      Alert.alert('Could not save profile', 'Please try again.');
    } finally {
      setSaving(false);
    }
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
      if (savedBanner !== expected) {
        throw new Error('Banner update was not saved. Please try again.');
      }
      setProfile((current) => (current ? { ...current, profile_banner: savedBanner } : current));
      setEditor(null);
    } catch (error: any) {
      const detail =
        error.response?.data?.error ||
        error.response?.data?.detail ||
        error.response?.data?.profile_banner?.[0];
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
      setInventory((current) =>
        current.map((item) => ({ ...item, is_equipped: item.id === entry.id })),
      );
      setEditor(null);
    } catch (error: any) {
      const detail = error.response?.data?.detail || error.response?.data?.error || error.message;
      Alert.alert('Could not equip frame', detail || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const frames = inventory.filter((entry) => frameKeys.includes(entry.item.asset_key));
  const equipped = frames.find((entry) => entry.is_equipped)?.item.asset_key || null;
  const ownedBanners = inventory.filter((entry) => bannerKeys.includes(entry.item.asset_key));
  const bannerKey = `profile-banner-${profile?.profile_banner || 'midnight'}`;

  const saveSelectedBanner = () => {
    const entry =
      selectedBanner === 'midnight'
        ? null
        : ownedBanners.find((item) => item.item.asset_key === `profile-banner-${selectedBanner}`);
    if (selectedBanner !== 'midnight' && !entry) {
      setBannerError('Buy this banner in the Shop first.');
      return;
    }
    applyBanner(entry || null);
  };

  const name =
    [profile?.first_name || user?.first_name, profile?.last_name || user?.last_name]
      .filter(Boolean)
      .join(' ') || 'Student';

  const handleLogoutConfirm = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out of SINAG?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/sign-in');
        },
      },
    ]);
  };

  return (
    <Screen hasBottomTabs>
      <AppHeader title="My Profile" subtitle="Your learner identity & achievements" />

      {/* Main Profile Card */}
      <Card variant="elevated" style={styles.profileCard}>
        {/* Banner with Edit Overlay */}
        <View style={styles.bannerContainer}>
          <ProfileBannerImage assetKey={bannerKey} style={styles.bannerImage} />
          <TouchableOpacity
            style={styles.bannerEditBtn}
            onPress={() => {
              setSelectedBanner(profile?.profile_banner || 'midnight');
              setBannerError('');
              setEditor('banner');
            }}
            accessibilityLabel="Change profile banner"
          >
            <Feather name="image" size={16} color={colors.surfaceWhite} />
          </TouchableOpacity>
        </View>

        {/* Identity & Avatar Section */}
        <View style={styles.identityContent}>
          <TouchableOpacity
            style={styles.avatarTouchTarget}
            activeOpacity={0.9}
            onPress={() => router.push('/avatar-creator')}
            accessibilityLabel="Change avatar"
          >
            <AvatarWithBorder
              avatarId={profile?.avatar_id || 0}
              borderAssetKey={equipped}
              name={name}
              size={96}
            />
            <View style={styles.avatarEditPill}>
              <Feather name="edit-2" size={13} color={colors.surfaceWhite} />
            </View>
          </TouchableOpacity>

          <Text numberOfLines={1} style={styles.profileName}>
            {name}
          </Text>
          <Text numberOfLines={1} style={styles.profileHandle}>
            @{profile?.username || user?.username || 'student'} · Level {profile?.level || 1}
          </Text>

          {/* Stats strip */}
          <View style={styles.statsRow}>
            <StatTile
              compact
              materialIconName="bolt"
              accentColor={colors.gold}
              value={(profile?.current_xp ?? 0).toLocaleString()}
              label="XP"
            />
            <StatTile
              compact
              materialIconName="local-fire-department"
              accentColor={colors.action}
              value={`${profile?.login_streak ?? 0}d`}
              label="Streak"
            />
            <StatTile
              compact
              materialIconName="workspace-premium"
              accentColor={colors.brand}
              value={badges.length}
              label="Badges"
            />
          </View>

          {/* Action buttons row */}
          <View style={styles.actionsGrid}>
            <ChunkyButton
              title="Edit Avatar"
              variant="surface"
              size="sm"
              icon="smile"
              onPress={() => router.push('/avatar-creator')}
              style={styles.gridBtn}
            />
            <ChunkyButton
              title="Frames"
              variant="surface"
              size="sm"
              icon="square"
              onPress={() => setEditor('frame')}
              style={styles.gridBtn}
            />
            <ChunkyButton
              title="Edit Bio"
              variant="surface"
              size="sm"
              icon="edit"
              onPress={() => {
                setBio(profile?.profile_bio || '');
                setEditor('profile');
              }}
              style={styles.gridBtn}
            />
          </View>
        </View>
      </Card>

      {/* About Me Section */}
      <View style={styles.sectionWrap}>
        <Text style={styles.sectionTitle}>About Me</Text>
        <Card style={styles.bioCard}>
          <Text style={profile?.profile_bio ? styles.bioText : styles.bioPlaceholder}>
            {profile?.profile_bio || 'Add a little about yourself by tapping "Edit Bio" above!'}
          </Text>
        </Card>
      </View>

      {/* Badges Collection Section */}
      <View style={styles.sectionWrap}>
        <View style={styles.badgesHeaderRow}>
          <Text style={styles.sectionTitle}>Your Badge Collection</Text>
          <View style={styles.badgeCountBadge}>
            <Text style={styles.badgeCountText}>{badges.length}</Text>
          </View>
        </View>

        <Card style={styles.badgesCard}>
          {badgesError ? (
            <Text style={styles.emptyText}>Could not load badges.</Text>
          ) : badges.length === 0 ? (
            <View style={styles.emptyBadgesBox}>
              <MaterialIcons name="workspace-premium" size={36} color={colors.gold} />
              <Text style={styles.emptyBadgesText}>
                Complete quests and modules to earn your first badge!
              </Text>
            </View>
          ) : (
            <View style={styles.badgesGrid}>
              {badges.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.badgeItem}
                  onPress={() =>
                    Alert.alert(item.achievement.badge_name, item.achievement.description)
                  }
                >
                  <View style={styles.badgeIconCircle}>
                    <MaterialIcons name="workspace-premium" size={26} color={colors.gold} />
                  </View>
                  <Text numberOfLines={2} style={styles.badgeItemName}>
                    {item.achievement.badge_name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </Card>
      </View>

      {/* Account Settings & Logout */}
      <View style={styles.sectionWrap}>
        <Text style={styles.sectionTitle}>Account & Session</Text>
        <Card style={styles.accountCard}>
          <ChunkyButton
            title="Log Out of SINAG"
            variant="ghost"
            size="md"
            icon="log-out"
            fullWidth
            onPress={handleLogoutConfirm}
          />
        </Card>
      </View>

      {/* ── Editor Modal (Bio / Banner / Frame) ── */}
      <Modal
        visible={editor !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setEditor(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <SafeAreaView edges={['bottom', 'left', 'right']} style={{ width: '100%' }}>
            <View style={styles.modalSheet}>
              <View style={styles.modalSheetHeader}>
                <Text style={styles.modalSheetTitle}>
                  {editor === 'banner'
                    ? 'Choose Banner'
                    : editor === 'frame'
                    ? 'Choose Avatar Frame'
                    : 'Edit Profile Bio'}
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Close editor"
                  style={styles.modalCloseBtn}
                  onPress={() => setEditor(null)}
                >
                  <Feather name="x" size={20} color={colors.ink} />
                </TouchableOpacity>
              </View>

              {/* Bio Editor */}
              {editor === 'profile' && (
                <View style={styles.bioEditorBox}>
                  <TextInput
                    style={styles.bioInput}
                    value={bio}
                    onChangeText={setBio}
                    maxLength={160}
                    multiline
                    placeholder="Tell your classmates and teachers a bit about yourself..."
                    placeholderTextColor={colors.muted}
                  />
                  <Text style={styles.charLimitText}>{bio.length}/160</Text>
                  <ChunkyButton
                    title="Save Bio"
                    variant="primary"
                    fullWidth
                    loading={saving}
                    disabled={saving}
                    onPress={() => saveProfile({ profile_bio: bio.trim() })}
                    style={{ marginTop: space.sm }}
                  />
                </View>
              )}

              {/* Banner Picker */}
              {editor === 'banner' && (
                <ScrollView nestedScrollEnabled style={styles.pickerScroll}>
                  <TouchableOpacity
                    style={[
                      styles.bannerPickerItem,
                      { backgroundColor: '#6E4A35' },
                      selectedBanner === 'midnight' && styles.bannerPickerItemSelected,
                    ]}
                    onPress={() => {
                      setSelectedBanner('midnight');
                      setBannerError('');
                    }}
                  >
                    <Text style={styles.bannerPickerItemText}>Solid Color (Default)</Text>
                    {selectedBanner === 'midnight' && (
                      <Feather name="check" size={20} color={colors.surfaceWhite} />
                    )}
                  </TouchableOpacity>

                  {bannerKeys.map((key) => {
                    const owned = ownedBanners.find((entry) => entry.item.asset_key === key);
                    const value = key.replace('profile-banner-', '');
                    const isSelected = selectedBanner === value;

                    return (
                      <TouchableOpacity
                        key={key}
                        style={[
                          styles.bannerPickerItem,
                          isSelected && styles.bannerPickerItemSelected,
                        ]}
                        onPress={() => {
                          if (owned) {
                            setSelectedBanner(value);
                            setBannerError('');
                          } else {
                            Alert.alert('Banner Locked', 'Purchase this banner in the Shop first.');
                          }
                        }}
                      >
                        <ProfileBannerImage assetKey={key} style={StyleSheet.absoluteFill} />
                        <View style={styles.bannerPickerOverlay}>
                          <Text style={styles.bannerPickerItemText}>
                            {owned?.item.name || `${value} Banner`}
                          </Text>
                          <Text style={styles.bannerPickerItemSub}>
                            {profile?.profile_banner === value
                              ? 'Active'
                              : owned
                              ? 'Owned'
                              : 'Locked'}
                          </Text>
                        </View>
                        {isSelected && (
                          <Feather name="check" size={20} color={colors.surfaceWhite} />
                        )}
                      </TouchableOpacity>
                    );
                  })}

                  {Boolean(bannerError) && (
                    <Text style={styles.pickerErrorText}>{bannerError}</Text>
                  )}

                  <ChunkyButton
                    title="Save Banner"
                    variant="primary"
                    fullWidth
                    loading={saving}
                    disabled={saving}
                    onPress={saveSelectedBanner}
                    style={{ marginTop: space.sm, marginBottom: space.md }}
                  />
                </ScrollView>
              )}

              {/* Frame Picker */}
              {editor === 'frame' && (
                <ScrollView nestedScrollEnabled style={styles.pickerScroll}>
                  {frames.length === 0 ? (
                    <Text style={styles.emptyText}>No avatar frames owned yet. Find one in the Shop!</Text>
                  ) : (
                    frames.map((entry) => (
                      <TouchableOpacity
                        key={entry.id}
                        style={[
                          styles.framePickerItem,
                          entry.is_equipped && styles.framePickerItemSelected,
                        ]}
                        onPress={() => equipFrame(entry)}
                        disabled={saving}
                      >
                        <AvatarBorderPreview borderAssetKey={entry.item.asset_key} size={50} />
                        <Text style={styles.framePickerItemName}>{entry.item.name}</Text>
                        {entry.is_equipped && (
                          <Feather name="check-circle" size={20} color={colors.gold} />
                        )}
                      </TouchableOpacity>
                    ))
                  )}
                </ScrollView>
              )}
            </View>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profileCard: {
    padding: 0,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    marginTop: space.xs,
  },
  bannerContainer: {
    height: 140,
    backgroundColor: '#6E4A35',
    overflow: 'hidden',
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  bannerEditBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityContent: {
    paddingHorizontal: space.md,
    paddingBottom: space.md,
    alignItems: 'center',
  },
  avatarTouchTarget: {
    marginTop: -48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEditPill: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.surfaceWhite,
  },
  profileName: {
    ...typography.title,
    fontSize: 22,
    color: colors.ink,
    marginTop: space.xs,
    textAlign: 'center',
  },
  profileHandle: {
    ...typography.caption,
    fontSize: 13,
    color: colors.inkSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: space.xs,
    marginVertical: space.sm,
    width: '100%',
  },
  actionsGrid: {
    flexDirection: 'row',
    gap: space.xs,
    width: '100%',
    marginTop: space.xs,
  },
  gridBtn: {
    flex: 1,
  },
  sectionWrap: {
    marginTop: space.md,
  },
  sectionTitle: {
    ...typography.heading,
    fontSize: 16,
    color: colors.ink,
    marginBottom: space.xs,
  },
  bioCard: {
    padding: space.md,
    backgroundColor: colors.surface,
  },
  bioText: {
    ...typography.body,
    fontSize: 14,
    color: colors.ink,
    lineHeight: 22,
  },
  bioPlaceholder: {
    ...typography.body,
    fontSize: 14,
    color: colors.muted,
    fontStyle: 'italic',
  },
  badgesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.xs,
  },
  badgeCountBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldLight,
  },
  badgeCountText: {
    ...typography.caption,
    fontWeight: '800',
    color: colors.goldShade,
    ...typography.tabular,
  },
  badgesCard: {
    padding: space.sm,
    backgroundColor: colors.surface,
  },
  emptyBadgesBox: {
    paddingVertical: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  emptyBadgesText: {
    ...typography.bodySm,
    color: colors.muted,
    textAlign: 'center',
  },
  emptyText: {
    ...typography.caption,
    color: colors.muted,
  },
  badgesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.xs,
  },
  badgeItem: {
    width: '31%',
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 100,
  },
  badgeIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  badgeItemName: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.ink,
    textAlign: 'center',
  },
  accountCard: {
    padding: space.md,
    backgroundColor: colors.surface,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(61, 34, 48, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    borderWidth: 1.5,
    borderTopWidth: 2,
    borderColor: colors.lineStrong,
    padding: space.lg,
    maxHeight: '80%',
    ...shadows.lg,
  },
  modalSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.md,
  },
  modalSheetTitle: {
    ...typography.title,
    fontSize: 18,
    color: colors.ink,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bioEditorBox: {
    gap: space.xs,
  },
  bioInput: {
    minHeight: 100,
    backgroundColor: colors.surfaceWhite,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    borderRadius: radius.md,
    padding: space.sm,
    ...typography.body,
    fontSize: 15,
    color: colors.ink,
    textAlignVertical: 'top',
  },
  charLimitText: {
    ...typography.caption,
    color: colors.muted,
    textAlign: 'right',
  },
  pickerScroll: {
    maxHeight: 360,
  },
  bannerPickerItem: {
    height: 70,
    borderRadius: radius.md,
    marginBottom: space.xs + 2,
    overflow: 'hidden',
    justifyContent: 'center',
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  bannerPickerItemSelected: {
    borderColor: colors.gold,
  },
  bannerPickerOverlay: {
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.xs,
    backgroundColor: 'rgba(27, 32, 43, 0.75)',
    alignSelf: 'center',
  },
  bannerPickerItemText: {
    ...typography.label,
    fontSize: 13,
    color: colors.surfaceWhite,
  },
  bannerPickerItemSub: {
    ...typography.caption,
    fontSize: 10,
    color: colors.goldLight,
  },
  pickerErrorText: {
    ...typography.caption,
    color: colors.danger,
    marginTop: space.xs,
  },
  framePickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surfaceWhite,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    padding: space.sm,
    marginBottom: space.xs + 2,
  },
  framePickerItemSelected: {
    borderColor: colors.gold,
    backgroundColor: colors.goldSoft,
  },
  framePickerItemName: {
    flex: 1,
    ...typography.label,
    fontSize: 14,
    color: colors.ink,
  },
});

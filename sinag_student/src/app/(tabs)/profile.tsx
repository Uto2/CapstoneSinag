import { colors } from '../../../../sinag_shared/ui/tokens';
import { ProfileAlert as Alert } from '../../../../sinag_shared/mobileUI';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  BackHandler,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AchievementBadge from '../../components/AchievementBadge';
import AvatarWithBorder, { AvatarBorderPreview, frameKeys } from '../../components/AvatarWithBorder';
import ProfileBannerImage, { bannerKeys, selectableBannerKeys } from '../../components/ProfileBannerImage';
import { useAuth } from '../../context/AuthContext';
import api, { readGet } from '../../lib/api';
import { studentReads } from '../../lib/serverReads';

type Profile = {
  username: string;
  first_name: string;
  last_name: string;
  avatar_id: number;
  level: number;
  profile_bio: string;
  profile_banner: string;
};
type Inventory = { id: string; is_equipped: boolean; item: { asset_key: string; name: string } };
type Badge = { id: string; achievement: { badge_name: string; description: string } };
type BadgeDefinition = { id: string; badge_name: string; description: string };

const inventoryRows = (data: Inventory[] | { results?: Inventory[] }) =>
  Array.isArray(data) ? data : data.results || [];

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(
    () => studentReads.peek<Profile>('/auth/profile/')?.data ?? null,
  );
  const [focused, setFocused] = useState(false);
  const [inventory, setInventory] = useState<Inventory[]>(() => {
    const cached = studentReads.peek<Inventory[] | { results: Inventory[] }>('/inventory/')?.data;
    return cached ? inventoryRows(cached) : [];
  });
  const [badges, setBadges] = useState<Badge[]>(() => {
    const cached = studentReads.peek<Badge[] | { results: Badge[] }>('/my-achievements/')?.data;
    return cached ? (Array.isArray(cached) ? cached : cached.results || []) : [];
  });
  const [badgeCatalog, setBadgeCatalog] = useState<BadgeDefinition[]>(() => {
    const cached = studentReads.peek<BadgeDefinition[] | { results: BadgeDefinition[] }>('/achievements/')?.data;
    return cached ? (Array.isArray(cached) ? cached : cached.results || []) : [];
  });
  const [badgesError, setBadgesError] = useState(false);
  const [profileError, setProfileError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [editor, setEditor] = useState<'profile' | 'banner' | 'frame' | null>(null);
  const [bio, setBio] = useState(() => studentReads.peek<Profile>('/auth/profile/')?.data?.profile_bio || '');
  const [saving, setSaving] = useState(false);
  const [bannerError, setBannerError] = useState('');
  const [selectedBanner, setSelectedBanner] = useState('midnight');
  const profileRevision = useRef(0);
  const manualRefresh = useRef(false);

  useEffect(() => {
    if (!focused || editor === null) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setEditor(null);
      return true;
    });
    return () => subscription.remove();
  }, [focused, editor]);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      let active = true;
      const revision = profileRevision.current;
      const force = manualRefresh.current;
      manualRefresh.current = false;

      // Immediately hydrate from memory cache so badges, frames, and profile appear on frame 1.
      const cachedProfile = studentReads.peek<Profile>('/auth/profile/');
      if (cachedProfile && revision === profileRevision.current) {
        setProfile(cachedProfile.data);
        setBio(cachedProfile.data.profile_bio || '');
      }
      const cachedInv = studentReads.peek<Inventory[] | { results: Inventory[] }>('/inventory/');
      if (cachedInv) setInventory(inventoryRows(cachedInv.data));
      const cachedBadges = studentReads.peek<Badge[] | { results: Badge[] }>('/my-achievements/');
      if (cachedBadges) {
        setBadges(Array.isArray(cachedBadges.data) ? cachedBadges.data : cachedBadges.data.results || []);
      }
      const cachedCatalog = studentReads.peek<BadgeDefinition[] | { results: BadgeDefinition[] }>('/achievements/');
      if (cachedCatalog) {
        setBadgeCatalog(Array.isArray(cachedCatalog.data) ? cachedCatalog.data : cachedCatalog.data.results || []);
      }

      if (force) setRefreshing(true);
      const profileRequest = readGet<Profile>('/auth/profile/', { force })
        .then(({ data }) => {
          if (active && revision === profileRevision.current) {
            setProfile(data);
            setBio(data.profile_bio || '');
            setProfileError(false);
          }
        })
        .catch(() => {
          if (active && !cachedProfile) setProfileError(true);
        });
      const inventoryRequest = readGet<Inventory[] | { results: Inventory[] }>('/inventory/', { force })
        .then(({ data }) => {
          if (active) setInventory(inventoryRows(data));
        })
        .catch(() => {});
      const badgesRequest = readGet<Badge[] | { results: Badge[] }>('/my-achievements/', { force })
        .then(({ data }) => {
          if (active) {
            setBadges(Array.isArray(data) ? data : data.results || []);
            setBadgesError(false);
          }
        })
        .catch(() => {
          if (active && !cachedBadges) setBadgesError(true);
        });
      const catalogRequest = readGet<BadgeDefinition[] | { results: BadgeDefinition[] }>('/achievements/', { force })
        .then(({ data }) => {
          if (active) setBadgeCatalog(Array.isArray(data) ? data : data.results || []);
        })
        .catch(() => {});
      Promise.allSettled([profileRequest, inventoryRequest, badgesRequest, catalogRequest]).then(() => {
        if (active) setRefreshing(false);
      });
      return () => {
        active = false;
        setFocused(false);
        setEditor(null);
      };
    }, [refreshKey, user?.user_id]),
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
      if (savedBanner !== expected)
        throw new Error('Banner update was not saved. Please try again.');
      setProfile((current) => (current ? { ...current, profile_banner: savedBanner } : current));
      setEditor(null);
    } catch (error: any) {
      const detail =
        error.response?.data?.error ||
        error.response?.data?.detail ||
        error.response?.data?.profile_banner?.[0] ||
        error.message ||
        'Could not apply banner. Please try again.';
      setBannerError(detail);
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
        current.map((item) => frameKeys.includes(item.item.asset_key) ? ({ ...item, is_equipped: item.id === entry.id }) : item),
      );
      setEditor(null);
    } catch (error: any) {
      Alert.alert('Could not equip frame', error.response?.data?.error || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // ── Derived Values ──
  const frames = inventory.filter((entry) => frameKeys.includes(entry.item.asset_key));
  const equipped = frames.find((entry) => entry.is_equipped)?.item.asset_key || null;
  const ownedBanners = inventory.filter((entry) => bannerKeys.includes(entry.item.asset_key));
  const bannerKey = `profile-banner-${profile?.profile_banner || 'midnight'}`;
  const name =
    [profile?.first_name || user?.first_name, profile?.last_name || user?.last_name]
      .filter(Boolean)
      .join(' ') || 'Student';

  const saveSelectedBanner = () => {
    const entry =
      selectedBanner === 'midnight'
        ? null
        : ownedBanners.find(
            (item) => item.item.asset_key === `profile-banner-${selectedBanner}`,
          );
    if (selectedBanner !== 'midnight' && !entry) {
      setBannerError('Buy this banner in the Shop first.');
      return;
    }
    applyBanner(entry || null);
  };

  return (
    <View style={styles.background}>
      {focused && <StatusBar style="dark" />}
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        <ScrollView
          pointerEvents={editor === null ? 'auto' : 'none'}
          accessibilityElementsHidden={editor !== null}
          importantForAccessibility={editor === null ? 'auto' : 'no-hide-descendants'}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                manualRefresh.current = true;
                setRefreshKey((key) => key + 1);
              }}
            />
          }
        >
          <View style={styles.pageHeader}>
            <View>
              <Text style={styles.eyebrow}>YOUR LEARNING JOURNEY</Text>
              <Text style={styles.pageTitle}>Profile</Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.logoutIcon}
              onPress={async () => {
                await logout();
                router.replace('/sign-in');
              }}
              accessibilityLabel="Log out"
            >
              <MaterialCommunityIcons name="logout-variant" size={22} color="#7A304A" />
            </TouchableOpacity>
          </View>

          <View style={styles.profileCard}>
            <View style={styles.banner}>
              <ProfileBannerImage assetKey={bannerKey} style={styles.bannerImage} />
              <View style={styles.bannerTint} />
              <TouchableOpacity
                style={styles.bannerEdit}
                onPress={() => {
                  setSelectedBanner(profile?.profile_banner || 'midnight');
                  setBannerError('');
                  setEditor('banner');
                }}
              >
                <MaterialCommunityIcons name="image-edit-outline" size={19} color="#FFF" />
                <Text style={styles.bannerEditText}>Banner</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.identity}>
              <TouchableOpacity
                style={styles.avatar}
                activeOpacity={0.85}
                onPress={() => router.push('/avatar-creator')}
              >
                <View style={styles.avatarHalo}>
                  <AvatarWithBorder
                    avatarId={profile?.avatar_id || 0}
                    borderAssetKey={equipped}
                    name={name}
                    size={94}
                  />
                </View>
                <View style={styles.avatarEdit}>
                  <MaterialCommunityIcons name="pencil" size={16} color="#FFF" />
                </View>
              </TouchableOpacity>
              <Text style={styles.name}>{name}</Text>
              <Text style={styles.handle}>
                @{profile?.username || user?.username || 'student'}
              </Text>
              <View style={styles.statsRow}>
                <Stat
                  icon="shield-star"
                  color="#E49A24"
                  value={profile?.level || 1}
                  label="LEVEL"
                />
                <View style={styles.statDivider} />
                <Stat
                  icon="medal"
                  color="#0099FF"
                  value={badges.length}
                  label="BADGES"
                />
                <View style={styles.statDivider} />
                <Stat
                  icon="image-frame"
                  color="#7A4FB5"
                  value={frames.length}
                  label="FRAMES"
                />
              </View>
              <View style={styles.actionRow}>
                <Action
                  icon="account-edit"
                  label="Avatar"
                  tint="#EAF6FF"
                  color="#0077C8"
                  onPress={() => router.push('/avatar-creator')}
                />
                <Action
                  icon="image-frame"
                  label="Frame"
                  tint="#FFF3D8"
                  color="#C77A10"
                  onPress={() => setEditor('frame')}
                />
                <Action
                  icon="notebook-edit-outline"
                  label="Bio"
                  tint="#F4EAFB"
                  color="#8454A5"
                  onPress={() => {
                    setBio(profile?.profile_bio || '');
                    setEditor('profile');
                  }}
                />
              </View>
            </View>
          </View>

          {profileError && (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => {
                manualRefresh.current = true;
                setRefreshKey((key) => key + 1);
              }}
            >
              <Empty
                icon="cloud-off-outline"
                title="Could not connect to your profile"
                detail="Check your connection. Tap to retry."
              />
            </TouchableOpacity>
          )}

          <View style={styles.section}>
            <View style={styles.sectionHeading}>
              <View style={styles.sectionIcon}>
                <MaterialCommunityIcons name="book-open-page-variant" size={21} color="#9A4260" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>ABOUT ME</Text>
                <Text style={styles.title}>My quest story</Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setBio(profile?.profile_bio || '');
                  setEditor('profile');
                }}
              >
                <MaterialCommunityIcons name="notebook-edit-outline" size={21} color="#A66A7E" />
              </TouchableOpacity>
            </View>
            <Text style={profile?.profile_bio ? styles.body : styles.placeholder}>
              {profile?.profile_bio || 'Tell your fellow explorers a little about yourself.'}
            </Text>
          </View>

          <View style={styles.section}>
            <View style={styles.heading}>
              <View style={styles.sectionHeading}>
                <View style={[styles.sectionIcon, { backgroundColor: '#FFF2D2' }]}>
                  <MaterialCommunityIcons name="trophy-award" size={22} color="#CF8519" />
                </View>
                <View>
                  <Text style={styles.label}>ACHIEVEMENTS</Text>
                  <Text style={styles.title}>Badge collection</Text>
                </View>
              </View>
              <View style={styles.count}>
                <Text style={styles.countNumber}>{badges.length}</Text>
                <Text style={styles.countLabel}>OF {badgeCatalog.length || 12}</Text>
              </View>
            </View>
            {badgesError ? (
              <TouchableOpacity
                accessibilityRole="button"
                disabled={refreshing}
                onPress={() => {
                  manualRefresh.current = true;
                  setRefreshKey((key) => key + 1);
                }}
              >
                <Empty
                  icon="cloud-off-outline"
                  title="Could not load badges"
                  detail={refreshing ? 'Retrying...' : 'Check your connection. Tap to retry.'}
                />
              </TouchableOpacity>
            ) : badges.length === 0 ? (
              <Empty
                icon="medal-outline"
                title="Your collection starts here"
                detail="Complete quests to earn your first badge."
              />
            ) : (
              <View style={styles.grid}>
                {badges.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.badge}
                    activeOpacity={0.75}
                    onPress={() =>
                      Alert.alert(item.achievement.badge_name, item.achievement.description)
                    }
                  >
                    <View style={styles.badgeGlow}>
                      <AchievementBadge name={item.achievement.badge_name} size={76} />
                    </View>
                    <Text style={styles.badgeName} numberOfLines={2}>
                      {item.achievement.badge_name}
                    </Text>
                    <Text style={styles.badgeHint}>Earned · Tap to view</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
        <ProfileEditorSheet
          editor={editor}
          close={() => setEditor(null)}
          bio={bio}
          setBio={setBio}
          saving={saving}
          saveProfile={saveProfile}
          selectedBanner={selectedBanner}
          setSelectedBanner={setSelectedBanner}
          profile={profile}
          ownedBanners={ownedBanners}
          bannerError={bannerError}
          setBannerError={setBannerError}
          saveSelectedBanner={saveSelectedBanner}
          frames={frames}
          equipFrame={equipFrame}
        />
    </View>
  );
}

function Stat({
  icon,
  color,
  value,
  label,
}: {
  icon: any;
  color: string;
  value: number;
  label: string;
}) {
  return (
    <View style={styles.statItem}>
      <MaterialCommunityIcons name={icon} size={22} color={color} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Action({
  icon,
  label,
  tint,
  color,
  onPress,
}: {
  icon: any;
  label: string;
  tint: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={styles.actionButton} onPress={onPress}>
      <View style={[styles.actionIcon, { backgroundColor: tint }]}>
        <MaterialCommunityIcons name={icon} size={21} color={color} />
      </View>
      <Text style={styles.actionText}>{label}</Text>
    </TouchableOpacity>
  );
}

function Empty({ icon, title, detail }: { icon: any; title: string; detail: string }) {
  return (
    <View style={styles.empty}>
      <MaterialCommunityIcons name={icon} size={38} color="#D39B42" />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.placeholder}>{detail}</Text>
    </View>
  );
}

function ProfileEditorSheet(props: any) {
  const {
    editor,
    close,
    bio,
    setBio,
    saving,
    saveProfile,
    selectedBanner,
    setSelectedBanner,
    profile,
    ownedBanners,
    bannerError,
    setBannerError,
    saveSelectedBanner,
    frames,
    equipFrame,
  } = props;
  // Keep this sheet in the screen tree. A native Modal can leave its separate
  // presentation layer intercepting touches after dismissal on phones.
  if (editor === null) return null;

  return (
    <View style={styles.editorOverlay} accessibilityViewIsModal>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.shade}
      >
        <View style={styles.sheet}>
          <View style={styles.heading}>
            <Text style={styles.title}>
              {editor === 'banner'
                ? 'Choose banner'
                : editor === 'frame'
                ? 'Choose frame'
                : 'Edit profile'}
            </Text>
            <TouchableOpacity style={styles.closeButton} onPress={close}>
              <MaterialCommunityIcons name="close" size={22} color="#684758" />
            </TouchableOpacity>
          </View>
          {editor === 'profile' && (
            <>
              <Text style={styles.label}>BIO</Text>
              <TextInput
                style={styles.input}
                value={bio}
                onChangeText={setBio}
                maxLength={160}
                multiline
                placeholder="Tell your story"
                placeholderTextColor="#A98D83"
              />
              <Text style={styles.limit}>{bio.length}/160</Text>
              <TouchableOpacity
                style={styles.save}
                onPress={() => saveProfile({ profile_bio: bio.trim() })}
                disabled={saving}
              >
                <Text style={styles.buttonText}>{saving ? 'Saving...' : 'Save profile'}</Text>
              </TouchableOpacity>
            </>
          )}
          {editor === 'banner' && (
            <>
              <ScrollView style={styles.frameList} contentContainerStyle={styles.bannerListContent} showsVerticalScrollIndicator>
                <TouchableOpacity
                  disabled={saving}
                  style={[
                    styles.bannerOption,
                    { backgroundColor: '#85435B' },
                    selectedBanner === 'midnight' && styles.selected,
                    saving && styles.disabled,
                  ]}
                  onPress={() => {
                    setSelectedBanner('midnight');
                    setBannerError('');
                  }}
                >
                  <OptionCopy
                    title="Solid color"
                    status={
                      profile?.profile_banner === 'midnight' ? 'In use' : 'Default banner'
                    }
                  />
                  {selectedBanner === 'midnight' && (
                    <MaterialCommunityIcons
                      name="check-decagram"
                      size={25}
                      color="#FFF5D6"
                      style={styles.optionCheck}
                    />
                  )}
                </TouchableOpacity>
                {selectableBannerKeys.map((key) => {
                  const owned = ownedBanners.find(
                    (entry: Inventory) => entry.item.asset_key === key,
                  );
                  const value = key.replace('profile-banner-', '');
                  const selected = selectedBanner === value;
                  return (
                    <TouchableOpacity
                      disabled={saving}
                      key={key}
                      style={[
                        styles.bannerOption,
                        selected && styles.selected,
                        saving && styles.disabled,
                      ]}
                      onPress={() => {
                        if (owned) {
                          setSelectedBanner(value);
                          setBannerError('');
                        } else Alert.alert('Banner locked', 'Buy this banner in the Shop first.');
                      }}
                    >
                      <ProfileBannerImage assetKey={key} style={styles.optionImage} />
                      <OptionCopy
                        title={
                          owned?.item.name ||
                          value.split('-').map((word: string) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ') + ' Banner'
                        }
                        status={
                          profile?.profile_banner === value
                            ? 'In use'
                            : owned
                            ? 'Owned'
                            : 'Buy in Shop'
                        }
                      />
                      {selected && (
                        <MaterialCommunityIcons
                          name="check-decagram"
                          size={25}
                          color="#FFF5D6"
                          style={styles.optionCheck}
                        />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              {bannerError ? <Text style={styles.bannerError}>{bannerError}</Text> : null}
              <TouchableOpacity
                style={[styles.save, saving && styles.disabled]}
                onPress={saveSelectedBanner}
                disabled={saving}
              >
                <Text style={styles.buttonText}>{saving ? 'Saving banner...' : 'Save banner'}</Text>
              </TouchableOpacity>
            </>
          )}
          {editor === 'frame' && (
            <ScrollView style={styles.frameList}>
              {frames.length === 0 ? (
                <Text style={styles.placeholder}>No frames yet. Find one in the Shop.</Text>
              ) : (
                frames.map((entry: Inventory) => (
                  <TouchableOpacity
                    disabled={saving}
                    key={entry.id}
                    style={[
                      styles.frameOption,
                      entry.is_equipped && styles.selected,
                      saving && styles.disabled,
                    ]}
                    onPress={() => equipFrame(entry)}
                  >
                    <AvatarBorderPreview borderAssetKey={entry.item.asset_key} size={52} />
                    <Text style={[styles.frameName, { flex: 1 }]}>{entry.item.name}</Text>
                    {entry.is_equipped && (
                      <MaterialCommunityIcons
                        name="check-decagram"
                        size={23}
                        color="#D69324"
                      />
                    )}
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function OptionCopy({ title, status }: { title: string; status: string }) {
  return (
    <View pointerEvents="none" style={styles.optionOverlay}>
      <Text style={styles.buttonText}>{title}</Text>
      <Text style={styles.optionStatus}>{status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: colors.canvas },
  screen: { flex: 1, backgroundColor: 'transparent' },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 24,
  },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 0,
    marginBottom: 16,
  },
  eyebrow: { color: '#795333', fontSize: 10, fontWeight: '900', letterSpacing: 1.6 },
  pageTitle: { color: '#512238', fontSize: 29, fontWeight: '900' },
  logoutIcon: {
    width: 43,
    height: 43,
    borderRadius: 15,
    backgroundColor: '#FFF8E8',
    borderWidth: 1,
    borderColor: '#F5D9B7',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  profileCard: {
    borderRadius: 27,
    backgroundColor: '#FFFDF7',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E8CAA0',
    shadowColor: '#140C12',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 5,
  },
  banner: { height: 120, overflow: 'hidden', backgroundColor: '#85435B' },
  bannerImage: { width: '100%', height: '100%' },
  bannerTint: { position: 'absolute', inset: 0, backgroundColor: 'rgba(64,28,53,0.12)' },
  bannerEdit: {
    position: 'absolute',
    right: 13,
    top: 12,
    height: 34,
    borderRadius: 17,
    paddingHorizontal: 12,
    flexDirection: 'row',
    gap: 5,
    backgroundColor: 'rgba(47,24,39,0.78)',
    alignItems: 'center',
  },
  bannerEditText: { color: '#FFF', fontSize: 11, fontWeight: '800' },
  identity: { paddingHorizontal: 17, paddingBottom: 18, alignItems: 'center' },
  avatar: { marginTop: -55, width: 124, height: 124, alignItems: 'center', justifyContent: 'center' },
  avatarHalo: {
    width: 116,
    height: 116,
    borderRadius: 58,
    backgroundColor: '#FFF8E7',
    borderWidth: 5,
    borderColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },
  avatarEdit: {
    position: 'absolute',
    right: 7,
    bottom: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#0099FF',
    borderWidth: 2,
    borderColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  name: {
    color: '#522C4C',
    fontSize: 23,
    fontWeight: '900',
    marginTop: 3,
    textAlign: 'center',
    alignSelf: 'stretch',
  },
  handle: { color: '#9B7D7D', fontSize: 13, fontWeight: '600' },
  statsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF7E7',
    borderRadius: 18,
    paddingVertical: 12,
    marginTop: 15,
    borderWidth: 1,
    borderColor: '#F5E2C2',
  },
  statItem: { flex: 1, alignItems: 'center', gap: 1 },
  statValue: { color: '#593848', fontSize: 16, fontWeight: '900' },
  statLabel: { color: '#8D695A', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  statDivider: { width: 1, height: 35, backgroundColor: '#EEDAB9' },
  actionRow: { flexDirection: 'row', gap: 9, marginTop: 13, alignSelf: 'stretch' },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#EEDFD0',
  },
  actionIcon: { width: 29, height: 29, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  actionText: { color: '#684758', fontSize: 12, fontWeight: '800' },
  section: {
    marginTop: 13,
    padding: 16,
    borderRadius: 23,
    backgroundColor: 'rgba(255,253,247,0.96)',
    borderWidth: 1,
    borderColor: '#E8CAA0',
    shadowColor: '#140C12',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 3,
  },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  sectionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F8E7EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { color: '#92586A', fontSize: 10, fontWeight: '900', letterSpacing: 1.2 },
  title: { color: '#593848', fontSize: 18, fontWeight: '900', marginTop: 2, flexShrink: 1 },
  body: { color: '#674C56', fontSize: 14, lineHeight: 21, marginTop: 13 },
  placeholder: { color: '#826E68', fontSize: 13, lineHeight: 19, marginTop: 6, textAlign: 'center' },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  count: {
    minWidth: 54,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 13,
    alignItems: 'center',
    backgroundColor: '#FFF1D2',
    borderWidth: 1,
    borderColor: '#F1D49A',
  },
  countNumber: { color: '#B56B14', fontSize: 16, fontWeight: '900' },
  countLabel: { color: '#B98B51', fontSize: 7, fontWeight: '900', letterSpacing: 0.7 },
  empty: {
    minHeight: 112,
    borderRadius: 17,
    backgroundColor: '#FFF8EA',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    borderWidth: 1,
    borderColor: '#F2E2C8',
  },
  emptyTitle: { color: '#684758', fontSize: 14, fontWeight: '900', marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  badge: {
    width: '48%',
    minHeight: 144,
    borderRadius: 17,
    backgroundColor: '#FFF9EC',
    borderWidth: 1,
    borderColor: '#F0DFC3',
    alignItems: 'center',
    paddingHorizontal: 5,
    paddingVertical: 9,
  },
  badgeGlow: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#FFF3D5',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badgeName: {
    color: '#614252',
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 5,
    fontWeight: '900',
  },
  badgeHint: { color: '#8B7165', fontSize: 10, marginTop: 2 },
  editorOverlay: { ...StyleSheet.absoluteFill, zIndex: 20, elevation: 20 },
  shade: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#351A2899' },
  sheet: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    backgroundColor: '#FFFDF7',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    paddingBottom: 36,
    maxHeight: '78%',
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F8E9E9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    minHeight: 100,
    borderRadius: 14,
    padding: 13,
    color: '#593848',
    backgroundColor: '#FFF7E7',
    borderWidth: 1,
    borderColor: '#EDD9B9',
    textAlignVertical: 'top',
    marginTop: 8,
  },
  limit: { color: '#A98D83', textAlign: 'right', marginTop: 5, fontSize: 11 },
  save: {
    backgroundColor: '#784055',
    borderRadius: 15,
    padding: 15,
    alignItems: 'center',
    marginTop: 18,
  },
  buttonText: { color: '#FFF', fontSize: 13, fontWeight: '800' },
  frameList: { flexShrink: 1, maxHeight: 350 },
  bannerListContent: { paddingBottom: 12 },
  bannerOption: {
    height: 86,
    borderRadius: 14,
    marginBottom: 10,
    overflow: 'hidden',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  optionImage: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', borderRadius: 14 },
  optionOverlay: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#3B2036CC',
  },
  optionStatus: { color: '#F2D69B', fontSize: 11 },
  optionCheck: { position: 'absolute', right: 14, top: 30 },
  bannerError: { color: '#B52727', fontSize: 13, marginTop: 10 },
  selected: { borderWidth: 2, borderColor: '#E5A83B' },
  disabled: { opacity: 0.55 },
  frameOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 13,
    padding: 9,
    marginBottom: 8,
    backgroundColor: '#FFF7E7',
    borderWidth: 1,
    borderColor: '#EEDCC0',
  },
  frameName: { color: '#684758', fontSize: 13, fontWeight: '800' },
});

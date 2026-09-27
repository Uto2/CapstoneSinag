import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import api from '../../lib/api';
import { AvatarBorderPreview, frameKeys } from '../../components/AvatarWithBorder';
import ProfileBannerImage, { bannerKeys } from '../../components/ProfileBannerImage';

type ShopItem = { id: string; name: string; item_type: 'avatar' | 'theme' | 'title'; xp_cost: number; asset_key: string };
type InventoryItem = { id: string; item: { id: string } };
type Category = 'featured' | 'frames' | 'banners' | 'avatar' | 'styles';

const categories: { value: Category; label: string }[] = [
  { value: 'featured', label: 'Featured' }, { value: 'frames', label: 'Frames' }, { value: 'banners', label: 'Banners' },
  { value: 'avatar', label: 'Avatars' }, { value: 'styles', label: 'Styles' },
];
const icons: Record<ShopItem['item_type'], keyof typeof MaterialIcons.glyphMap> = {
  avatar: 'face', theme: 'palette', title: 'workspace-premium',
};

export default function ShopScreen() {
  const { width: screenWidth } = useWindowDimensions();
  const [category, setCategory] = useState<Category>('featured');
  const [items, setItems] = useState<ShopItem[]>([]);
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [xp, setXp] = useState<number | null>(null);
  const [unlimitedXp, setUnlimitedXp] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [accountReady, setAccountReady] = useState(false);
  const [buying, setBuying] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    try {
      const shop = await api.get<ShopItem[] | { results: ShopItem[] }>('/shop/');
      const shopItems = Array.isArray(shop.data) ? shop.data : shop.data.results;
      if (!Array.isArray(shopItems) || !shopItems.every(item => item && typeof item.asset_key === 'string')) {
        throw new Error('Invalid shop response');
      }
      setItems(shopItems);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAccount = useCallback(async () => {
    try {
      const [profile, inventory] = await Promise.all([
        api.get<{ current_xp: number; unlimited_xp: boolean }>('/auth/profile/'),
        api.get<InventoryItem[] | { results: InventoryItem[] }>('/inventory/'),
      ]);
      const owned = Array.isArray(inventory.data) ? inventory.data : inventory.data.results;
      if (!Array.isArray(owned) || !owned.every(entry => entry && entry.item && typeof entry.item.id === 'string')) {
        throw new Error('Invalid inventory response');
      }
      setXp(profile.data.current_xp);
      setUnlimitedXp(profile.data.unlimited_xp);
      setOwnedIds(owned.map(entry => entry.item.id));
      setAccountReady(true);
      return true;
    } catch {
      setAccountReady(false);
      return false;
    }
  }, []);

  // The Shop tab is mounted early, so load all categories before the first visit.
  useEffect(() => { loadCatalog(); }, [loadCatalog]);

  useFocusEffect(useCallback(() => {
    setCategory('featured');
    loadAccount();
  }, [loadAccount]));

  const purchase = (item: ShopItem) => Alert.alert('Buy this item?', `${item.name} costs ${item.xp_cost} XP.${frameKeys.includes(item.asset_key) ? ' It will be applied to your avatar automatically.' : bannerKeys.includes(item.asset_key) ? ' Equip it from your profile after purchase.' : ''}`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Buy', onPress: async () => {
      setBuying(item.id);
      try {
        await api.post('/shop/buy/', { item_id: item.id });
        setOwnedIds(current => [...new Set([...current, item.id])]);
        if (!unlimitedXp) setXp(current => current === null ? null : current - item.xp_cost);
        await loadAccount();
      } catch (requestError: any) {
        Alert.alert('Purchase failed', requestError.response?.data?.error || 'Please try again.');
      } finally {
        setBuying(null);
      }
    } },
  ]);

  const visibleItems = items.filter(item => {
    const isFrame = frameKeys.includes(item.asset_key);
    if (category === 'featured') return true;
    if (category === 'frames') return isFrame;
    if (category === 'banners') return bannerKeys.includes(item.asset_key);
    if (category === 'avatar') return item.item_type === 'avatar' && !isFrame;
    return (item.item_type === 'theme' || item.item_type === 'title') && !isFrame && !bannerKeys.includes(item.asset_key);
  }).sort((a, b) => category === 'featured' ? Number(bannerKeys.includes(b.asset_key)) - Number(bannerKeys.includes(a.asset_key)) : 0);

  return <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
    <View style={styles.header}>
      <View style={styles.balance}>
        <MaterialIcons name="stars" size={21} color="#FFD45D" />
        <Text style={styles.balanceText}>{unlimitedXp ? 'Unlimited' : xp === null ? '--' : xp} XP</Text>
      </View>
    </View>
    <View pointerEvents="none" style={[styles.stallHeader, { height: screenWidth * 0.31 }]}>
      <Image source={require('../../../assets/images/shop-stall-header.png')} resizeMode="contain" style={[styles.stallImage, { width: screenWidth * 1.18, height: screenWidth * 1.18 * 794 / 1981, left: -screenWidth * 0.09 }]} />
    </View>

    <View style={[styles.tabsWrap, { paddingTop: screenWidth * 0.07 }]}>
      <View style={styles.tabs}>
        {categories.map(option => <TouchableOpacity key={option.value} onPress={() => setCategory(option.value)} style={[styles.tab, category === option.value && styles.activeTab]}>
          <Text style={[styles.tabText, category === option.value && styles.activeTabText]}>{option.label}</Text>
          {category === option.value && <View style={styles.tabUnderline} />}
        </TouchableOpacity>)}
      </View>
    </View>

    <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
      {loading ? <View style={styles.shelf}><View style={styles.grid}>
        {Array.from({ length: 6 }, (_, index) => {
          const previewType = category === 'frames' || (category === 'featured' && index % 2 === 0) ? 'frame' : category === 'avatar' ? 'avatar' : 'style';
          return <View key={index} style={styles.card}>
            <View style={styles.preview}>
              {previewType === 'frame'
                ? <View style={styles.skeletonFrame} />
                : <View style={styles.skeletonIcon}><MaterialIcons name={previewType === 'avatar' ? 'face' : 'palette'} size={40} color="#FFE0A3" /></View>}
            </View>
            <View style={styles.cardBody}>
              <View style={styles.skeletonName} />
              <View style={styles.skeletonType} />
              <View style={styles.skeletonButton} />
            </View>
          </View>;
        })}
      </View></View>
        : error ? <TouchableOpacity onPress={loadCatalog} style={styles.center}><MaterialIcons name="refresh" size={30} color="#F6B800" /><Text style={styles.message}>Could not load the shop. Tap to retry.</Text></TouchableOpacity>
        : visibleItems.length === 0 ? <View style={styles.center}><MaterialIcons name="inventory-2" size={32} color="#B7AE95" /><Text style={styles.message}>No items in this category yet.</Text></View>
        : <View style={styles.shelf}><View style={styles.grid}>{visibleItems.map(item => {
          const owned = ownedIds.includes(item.id);
          const isFrame = frameKeys.includes(item.asset_key);
          const isBanner = bannerKeys.includes(item.asset_key);
          const affordable = unlimitedXp || (xp !== null && xp >= item.xp_cost);
          return <View key={item.id} style={[styles.card, isBanner && styles.bannerCard]}>
            <View style={[styles.preview, isBanner && styles.bannerPreview]}>
              {isFrame ? <AvatarBorderPreview borderAssetKey={item.asset_key} size={64} />
                : isBanner ? <ProfileBannerImage assetKey={item.asset_key} style={{ width: '100%', height: '100%' }} />
                : <View style={styles.iconPreview}><MaterialIcons name={icons[item.item_type]} size={34} color="#FFD768" /></View>}
            </View>
            <View style={styles.cardBody}>
              <Text numberOfLines={3} style={styles.itemName}>{item.name}</Text>
              <Text style={styles.itemType}>{isFrame ? 'Avatar frame' : isBanner ? 'Profile banner' : item.item_type === 'title' ? 'Profile title' : item.item_type}</Text>
              <TouchableOpacity disabled={!accountReady || owned || !affordable || buying !== null} onPress={() => purchase(item)} style={[styles.buyButton, (!accountReady || owned || !affordable) && styles.disabledButton]}>
                {buying === item.id ? <ActivityIndicator size="small" color="#FFFFFF" /> : <>
                  {!owned && <MaterialIcons name="stars" size={15} color={affordable ? '#FFFFFF' : '#756F61'} />}
                  <Text style={[styles.buyText, (!accountReady || owned || !affordable) && styles.disabledText]}>{owned ? 'Owned' : `${item.xp_cost} XP`}</Text>
                </>}
              </TouchableOpacity>
            </View>
          </View>;
        })}</View></View>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFC36F' },
  header: { minHeight: 61, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, backgroundColor: '#FFC36F', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  balance: { minHeight: 41, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#F5A514', borderWidth: 2, borderColor: '#FFD96B', borderBottomColor: '#C66E0A', borderBottomWidth: 4, flexDirection: 'row', alignItems: 'center', gap: 6, shadowColor: '#7D4719', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 3, elevation: 3 },
  balanceText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900', textShadowColor: '#9D5712', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  stallHeader: { zIndex: 1, backgroundColor: '#FFC36F', alignItems: 'center' },
  stallImage: { position: 'absolute', top: 0 },
  tabsWrap: { backgroundColor: '#E6A24E', borderBottomWidth: 4, borderBottomColor: '#C66E0A' },
  tabs: { flexDirection: 'row', paddingHorizontal: 8, gap: 2 },
  tab: { flex: 1, height: 49, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center', borderTopLeftRadius: 10, borderTopRightRadius: 10 },
  activeTab: { backgroundColor: '#FFF3C7' },
  tabText: { color: '#744519', fontSize: 11, fontWeight: '800', textAlign: 'center' },
  activeTabText: { color: '#553A18', fontWeight: '900' },
  tabUnderline: { position: 'absolute', bottom: 0, width: 28, height: 3, borderRadius: 2, backgroundColor: '#EE813C' },
  content: { flex: 1, backgroundColor: '#FFF3C7' }, contentContainer: { padding: 13, paddingBottom: 110, flexGrow: 1 },
  shelf: { padding: 9, paddingBottom: 1, borderRadius: 17, backgroundColor: '#E6A24E', borderWidth: 3, borderColor: '#FFD06A' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  card: { width: '31.5%', minHeight: 196, marginBottom: 8, borderRadius: 10, overflow: 'hidden', backgroundColor: '#FFF8EC', borderWidth: 2, borderColor: '#FDE6C6', shadowColor: '#7D4719', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.24, shadowRadius: 5, elevation: 4 },
  bannerCard: { width: '31.5%', minHeight: 196 },
  preview: { height: 78, backgroundColor: '#F4C874', alignItems: 'center', justifyContent: 'center', padding: 4 },
  bannerPreview: { height: 78, padding: 0 },
  iconPreview: { width: 60, height: 60, borderRadius: 17, borderWidth: 2, borderColor: '#FFE9A8', backgroundColor: '#F5A514', alignItems: 'center', justifyContent: 'center' },
  cardBody: { flex: 1, paddingHorizontal: 4, paddingTop: 7, paddingBottom: 6, alignItems: 'center' },
  itemName: { color: '#553A18', fontSize: 11, lineHeight: 13, fontWeight: '800', textAlign: 'center', minHeight: 39, letterSpacing: 0.1 },
  itemType: { color: '#9A6C32', fontSize: 9, fontWeight: '600', textTransform: 'capitalize', textAlign: 'center', marginTop: 2, marginBottom: 5 },
  buyButton: { width: '100%', height: 30, borderRadius: 7, backgroundColor: '#F57431', borderWidth: 2, borderColor: '#FFAE60', flexDirection: 'row', gap: 3, alignItems: 'center', justifyContent: 'center' },
  disabledButton: { backgroundColor: '#E8DDD0', borderColor: '#E8DDD0' },
  buyText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' }, disabledText: { color: '#756F61' },
  center: { flex: 1, minHeight: 280, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30 },
  skeletonIcon: { width: 60, height: 60, borderRadius: 17, borderWidth: 2, borderColor: '#FFE9A8', backgroundColor: '#F5A514', alignItems: 'center', justifyContent: 'center' },
  skeletonFrame: { width: 64, height: 64, borderRadius: 32, borderWidth: 6, borderColor: '#FFE9A8', backgroundColor: '#F5A514' },
  skeletonName: { width: '85%', height: 13, marginTop: 3, borderRadius: 5, backgroundColor: '#E8DDD0' },
  skeletonType: { width: '55%', height: 9, marginTop: 10, borderRadius: 5, backgroundColor: '#E8DDD0' },
  skeletonButton: { width: '100%', height: 30, marginTop: 'auto', borderRadius: 7, backgroundColor: '#E8DDD0' },
  message: { color: '#8A572D', textAlign: 'center', marginTop: 10, fontWeight: '700' },
});

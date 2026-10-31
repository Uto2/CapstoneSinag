import { ShopAlert as Alert } from '../../../../sinag_shared/mobileUI';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import api, { readGet } from '../../lib/api';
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
const shopFrame = require('../../../assets/images/shop-transparent-tall.png');

export default function ShopScreen() {
  const { width: screenWidth, height: screenHeight, fontScale } = useWindowDimensions();
  const [viewport, setViewport] = useState({ width: screenWidth, height: screenHeight });
  // Fill the available screen. Only the empty middle panel changes height.
  const stallWidth = Math.min(viewport.width, Math.max(280, viewport.height / 1.25));

  // Slightly overscan the artwork to hide its transparent side padding.
  // Increase this multiplier to cover more of the edges, without stretching the header.
  const artworkWidth = stallWidth * 1.06;
  const artworkLeft = (stallWidth - artworkWidth) / 2;
  const naturalHeight = artworkWidth * 1727 / 910;
  const headerHeight = naturalHeight * 0.28;
  const footerHeight = naturalHeight * 0.135;
  const stallHeight = Math.max(viewport.height, headerHeight + footerHeight + 240 * fontScale);
  const middleHeight = Math.max(1, stallHeight - headerHeight - footerHeight);
  const middleImageHeight = middleHeight / 0.585;
  const contentTop = headerHeight + 68 * fontScale;
  const contentBottom = footerHeight + 64;
  const contentHeight = stallHeight - contentBottom - contentTop;
  // Reserve enough room for the complete name, type and purchase button.
  // Pagination sits on the counter, outside the product grid.
  const rows = Math.max(1, Math.min(3, Math.floor((contentHeight + 4) / (164 * fontScale))));
  const itemsPerPage = rows * 3;
  const productHeight = Math.max(164 * fontScale, Math.min(200 * fontScale, Math.floor((contentHeight - 4 - ((rows - 1) * 8)) / rows)));
  const productSize = { height: productHeight, marginBottom: 0 };
  const previewHeight = Math.max(34, productHeight - 120 * fontScale);
  const [category, setCategory] = useState<Category>('featured');
  const [previewItem, setPreviewItem] = useState<ShopItem | null>(null);
  const [page, setPage] = useState(0);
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
      const shop = await readGet<ShopItem[] | { results: ShopItem[] }>('/shop/', { staleTime: 60000 });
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
  const pageCount = Math.max(1, Math.ceil(visibleItems.length / itemsPerPage));
  const pageItems = visibleItems.slice(page * itemsPerPage, (page + 1) * itemsPerPage);
  const previewOwned = previewItem !== null && ownedIds.includes(previewItem.id);
  const previewAffordable = unlimitedXp || (xp !== null && previewItem !== null && xp >= previewItem.xp_cost);

  useEffect(() => {
    if (page >= pageCount) setPage(pageCount - 1);
  }, [page, pageCount]);

  return <SafeAreaView style={styles.screen} edges={['top']}>
  <ScrollView style={styles.viewport} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center' }} onLayout={({ nativeEvent: { layout } }) => setViewport({ width: layout.width, height: layout.height })}>
  <View style={[styles.background, { width: stallWidth, height: stallHeight }]}>
    <View pointerEvents="none" style={[styles.artSlice, { top: 0, height: headerHeight }]}>
      <Image source={shopFrame} style={{ width: artworkWidth, height: naturalHeight, left: artworkLeft }} />
    </View>
    <View pointerEvents="none" style={[styles.artSlice, { top: headerHeight, height: middleHeight }]}>
      <Image source={shopFrame} resizeMode="stretch" style={{ width: artworkWidth, height: middleImageHeight, left: artworkLeft, top: -middleImageHeight * 0.28 }} />
    </View>
    <View pointerEvents="none" style={[styles.artSlice, { bottom: 0, height: footerHeight }]}>
      <Image source={shopFrame} style={{ width: artworkWidth, height: naturalHeight, left: artworkLeft, top: -naturalHeight * 0.865 }} />
    </View>
    <View style={[styles.balance, { position: 'absolute', bottom: 8, alignSelf: 'center' }]}><MaterialIcons name="stars" size={18} color="#FFF" /><Text style={styles.balanceText}>{accountReady ? unlimitedXp ? 'Unlimited XP' : `${xp ?? 'Unavailable'} XP` : 'Balance unavailable'}</Text>{!accountReady && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Retry XP balance and inventory" onPress={loadAccount} style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="refresh" size={18} color="#FFF" /></TouchableOpacity>}</View>
    <View style={[styles.tabsWrap, { top: headerHeight + 4 }]}>
      <View style={styles.tabs}>
        {categories.map(option => <TouchableOpacity key={option.value} accessibilityRole="tab" accessibilityState={{ selected: category === option.value }} onPress={() => { setCategory(option.value); setPage(0); }} style={[styles.tab, category === option.value && styles.activeTab]}>
          <Text style={[styles.tabText, category === option.value && styles.activeTabText]}>{option.label}</Text>
          {category === option.value && <View style={styles.tabUnderline} />}
        </TouchableOpacity>)}
      </View>
    </View>

    <View style={[styles.content, { top: contentTop, bottom: contentBottom }]}>
      {loading ? <View style={styles.shelf}><View style={styles.grid}>
        {Array.from({ length: itemsPerPage }, (_, index) => {
          const previewType = category === 'frames' || (category === 'featured' && index % 2 === 0) ? 'frame' : category === 'avatar' ? 'avatar' : 'style';
          return <View key={index} style={[styles.card, productSize]}>
            <View style={[styles.preview, { height: previewHeight }]}>
              {previewType === 'frame'
                ? <View style={styles.skeletonFrame} />
                : <View style={styles.skeletonIcon}><MaterialIcons name={previewType === 'avatar' ? 'face' : 'palette'} size={24} color="#FFE0A3" /></View>}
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
        : <><View style={styles.shelf}><View style={styles.grid}>{pageItems.map(item => {
          const owned = ownedIds.includes(item.id);
          const isFrame = frameKeys.includes(item.asset_key);
          const isBanner = bannerKeys.includes(item.asset_key);
          const affordable = unlimitedXp || (xp !== null && xp >= item.xp_cost);
          return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Preview ${item.name}`} onPress={() => setPreviewItem(item)} style={[styles.card, productSize]}>
            <View style={[styles.preview, isBanner && styles.bannerPreview, { height: previewHeight }]}>
              {isFrame ? <AvatarBorderPreview borderAssetKey={item.asset_key} size={Math.min(48, previewHeight - 4)} />
                : isBanner ? <ProfileBannerImage assetKey={item.asset_key} style={{ width: '100%', height: '100%' }} />
                : <View style={styles.iconPreview}><MaterialIcons name={icons[item.item_type]} size={21} color="#FFD768" /></View>}
            </View>
            <View style={styles.cardBody}>
              <Text numberOfLines={2} style={styles.itemName}>{item.name}</Text>
              <Text numberOfLines={1} style={styles.itemType}>{isFrame ? 'Avatar frame' : isBanner ? 'Profile banner' : item.item_type === 'title' ? 'Profile title' : item.item_type}</Text>
              <TouchableOpacity disabled={!accountReady || owned || !affordable || buying !== null} onPress={event => { event.stopPropagation(); purchase(item); }} style={[styles.buyButton, (!accountReady || owned || !affordable) && styles.disabledButton]}>
                {buying === item.id ? <ActivityIndicator size="small" color="#FFFFFF" /> : <>
                  {!owned && <MaterialIcons name="stars" size={15} color={affordable ? '#FFFFFF' : '#756F61'} />}
                  <Text numberOfLines={1} style={[styles.buyText, (!accountReady || owned || !affordable) && styles.disabledText]}>{owned ? 'Owned' : `${item.xp_cost} XP`}</Text>
                </>}
              </TouchableOpacity>
            </View>
          </Pressable>;
        })}</View></View>
        <View style={styles.pagination}>
          <TouchableOpacity accessibilityLabel="Previous shop page" disabled={page === 0} onPress={() => setPage(current => Math.max(0, current - 1))} style={[styles.pageButton, page === 0 && styles.pageButtonDisabled]}>
            <MaterialIcons name="chevron-left" size={24} color={page === 0 ? '#A99578' : '#FFFFFF'} />
          </TouchableOpacity>
          <View style={styles.pageLabel}><Text style={styles.pageLabelText}>Page {page + 1} of {pageCount}</Text></View>
          <TouchableOpacity accessibilityLabel="Next shop page" disabled={page >= pageCount - 1} onPress={() => setPage(current => Math.min(pageCount - 1, current + 1))} style={[styles.pageButton, page >= pageCount - 1 && styles.pageButtonDisabled]}>
            <MaterialIcons name="chevron-right" size={24} color={page >= pageCount - 1 ? '#A99578' : '#FFFFFF'} />
          </TouchableOpacity>
        </View></>}
    </View>

  </View>
  </ScrollView>
  <Modal visible={previewItem !== null} transparent animationType="fade" onRequestClose={() => setPreviewItem(null)}>
    <View style={styles.modalBackdrop}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close item preview" accessibilityRole="button" onPress={() => setPreviewItem(null)} />
      {previewItem && <View style={styles.modalCard} accessibilityViewIsModal>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close item preview" onPress={() => setPreviewItem(null)} style={styles.modalClose}>
          <MaterialIcons name="close" size={24} color="#744519" />
        </TouchableOpacity>
        <ScrollView contentContainerStyle={styles.modalContent}>
          <Text style={styles.modalHeading}>Item preview</Text>
          <View style={styles.modalPreview}>
            {frameKeys.includes(previewItem.asset_key)
              ? <AvatarBorderPreview borderAssetKey={previewItem.asset_key} size={140} />
              : bannerKeys.includes(previewItem.asset_key)
                ? <ProfileBannerImage assetKey={previewItem.asset_key} style={{ width: '100%', height: 140 }} />
                : <MaterialIcons name={icons[previewItem.item_type]} size={88} color="#F5A514" />}
          </View>
          <Text style={styles.modalName}>{previewItem.name}</Text>
          <Text style={styles.modalType}>{frameKeys.includes(previewItem.asset_key) ? 'Avatar frame' : bannerKeys.includes(previewItem.asset_key) ? 'Profile banner' : previewItem.item_type === 'title' ? 'Profile title' : previewItem.item_type}</Text>
          <TouchableOpacity accessibilityRole="button" disabled={!accountReady || previewOwned || !previewAffordable || buying !== null} onPress={() => purchase(previewItem)} style={[styles.modalBuy, (!accountReady || previewOwned || !previewAffordable) && styles.disabledButton]}>
            {buying === previewItem.id ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[styles.modalBuyText, (!accountReady || previewOwned || !previewAffordable) && styles.disabledText]}>{previewOwned ? 'Owned' : `Buy · ${previewItem.xp_cost} XP`}</Text>}
          </TouchableOpacity>
          {!previewOwned && <Text style={styles.modalType}>{!accountReady ? 'Account details unavailable. Please try again.' : !previewAffordable ? 'You need more XP to buy this item.' : 'Confirm your purchase on the next step.'}</Text>}
        </ScrollView>
      </View>}
    </View>
  </Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  background: { backgroundColor: 'transparent', alignSelf: 'center' },
  artSlice: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  viewport: { flex: 1 },
  // Increase both numbers equally to move the shop higher; decrease them to move it lower.
  backgroundImage: { top: -24, bottom: 24 },
  screen: { flex: 1, backgroundColor: '#FFC36F' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(48, 27, 10, 0.6)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalCard: { width: '100%', maxWidth: 380, maxHeight: '90%', backgroundColor: '#FFF8EC', borderRadius: 22, borderWidth: 3, borderColor: '#E9AA56', overflow: 'hidden' },
  modalClose: { alignSelf: 'flex-end', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  modalContent: { paddingHorizontal: 20, paddingBottom: 24, gap: 12, alignItems: 'center' },
  modalHeading: { fontSize: 14, fontWeight: '800', color: '#9A6C32' },
  modalPreview: { width: '100%', minHeight: 160, borderRadius: 14, overflow: 'hidden', backgroundColor: '#F4D591', alignItems: 'center', justifyContent: 'center' },
  modalName: { fontSize: 22, fontWeight: '900', color: '#553A18', textAlign: 'center' },
  modalType: { fontSize: 13, color: '#9A6C32', textAlign: 'center' },
  modalBuy: { width: '100%', minHeight: 48, padding: 12, borderRadius: 12, backgroundColor: '#F57431', alignItems: 'center', justifyContent: 'center' },
  modalBuyText: { fontSize: 17, fontWeight: '900', color: '#FFFFFF' },
  header: { minHeight: 61, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, backgroundColor: 'transparent', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  balance: { minHeight: 41, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#F5A514', borderWidth: 2, borderColor: '#FFD96B', borderBottomColor: '#C66E0A', borderBottomWidth: 4, flexDirection: 'row', alignItems: 'center', gap: 6, shadowColor: '#7D4719', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 3, elevation: 3 },
  balanceText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900', textShadowColor: '#9D5712', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  stallHeader: { zIndex: 1, backgroundColor: 'transparent' },
  tabsWrap: { position: 'absolute', top: '27%', left: '12%', width: '76%', padding: 4, backgroundColor: '#D98232', borderWidth: 2, borderTopColor: '#FFCA75', borderLeftColor: '#EEA14F', borderRightColor: '#A94D1E', borderBottomColor: '#873817', borderRadius: 13, shadowColor: '#6A2E17', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 3, elevation: 4 },
  tabs: { flexDirection: 'row', gap: 3 },
  tab: { flex: 1, minHeight: 48, paddingHorizontal: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  activeTab: { backgroundColor: '#FFF3C7', borderWidth: 1, borderColor: '#FFD37B' },
  tabText: { color: '#744519', fontSize: 10, fontWeight: '900', textAlign: 'center' },
  activeTabText: { color: '#553A18', fontWeight: '900' },
  tabUnderline: { position: 'absolute', bottom: 2, width: 20, height: 3, borderRadius: 2, backgroundColor: '#EE813C' },
  content: { position: 'absolute', bottom: '13.5%', left: '12%', right: '12%', backgroundColor: 'transparent' },
  shelf: { flex: 1, paddingHorizontal: 3, paddingTop: 2, borderRadius: 14, backgroundColor: 'transparent' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  card: { width: '31.5%', height: 108, marginBottom: 8, borderRadius: 8, overflow: 'hidden', backgroundColor: '#FFF8EC', borderWidth: 2, borderTopColor: '#FFFFFF', borderLeftColor: '#FFF1D7', borderRightColor: '#D7A76A', borderBottomColor: '#B9793D', shadowColor: '#4E2117', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.24, shadowRadius: 2, elevation: 3 },
  bannerCard: { width: '31.5%', height: 108 },
  preview: { height: 38, backgroundColor: '#F4C874', alignItems: 'center', justifyContent: 'center', padding: 2 },
  bannerPreview: { height: 38, padding: 0 },
  iconPreview: { width: 31, height: 31, borderRadius: 10, borderWidth: 2, borderColor: '#FFE9A8', backgroundColor: '#F5A514', alignItems: 'center', justifyContent: 'center' },
  cardBody: { flex: 1, paddingHorizontal: 3, paddingTop: 3, paddingBottom: 4, alignItems: 'center' },
  itemName: { color: '#553A18', fontSize: 11, lineHeight: 15, fontWeight: '900', textAlign: 'center', minHeight: 30, letterSpacing: 0.03 },
  itemType: { color: '#9A6C32', fontSize: 9, fontWeight: '700', textTransform: 'capitalize', textAlign: 'center', marginTop: 1, marginBottom: 2 },
  buyButton: { width: '100%', minHeight: 48, borderRadius: 6, backgroundColor: '#F57431', borderWidth: 1.5, borderColor: '#FFAE60', flexDirection: 'row', gap: 1, alignItems: 'center', justifyContent: 'center' },
  disabledButton: { backgroundColor: '#E8DDD0', borderColor: '#E8DDD0' },
  buyText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' }, disabledText: { color: '#756F61' },
  pagination: { position: 'absolute', bottom: -52, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  pageButton: { width: 48, minHeight: 48, borderRadius: 9, backgroundColor: '#F57431', borderWidth: 2, borderColor: '#FFB369', alignItems: 'center', justifyContent: 'center', shadowColor: '#7A3516', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.24, shadowRadius: 2, elevation: 2 },
  pageButtonDisabled: { backgroundColor: '#E8DDD0', borderColor: '#D8C8B6', shadowOpacity: 0, elevation: 0 },
  pageLabel: { minWidth: 80, height: 27, paddingHorizontal: 8, borderRadius: 14, backgroundColor: '#FFF8DD', borderWidth: 1, borderColor: '#E8C574', alignItems: 'center', justifyContent: 'center' },
  pageLabelText: { color: '#7A4A19', fontSize: 10, fontWeight: '900' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  skeletonIcon: { width: 35, height: 35, borderRadius: 11, borderWidth: 2, borderColor: '#FFE9A8', backgroundColor: '#F5A514', alignItems: 'center', justifyContent: 'center' },
  skeletonFrame: { width: 37, height: 37, borderRadius: 19, borderWidth: 4, borderColor: '#FFE9A8', backgroundColor: '#F5A514' },
  skeletonName: { width: '85%', height: 13, marginTop: 3, borderRadius: 5, backgroundColor: '#E8DDD0' },
  skeletonType: { width: '55%', height: 9, marginTop: 10, borderRadius: 5, backgroundColor: '#E8DDD0' },
  skeletonButton: { width: '100%', height: 30, marginTop: 'auto', borderRadius: 7, backgroundColor: '#E8DDD0' },
  message: { color: '#8A572D', textAlign: 'center', marginTop: 10, fontWeight: '700' },
});

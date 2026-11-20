import { ShopAlert as Alert } from '../../../../sinag_shared/mobileUI';
import React, { useCallback, useState } from 'react';
import { LayoutChangeEvent, View, ScrollView, Text, useWindowDimensions, Modal, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import api from '../../lib/api';
import { AvatarBorderPreview, frameKeys } from '../../components/AvatarWithBorder';
import ProfileBannerImage, { bannerKeys } from '../../components/ProfileBannerImage';
import { InventoryItem, ShopCategory, ShopItem, shopItemName } from '../../components/shop/shop-types';
import { styles } from '../../components/shop/shop-styles';
import {
  ShopItemGrid,
  ShopLoadingGrid,
  ShopMessage,
  ShopTabs,
  ShopArtwork,
  SHOP_ARTWORK,
} from '../../components/shop/ShopUI';

/** Filter catalog items for the selected category. */
function getVisibleItems(items: ShopItem[], category: ShopCategory): ShopItem[] {
  const filtered = items.filter((item) => {
    if ([
      'avatar-border-unicorn',
      'avatar-border-bunny-headset',
      'avatar-border-crown-ribbon',
      'avatar-border-rainbow-cloud',
      'avatar-border-witch-hat',
      'avatar-border-fox-hd',
      'avatar-border-butterfly',
      'avatar-border-floral-wreath',
      'avatar-border-demon-horns',
      'avatar-border-crescent-moon',
      'owl_avatar.png',
      'gold_border.png',
      'avatar-border-premium-gold',
      'avatar-border-premium-celebration',
      'avatar-border-premium-starlight',
      'profile-banner-snack',
      'profile-banner-cats',
    ].includes(item.asset_key)) return false;
    const isFrame = frameKeys.includes(item.asset_key);
    const isBanner = bannerKeys.includes(item.asset_key);

    switch (category) {
      case 'frames':
        return isFrame;
      case 'banners':
        return isBanner;
      case 'avatar':
        return item.item_type === 'avatar' && !isFrame;
      case 'styles':
        return (
          (item.item_type === 'theme' || item.item_type === 'title') &&
          !isFrame &&
          !isBanner
        );
    }
  });

  return filtered;
}

/** Own the shop data and actions while smaller components render the UI. */
export default function ShopScreen() {
  const { width: screenWidth, height: screenHeight, fontScale } = useWindowDimensions();
  const [viewport, setViewport] = useState({ width: screenWidth, height: screenHeight - 120 });
  const [category, setCategory] = useState<ShopCategory>('frames');
  const [items, setItems] = useState<ShopItem[]>([]);
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [xp, setXp] = useState<number | null>(null);
  const [unlimitedXp, setUnlimitedXp] = useState(false);
  const [accountReady, setAccountReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [buying, setBuying] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<ShopItem | null>(null);

  // Enlarge the storefront to crop its transparent side margins on phones.
  // Short windows retain the compact frame so the sign cannot cover the catalog.
  const compact = viewport.height < 420;
  const shopWidth = compact
    ? Math.min(viewport.width, (viewport.height * SHOP_ARTWORK.width) / SHOP_ARTWORK.height, 600)
    : Math.min(viewport.width * 1.14, 680);
  const naturalHeight = (shopWidth * SHOP_ARTWORK.height) / SHOP_ARTWORK.width;
  const headerHeight = naturalHeight * SHOP_ARTWORK.headerRatio;
  const footerHeight = compact
    ? naturalHeight * SHOP_ARTWORK.footerRatio
    : Math.max(0, viewport.height - naturalHeight * (1 - SHOP_ARTWORK.footerRatio));
  const productHeight = Math.max(150, shopWidth * 0.29 + 30) + Math.max(0, (fontScale - 1) * 48);
  const previewHeight = productHeight - 80;
  const frameHeight = compact ? naturalHeight : viewport.height;
  const previewWidth = Math.max(
    24,
    (shopWidth * (1 - 2 * SHOP_ARTWORK.contentInset) - 14) * 0.315 - 14,
  );

  /** Update card measurements when the available screen size changes. */
  function handleViewportLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setViewport({ width, height });
  }

  /** Fetch the catalog and show an in-place retry message if it fails. */
  const loadCatalog = useCallback(async function loadCatalog() {
    try {
      const response = await api.get<ShopItem[] | { results: ShopItem[] }>('/shop/');
      const shopItems = Array.isArray(response.data) ? response.data : response.data.results;

      if (
        !Array.isArray(shopItems) ||
        !shopItems.every((item) => item && typeof item.asset_key === 'string')
      ) {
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

  /** Refresh the student's XP and owned items. */
  const loadAccount = useCallback(async function loadAccount() {
    try {
      const [profile, inventory] = await Promise.all([
        api.get<{ current_xp: number; unlimited_xp: boolean }>('/auth/profile/'),
        api.get<InventoryItem[] | { results: InventoryItem[] }>('/inventory/'),
      ]);
      const owned = Array.isArray(inventory.data) ? inventory.data : inventory.data.results;

      if (
        !Array.isArray(owned) ||
        !owned.every((entry) => entry && entry.item && typeof entry.item.id === 'string')
      ) {
        throw new Error('Invalid inventory response');
      }

      setXp(profile.data.current_xp);
      setUnlimitedXp(profile.data.unlimited_xp);
      setOwnedIds(owned.map((entry) => entry.item.id));
      setAccountReady(true);
    } catch {
      setAccountReady(false);
    }
  }, []);

  /** Complete a confirmed purchase, then refresh the account balance. */
  async function buyItem(item: ShopItem) {
    if (
      buying ||
      !accountReady ||
      ownedIds.includes(item.id) ||
      (!unlimitedXp && (xp === null || xp < item.xp_cost))
    )
      return;
    setBuying(item.id);

    try {
      await api.post('/shop/buy/', { item_id: item.id });
      setOwnedIds((current) => [...new Set([...current, item.id])]);
      if (!unlimitedXp) setXp((current) => (current === null ? null : current - item.xp_cost));
      await loadAccount();
    } catch (requestError: any) {
      Alert.alert('Purchase failed', requestError.response?.data?.error || 'Please try again.');
    } finally {
      setBuying(null);
    }
  }

  /** Ask for confirmation before charging XP for an item. */
  function confirmPurchase(item: ShopItem) {
    const note = item.asset_key.startsWith('name-color-')
      ? ' This color will be applied to your name automatically.'
      : frameKeys.includes(item.asset_key)
      ? ' It will be applied to your avatar automatically.'
      : item.asset_key.startsWith('shop-avatar-')
      ? ' It will become your active avatar automatically.'
      : bannerKeys.includes(item.asset_key)
      ? ' Equip it from your profile after purchase.'
      : '';

    Alert.alert('Buy this item?', `${shopItemName(item)} costs ${item.xp_cost} XP.${note}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Buy', onPress: () => buyItem(item) },
    ]);
  }

  /** Select a new category and reset its item scroll position. */
  function changeCategory(nextCategory: ShopCategory) {
    setCategory(nextCategory);
  }

  /** Reset the category and refresh account details when this tab opens. */
  const handleFocus = useCallback(
    function handleFocus() {
      setCategory('frames');
      loadAccount();
      loadCatalog();
    },
    [loadAccount, loadCatalog],
  );

  useFocusEffect(handleFocus);

  const visibleItems = getVisibleItems(items, category);
  const balanceLabel = accountReady
    ? unlimitedXp
      ? 'Unlimited XP'
      : `${xp?.toLocaleString()} XP`
    : loading
    ? 'Loading XP…'
    : 'XP unavailable';

  return (
    <View style={styles.screen}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <View style={styles.shopToolbar}>
          <View
            accessible
            accessibilityLabel={`Experience balance: ${balanceLabel}`}
            accessibilityLiveRegion="polite"
            style={styles.balance}
          >
            <MaterialIcons name="stars" size={18} color="#865022" />
            <Text testID="shop-xp-balance" style={styles.balanceText}>
              {balanceLabel}
            </Text>
          </View>
        </View>
        <View style={styles.viewport} onLayout={handleViewportLayout}>
          <View
            testID="fixed-shop-frame"
            style={[styles.background, { width: shopWidth, height: frameHeight }]}
          >
            <View pointerEvents="none" style={styles.frameLayer}>
              <ShopArtwork layout={{ width: shopWidth, height: naturalHeight }} />
            </View>
            <View
              style={[
                styles.stallInterior,
                {
                  height: frameHeight,
                  paddingTop: headerHeight,
                  paddingHorizontal: shopWidth * SHOP_ARTWORK.contentInset,
                  paddingBottom: footerHeight,
                },
              ]}
            >
              <ShopTabs category={category} onChange={changeCategory} />

              <ScrollView
                key={category}
                style={styles.catalogViewport}
                contentContainerStyle={styles.catalogContent}
                showsVerticalScrollIndicator
              >
                {loading ? (
                  <ShopLoadingGrid
                    category={category}
                    height={productHeight}
                    previewHeight={previewHeight}
                  />
                ) : error || visibleItems.length === 0 ? (
                  <ShopMessage
                    error={error}
                    onRetry={() => {
                      void loadCatalog();
                      void loadAccount();
                    }}
                  />
                ) : (
                  <ShopItemGrid
                    items={visibleItems}
                    height={productHeight}
                    previewHeight={previewHeight}
                    previewWidth={previewWidth}
                    ownedIds={ownedIds}
                    xp={xp}
                    unlimitedXp={unlimitedXp}
                    accountReady={accountReady}
                    buying={buying}
                    onPurchase={confirmPurchase}
                    onPreview={setPreviewItem}
                  />
                )}
              </ScrollView>
            </View>
          </View>
        </View>
        <Modal
          visible={previewItem !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setPreviewItem(null)}
        >
          {previewItem ? (
            <View style={styles.previewOverlay}>
              <TouchableOpacity
                activeOpacity={1}
                accessibilityLabel="Close item preview"
                onPress={() => setPreviewItem(null)}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.previewModal}>
                <View style={styles.previewModalHeader}>
                  <Text style={styles.previewModalTitle}>{shopItemName(previewItem)}</Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Close preview"
                    onPress={() => setPreviewItem(null)}
                    style={styles.previewClose}
                  >
                    <MaterialIcons name="close" size={23} color="#6C3D24" />
                  </TouchableOpacity>
                </View>
                <View style={[
                  styles.previewStage,
                  bannerKeys.includes(previewItem.asset_key) && styles.previewStageBanner,
                ]}>
                  {frameKeys.includes(previewItem.asset_key) ? (
                    <AvatarBorderPreview borderAssetKey={previewItem.asset_key} size={220} />
                  ) : (
                    <ProfileBannerImage assetKey={previewItem.asset_key} style={styles.previewModalBanner} />
                  )}
                </View>
                <Text style={styles.previewPrice}>
                  {ownedIds.includes(previewItem.id) ? 'Owned' : `${previewItem.xp_cost} XP`}
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={ownedIds.includes(previewItem.id) || buying !== null || !accountReady || (!unlimitedXp && (xp === null || xp < previewItem.xp_cost))}
                  onPress={() => {
                    const item = previewItem;
                    setPreviewItem(null);
                    confirmPurchase(item);
                  }}
                  style={[
                    styles.previewAction,
                    (ownedIds.includes(previewItem.id) || buying !== null || !accountReady || (!unlimitedXp && (xp === null || xp < previewItem.xp_cost))) && styles.previewActionDisabled,
                  ]}
                >
                  <MaterialIcons name={ownedIds.includes(previewItem.id) ? 'check' : 'stars'} size={20} color="#4F2E17" />
                  <Text style={styles.previewActionText}>
                    {ownedIds.includes(previewItem.id) ? 'Already owned' : 'Buy item'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </Modal>
      </SafeAreaView>
    </View>
  );
}

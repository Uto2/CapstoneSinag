import React, { useCallback, useEffect, useState } from 'react';
import { Alert, LayoutChangeEvent, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import api from '../../lib/api';
import { frameKeys } from '../../components/AvatarWithBorder';
import { bannerKeys } from '../../components/ProfileBannerImage';
import { InventoryItem, ShopCategory, ShopItem } from '../../components/shop/shop-types';
import { styles } from '../../components/shop/shop-styles';
import {
  SHOP_ARTWORK, ShopArtwork, ShopItemGrid, ShopLoadingGrid, ShopMessage,
  ShopPagination, ShopPreviewModal, ShopTabs,
} from '../../components/shop/ShopUI';

const ITEMS_PER_PAGE = 9;
const GRID_ROWS = 3;
const ROW_GAP = 8;

/** Filter catalog items for a category and feature banners first. */
function getVisibleItems(items: ShopItem[], category: ShopCategory): ShopItem[] {
  const filtered = items.filter(item => {
    const isFrame = frameKeys.includes(item.asset_key);
    const isBanner = bannerKeys.includes(item.asset_key);

    switch (category) {
      case 'featured': return true;
      case 'frames': return isFrame;
      case 'banners': return isBanner;
      case 'avatar': return item.item_type === 'avatar' && !isFrame;
      case 'styles': return (item.item_type === 'theme' || item.item_type === 'title') && !isFrame && !isBanner;
    }
  });

  if (category === 'featured') {
    filtered.sort((a, b) => Number(bannerKeys.includes(b.asset_key)) - Number(bannerKeys.includes(a.asset_key)));
  }

  return filtered;
}

/** Own the shop data and actions while smaller components render the UI. */
export default function ShopScreen() {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const [viewport, setViewport] = useState({ width: screenWidth, height: screenHeight - 120 });
  const [category, setCategory] = useState<ShopCategory>('featured');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [previewItem, setPreviewItem] = useState<ShopItem | null>(null);
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [xp, setXp] = useState<number | null>(null);
  const [unlimitedXp, setUnlimitedXp] = useState(false);
  const [accountReady, setAccountReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [buying, setBuying] = useState<string | null>(null);

  // The sign, awning, and bottom rail keep their proportions; only the cream panel stretches.
  const artworkWidth = viewport.width * 1.06;
  const artworkLeft = (viewport.width - artworkWidth) / 2;
  const naturalHeight = artworkWidth * SHOP_ARTWORK.height / SHOP_ARTWORK.width;
  const headerHeight = naturalHeight * SHOP_ARTWORK.headerRatio;
  const footerHeight = naturalHeight * SHOP_ARTWORK.footerRatio;
  const middleHeight = Math.max(1, viewport.height - headerHeight - footerHeight);
  const middleImageHeight = middleHeight / (1 - SHOP_ARTWORK.headerRatio - SHOP_ARTWORK.footerRatio);
  const tabsTop = headerHeight + 8;
  const contentTop = tabsTop + 54;
  const contentBottom = footerHeight + 45;
  const contentHeight = viewport.height - contentTop - contentBottom;

  // Three columns and three rows show nine items without hiding the preview.
  const productHeight = Math.max(90, Math.floor((contentHeight - (GRID_ROWS - 1) * ROW_GAP) / GRID_ROWS));
  const previewHeight = Math.max(28, productHeight - 62);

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

  /** Refresh the student's XP and owned items. */
  const loadAccount = useCallback(async function loadAccount() {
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
    } catch {
      setAccountReady(false);
    }
  }, []);

  /** Complete a confirmed purchase, then refresh the account balance. */
  async function buyItem(item: ShopItem) {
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
  }

  /** Ask for confirmation before charging XP for an item. */
  function confirmPurchase(item: ShopItem) {
    const note = frameKeys.includes(item.asset_key)
      ? ' It will be applied to your avatar automatically.'
      : bannerKeys.includes(item.asset_key)
        ? ' Equip it from your profile after purchase.'
        : '';

    Alert.alert('Buy this item?', `${item.name} costs ${item.xp_cost} XP.${note}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Buy', onPress: () => buyItem(item) },
    ]);
  }

  /** Select a new category and return to its first page. */
  function changeCategory(nextCategory: ShopCategory) {
    setCategory(nextCategory);
    setPage(0);
  }

  /** Reset the category and refresh account details when this tab opens. */
  const handleFocus = useCallback(function handleFocus() {
    setCategory('featured');
    loadAccount();
  }, [loadAccount]);

  // The tab mounts early, so start loading the catalog before the first visit.
  useEffect(() => { loadCatalog(); }, [loadCatalog]);
  useFocusEffect(handleFocus);

  const visibleItems = getVisibleItems(items, category);
  const pageCount = Math.max(1, Math.ceil(visibleItems.length / ITEMS_PER_PAGE));
  const pageItems = visibleItems.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE);
  const previewOwned = previewItem !== null && ownedIds.includes(previewItem.id);
  const previewAffordable = unlimitedXp || (xp !== null && previewItem !== null && xp >= previewItem.xp_cost);

  // Keep the selected page valid if the item list becomes shorter.
  useEffect(() => {
    if (page >= pageCount) setPage(pageCount - 1);
  }, [page, pageCount]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.viewport} onLayout={handleViewportLayout}>
        <View style={[styles.background, { width: viewport.width, height: viewport.height }]}>
          <ShopArtwork layout={{
            width: viewport.width,
            height: viewport.height,
            artworkWidth,
            artworkLeft,
            naturalHeight,
            headerHeight,
            middleHeight,
            middleImageHeight,
            footerHeight,
          }} />

          <ShopTabs category={category} top={tabsTop} onChange={changeCategory} />

          <View style={[styles.content, { top: contentTop, bottom: contentBottom }]}>
            {loading ? (
              <ShopLoadingGrid category={category} height={productHeight} previewHeight={previewHeight} />
            ) : error || visibleItems.length === 0 ? (
              <ShopMessage error={error} onRetry={loadCatalog} />
            ) : (
              <>
                <ShopItemGrid
                  items={pageItems}
                  height={productHeight}
                  previewHeight={previewHeight}
                  ownedIds={ownedIds}
                  xp={xp}
                  unlimitedXp={unlimitedXp}
                  accountReady={accountReady}
                  buying={buying}
                  onPreview={setPreviewItem}
                  onPurchase={confirmPurchase}
                />
                <ShopPagination page={page} pageCount={pageCount} onChange={setPage} />
              </>
            )}
          </View>

        </View>
      </View>

      <ShopPreviewModal
        item={previewItem}
        owned={previewOwned}
        affordable={previewAffordable}
        accountReady={accountReady}
        buying={buying}
        onClose={() => setPreviewItem(null)}
        onPurchase={confirmPurchase}
      />
    </SafeAreaView>
  );
}

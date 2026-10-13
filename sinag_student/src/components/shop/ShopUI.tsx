import React from 'react';
import {
  ActivityIndicator, Image, ImageBackground, Modal, Pressable, ScrollView,
  StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { AvatarBorderPreview, frameKeys } from '../AvatarWithBorder';
import ProfileBannerImage, { bannerKeys } from '../ProfileBannerImage';
import { SHOP_CATEGORIES, ShopCategory, ShopItem } from './shop-types';
import { styles } from './shop-styles';

const shopFrame = require('../../../assets/images/shop-transparent-frame.png');

// Source image proportions keep the sign, awning, and bottom rail undistorted.
export const SHOP_ARTWORK = {
  width: 948,
  height: 1659,
  headerRatio: 0.285,
  footerRatio: 0.067,
} as const;

const icons: Record<ShopItem['item_type'], keyof typeof MaterialIcons.glyphMap> = {
  avatar: 'face',
  theme: 'palette',
  title: 'workspace-premium',
};

type ArtworkLayout = {
  width: number;
  height: number;
  artworkWidth: number;
  artworkLeft: number;
  naturalHeight: number;
  headerHeight: number;
  middleHeight: number;
  middleImageHeight: number;
  footerHeight: number;
};

/** Draw the fixed shop header and counter around a stretchable middle panel. */
export function ShopArtwork({ layout }: { layout: ArtworkLayout }) {
  const {
    width, height, artworkWidth, artworkLeft, naturalHeight,
    headerHeight, middleHeight, middleImageHeight, footerHeight,
  } = layout;

  return (
    <View pointerEvents="none" style={[styles.background, { width, height }]}>
      <View style={[styles.artSlice, { top: 0, height: headerHeight }]}>
        <Image source={shopFrame} style={{ width: artworkWidth, height: naturalHeight, left: artworkLeft }} />
      </View>

      <View style={[styles.artSlice, { top: headerHeight, height: middleHeight }]}>
        <Image
          source={shopFrame}
          resizeMode="stretch"
          style={{ width: artworkWidth, height: middleImageHeight, left: artworkLeft, top: -middleImageHeight * SHOP_ARTWORK.headerRatio }}
        />
      </View>

      <View style={[styles.artSlice, { bottom: 0, height: footerHeight }]}>
        <Image
          source={shopFrame}
          style={{ width: artworkWidth, height: naturalHeight, left: artworkLeft, top: -naturalHeight * (1 - SHOP_ARTWORK.footerRatio) }}
        />
      </View>
    </View>
  );
}

/** Show the shop categories and tell the screen when the selection changes. */
export function ShopTabs({
  category, top, onChange,
}: {
  category: ShopCategory;
  top: number;
  onChange: (category: ShopCategory) => void;
}) {
  return (
    <View style={[styles.tabsWrap, { top }]}>
      <View style={styles.tabs}>
        {SHOP_CATEGORIES.map(option => (
          <TouchableOpacity
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: category === option.value }}
            onPress={() => onChange(option.value)}
            style={[styles.tab, category === option.value && styles.activeTab]}
          >
            <Text style={[styles.tabText, category === option.value && styles.activeTabText]}>
              {option.label}
            </Text>
            {category === option.value && <View style={styles.tabUnderline} />}
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

/** Return the short item category shown beneath each product name. */
function getItemTypeLabel(item: ShopItem) {
  if (frameKeys.includes(item.asset_key)) return 'Avatar frame';
  if (bannerKeys.includes(item.asset_key)) return 'Profile banner';
  if (item.item_type === 'title') return 'Profile title';
  return item.item_type;
}

/** Give known cosmetics a recognizable thumbnail instead of a generic icon. */
function CosmeticArtwork({ item, size }: { item: ShopItem; size: number }) {
  if (item.asset_key === 'gold_border.png') {
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: Math.max(3, size * 0.12), borderColor: '#E5A52B', backgroundColor: '#FFF7DD', alignItems: 'center', justifyContent: 'center' }}>
        <MaterialIcons name="person" size={size * 0.55} color="#A96526" />
      </View>
    );
  }

  if (item.asset_key === '#39FF14') {
    return (
      <View style={{ paddingHorizontal: size * 0.2, borderRadius: size * 0.2, backgroundColor: '#17391E' }}>
        <Text style={{ color: '#39FF14', fontSize: size * 0.65, fontWeight: '900' }}>Aa</Text>
      </View>
    );
  }

  if (item.asset_key === 'owl_avatar.png') {
    return <Text style={{ fontSize: size * 0.9, lineHeight: size }}>🦉</Text>;
  }

  return (
    <View style={[styles.iconPreview, { width: size, height: size, borderRadius: size / 3 }]}>
      <MaterialIcons name={icons[item.item_type]} size={size * 0.75} color="#FFD768" />
    </View>
  );
}

/** Render the right preview for a frame, banner, or generic shop item. */
function ItemPreview({ item, height }: { item: ShopItem; height: number }) {
  const isFrame = frameKeys.includes(item.asset_key);
  const isBanner = bannerKeys.includes(item.asset_key);

  return (
    <View style={[styles.preview, isBanner ? styles.bannerPreview : styles.iconPreviewContainer]}>
      {isFrame ? (
        <AvatarBorderPreview borderAssetKey={item.asset_key} size={Math.min(48, height - 4)} />
      ) : isBanner ? (
        <ProfileBannerImage assetKey={item.asset_key} contentFit="cover" style={styles.bannerImage} />
      ) : (
        <CosmeticArtwork item={item} size={Math.min(32, height - 4)} />
      )}
    </View>
  );
}

type ItemCardProps = {
  item: ShopItem;
  height: number;
  previewHeight: number;
  owned: boolean;
  affordable: boolean;
  accountReady: boolean;
  buying: boolean;
  purchaseInProgress: boolean;
  onPreview: (item: ShopItem) => void;
  onPurchase: (item: ShopItem) => void;
};

/** Keep the artwork, name, and buy button inside one compact wooden card. */
function ShopItemCard({
  item, height, previewHeight, owned, affordable, accountReady,
  buying, purchaseInProgress, onPreview, onPurchase,
}: ItemCardProps) {
  const disabled = !accountReady || owned || !affordable || purchaseInProgress;
  const isBanner = bannerKeys.includes(item.asset_key);

  /** Stop the purchase tap from opening the item preview behind it. */
  function handlePurchase(event: { stopPropagation: () => void }) {
    event.stopPropagation();
    onPurchase(item);
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Preview ${item.name}`}
      onPress={() => onPreview(item)}
      style={[styles.card, { height, marginBottom: 0 }]}
    >
      <View style={styles.previewWrapper}>
        <ItemPreview item={item} height={previewHeight} />
      </View>

      <View style={styles.cardBody}>
        <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1} style={styles.itemName}>
          {item.name}
        </Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.itemType}>
          {getItemTypeLabel(item)}
        </Text>
        <TouchableOpacity
          disabled={disabled}
          onPress={handlePurchase}
          style={[styles.buyButton, disabled && styles.disabledButton]}
        >
          {buying ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              {!owned && <MaterialIcons name="stars" size={12} color={affordable ? '#FFFFFF' : '#8A7B68'} />}
              <Text style={[styles.buyButtonText, disabled && styles.disabledText]}>
                {owned ? 'Owned' : `${item.xp_cost} XP`}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </Pressable>
  );
}

/** Fill all nine card slots while the catalog is loading. */
export function ShopLoadingGrid({ category, height, previewHeight }: {
  category: ShopCategory;
  height: number;
  previewHeight: number;
}) {
  return (
    <View style={styles.shelf}>
      <View style={styles.grid}>
        {Array.from({ length: 9 }, (_, index) => {
          const isFrame = category === 'frames' || (category === 'featured' && index % 2 === 0);
          return (
            <View key={index} style={[styles.skeletonCard, { height, marginBottom: 0 }]}>
              <View style={styles.previewWrapper}>
                <View style={[styles.preview, isFrame ? styles.iconPreviewContainer : styles.bannerPreview]}>
                  {isFrame ? <View style={styles.skeletonFrame} /> : (
                    <View style={styles.skeletonIcon}>
                      <MaterialIcons name={category === 'avatar' ? 'face' : 'palette'} size={17} color="#FFE0A3" />
                    </View>
                  )}
                </View>
              </View>
              <View style={styles.cardBody}>
                <View style={styles.skeletonName} />
                <View style={styles.skeletonName2} />
                <View style={styles.skeletonButton} />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Display the current page of products in a three-column grid. */
export function ShopItemGrid({
  items, height, previewHeight, ownedIds, xp, unlimitedXp,
  accountReady, buying, onPreview, onPurchase,
}: {
  items: ShopItem[];
  height: number;
  previewHeight: number;
  ownedIds: string[];
  xp: number | null;
  unlimitedXp: boolean;
  accountReady: boolean;
  buying: string | null;
  onPreview: (item: ShopItem) => void;
  onPurchase: (item: ShopItem) => void;
}) {
  return (
    <View style={styles.shelf}>
      <View style={styles.grid}>
        {items.map(item => (
          <ShopItemCard
            key={item.id}
            item={item}
            height={height}
            previewHeight={previewHeight}
            owned={ownedIds.includes(item.id)}
            affordable={unlimitedXp || (xp !== null && xp >= item.xp_cost)}
            accountReady={accountReady}
            buying={buying === item.id}
            purchaseInProgress={buying !== null}
            onPreview={onPreview}
            onPurchase={onPurchase}
          />
        ))}
      </View>
    </View>
  );
}

/** Show a retry action or the empty category message. */
export function ShopMessage({ error, onRetry }: { error: boolean; onRetry: () => void }) {
  if (error) {
    return (
      <TouchableOpacity onPress={onRetry} style={styles.center}>
        <MaterialIcons name="refresh" size={30} color="#F6B800" />
        <Text style={styles.message}>Could not load the shop. Tap to retry.</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.center}>
      <MaterialIcons name="inventory-2" size={32} color="#B7AE95" />
      <Text style={styles.message}>No items in this category yet.</Text>
    </View>
  );
}

/** Navigate between pages without moving outside the available page range. */
export function ShopPagination({ page, pageCount, onChange }: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
}) {
  return (
    <View style={styles.pagination}>
      <TouchableOpacity
        accessibilityLabel="Previous shop page"
        disabled={page === 0}
        onPress={() => onChange(Math.max(0, page - 1))}
        style={[styles.pageButton, page === 0 && styles.pageButtonDisabled]}
      >
        <MaterialIcons name="chevron-left" size={24} color={page === 0 ? '#A99578' : '#FFFFFF'} />
      </TouchableOpacity>

      <View style={styles.pageLabel}>
        <Text style={styles.pageLabelText}>Page {page + 1} of {pageCount}</Text>
      </View>

      <TouchableOpacity
        accessibilityLabel="Next shop page"
        disabled={page >= pageCount - 1}
        onPress={() => onChange(Math.min(pageCount - 1, page + 1))}
        style={[styles.pageButton, page >= pageCount - 1 && styles.pageButtonDisabled]}
      >
        <MaterialIcons name="chevron-right" size={24} color={page >= pageCount - 1 ? '#A99578' : '#FFFFFF'} />
      </TouchableOpacity>
    </View>
  );
}

/** Show a larger item preview and its purchase state. */
export function ShopPreviewModal({
  item, owned, affordable, accountReady, buying, onClose, onPurchase,
}: {
  item: ShopItem | null;
  owned: boolean;
  affordable: boolean;
  accountReady: boolean;
  buying: string | null;
  onClose: () => void;
  onPurchase: (item: ShopItem) => void;
}) {
  const disabled = !accountReady || owned || !affordable;

  return (
    <Modal visible={item !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close item preview" accessibilityRole="button" onPress={onClose} />
        {item && (
          <ImageBackground source={cardBg} style={styles.modalCard} resizeMode="stretch" accessibilityViewIsModal>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close item preview" onPress={onClose} style={styles.modalClose}>
              <MaterialIcons name="close" size={24} color="#744519" />
            </TouchableOpacity>

            <ScrollView contentContainerStyle={styles.modalContent}>
              <Text style={styles.modalHeading}>Item preview</Text>
              <View style={styles.modalPreview}>
                {frameKeys.includes(item.asset_key) ? (
                  <AvatarBorderPreview borderAssetKey={item.asset_key} size={140} />
                ) : bannerKeys.includes(item.asset_key) ? (
                  <ProfileBannerImage assetKey={item.asset_key} contentFit="contain" style={{ width: '100%', height: 140 }} />
                ) : (
                  <CosmeticArtwork item={item} size={88} />
                )}
              </View>

              <Text style={styles.modalName}>{item.name}</Text>
              <Text style={styles.modalType}>{getItemTypeLabel(item)}</Text>

              <TouchableOpacity
                accessibilityRole="button"
                disabled={disabled || buying !== null}
                onPress={() => onPurchase(item)}
                style={[styles.modalBuy, disabled && styles.disabledButton]}
              >
                {buying === item.id ? <ActivityIndicator color="#FFFFFF" /> : (
                  <Text style={[styles.modalBuyText, disabled && styles.disabledText]}>
                    {owned ? 'Owned' : `Buy · ${item.xp_cost} XP`}
                  </Text>
                )}
              </TouchableOpacity>

              {!owned && (
                <Text style={styles.modalType}>
                  {!accountReady ? 'Account details unavailable. Please try again.' :
                    !affordable ? 'You need more XP to buy this item.' :
                      'Confirm your purchase on the next step.'}
                </Text>
              )}
            </ScrollView>
          </ImageBackground>
        )}
      </View>
    </Modal>
  );
}

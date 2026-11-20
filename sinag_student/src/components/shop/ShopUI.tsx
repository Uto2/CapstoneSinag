import { NAME_COLORS } from '../../lib/nameStyles';
import React from 'react';
import {
  ActivityIndicator, Image, Text, TouchableOpacity, View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { AvatarBorderPreview, frameKeys } from '../AvatarWithBorder';
import ProfileBannerImage, { bannerKeys } from '../ProfileBannerImage';
import { StudentAvatarPortrait } from '../StudentAvatar';
import { SHOP_CATEGORIES, ShopCategory, ShopItem, shopItemName } from './shop-types';
import { styles } from './shop-styles';

const shopFrame = require('../../../assets/images/shop-frame-rounded-sign.png');

// Source image proportions keep the sign, awning, and bottom rail undistorted.
export const SHOP_ARTWORK = {
  width: 948,
  height: 1659,
  headerRatio: 0.32,
  footerRatio: 0.12,
  contentInset: 0.15,
} as const;

const icons: Record<ShopItem['item_type'], keyof typeof MaterialIcons.glyphMap> = {
  avatar: 'face',
  theme: 'palette',
  title: 'workspace-premium',
};

type ArtworkLayout = {
  width: number;
  height: number;
};

/** Scale the complete artwork uniformly, preserving the original proportions. */
export function ShopArtwork({ layout }: { layout: ArtworkLayout }) {
  return (
    <View pointerEvents="none" style={[styles.background, layout]}>
      <Image source={shopFrame} resizeMode="contain" style={layout} />
    </View>
  );
}

/** Show the shop categories and tell the screen when the selection changes. */
export function ShopTabs({
  category, top, onChange,
}: {
  category: ShopCategory;
  top?: number;
  onChange: (category: ShopCategory) => void;
}) {
  return (
    <View style={[styles.tabsWrap, top !== undefined && { top }]}>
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

/** Give known cosmetics a recognizable thumbnail instead of a generic icon. */
function CosmeticArtwork({ item, size }: { item: ShopItem; size: number }) {
  if (NAME_COLORS[item.asset_key]) {
    return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF7E8', borderRadius: 12 }}>
      <Text style={{ color: NAME_COLORS[item.asset_key], fontSize: size * 0.6, fontWeight: '900' }}>Aa</Text>
    </View>;
  }
  const shopAvatar = item.asset_key.match(/^shop-avatar-(\d{1,2})$/);
  if (shopAvatar) {
    return <StudentAvatarPortrait avatarId={Number(shopAvatar[1])} size={size} />;
  }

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


  return (
    <View style={[styles.iconPreview, { width: size, height: size, borderRadius: size / 3 }]}>
      <MaterialIcons name={icons[item.item_type]} size={size * 0.75} color="#FFD768" />
    </View>
  );
}

/** Render the right preview for a frame, banner, or generic shop item. */
export function ItemPreview({ item, height, width }: { item: ShopItem; height: number; width: number }) {
  const isFrame = frameKeys.includes(item.asset_key);
  const isBanner = bannerKeys.includes(item.asset_key);

  return (
    <View style={[styles.preview, isBanner ? styles.bannerPreview : styles.iconPreviewContainer]}>
      {isFrame ? (
        <AvatarBorderPreview borderAssetKey={item.asset_key} size={Math.max(16, Math.min(112, height - 6, width - 4))} />
      ) : isBanner ? (
        <ProfileBannerImage assetKey={item.asset_key} style={styles.bannerImage} />
      ) : (
        <CosmeticArtwork item={item} size={Math.max(16, Math.min(72, height - 12, width - 4))} />
      )}
    </View>
  );
}

type ItemCardProps = {
  item: ShopItem;
  height: number;
  previewHeight: number;
  previewWidth: number;
  owned: boolean;
  affordable: boolean;
  accountReady: boolean;
  buying: boolean;
  purchaseInProgress: boolean;
  onPurchase: (item: ShopItem) => void;
  onPreview: (item: ShopItem) => void;
};

/** Keep the artwork, name, and buy button inside one compact wooden card. */
function ShopItemCard({
  item, height, previewHeight, previewWidth, owned, affordable, accountReady,
  buying, purchaseInProgress, onPurchase, onPreview,
}: ItemCardProps) {
  const disabled = !accountReady || owned || !affordable || purchaseInProgress;
  const hasLargePreview = frameKeys.includes(item.asset_key) || bannerKeys.includes(item.asset_key);
  return (
    <View testID="shop-item-card" style={[styles.card, { height, marginBottom: 0 }]}>

      <View style={styles.cardInset}>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => hasLargePreview ? onPreview(item) : onPurchase(item)}
        accessibilityRole="button"
        accessibilityLabel={hasLargePreview ? `Preview ${shopItemName(item)}` : `View ${shopItemName(item)}`}
        style={[styles.previewWrapper, { height: previewHeight }]}
      >
        <ItemPreview item={item} height={previewHeight} width={previewWidth} />
      </TouchableOpacity>

      <View style={styles.cardBody}>
        <Text numberOfLines={2} ellipsizeMode="tail" maxFontSizeMultiplier={1} style={styles.itemName}>
          {shopItemName(item)}
        </Text>
        <TouchableOpacity
          hitSlop={{ top: 7, bottom: 7 }}
          disabled={disabled}
          onPress={() => onPurchase(item)}
          accessibilityRole="button"
          accessibilityLabel={owned ? `${shopItemName(item)}, owned` : `Buy ${shopItemName(item)} for ${item.xp_cost} XP`}
          style={[styles.buyButton, disabled && styles.disabledButton, owned && styles.ownedButton]}
        >
          {buying ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <MaterialIcons name={owned ? 'check' : 'stars'} size={12} color={owned ? '#5F694A' : affordable ? '#75451F' : '#8A7B68'} />
              <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={[styles.buyButtonText, disabled && styles.disabledText, owned && styles.ownedText]}>
                {owned ? 'Owned' : `${item.xp_cost} XP`}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>
      </View>
    </View>
  );
}

/** Fill the two shelves while the catalog is loading. */
export function ShopLoadingGrid({ category, height, previewHeight }: {
  category: ShopCategory;
  height: number;
  previewHeight: number;
}) {
  return (
    <View style={styles.shelf}>
      <View style={styles.grid}>
        {Array.from({ length: 9 }, (_, index) => {
          const isFrame = category === 'frames';
          return (
            <View key={index} style={[styles.skeletonCard, { height, marginBottom: 0 }]}>
              <View style={[styles.previewWrapper, { height: previewHeight }]}>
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
  items, height, previewHeight, previewWidth, ownedIds, xp, unlimitedXp,
  accountReady, buying, onPurchase, onPreview,
}: {
  items: ShopItem[];
  height: number;
  previewHeight: number;
  previewWidth: number;
  ownedIds: string[];
  xp: number | null;
  unlimitedXp: boolean;
  accountReady: boolean;
  buying: string | null;
  onPurchase: (item: ShopItem) => void;
  onPreview: (item: ShopItem) => void;
}) {
  return (
    <View style={styles.shelf}>
      {Array.from({ length: Math.ceil(items.length / 3) }, (_, index) => items.slice(index * 3, index * 3 + 3)).map((row, index) => <View key={index} style={styles.productRow}>
        {row.map(item => (
          <ShopItemCard
            key={item.id}
            item={item}
            height={height}
            previewHeight={previewHeight}
            previewWidth={previewWidth}
            owned={ownedIds.includes(item.id)}
            affordable={unlimitedXp || (xp !== null && xp >= item.xp_cost)}
            accountReady={accountReady}
            buying={buying === item.id}
            purchaseInProgress={buying !== null}
            onPurchase={onPurchase}
            onPreview={onPreview}
          />
        ))}
      </View>)}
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


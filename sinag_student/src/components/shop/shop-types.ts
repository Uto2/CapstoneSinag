export type ShopItem = {
  id: string;
  name: string;
  item_type: 'avatar' | 'theme' | 'title';
  xp_cost: number;
  asset_key: string;
};

export type InventoryItem = {
  id: string;
  is_equipped: boolean;
  item: ShopItem;
};

export type ShopCategory = 'frames' | 'banners' | 'avatar' | 'styles';

export const SHOP_CATEGORIES: { value: ShopCategory; label: string }[] = [
  { value: 'frames', label: 'Frames' },
  { value: 'banners', label: 'Banners' },
  { value: 'avatar', label: 'Avatars' },
  { value: 'styles', label: 'Styles' },
];

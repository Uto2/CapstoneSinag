import React from 'react';
import { Image } from 'expo-image';
import { ImageStyle, StyleProp } from 'react-native';

const images: Record<string, number> = {
  'profile-banner-crystal-dream': require('../../assets/images/banner-crystal-dream.png'),
  'profile-banner-peach-garden': require('../../assets/images/banner-peach-garden.png'),
  'profile-banner-shooting-stars': require('../../assets/images/banner-shooting-stars.png'),
  'profile-banner-ocean-shell': require('../../assets/images/banner-ocean-shell.png'),
  'profile-banner-scarlet-lantern': require('../../assets/images/banner-scarlet-lantern.png'),
  'profile-banner-jade-mountains': require('../../assets/images/banner-jade-mountains.png'),
  'profile-banner-twilight-pillars': require('../../assets/images/banner-twilight-pillars.png'),
  'profile-banner-violet-palace': require('../../assets/images/banner-violet-palace.png'),
  'profile-banner-pastel-festival': require('../../assets/images/banner-pastel-festival.png'),
  'profile-banner-golden-lantern': require('../../assets/images/banner-golden-lantern.png'),
  'profile-banner-paper-friends': require('../../assets/images/banner-paper-friends.png'),
  'profile-banner-frogs': require('../../assets/images/banner-frogs.jpg'),
};

export const bannerKeys = Object.keys(images);
// Only active artwork can be displayed or selected.
export const selectableBannerKeys = bannerKeys.filter(
  key => key !== 'profile-banner-cats' && key !== 'profile-banner-snack',
);

/** Render a local profile banner with the requested crop behavior. */
export default function ProfileBannerImage({ assetKey, style, contentFit = 'cover' }: {
  assetKey: string;
  style?: StyleProp<ImageStyle>;
  contentFit?: 'cover' | 'contain';
}) {
  const source = images[assetKey];
  return source ? <Image source={source} contentFit={contentFit} cachePolicy="memory-disk" transition={0} pointerEvents="none" style={style} /> : null;
}

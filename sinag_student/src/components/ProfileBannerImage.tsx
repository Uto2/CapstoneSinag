import React from 'react';
import { Image } from 'expo-image';
import { ImageStyle, StyleProp } from 'react-native';

const images: Record<string, number> = {
  'profile-banner-snack': require('../../assets/images/banner-snack.jpg'),
  'profile-banner-cats': require('../../assets/images/banner-cats.jpg'),
  'profile-banner-frogs': require('../../assets/images/banner-frogs.jpg'),
};

export const bannerKeys = Object.keys(images);

/** Render a local profile banner with the requested crop behavior. */
export default function ProfileBannerImage({ assetKey, style, contentFit = 'cover' }: {
  assetKey: string;
  style?: StyleProp<ImageStyle>;
  contentFit?: 'cover' | 'contain';
}) {
  const source = images[assetKey];
  return source ? <Image key={assetKey} source={source} contentFit={contentFit} pointerEvents="none" style={style} /> : null;
}

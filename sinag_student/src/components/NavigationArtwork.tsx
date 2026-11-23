import React from 'react';
import { Image, View } from 'react-native';

const artwork = require('../../assets/images/nav-icons-shop-theme.png');
const sheet = { width: 1536, height: 1024 };

// Bounds in the selected sheet, including a little breathing room around each icon.
// Render the original image through a clipped window; no image is stretched.
const regions = {
  library: { x: 60, y: 72, width: 448, height: 424 },
  ranks: { x: 520, y: 56, width: 490, height: 450 },
  skills: { x: 1036, y: 34, width: 474, height: 472 },
  profile: { x: 55, y: 520, width: 435, height: 430 },
  shop: { x: 540, y: 516, width: 452, height: 438 },
  home: { x: 1035, y: 536, width: 475, height: 424 },
} as const;

export type NavigationArtworkName = keyof typeof regions;

export const NAV_ARTWORK_SOURCE = artwork;

export default function NavigationArtwork({ name, size }: { name: NavigationArtworkName; size: number }) {
  const region = regions[name];
  const scale = size / Math.max(region.width, region.height);
  const width = region.width * scale;
  const height = region.height * scale;

  return (
    <View pointerEvents="none" accessible={false} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width, height, overflow: 'hidden' }}>
        <Image
          source={artwork}
          accessible={false}
          fadeDuration={0}
          resizeMode="contain"
          style={{ position: 'absolute', width: sheet.width * scale, height: sheet.height * scale, left: -region.x * scale, top: -region.y * scale }}
        />
      </View>
    </View>
  );
}

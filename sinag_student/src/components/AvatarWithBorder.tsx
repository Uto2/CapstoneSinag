import React from 'react';
import { Image, View } from 'react-native';
import StudentAvatar from './StudentAvatar';
import { Image as ExpoImage } from 'expo-image';

const frameImages: Record<string, number> = {
  'avatar-border-midnight-fox': require('../../assets/images/avatar-border/midnight-fox.png'),
  'avatar-border-jade-blossom': require('../../assets/images/avatar-border/jade-blossom.png'),
  'avatar-border-crystal-chess': require('../../assets/images/avatar-border/crystal-chess.png'),
  'avatar-border-moon-lantern': require('../../assets/images/avatar-border/moon-lantern.png'),
  'avatar-border-festival-cloud': require('../../assets/images/avatar-border/festival-cloud.png'),
  'avatar-border-celestial-compass': require('../../assets/images/avatar-border/celestial-compass.png'),
  'avatar-border-premium-peacock': require('../../assets/images/avatar-border/premium-peacock-v2.gif'),
  'avatar-border-music': require('../../assets/images/avatar-border-music-v1.png'),
  'avatar-border-cosmic': require('../../assets/images/avatar-border-cosmic.png'),
  'avatar-border-crimson': require('../../assets/images/avatar-border-crimson.png'),
  'avatar-border-level-up': require('../../assets/images/avatar-border-level-up.png'),
  'avatar-border-honey': require('../../assets/images/avatar-border-honey.png'),
};
const frameKeys = Object.keys(frameImages);

export function AvatarBorderPreview({
  borderAssetKey,
  size = 48,
}: {
  borderAssetKey?: string | null;
  size?: number;
}) {
  const source = frameImages[borderAssetKey || ''];
  const visualScale = borderAssetKey === 'avatar-border-celestial-compass' ? 1.12 : 1;
  if (source && borderAssetKey?.startsWith('avatar-border-premium-')) {
    return (
      <ExpoImage
        source={source}
        autoplay
        contentFit="contain"
        cachePolicy="memory-disk"
        transition={0}
        style={{ width: size, height: size, transform: [{ scale: visualScale }] }}
      />
    );
  }
  return source ? (
    <Image source={source} resizeMode="contain" style={{ width: size, height: size, transform: [{ scale: visualScale }] }} />
  ) : null;
}

export default function AvatarWithBorder({
  avatarId,
  borderAssetKey,
  name,
  size = 48,
}: {
  avatarId?: number | null;
  borderAssetKey?: string | null;
  name: string;
  size?: number;
}) {
  if (!frameImages[borderAssetKey || ''])
    return <StudentAvatar avatarId={avatarId} name={name} size={size} />;

  // Frame renders OUTSIDE the avatar: avatar stays at `size`, frame is larger
  const frameSize = size * 1.45;
  const containerSize = frameSize;

  return (
    <View
      style={{
        width: containerSize,
        height: containerSize,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <StudentAvatar avatarId={avatarId} name={name} size={size} />
      <View style={{ position: 'absolute', zIndex: 2 }} pointerEvents="none">
        <AvatarBorderPreview borderAssetKey={borderAssetKey} size={frameSize} />
      </View>
    </View>
  );
}

export { frameKeys };

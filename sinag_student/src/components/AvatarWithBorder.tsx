import React from 'react';
import { Image, View } from 'react-native';
import StudentAvatar from './StudentAvatar';

const frameImages: Record<string, number> = {
  'avatar-border-cosmic': require('../../assets/images/avatar-border-cosmic.png'),
  'avatar-border-crimson': require('../../assets/images/avatar-border-crimson.png'),
  'avatar-border-level-up': require('../../assets/images/avatar-border-level-up.png'),
  'avatar-border-honey': require('../../assets/images/avatar-border-honey.png'),
};
const frameKeys = Object.keys(frameImages);

export function AvatarBorderPreview({ borderAssetKey, size = 48 }: { borderAssetKey?: string | null; size?: number }) {
  const source = frameImages[borderAssetKey || ''];
  return source ? <Image source={source} resizeMode="contain" style={{ width: size, height: size }} /> : null;
}

export default function AvatarWithBorder({ avatarId, borderAssetKey, name, size = 48 }: {
  avatarId?: number | null;
  borderAssetKey?: string | null;
  name: string;
  size?: number;
}) {
  if (!frameImages[borderAssetKey || '']) return <StudentAvatar avatarId={avatarId} name={name} size={size} />;

  // Frame renders OUTSIDE the avatar: avatar stays at `size`, frame is larger
  const frameSize = size * 1.45;
  const containerSize = frameSize;

  return <View style={{ width: containerSize, height: containerSize, alignItems: 'center', justifyContent: 'center' }}>
    <StudentAvatar avatarId={avatarId} name={name} size={size} />
    <View style={{ position: 'absolute', zIndex: 2 }} pointerEvents="none"><AvatarBorderPreview borderAssetKey={borderAssetKey} size={frameSize} /></View>
  </View>;
}

export { frameKeys };

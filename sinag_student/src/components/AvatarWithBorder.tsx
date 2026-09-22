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

  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <StudentAvatar avatarId={avatarId} name={name} size={size * 0.67} />
    <View style={{ position: 'absolute' }}><AvatarBorderPreview borderAssetKey={borderAssetKey} size={size} /></View>
  </View>;
}

export { frameKeys };

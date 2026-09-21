import React, { useState } from 'react';
import { Image, View } from 'react-native';
import StudentAvatar from './StudentAvatar';

const borders = require('../../assets/images/avatar-borders.png');
const frameKeys = ['avatar-border-cosmic', 'avatar-border-crimson', 'avatar-border-level-up', 'avatar-border-honey'];

export function AvatarBorderPreview({ borderAssetKey, size = 48 }: { borderAssetKey?: string | null; size?: number }) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const index = frameKeys.indexOf(borderAssetKey || '');
  if (index < 0) return null;
  return <View pointerEvents="none" style={{ width: size, height: size, overflow: 'hidden' }}>
    {!imageLoaded && <View style={{ position: 'absolute', width: size * 0.9, height: size * 0.9, left: size * 0.05, top: size * 0.05, borderRadius: size / 2, borderWidth: Math.max(3, size * 0.08), borderColor: '#FFE0A3', backgroundColor: '#8A5540' }} />}
    <Image source={borders} resizeMode="stretch" onLoad={() => setImageLoaded(true)} style={{ position: 'absolute', width: size * 2, height: size * 2, left: -(index % 2) * size, top: -Math.floor(index / 2) * size, opacity: imageLoaded ? 1 : 0 }} />
  </View>;
}

export default function AvatarWithBorder({ avatarId, borderAssetKey, name, size = 48 }: {
  avatarId?: number | null;
  borderAssetKey?: string | null;
  name: string;
  size?: number;
}) {
  const index = frameKeys.indexOf(borderAssetKey || '');
  if (index < 0) return <StudentAvatar avatarId={avatarId} name={name} size={size} />;

  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <StudentAvatar avatarId={avatarId} name={name} size={size * 0.67} />
    <View style={{ position: 'absolute' }}><AvatarBorderPreview borderAssetKey={borderAssetKey} size={size} /></View>
  </View>;
}

export { frameKeys };

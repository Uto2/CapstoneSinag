import React from 'react';
import { Image, Text, View } from 'react-native';

const sprite = require('../../assets/images/student-avatars.png');

export default function StudentAvatar({ avatarId, name, size = 48 }: { avatarId?: number | null; name: string; size?: number }) {
  const index = Number(avatarId) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= 12) {
    const initials = (name.match(/\b\w/g) || []).slice(0, 2).join('').toUpperCase();
    return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#46B8B0', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' }}>
      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: size * 0.32 }}>{initials || '?'}</Text>
    </View>;
  }

  return <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: '#FFFFFF' }}>
    <Image source={sprite} resizeMode="stretch" style={{ width: size * 4, height: size * 3, position: 'absolute', left: -(index % 4) * size, top: -Math.floor(index / 4) * size }} />
  </View>;
}

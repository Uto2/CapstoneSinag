import React from 'react';
import { Image, Text, View } from 'react-native';

const avatarImages: Record<number, number> = {
  1: require('../../assets/images/avatars_hd_square/01_blonde_rose_avatar_hd.png'),
  2: require('../../assets/images/avatars_hd_square/02_purple_coconut_avatar_hd.png'),
  3: require('../../assets/images/avatars_hd_square/03_hooded_cards_avatar_hd.png'),
  4: require('../../assets/images/avatars_hd_square/04_owl_book_avatar_hd.png'),
  5: require('../../assets/images/avatars_hd_square/05_gamer_headset_avatar_hd.png'),
  6: require('../../assets/images/avatars_hd_square/06_blue_monster_avatar_hd.png'),
  7: require('../../assets/images/avatars_hd_square/07_happy_acorn_avatar_hd.png'),
  8: require('../../assets/images/avatars_hd_square/08_duck_goblin_feast_avatar_hd.png'),
  9: require('../../assets/images/avatars_hd_square/09_duck_knight_avatar_hd.png'),
  10: require('../../assets/images/avatars_hd_square/10_monkey_warrior_avatar_hd.png'),
  11: require('../../assets/images/avatars_hd_square/11_elf_flowers_avatar_hd.png'),
  12: require('../../assets/images/avatars_hd_square/12_minotaur_avatar_hd.png'),
};

export const availableAvatarIds = Object.keys(avatarImages).map(Number);

/** Render one HD avatar asset as a full square portrait. */
export function StudentAvatarPortrait({ avatarId, size = 48 }: { avatarId?: number | null; size?: number }) {
  const index = Number(avatarId) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= 12 || !avatarImages[index + 1]) return null;

  return <View style={{ width: size, height: size, borderRadius: size * 0.12, overflow: 'hidden', backgroundColor: '#FFFFFF' }}>
    <Image source={avatarImages[index + 1]} resizeMode="cover" style={{ width: size, height: size }} />
  </View>;
}

export default function StudentAvatar({ avatarId, name, size = 48 }: { avatarId?: number | null; name: string; size?: number }) {
  const index = Number(avatarId) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= 12 || !avatarImages[index + 1]) {
    const initials = (name.match(/\b\w/g) || []).slice(0, 2).join('').toUpperCase();
    return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#46B8B0', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' }}>
      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: size * 0.32 }}>{initials || '?'}</Text>
    </View>;
  }

  return <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
    <StudentAvatarPortrait avatarId={avatarId} size={size - 4} />
  </View>;
}

import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { Image, ImageSourcePropType, StyleSheet, View } from 'react-native';

const badgeImages: Record<string, ImageSourcePropType> = {
  'first steps': require('../../assets/images/badges/badge-first-steps.png'),
  'math whiz': require('../../assets/images/badges/badge-math-whiz.png'),
  'streak master': require('../../assets/images/badges/badge-streak-master.png'),
  'flawless victory': require('../../assets/images/badges/badge-flawless-victory.png'),
  'quest starter': require('../../assets/images/badges/badge-quest-starter.png'),
  'bookworm': require('../../assets/images/badges/badge-bookworm.png'),
  'speed solver': require('../../assets/images/badges/badge-speed-solver.png'),
  'skilled solver': require('../../assets/images/badges/badge-speed-solver.png'),
  'algebra ace': require('../../assets/images/badges/badge-algebra-ace.png'),
  'geometry guardian': require('../../assets/images/badges/badge-geometry-guardian.png'),
  'perfect week': require('../../assets/images/badges/badge-perfect-week.png'),
  'comeback kid': require('../../assets/images/badges/badge-comeback-kid.png'),
  'xp champion': require('../../assets/images/badges/badge-xp-champion.png'),
};

type Props = {
  name: string;
  size?: number;
};

export default function AchievementBadge({ name, size = 64 }: Props) {
  const source = badgeImages[name.trim().toLowerCase()];

  if (!source) {
    return (
      <View style={[styles.fallback, { width: size, height: size, borderRadius: size / 2 }]}>
        <MaterialIcons name="workspace-premium" size={size * 0.54} color="#F2C66D" />
      </View>
    );
  }

  return (
    <Image
      source={source}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessibilityLabel={`${name} badge`}
    />
  );
}

const styles = StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4C423C',
  },
});

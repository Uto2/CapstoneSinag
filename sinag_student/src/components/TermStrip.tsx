import React from 'react';
import { ScrollView, Pressable, Text, View, StyleSheet } from 'react-native';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { light } from '../../../sinag_shared/mobileUI';

export type TermRelease = { term_number: number; is_locked: boolean };

export default function TermStrip({
  terms,
  selected,
  onSelect,
}: {
  terms?: TermRelease[];
  selected: number | null;
  onSelect: (term: number | null) => void;
}) {
  return (
    <View style={styles.area}>
      <View style={styles.headerRow}>
        <MaterialIcons name="wb-sunny" size={13} color="#B45309" />
        <Text style={styles.label}>TRIMESTER PATH</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {[null, 1, 2, 3].map(term => {
          const release = terms?.find(t => t.term_number === term);
          const active = selected === term;
          const locked = Boolean(term !== null && release?.is_locked);
          return (
            <Pressable
              key={term ?? 'all'}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={
                term
                  ? `Trimester ${term}. ${release ? (release.is_locked ? 'Locked' : 'Released') : 'Release unavailable'}`
                  : 'All trimesters'
              }
              onPress={() => onSelect(term)}
              style={[
                styles.chip,
                locked && !active && styles.chipLocked,
                active && styles.active,
              ]}
            >
              <View style={styles.titleRow}>
                <View style={[styles.iconBadge, active ? styles.iconBadgeActive : locked ? styles.iconBadgeLocked : styles.iconBadgeOpen]}>
                  <Feather
                    name={term === null ? 'compass' : locked ? 'lock' : 'sun'}
                    size={13}
                    color={active ? '#FFF' : locked ? '#78716C' : light.student}
                  />
                </View>
                <Text style={[styles.title, active && styles.white]}>
                  {term ? `Trimester ${term}` : 'All Terms'}
                </Text>
              </View>
              <Text style={[styles.detail, active && styles.detailActive]}>
                {term === null
                  ? 'Full grade map'
                  : release
                    ? release.is_locked
                      ? 'Locked by teacher'
                      : 'Open for adventure'
                    : 'Curriculum path'}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { marginVertical: 10 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginHorizontal: 18,
    marginBottom: 8,
  },
  label: { color: '#785A46', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  row: { paddingHorizontal: 18, gap: 10 },
  chip: {
    minHeight: 64,
    minWidth: 132,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    shadowColor: '#8C4A27',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  chipLocked: {
    backgroundColor: '#F5F0E6',
    borderColor: '#DDD4C5',
  },
  active: {
    backgroundColor: light.student,
    borderColor: '#541D31',
    shadowOpacity: 0.16,
    elevation: 4,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  iconBadge: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadgeOpen: { backgroundColor: '#FFE9CF' },
  iconBadgeLocked: { backgroundColor: '#E7E0D3' },
  iconBadgeActive: { backgroundColor: 'rgba(255,255,255,0.22)' },
  title: { color: '#3D2230', fontSize: 13, fontWeight: '800' },
  detail: { color: '#785A46', fontSize: 11, marginTop: 5, fontWeight: '600' },
  detailActive: { color: '#FCE7F3' },
  white: { color: '#FFF' },
});

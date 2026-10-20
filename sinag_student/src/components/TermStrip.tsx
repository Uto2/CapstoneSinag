import React from 'react';
import { ScrollView, Pressable, Text, View, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { light } from '../../../sinag_shared/mobileUI';
export type TermRelease = { term_number: number; is_locked: boolean };
export default function TermStrip({ terms, selected, onSelect, quarters = false }: { terms?: TermRelease[]; selected: number | null; onSelect: (term: number | null) => void; quarters?: boolean }) {
  return <View style={styles.area}>
    <Text style={styles.label}>{quarters ? 'BROWSE BY QUARTER' : 'TRIMESTERS'}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {[null, 1, 2, 3].map(term => {
        const release = terms?.find(t => t.term_number === term); const active = selected === term;
        return <Pressable key={term ?? 'all'} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={term ? `${quarters ? "Quarter" : "Trimester"} ${term}. ${release ? release.is_locked ? 'Locked' : 'Released' : 'Release unavailable'}` : quarters ? 'All quarters' : 'All trimesters'} onPress={() => onSelect(term)} style={[styles.chip, active && styles.active]}>
          <View style={styles.titleRow}><Feather name={term === null ? 'grid' : release?.is_locked ? 'lock' : 'sun'} size={14} color={active ? '#FFF' : light.student} /><Text style={[styles.title, active && styles.white]}>{term ? `${quarters ? "Quarter" : "Trimester"} ${term}` : quarters ? 'All quarters' : 'All terms'}</Text></View>
          <Text style={[styles.detail, active && styles.white]}>{term === null ? 'Full curriculum' : release ? release.is_locked ? 'Locked by teacher' : 'Released' : 'Release unavailable'}</Text>
        </Pressable>;
      })}
    </ScrollView>
  </View>;
}
const styles = StyleSheet.create({ area: { marginVertical: 12 }, label: { color: light.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1, marginHorizontal: 18, marginBottom: 8 }, row: { paddingHorizontal: 18, gap: 8 }, chip: { minHeight: 62, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, backgroundColor: light.surface, borderWidth: 1, borderColor: light.border }, active: { backgroundColor: light.student, borderColor: light.student }, titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 }, title: { color: light.ink, fontSize: 13, fontWeight: '700' }, detail: { color: light.muted, fontSize: 11, marginTop: 4 }, white: { color: '#FFF' } });

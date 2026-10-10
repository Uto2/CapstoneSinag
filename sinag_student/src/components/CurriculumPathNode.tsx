import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Availability, availabilityMessage } from '../lib/availability';
import { AppAlert, light } from '../../../sinag_shared/mobileUI';
type ModuleNode = { id: string; title: string; is_locked: boolean; is_complete: boolean; availability?: Availability; lock_reason: string | null; completed_items: number; total_items: number; order: number; unlock_at: string | null };
export default function CurriculumPathNode({ module, index, isLast = false, onPress }: { module: ModuleNode; index: number; isLast?: boolean; onPress: () => void }) {
  const status = module.is_complete ? 'Completed' : module.is_locked ? availabilityMessage(module.availability) : module.total_items ? `${module.completed_items} of ${module.total_items} activities completed` : 'No published activities';
  const color = module.is_complete ? light.success : module.is_locked ? light.muted : light.student;
  return <View style={styles.row}>
    <View style={styles.rail}><View style={[styles.node, { backgroundColor: module.is_complete ? '#EFF7F1' : module.is_locked ? '#F7EDDD' : '#F4E4EA', borderColor: color }]}><Feather name={module.is_complete ? 'check' : module.is_locked ? 'lock' : 'book-open'} size={22} color={color} /></View>{!isLast && <View style={styles.connector} />}</View>
    <Pressable accessibilityRole="button" accessibilityLabel={`${module.title}. ${status}`} onPress={() => module.is_locked ? AppAlert.alert('Module locked', status) : onPress()} style={[styles.card, module.is_complete && styles.complete]}>
      <Text style={styles.eyebrow}>MODULE {index + 1}</Text><Text style={styles.title}>{module.title}</Text><Text style={styles.detail}>{status}</Text>
      {!module.is_locked && module.total_items > 0 && <View style={styles.track}><View style={[styles.fill, { backgroundColor: color, width: `${Math.min(100, 100 * module.completed_items / module.total_items)}%` }]} /></View>}
      <View style={styles.action}><Text style={{ color, fontSize: 12, fontWeight: '700' }}>{module.is_locked ? 'View release details' : module.is_complete ? 'Revisit module' : module.completed_items ? 'Continue module' : 'Explore module'}</Text><Feather name={module.is_locked ? 'info' : 'arrow-right'} size={16} color={color} /></View>
    </Pressable>
  </View>;
}
const styles = StyleSheet.create({ row: { flexDirection: 'row', paddingHorizontal: 18 }, rail: { width: 52, alignItems: 'center' }, node: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1, marginTop: 18 }, connector: { flex: 1, minHeight: 28, width: 2, backgroundColor: light.border, marginTop: 6 }, card: { flex: 1, minWidth: 0, padding: 16, marginLeft: 8, marginBottom: 16, borderRadius: 18, backgroundColor: light.surface, borderWidth: 1, borderColor: light.border }, complete: { borderColor: '#BFDCC7' }, eyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 1, color: light.muted }, title: { fontSize: 17, lineHeight: 23, fontWeight: '700', color: light.ink, marginTop: 5 }, detail: { fontSize: 13, lineHeight: 19, color: light.muted, marginTop: 5 }, track: { height: 4, backgroundColor: '#F0E8DE', borderRadius: 2, overflow: 'hidden', marginTop: 12 }, fill: { height: '100%', borderRadius: 2 }, action: { minHeight: 36, marginTop: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 } });

import React from 'react';
import { lessonTitle } from '../lib/topicTitle';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { Availability, availabilityMessage } from '../lib/availability';
import { AppAlert, light } from '../../../sinag_shared/mobileUI';

type ModuleNode = {
  id: string;
  title: string;
  skill_name?: string;
  term_number?: number;
  is_locked: boolean;
  is_complete: boolean;
  availability?: Availability;
  lock_reason: string | null;
  completed_items: number;
  total_items: number;
  order: number;
  unlock_at: string | null;
};

export default function CurriculumPathNode({
  module,
  index,
  isLast = false,
  onPress,
}: {
  module: ModuleNode;
  index: number;
  isLast?: boolean;
  onPress: () => void;
}) {
  const pct = module.total_items > 0 ? Math.min(100, Math.round((module.completed_items / module.total_items) * 100)) : 0;
  const status = module.is_complete
    ? 'All activities completed'
    : module.is_locked
      ? availabilityMessage(module.availability)
      : module.total_items
        ? `${module.completed_items} of ${module.total_items} activities completed (${pct}%)`
        : 'No published activities yet';
  const color = module.is_complete ? light.success : module.is_locked ? '#8A7968' : light.student;

  return (
    <View style={styles.row}>
      <View style={styles.rail}>
        <View
          style={[
            styles.node,
            {
              backgroundColor: module.is_complete ? '#DCFCE7' : module.is_locked ? '#F3EFE6' : '#FFE9CF',
              borderColor: module.is_complete ? '#22C55E' : module.is_locked ? '#D6CFC2' : '#E9BC58',
            },
          ]}
        >
          <Feather
            name={module.is_complete ? 'award' : module.is_locked ? 'lock' : 'compass'}
            size={20}
            color={color}
          />
        </View>
        {!isLast && (
          <View
            style={[
              styles.connector,
              module.is_complete && { backgroundColor: '#86EFAC' },
            ]}
          />
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${module.title}. ${status}`}
        onPress={() => (module.is_locked ? AppAlert.alert('Lesson locked', status) : onPress())}
        style={[
          styles.card,
          module.is_complete && styles.complete,
          module.is_locked && styles.lockedCard,
        ]}
      >
        <View style={styles.topRow}>
          <View style={[styles.stepBadge, module.is_complete && styles.stepBadgeComplete]}>
            <Text style={[styles.eyebrow, module.is_complete && { color: '#15803D' }]}>
              LESSON {index + 1}
              {module.term_number ? ` · T${module.term_number}` : ''}
            </Text>
          </View>
          {module.skill_name ? (
            <View style={styles.skillPill}>
              <MaterialIcons name="auto-stories" size={11} color="#7A304A" />
              <Text style={styles.skillText} numberOfLines={1}>
                {module.skill_name}
              </Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.title}>{lessonTitle(module.title)}</Text>
        <Text style={styles.detail}>{status}</Text>

        {!module.is_locked && module.total_items > 0 && (
          <View style={styles.progressSection}>
            <View style={styles.track}>
              <View style={[styles.fill, { backgroundColor: color, width: `${pct}%` }]} />
            </View>
            <Text style={[styles.pctText, { color }]}>{pct}%</Text>
          </View>
        )}

        <View style={styles.action}>
          <Text style={{ color, fontSize: 12, fontWeight: '800' }}>
            {module.is_locked
              ? 'View unlock requirements'
              : module.is_complete
                ? 'Review lesson'
                : module.completed_items
                  ? 'Continue lesson'
                  : 'Start lesson'}
          </Text>
          <Feather name={module.is_locked ? 'info' : 'arrow-right'} size={16} color={color} />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingHorizontal: 18 },
  rail: { width: 52, alignItems: 'center' },
  node: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    marginTop: 18,
  },
  connector: {
    flex: 1,
    minHeight: 28,
    width: 3,
    backgroundColor: '#E6DFD3',
    marginTop: 6,
    borderRadius: 2,
  },
  card: {
    flex: 1,
    minWidth: 0,
    padding: 16,
    marginLeft: 8,
    marginBottom: 16,
    borderRadius: 18,
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    shadowColor: '#8C4A27',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  complete: { borderColor: '#86EFAC', backgroundColor: '#F0FDF4' },
  lockedCard: { backgroundColor: '#F7F3EB', borderColor: '#DDD4C5', opacity: 0.88 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  stepBadge: {
    backgroundColor: '#FFE9CF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  stepBadgeComplete: { backgroundColor: '#DCFCE7' },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, color: '#7A304A' },
  skillPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8E2E5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    maxWidth: '62%',
  },
  skillText: { fontSize: 10, fontWeight: '700', color: '#7A304A' },
  title: { fontSize: 16, lineHeight: 22, fontWeight: '800', color: '#3D2230', marginTop: 8 },
  detail: { fontSize: 12, lineHeight: 18, color: '#6E5A4F', marginTop: 4 },
  progressSection: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  track: { flex: 1, height: 7, backgroundColor: '#F0E5D3', borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  pctText: { fontSize: 11, fontWeight: '800', minWidth: 32, textAlign: 'right' },
  action: {
    minHeight: 34,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
});

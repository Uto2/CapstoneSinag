import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { passwordStrength } from './passwordStrength';

export default function PasswordGuidance({ password, confirmation }: {
  api: { get: (url: string) => Promise<any> }; password: string; confirmation: string; loadPolicy?: boolean;
}) {
  const strength = passwordStrength(password);
  return <View style={styles.panel}>
    <View style={styles.heading}>
      <MaterialIcons name="shield" size={16} color={strength.color} />
      <Text style={[styles.title, { color: strength.color }]}>{strength.label}</Text>
    </View>
    <View accessibilityRole="progressbar" accessibilityLabel="Password strength"
      accessibilityValue={{ min: 0, max: 5, now: strength.score, text: strength.label }} style={styles.bar}>
      {strength.checks.map((check, index) => <View key={check.label}
        style={[styles.segment, index < strength.score && { backgroundColor: strength.color }]} />)}
    </View>
    <View style={styles.checks}>
      {strength.checks.map(check => <View key={check.label} style={[styles.chip, check.met && styles.metChip]}
        accessible accessibilityLabel={check.label + (check.met ? ', present' : ', missing')}>
        <MaterialIcons name={check.met ? 'check-circle' : 'radio-button-unchecked'} size={15} color={check.met ? '#28714F' : '#866C5B'} />
        <Text style={[styles.checkText, check.met && styles.metText]}>{check.label}</Text>
      </View>)}
    </View>
    {!!confirmation && <Text accessibilityLiveRegion="polite" style={[styles.status, { color: password === confirmation ? '#246447' : '#AE3E45' }]}>
      {password === confirmation ? 'Passwords match' : 'Passwords do not match yet'}
    </Text>}
  </View>;
}
const styles = StyleSheet.create({
  panel: { marginTop: 14, marginBottom: 4, padding: 12, backgroundColor: '#FAF3E6', borderRadius: 12, borderWidth: 1, borderColor: '#E9DDCA', gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { fontSize: 12, fontWeight: '700' },
  bar: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#E4D8C6' },
  checks: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 7, paddingVertical: 5, borderRadius: 8, backgroundColor: '#F2E9DB' },
  metChip: { backgroundColor: '#E2EEDF' },
  checkText: { fontSize: 11, color: '#72584E' },
  metText: { color: '#246447' },
  status: { fontSize: 12, lineHeight: 18 },
});

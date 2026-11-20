import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { passwordStrength } from './passwordStrength';

export default function PasswordGuidance({ password, confirmation }: {
  api: { get: (url: string) => Promise<any> }; password: string; confirmation: string; loadPolicy?: boolean;
}) {
  const strength = passwordStrength(password);
  const hint = password.length < 8 ? 'Use at least 8 characters.'
    : !strength.checks[4].met ? 'Add a symbol like ! or # to make it stronger.'
    : !strength.checks[1].met ? 'Add an uppercase letter to make it stronger.'
    : !strength.checks[3].met ? 'Add a number to make it stronger.'
    : password.length < 12 ? 'Use 12 or more characters for a stronger password.'
    : 'Your password is strong.';
  return <View style={styles.panel}>
    <View style={styles.heading}>
      <Text style={styles.title}>Password strength</Text>
      {!!password && <Text style={[styles.title, { color: strength.color }]}>{strength.label}</Text>}
    </View>
    <View accessibilityRole="progressbar" accessibilityLabel="Password strength"
      accessibilityValue={{ min: 0, max: 5, now: strength.score }} style={styles.bar}>
      <View style={{ height: 6, width: `${strength.score * 20}%`, backgroundColor: strength.color, borderRadius: 3 }} />
    </View>
    <Text style={styles.hint}>{hint}</Text>
    {!!confirmation && <Text accessibilityLiveRegion="polite" style={[styles.status, { color: password === confirmation ? '#246447' : '#AE3E45' }]}>
      {password === confirmation ? 'Passwords match' : "Passwords do not match"}
    </Text>}
  </View>;
}
const styles = StyleSheet.create({
  panel: { marginTop: 14, marginBottom: 4, gap: 8 },
  heading: { flexDirection: 'row', justifyContent: 'space-between' },
  title: { fontSize: 12, color: '#927967', fontWeight: '600' },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: '#E4D8C6' },
  hint: { fontSize: 12, color: '#927967' },
  status: { fontSize: 12, lineHeight: 18 },
});

import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { calculate } from '../../lib/visual/calculator';

const scientific = [
  [{ label: 'sin', token: 'sin(' }, { label: 'cos', token: 'cos(' }, { label: 'tan', token: 'tan(' }, { label: '√', token: 'sqrt(' }],
  [{ label: 'log', token: 'log(' }, { label: 'ln', token: 'ln(' }, { label: 'π', token: 'pi' }, { label: 'e', token: 'e' }],
  [{ label: 'x²', token: '^2' }, { label: '^', token: '^' }, { label: '(', token: '(' }, { label: ')', token: ')' }],
];
const keypad = [
  [{ label: 'AC', action: 'clear' }, { label: '⌫', action: 'back' }, { label: '%', token: '%' }, { label: '÷', token: '/' }],
  [{ label: '7', token: '7' }, { label: '8', token: '8' }, { label: '9', token: '9' }, { label: '×', token: '*' }],
  [{ label: '4', token: '4' }, { label: '5', token: '5' }, { label: '6', token: '6' }, { label: '−', token: '-' }],
  [{ label: '1', token: '1' }, { label: '2', token: '2' }, { label: '3', token: '3' }, { label: '+', token: '+' }],
];

export default function Calculator() {
  const [expression, setExpression] = useState('');
  const [result, setResult] = useState('0');
  const append = (token: string) => { setExpression(value => (value + token).slice(0, 128)); setResult('0'); };
  const act = (key: { token?: string; action?: string }) => {
    if (key.action === 'clear') { setExpression(''); setResult('0'); return; }
    if (key.action === 'back') { setExpression(value => value.slice(0, -1)); setResult('0'); return; }
    if (key.token) append(key.token);
  };
  const run = () => {
    try { setResult(String(calculate(expression))); }
    catch (error: any) { setResult(error.message); }
  };
  return <View style={styles.card}>
    <View style={styles.header}>
      <Text style={styles.title}>Scientific Calculator</Text>
      <View style={styles.privatePill}><Text style={styles.privateText}>PRIVATE</Text></View>
    </View>
    <View style={styles.display}>
      <Text style={styles.mode}>DEG</Text>
      <TextInput accessibilityLabel="Calculator expression" value={expression} maxLength={128}
        onChangeText={value => { setExpression(value); setResult('0'); }} autoCapitalize="none" autoCorrect={false} style={styles.expression} />
      <Text accessibilityLiveRegion="polite" numberOfLines={2} adjustsFontSizeToFit style={styles.result}>{result}</Text>
    </View>
    <View style={styles.rows}>
      {scientific.map((row, index) => <View key={`s-${index}`} style={styles.row}>
        {row.map(key => <Key key={key.label} label={key.label} onPress={() => append(key.token)} scientific />)}
      </View>)}
      {keypad.map((row, index) => <View key={`k-${index}`} style={styles.row}>
        {row.map(key => <Key key={key.label} label={key.label} onPress={() => act(key)}
          action={key.action === 'clear' || key.action === 'back'} operator={Boolean(key.token && ['%', '/', '*', '-', '+'].includes(key.token))} />)}
      </View>)}
      <View style={styles.row}>
        <Key label="0" onPress={() => append('0')} />
        <Key label="." onPress={() => append('.')} />
        <Pressable accessibilityRole="button" accessibilityLabel="Calculate" onPress={run} style={styles.calculate}>
          <Text style={styles.calculateText}>Calculate</Text>
        </Pressable>
      </View>
    </View>
  </View>;
}

function Key({ label, onPress, scientific, action, operator }: {
  label: string; onPress: () => void; scientific?: boolean; action?: boolean; operator?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={[styles.key, scientific && styles.scientificKey, action && styles.actionKey, operator && styles.operatorKey]}>
    <Text style={[styles.keyText, action && styles.actionText, operator && styles.operatorText]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { padding: 12, gap: 9, backgroundColor: '#FFF8E8', borderRadius: 18, borderWidth: 1.5, borderColor: '#E9BC58' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: '#3D1224', fontSize: 14, fontWeight: '900' },
  privatePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#FFFDF7', borderWidth: 1, borderColor: '#E9BC58' },
  privateText: { color: '#9B6B28', fontSize: 8, fontWeight: '900', letterSpacing: 0.5 },
  display: { minHeight: 82, padding: 9, backgroundColor: '#3D1024', borderRadius: 12 },
  mode: { alignSelf: 'flex-start', color: '#FFF', backgroundColor: '#8B2855', borderRadius: 3, paddingHorizontal: 6, paddingVertical: 2, fontSize: 8, fontWeight: '900' },
  expression: { minHeight: 25, padding: 0, color: '#F8DCE7', fontSize: 13, textAlign: 'right' },
  result: { color: '#FFF', fontSize: 28, lineHeight: 31, fontWeight: '900', textAlign: 'right' },
  rows: { gap: 6 }, row: { flexDirection: 'row', gap: 6 },
  key: { flex: 1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFDF7', borderWidth: 1, borderColor: '#F0DFC3' },
  scientificKey: { backgroundColor: '#F8E6C7', borderColor: '#EFD2A1' },
  actionKey: { backgroundColor: '#FFFDF7', borderColor: '#B95272' },
  operatorKey: { backgroundColor: '#F9DFC0', borderColor: '#EFD2A1' },
  keyText: { color: '#3D1224', fontSize: 13, fontWeight: '800' }, actionText: { color: '#9A3155', fontWeight: '900' },
  operatorText: { color: '#8B2855', fontSize: 17, fontWeight: '900' },
  calculate: { flex: 2.1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#8B2855' },
  calculateText: { color: '#FFF', fontSize: 12, fontWeight: '900' },
});

import React, { useState } from 'react';
import { View, Text, Pressable, Modal, TextInput, ScrollView, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { light } from '../../../sinag_shared/mobileUI';
export default function ScratchpadModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [notes, setNotes] = useState('');
  return <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
    <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safe}>
        <View style={styles.sheet}><View style={styles.header}><View style={{ flex: 1 }}><Text style={styles.title}>Scratchpad</Text><Text style={styles.detail}>Private working notes · not submitted or graded</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close scratchpad" onPress={onClose} style={styles.close}><Feather name="x" size={23} color={light.ink} /></Pressable></View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, flexGrow: 1 }}><TextInput accessibilityLabel="Working notes" value={notes} onChangeText={setNotes} multiline textAlignVertical="top" placeholder="Write your calculations or reasoning…" placeholderTextColor={light.muted} style={styles.input} /></ScrollView>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.button}><Text style={{ color: '#FFF', fontWeight: '700' }}>Back to question</Text></Pressable>
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>;
}
const styles = StyleSheet.create({ overlay: { flex: 1, backgroundColor: '#25192280' }, safe: { flex: 1, paddingTop: 20 }, sheet: { flex: 1, backgroundColor: light.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22 }, header: { flexDirection: 'row', alignItems: 'center', padding: 18, borderBottomWidth: 1, borderBottomColor: light.border }, title: { color: light.ink, fontSize: 20, fontWeight: '700' }, detail: { color: light.muted, fontSize: 12, lineHeight: 18, marginTop: 5 }, close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }, input: { flex: 1, minHeight: 220, borderWidth: 1, borderColor: light.border, borderRadius: 16, padding: 16, color: light.ink, fontSize: 17, lineHeight: 26, backgroundColor: light.background }, button: { minHeight: 48, margin: 18, padding: 12, backgroundColor: light.student, borderRadius: 14, alignItems: 'center', justifyContent: 'center' } });

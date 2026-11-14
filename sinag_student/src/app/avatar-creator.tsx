import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import api from '../lib/api';
import StudentAvatar from '../components/StudentAvatar';

export default function AvatarCreatorScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    api.get<{ avatar_id: number }>('/auth/profile/').then(({ data }) => {
      if (active) setSelected(data.avatar_id || 0);
    }).catch(() => {
      if (active) Alert.alert('Could not load avatar', 'Please try again.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []));

  const save = async () => {
    if (!selected || saving) return;
    setSaving(true);
    try {
      await api.patch('/auth/profile/', { avatar_id: selected });
      router.back();
    } catch {
      Alert.alert('Could not save avatar', 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return <SafeAreaView style={styles.screen}>
    <View style={styles.header}>
      <TouchableOpacity onPress={() => router.back()} style={styles.back} accessibilityLabel="Close"><MaterialIcons name="close" size={24} color="#34244C" /></TouchableOpacity>
      <Text style={styles.title}>Choose Avatar</Text><View style={styles.back} />
    </View>
    {loading ? <View style={styles.loading}><ActivityIndicator size="large" color="#5920D9" /></View> : <ScrollView contentContainerStyle={styles.grid}>
      {Array.from({ length: 12 }, (_, index) => index + 1).map(id => <TouchableOpacity key={id} onPress={() => setSelected(id)} accessibilityLabel={`Avatar ${id}`} accessibilityState={{ selected: selected === id }} style={[styles.option, selected === id && styles.selected]}>
        <StudentAvatar avatarId={id} name="" size={Math.min(82, (width - 64) / 3 - 16)} />
        {selected === id && <View style={styles.check}><MaterialIcons name="check" size={15} color="#FFFFFF" /></View>}
      </TouchableOpacity>)}
    </ScrollView>}
    <View style={styles.footer}>
      <TouchableOpacity onPress={save} disabled={!selected || saving} style={[styles.save, (!selected || saving) && styles.disabled]}>
        {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveText}>Save Avatar</Text>}
      </TouchableOpacity>
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F5F1FF' },
  header: { height: 66, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '800', color: '#34244C' },
  loading: { flex: 1, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 30 },
  option: { width: '31%', aspectRatio: 1, marginBottom: 12, borderRadius: 8, borderWidth: 2, borderColor: '#E1D9EE', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  selected: { borderColor: '#5920D9', backgroundColor: '#EEE5FF' },
  check: { position: 'absolute', right: 4, top: 4, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#5920D9' },
  footer: { padding: 20, backgroundColor: '#FFFFFF' },
  save: { minHeight: 48, borderRadius: 8, backgroundColor: '#5920D9', alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 }, saveText: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
});

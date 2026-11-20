import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import api from '../lib/api';
import { StudentAvatarPortrait, availableAvatarIds } from '../components/StudentAvatar';

export default function AvatarCreatorScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [ownedAvatarIds, setOwnedAvatarIds] = useState<number[]>([]);

  useFocusEffect(useCallback(() => {
    let active = true;
    Promise.all([
      api.get<{ avatar_id: number }>('/auth/profile/'),
      api.get<any[] | { results: any[] }>('/inventory/'),
    ]).then(([profileResponse, inventoryResponse]) => {
      if (!active) return;
      const current = availableAvatarIds.includes(profileResponse.data.avatar_id) ? profileResponse.data.avatar_id : 0;
      const inventory = Array.isArray(inventoryResponse.data) ? inventoryResponse.data : inventoryResponse.data.results;
      const purchased = inventory
        .map((entry) => String(entry?.item?.asset_key || '').match(/^shop-avatar-(\d{1,2})$/))
        .filter(Boolean)
        .map((match) => Number(match![1]));
      setSelected(current);
      setOwnedAvatarIds([...new Set([...(current ? [current] : []), ...purchased])]);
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
      {availableAvatarIds.map(id => {
        const owned = ownedAvatarIds.includes(id);
        return <TouchableOpacity key={id} disabled={!owned} onPress={() => setSelected(id)} accessibilityLabel={`Avatar ${id}${owned ? '' : ', buy in Shop'}`} accessibilityState={{ selected: selected === id, disabled: !owned }} style={[styles.option, selected === id && styles.selected, !owned && styles.locked]}>
        <StudentAvatarPortrait avatarId={id} size={Math.min(96, (width - 64) / 3 - 8)} />
        {selected === id && <View style={styles.check}><MaterialIcons name="check" size={15} color="#FFFFFF" /></View>}
        {!owned && <View style={styles.lock}><MaterialIcons name="lock" size={16} color="#FFFFFF" /></View>}
      </TouchableOpacity>})}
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
  locked: { opacity: 0.48 },
  check: { position: 'absolute', right: 4, top: 4, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#5920D9' },
  lock: { position: 'absolute', right: 4, top: 4, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#6B597A' },
  footer: { padding: 20, backgroundColor: '#FFFFFF' },
  save: { minHeight: 48, borderRadius: 8, backgroundColor: '#5920D9', alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 }, saveText: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
});

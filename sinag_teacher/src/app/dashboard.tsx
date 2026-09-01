import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, Modal, Pressable, RefreshControl,
  SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';

export type Classroom = {
  id: string; name: string; grade_level: number; invite_code: string; student_count: number;
};

export default function DashboardScreen() {
  const { teacher, logout } = useAuth();
  const router = useRouter();
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('');
  const [saving, setSaving] = useState(false);

  const loadClasses = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const response = await api.get('/classes/');
      setClasses(response.data.results ?? response.data);
    } catch (error: any) {
      Alert.alert('Could not load classes', error.response?.data?.detail ?? 'Check that the SINAG backend is running.');
    } finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { loadClasses(); }, [loadClasses]));

  const createClass = async () => {
    const gradeNumber = Number(grade);
    if (!name.trim() || !Number.isInteger(gradeNumber) || gradeNumber < 1 || gradeNumber > 12) {
      Alert.alert('Invalid class', 'Enter a class name and a grade level from 1 to 12.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/classes/', { name: name.trim(), grade_level: gradeNumber });
      setName(''); setGrade(''); setShowCreate(false);
      await loadClasses(true);
    } catch (error: any) {
      Alert.alert('Could not create class', error.response?.data?.detail ?? 'Please check the class details.');
    } finally { setSaving(false); }
  };

  const signOut = async () => { await logout(); router.replace('/'); };
  const displayName = [teacher?.first_name, teacher?.last_name].filter(Boolean).join(' ') || teacher?.username || 'Teacher';

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>SINAG TEACHER</Text>
          <Text style={styles.title}>Hello, {displayName}!</Text>
          <Text style={styles.subtitle}>Choose an active class to manage your learners.</Text>
        </View>
        <Pressable accessibilityLabel="Log out" onPress={signOut} style={styles.iconButton}>
          <MaterialIcons name="logout" size={22} color="#0061A5" />
        </Pressable>
      </View>

      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>Active Classes</Text>
          <Text style={styles.count}>{classes.length} {classes.length === 1 ? 'class' : 'classes'}</Text>
        </View>
        <Pressable onPress={() => setShowCreate(true)} style={styles.addButton}>
          <MaterialIcons name="add" size={20} color="#FFFFFF" /><Text style={styles.addButtonText}>New class</Text>
        </Pressable>
      </View>

      {loading ? <ActivityIndicator style={styles.loader} size="large" color="#0061A5" /> : (
        <FlatList
          contentContainerStyle={classes.length ? styles.list : styles.emptyList}
          data={classes}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadClasses(true); }} />}
          renderItem={({ item }) => (
            <Pressable onPress={() => router.push(`/class/${item.id}` as any)} style={({ pressed }) => [styles.classCard, pressed && styles.pressed]}>
              <View style={styles.classIcon}><MaterialIcons name="class" size={30} color="#0061A5" /></View>
              <View style={styles.classInfo}>
                <Text style={styles.className}>{item.name}</Text>
                <Text style={styles.classMeta}>Grade {item.grade_level}  •  {item.student_count ?? 0} students</Text>
                <View style={styles.codePill}><Text style={styles.codeText}>CODE  {item.invite_code}</Text></View>
              </View>
              <MaterialIcons name="chevron-right" size={28} color="#8A96A5" />
            </Pressable>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIcon}><MaterialIcons name="school" size={48} color="#0061A5" /></View>
              <Text style={styles.emptyTitle}>No active classes yet</Text>
              <Text style={styles.emptyText}>Create your first class to start building a roster.</Text>
              <Pressable onPress={() => setShowCreate(true)} style={styles.emptyButton}><Text style={styles.addButtonText}>CREATE A CLASS</Text></Pressable>
            </View>
          }
        />
      )}

      <Modal animationType="fade" transparent visible={showCreate} onRequestClose={() => setShowCreate(false)}>
        <View style={styles.overlay}>
          <ScrollView contentContainerStyle={styles.modalCenter} keyboardShouldPersistTaps="handled">
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View><Text style={styles.modalTitle}>Create a class</Text><Text style={styles.modalText}>A unique invite code will be generated.</Text></View>
                <Pressable onPress={() => setShowCreate(false)}><MaterialIcons name="close" size={24} color="#66717F" /></Pressable>
              </View>
              <Text style={styles.label}>Class name</Text>
              <TextInput placeholder="e.g. Mathematics 8 - Rizal" placeholderTextColor="#9AA4B2" style={styles.input} value={name} onChangeText={setName} />
              <Text style={styles.label}>Grade level</Text>
              <TextInput keyboardType="number-pad" maxLength={2} placeholder="1–12" placeholderTextColor="#9AA4B2" style={styles.input} value={grade} onChangeText={setGrade} />
              <Pressable disabled={saving} onPress={createClass} style={styles.createButton}>
                {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addButtonText}>CREATE CLASS</Text>}
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F9FC', paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 18, paddingBottom: 28 },
  headerCopy: { flex: 1, paddingRight: 12 },
  eyebrow: { color: '#0061A5', fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: '#17212B', fontSize: 26, fontWeight: '800', marginTop: 4 },
  subtitle: { color: '#66717F', fontSize: 14, marginTop: 5 },
  iconButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#E3F1FF', alignItems: 'center', justifyContent: 'center' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { color: '#17212B', fontSize: 20, fontWeight: '800' },
  count: { color: '#738090', fontSize: 13, marginTop: 2 },
  addButton: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#0061A5', borderRadius: 22, paddingHorizontal: 15, paddingVertical: 11 },
  addButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', letterSpacing: 0.4 },
  loader: { flex: 1 },
  list: { paddingBottom: 28 },
  emptyList: { flexGrow: 1 },
  classCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 17, marginBottom: 12, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#E8EDF2', shadowColor: '#23577B', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  pressed: { opacity: 0.78 },
  classIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: '#E3F1FF', alignItems: 'center', justifyContent: 'center' },
  classInfo: { flex: 1, marginLeft: 14 },
  className: { color: '#17212B', fontSize: 17, fontWeight: '800' },
  classMeta: { color: '#66717F', fontSize: 13, marginTop: 4 },
  codePill: { alignSelf: 'flex-start', backgroundColor: '#FFF3C7', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4, marginTop: 9 },
  codeText: { color: '#7A5900', fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 60 },
  emptyIcon: { width: 92, height: 92, borderRadius: 46, backgroundColor: '#E3F1FF', alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: '#17212B', fontSize: 20, fontWeight: '800', marginTop: 18 },
  emptyText: { color: '#66717F', fontSize: 14, textAlign: 'center', marginTop: 7 },
  emptyButton: { backgroundColor: '#0061A5', borderRadius: 24, paddingHorizontal: 20, paddingVertical: 14, marginTop: 22 },
  overlay: { flex: 1, backgroundColor: 'rgba(18,31,43,0.55)' },
  modalCenter: { flexGrow: 1, justifyContent: 'center', padding: 22 },
  modalCard: { width: '100%', maxWidth: 440, alignSelf: 'center', backgroundColor: '#FFFFFF', borderRadius: 26, padding: 23 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  modalTitle: { color: '#17212B', fontSize: 21, fontWeight: '800' },
  modalText: { color: '#66717F', fontSize: 13, marginTop: 4 },
  label: { color: '#354150', fontSize: 13, fontWeight: '700', marginBottom: 7, marginTop: 10 },
  input: { height: 52, backgroundColor: '#F0F3F6', borderRadius: 15, paddingHorizontal: 15, color: '#17212B', fontSize: 15 },
  createButton: { height: 52, backgroundColor: '#0061A5', borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
});

import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, Modal, Pressable, RefreshControl,
  SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import type { Classroom } from '../dashboard';
import api from '../../lib/api';

type Student = {
  id: string; username: string; first_name: string; last_name: string;
  student_id_number: string | null; school_code: string | null;
};
type Enrollment = { id: string; student: Student; enrolled_at: string };

export default function ClassWorkspaceScreen() {
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const router = useRouter();
  const [classroom, setClassroom] = useState<Classroom | null>(null);
  const [roster, setRoster] = useState<Enrollment[]>([]);
  const [eligible, setEligible] = useState<Student[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!classId) return;
    try {
      const [classResponse, rosterResponse] = await Promise.all([
        api.get(`/classes/${classId}/`), api.get(`/classes/${classId}/roster/`),
      ]);
      setClassroom(classResponse.data);
      setRoster(rosterResponse.data.results ?? rosterResponse.data);
    } catch (error: any) {
      Alert.alert('Could not open class', error.response?.status === 404 ? 'This class was not found or does not belong to you.' : 'Please try again.', [
        { text: 'Back', onPress: () => router.back() },
      ]);
    } finally { setLoading(false); setRefreshing(false); }
  }, [classId, router]);

  useEffect(() => { loadWorkspace(); }, [loadWorkspace]);

  const openAddStudents = async () => {
    if (!classId) return;
    setShowAdd(true); setSaving(true); setSelected([]); setSearch('');
    try {
      const response = await api.get(`/classes/${classId}/eligible-students/`);
      setEligible(response.data.results ?? response.data);
    } catch { Alert.alert('Could not load students', 'Please try again.'); setShowAdd(false); }
    finally { setSaving(false); }
  };

  const filteredStudents = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return eligible;
    return eligible.filter((student) => `${student.first_name} ${student.last_name} ${student.username} ${student.student_id_number ?? ''}`.toLowerCase().includes(query));
  }, [eligible, search]);

  const addStudents = async () => {
    if (!selected.length || !classId) return;
    setSaving(true);
    try {
      await api.post(`/classes/${classId}/enroll/`, { student_ids: selected });
      setShowAdd(false); setSelected([]);
      await loadWorkspace();
    } catch (error: any) {
      Alert.alert('Could not add students', error.response?.data?.error ?? 'Please try again.');
    } finally { setSaving(false); }
  };

  const confirmRemove = (enrollment: Enrollment) => {
    const name = `${enrollment.student.first_name} ${enrollment.student.last_name}`.trim() || enrollment.student.username;
    Alert.alert('Remove student?', `${name} will be removed from this class, but their account will not be deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        try { await api.delete(`/classes/${classId}/roster/${enrollment.student.id}/`); await loadWorkspace(); }
        catch { Alert.alert('Could not remove student', 'Please try again.'); }
      } },
    ]);
  };

  const regenerateCode = () => Alert.alert('Generate a new code?', 'The current invite code will stop working.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Generate', onPress: async () => {
      try {
        const response = await api.post(`/classes/${classId}/regenerate-invite-code/`);
        setClassroom((value) => value ? { ...value, invite_code: response.data.invite_code } : value);
      } catch { Alert.alert('Could not generate code', 'Please try again.'); }
    } },
  ]);

  if (loading || !classroom) return <View style={styles.loading}><ActivityIndicator size="large" color="#0061A5" /></View>;

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.topbar}>
        <Pressable onPress={() => router.back()} style={styles.iconButton}><MaterialIcons name="arrow-back" size={23} color="#0061A5" /></Pressable>
        <View style={styles.topbarCopy}><Text numberOfLines={1} style={styles.className}>{classroom.name}</Text><Text style={styles.grade}>Grade {classroom.grade_level}</Text></View>
        <Pressable onPress={openAddStudents} style={styles.addButton}><MaterialIcons name="person-add" size={20} color="#FFFFFF" /><Text style={styles.addText}>Add</Text></Pressable>
      </View>

      <View style={styles.inviteCard}>
        <View style={styles.inviteIcon}><MaterialIcons name="vpn-key" size={24} color="#7A5900" /></View>
        <View style={styles.inviteCopy}><Text style={styles.inviteLabel}>STUDENT INVITE CODE</Text><Text selectable style={styles.inviteCode}>{classroom.invite_code}</Text></View>
        <Pressable onPress={regenerateCode} style={styles.regenerate}><MaterialIcons name="refresh" size={21} color="#0061A5" /><Text style={styles.regenerateText}>New code</Text></Pressable>
      </View>

      <View style={styles.tabs}>
        <View style={[styles.tab, styles.activeTab]}><MaterialIcons name="groups" size={19} color="#0061A5" /><Text style={styles.activeTabText}>Roster</Text></View>
        {['Curriculum', 'Quests', 'Analytics'].map((tab) => <Pressable key={tab} onPress={() => Alert.alert('Coming next', `${tab} will be added after the roster workflow.`)} style={styles.tab}><Text style={styles.tabText}>{tab}</Text></Pressable>)}
      </View>

      <View style={styles.rosterHeading}><View><Text style={styles.rosterTitle}>Class Roster</Text><Text style={styles.rosterCount}>{roster.length} enrolled students</Text></View></View>
      <FlatList
        contentContainerStyle={roster.length ? styles.rosterList : styles.emptyList}
        data={roster}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadWorkspace(); }} />}
        renderItem={({ item }) => {
          const fullName = `${item.student.first_name} ${item.student.last_name}`.trim() || item.student.username;
          const initials = `${item.student.first_name?.[0] ?? ''}${item.student.last_name?.[0] ?? ''}` || item.student.username.slice(0, 2);
          return <View style={styles.studentRow}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{initials.toUpperCase()}</Text></View>
            <View style={styles.studentCopy}><Text style={styles.studentName}>{fullName}</Text><Text style={styles.studentMeta}>@{item.student.username}{item.student.student_id_number ? `  •  ${item.student.student_id_number}` : ''}</Text></View>
            <Pressable accessibilityLabel={`Remove ${fullName}`} onPress={() => confirmRemove(item)} style={styles.remove}><MaterialIcons name="person-remove" size={21} color="#B3261E" /></Pressable>
          </View>;
        }}
        ListEmptyComponent={<View style={styles.empty}><MaterialIcons name="group-add" size={49} color="#0061A5" /><Text style={styles.emptyTitle}>Your roster is empty</Text><Text style={styles.emptyText}>Add students manually or share the invite code above.</Text><Pressable onPress={openAddStudents} style={styles.emptyButton}><Text style={styles.addText}>ADD STUDENTS</Text></Pressable></View>}
      />

      <Modal animationType="slide" transparent visible={showAdd} onRequestClose={() => setShowAdd(false)}>
        <View style={styles.overlay}><View style={styles.sheet}>
          <View style={styles.sheetHeader}><View><Text style={styles.sheetTitle}>Add students</Text><Text style={styles.sheetSubtitle}>Students from your school who are not in this class.</Text></View><Pressable onPress={() => setShowAdd(false)}><MaterialIcons name="close" size={25} color="#66717F" /></Pressable></View>
          <View style={styles.search}><MaterialIcons name="search" size={22} color="#718091" /><TextInput placeholder="Search name, username, or ID" placeholderTextColor="#9AA4B2" value={search} onChangeText={setSearch} style={styles.searchInput} /></View>
          {saving && !eligible.length ? <ActivityIndicator style={{ flex: 1 }} color="#0061A5" /> : <FlatList
            data={filteredStudents} keyExtractor={(item) => item.id} contentContainerStyle={filteredStudents.length ? undefined : styles.emptyList}
            renderItem={({ item }) => {
              const checked = selected.includes(item.id);
              const name = `${item.first_name} ${item.last_name}`.trim() || item.username;
              return <Pressable onPress={() => setSelected((current) => checked ? current.filter((id) => id !== item.id) : [...current, item.id])} style={styles.pickRow}>
                <MaterialIcons name={checked ? 'check-box' : 'check-box-outline-blank'} size={25} color={checked ? '#0061A5' : '#8793A1'} />
                <View style={styles.studentCopy}><Text style={styles.studentName}>{name}</Text><Text style={styles.studentMeta}>@{item.username}{item.student_id_number ? `  •  ${item.student_id_number}` : ''}</Text></View>
              </Pressable>;
            }}
            ListEmptyComponent={<View style={styles.empty}><Text style={styles.emptyTitle}>No eligible students</Text><Text style={styles.emptyText}>All available students may already be enrolled.</Text></View>}
          />}
          <Pressable disabled={!selected.length || saving} onPress={addStudents} style={[styles.confirmButton, (!selected.length || saving) && styles.disabled]}>{saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addText}>ADD {selected.length || ''} STUDENT{selected.length === 1 ? '' : 'S'}</Text>}</Pressable>
        </View></View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F9FC', paddingHorizontal: 18 }, loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topbar: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16 }, iconButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#E3F1FF', alignItems: 'center', justifyContent: 'center' },
  topbarCopy: { flex: 1, marginHorizontal: 12 }, className: { color: '#17212B', fontSize: 20, fontWeight: '800' }, grade: { color: '#66717F', fontSize: 12, marginTop: 2 },
  addButton: { backgroundColor: '#0061A5', borderRadius: 22, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 6 }, addText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', letterSpacing: 0.4 },
  inviteCard: { backgroundColor: '#FFF7D9', borderRadius: 18, padding: 15, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#F4E5AD' }, inviteIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#FFEDAE', alignItems: 'center', justifyContent: 'center' }, inviteCopy: { flex: 1, marginLeft: 12 }, inviteLabel: { color: '#7A5900', fontSize: 9, fontWeight: '800', letterSpacing: 1 }, inviteCode: { color: '#3F350F', fontSize: 21, fontWeight: '900', letterSpacing: 3, marginTop: 2 }, regenerate: { alignItems: 'center', padding: 7 }, regenerateText: { color: '#0061A5', fontSize: 10, fontWeight: '700', marginTop: 2 },
  tabs: { flexDirection: 'row', marginTop: 18, borderBottomWidth: 1, borderColor: '#DCE3EA' }, tab: { flex: 1, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5 }, activeTab: { borderBottomWidth: 3, borderColor: '#0061A5' }, activeTabText: { color: '#0061A5', fontSize: 12, fontWeight: '800' }, tabText: { color: '#6F7B89', fontSize: 11, fontWeight: '700' },
  rosterHeading: { paddingVertical: 17 }, rosterTitle: { color: '#17212B', fontSize: 19, fontWeight: '800' }, rosterCount: { color: '#66717F', fontSize: 12, marginTop: 2 }, rosterList: { paddingBottom: 20 }, emptyList: { flexGrow: 1 },
  studentRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 13, marginBottom: 9, borderWidth: 1, borderColor: '#E6EBF0' }, avatar: { width: 45, height: 45, borderRadius: 23, backgroundColor: '#DCEEFF', alignItems: 'center', justifyContent: 'center' }, avatarText: { color: '#0061A5', fontWeight: '900' }, studentCopy: { flex: 1, marginLeft: 11 }, studentName: { color: '#17212B', fontSize: 15, fontWeight: '800' }, studentMeta: { color: '#6E7A88', fontSize: 11, marginTop: 3 }, remove: { padding: 10 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }, emptyTitle: { color: '#17212B', fontSize: 18, fontWeight: '800', marginTop: 12 }, emptyText: { color: '#66717F', fontSize: 13, textAlign: 'center', lineHeight: 19, marginTop: 6 }, emptyButton: { backgroundColor: '#0061A5', borderRadius: 23, paddingHorizontal: 18, paddingVertical: 13, marginTop: 18 },
  overlay: { flex: 1, backgroundColor: 'rgba(18,31,43,0.5)', justifyContent: 'flex-end' }, sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, height: '82%', padding: 20 }, sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 }, sheetTitle: { color: '#17212B', fontSize: 21, fontWeight: '800' }, sheetSubtitle: { color: '#66717F', fontSize: 12, marginTop: 3 }, search: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F0F3F6', borderRadius: 16, paddingHorizontal: 14, marginBottom: 13 }, searchInput: { flex: 1, height: 49, marginLeft: 8, color: '#17212B' }, pickRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderBottomWidth: 1, borderColor: '#EDF0F3' }, confirmButton: { height: 52, borderRadius: 26, backgroundColor: '#0061A5', alignItems: 'center', justifyContent: 'center', marginTop: 12 }, disabled: { opacity: 0.45 },
});

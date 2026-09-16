import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, Modal, Pressable, RefreshControl,
  SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import type { Classroom } from '../dashboard';
import api from '../../../lib/api';

type Student = {
  id: string; username: string; first_name: string; last_name: string;
  student_id_number: string | null; school_code: string | null;
};
type Enrollment = { id: string; student: Student; enrolled_at: string };
type WorkspaceTab = 'roster' | 'curriculum' | 'quests' | 'analytics';
type EducationalQuest = { id: string; name: string; skill_name: string; due_date: string | null; problems: unknown[] };

const studentLabel = (student: Student) => {
  const lrn = student.student_id_number?.trim();
  return `@${student.username}${lrn && student.username.toLowerCase() !== `lrn-${lrn}`.toLowerCase() ? `  ·  LRN ${lrn}` : ''}`;
};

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
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('roster');
  const [assignedQuests, setAssignedQuests] = useState<EducationalQuest[]>([]);
  const [availableQuests, setAvailableQuests] = useState<EducationalQuest[]>([]);
  const [questsLoading, setQuestsLoading] = useState(false);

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

  const loadQuests = async () => {
    if (!classId) return;
    setQuestsLoading(true);
    try {
      const response = await api.get(`/classes/${classId}/educational-quests/`);
      setAssignedQuests(response.data.assigned);
      setAvailableQuests(response.data.available);
    } catch { Alert.alert('Could not load quests', 'Please try again.'); }
    finally { setQuestsLoading(false); }
  };

  const selectTab = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    if (tab === 'quests') loadQuests();
  };

  const toggleTerm = async (termNumber: 1 | 2 | 3) => {
    if (!classroom) return;
    const field = `term${termNumber}_locked` as 'term1_locked' | 'term2_locked' | 'term3_locked';
    const nextLocked = !classroom[field];
    try {
      const response = await api.patch(`/classes/${classId}/curriculum-terms/`, { term_number: termNumber, locked: nextLocked });
      setClassroom(response.data);
    } catch { Alert.alert('Could not update term', 'Please try again.'); }
  };

  const assignQuest = (quest: EducationalQuest) => Alert.alert('Assign as homework?', `${quest.name} will be assigned now and due in 7 days.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Assign', onPress: async () => {
      try { await api.post(`/classes/${classId}/assign-quest/`, { quest_id: quest.id }); await loadQuests(); }
      catch (error: any) { Alert.alert('Could not assign quest', error.response?.data?.error ?? 'Please try again.'); }
    } },
  ]);

  const unassignQuest = (quest: EducationalQuest) => Alert.alert('Remove homework?', `${quest.name} will return to the available quest library.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: async () => {
      try { await api.post(`/classes/${classId}/unassign-quest/${quest.id}/`); await loadQuests(); }
      catch { Alert.alert('Could not remove quest', 'Please try again.'); }
    } },
  ]);

  if (loading || !classroom) return <View style={styles.loading}><ActivityIndicator size="large" color="#0061A5" /></View>;

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.topbar}>
        <Pressable onPress={() => router.back()} style={styles.iconButton}><MaterialIcons name="arrow-back" size={23} color="#172B4D" /></Pressable>
        <View style={styles.topbarCopy}><Text numberOfLines={1} style={styles.className}>{classroom.name}</Text><Text style={styles.grade}>Grade {classroom.grade_level}</Text></View>
        <Pressable onPress={openAddStudents} style={styles.addButton}><MaterialIcons name="person-add" size={20} color="#FFFFFF" /><Text style={styles.addText}>Add</Text></Pressable>
      </View>

      <View style={styles.inviteCard}>
        <View style={styles.inviteGlow} />
        <View style={styles.inviteIcon}><MaterialIcons name="vpn-key" size={25} color="#075F9C" /></View>
        <View style={styles.inviteCopy}><Text style={styles.inviteLabel}>STUDENT INVITE CODE</Text><Text selectable style={styles.inviteCode}>{classroom.invite_code}</Text></View>
        <Pressable onPress={regenerateCode} style={styles.regenerate}><MaterialIcons name="refresh" size={21} color="#FFFFFF" /><Text style={styles.regenerateText}>New code</Text></Pressable>
      </View>

      <View style={styles.tabs}>
        <Pressable onPress={() => selectTab('roster')} style={[styles.tab, activeTab === 'roster' && styles.activeTab]}><MaterialIcons name="groups" size={17} color={activeTab === 'roster' ? '#0878BD' : '#6F7B89'} /><Text style={activeTab === 'roster' ? styles.activeTabText : styles.tabText}>Roster</Text></Pressable>
        <Pressable onPress={() => selectTab('curriculum')} style={[styles.tab, activeTab === 'curriculum' && styles.activeTab]}><Text style={activeTab === 'curriculum' ? styles.activeTabText : styles.tabText}>Terms</Text></Pressable>
        <Pressable onPress={() => selectTab('quests')} style={[styles.tab, activeTab === 'quests' && styles.activeTab]}><Text style={activeTab === 'quests' ? styles.activeTabText : styles.tabText}>Homework</Text></Pressable>
        <Pressable onPress={() => selectTab('analytics')} style={[styles.tab, activeTab === 'analytics' && styles.activeTab]}><Text style={activeTab === 'analytics' ? styles.activeTabText : styles.tabText}>Analytics</Text></Pressable>
      </View>

      {activeTab === 'roster' && <><View style={styles.rosterHeading}><View><Text style={styles.rosterTitle}>Class Roster</Text><Text style={styles.rosterCount}>{roster.length} {roster.length === 1 ? 'student' : 'students'} enrolled</Text></View><View style={styles.countBadge}><Text style={styles.countBadgeText}>{roster.length}</Text></View></View><FlatList
        contentContainerStyle={roster.length ? styles.rosterList : styles.emptyList}
        data={roster}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadWorkspace(); }} />}
        renderItem={({ item }) => {
          const fullName = `${item.student.first_name} ${item.student.last_name}`.trim() || item.student.username;
          const initials = `${item.student.first_name?.[0] ?? ''}${item.student.last_name?.[0] ?? ''}` || item.student.username.slice(0, 2);
          return <View style={styles.studentRow}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{initials.toUpperCase()}</Text></View>
            <View style={styles.studentCopy}><Text style={styles.studentName}>{fullName}</Text><Text style={styles.studentMeta}>{studentLabel(item.student)}</Text></View>
            <Pressable accessibilityLabel={`Remove ${fullName}`} onPress={() => confirmRemove(item)} style={styles.remove}><MaterialIcons name="person-remove" size={21} color="#B3261E" /></Pressable>
          </View>;
        }}
        ListEmptyComponent={<View style={styles.empty}><View style={styles.emptyIcon}><MaterialIcons name="group-add" size={44} color="#0878BD" /></View><Text style={styles.emptyTitle}>Build your class roster</Text><Text style={styles.emptyText}>Add students from your school, or share the invite code above so they can join.</Text><Pressable onPress={openAddStudents} style={styles.emptyButton}><MaterialIcons name="person-add" size={19} color="#FFFFFF" /><Text style={styles.addText}>ADD STUDENTS</Text></Pressable></View>}
      /></>}

      {activeTab === 'curriculum' && <ScrollView contentContainerStyle={styles.workspaceContent}>
        <Text style={styles.workspaceTitle}>Curriculum Access</Text><Text style={styles.workspaceSubtitle}>Control which curriculum terms students can open. Changes take effect immediately.</Text>
        {([1, 2, 3] as const).map((term) => {
          const locked = classroom[`term${term}_locked` as const];
          return <View key={term} style={styles.termCard}><View style={[styles.termIcon, !locked && styles.termIconOpen]}><MaterialIcons name={locked ? 'lock' : 'lock-open'} size={24} color={locked ? '#8A5A00' : '#0878BD'} /></View><View style={styles.termCopy}><Text style={styles.termTitle}>Term {term}</Text><Text style={styles.termStatus}>{locked ? 'Locked for students' : 'Open for learning'}</Text></View><Pressable onPress={() => toggleTerm(term)} style={[styles.termButton, !locked && styles.termButtonLock]}><Text style={[styles.termButtonText, !locked && styles.termButtonTextLock]}>{locked ? 'UNLOCK' : 'LOCK'}</Text></Pressable></View>;
        })}
        <View style={styles.tipCard}><MaterialIcons name="info-outline" size={21} color="#0878BD" /><Text style={styles.tipText}>Unlock terms as your class progresses through the school year.</Text></View>
      </ScrollView>}

      {activeTab === 'quests' && <ScrollView contentContainerStyle={styles.workspaceContent} refreshControl={<RefreshControl refreshing={questsLoading} onRefresh={loadQuests} />}>
        <Text style={styles.workspaceTitle}>Educational Homework</Text><Text style={styles.workspaceSubtitle}>Assign grade-level math quests for students to complete outside class.</Text>
        <Text style={styles.questSectionTitle}>ASSIGNED HOMEWORK</Text>
        {!assignedQuests.length && !questsLoading && <View style={styles.smallEmpty}><MaterialIcons name="assignment" size={30} color="#89A0B5" /><Text style={styles.smallEmptyTitle}>No homework assigned</Text><Text style={styles.smallEmptyText}>Choose a quest from the library below.</Text></View>}
        {assignedQuests.map((quest) => <View key={quest.id} style={styles.questCard}><View style={styles.questIcon}><MaterialIcons name="assignment-turned-in" size={23} color="#0878BD" /></View><View style={styles.questCopy}><Text style={styles.questName}>{quest.name}</Text><Text style={styles.questMeta}>{quest.skill_name} Â· {quest.problems.length} problems</Text><Text style={styles.dueText}>Due {quest.due_date ? new Date(quest.due_date).toLocaleDateString() : 'not set'}</Text><View style={styles.assignedPill}><Text style={styles.assignedPillText}>ASSIGNED</Text></View></View><Pressable accessibilityLabel={`Remove ${quest.name}`} onPress={() => unassignQuest(quest)} style={styles.questRemove}><MaterialIcons name="close" size={20} color="#B33E43" /></Pressable></View>)}
        <Text style={styles.questSectionTitle}>QUEST LIBRARY</Text>
        {!availableQuests.length && !questsLoading && <View style={styles.smallEmpty}><Text style={styles.smallEmptyTitle}>No grade-level quests available</Text><Text style={styles.smallEmptyText}>Ask an administrator to add quests for Grade {classroom.grade_level}.</Text></View>}
        {availableQuests.map((quest) => <Pressable key={quest.id} onPress={() => assignQuest(quest)} style={({ pressed }) => [styles.questCard, pressed && styles.pressed]}><View style={[styles.questIcon, styles.questIconAvailable]}><MaterialIcons name="auto-stories" size={23} color="#7A5900" /></View><View style={styles.questCopy}><Text style={styles.questName}>{quest.name}</Text><Text style={styles.questMeta}>{quest.skill_name} Â· {quest.problems.length} problems</Text></View><View style={styles.assignButton}><MaterialIcons name="add" size={20} color="#FFFFFF" /></View></Pressable>)}
        {questsLoading && <ActivityIndicator style={styles.questLoader} color="#0878BD" />}
      </ScrollView>}

      {activeTab === 'analytics' && <View style={styles.analyticsEmpty}><View style={styles.emptyIcon}><MaterialIcons name="insights" size={42} color="#0878BD" /></View><Text style={styles.emptyTitle}>Analytics coming soon</Text><Text style={styles.emptyText}>Student progress and homework performance will appear here.</Text></View>}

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
                <View style={styles.studentCopy}><Text style={styles.studentName}>{name}</Text><Text style={styles.studentMeta}>{studentLabel(item)}</Text></View>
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
  screen: { flex: 1, backgroundColor: '#F8FAFD' }, loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8FAFD' },
  topbar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 18, backgroundColor: '#FFFFFF' }, iconButton: { width: 44, height: 44, borderRadius: 15, backgroundColor: '#F0F4F8', alignItems: 'center', justifyContent: 'center' },
  topbarCopy: { flex: 1, marginHorizontal: 13 }, className: { color: '#152033', fontSize: 21, fontWeight: '900' }, grade: { color: '#778292', fontSize: 12, fontWeight: '600', marginTop: 3 },
  addButton: { height: 44, backgroundColor: '#0878BD', borderRadius: 16, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 6, shadowColor: '#0878BD', shadowOpacity: .22, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 }, addText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', letterSpacing: .5 },
  inviteCard: { height: 116, marginHorizontal: 20, marginTop: 8, backgroundColor: '#0878BD', borderRadius: 26, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', overflow: 'hidden', shadowColor: '#0878BD', shadowOpacity: .2, shadowRadius: 13, shadowOffset: { width: 0, height: 6 }, elevation: 5 }, inviteGlow: { position: 'absolute', width: 170, height: 170, borderRadius: 85, right: -45, top: -75, backgroundColor: '#159DE7', opacity: .72 }, inviteIcon: { width: 52, height: 52, borderRadius: 17, backgroundColor: '#DFF3FF', alignItems: 'center', justifyContent: 'center' }, inviteCopy: { flex: 1, marginLeft: 13 }, inviteLabel: { color: '#D7F0FF', fontSize: 9, fontWeight: '900', letterSpacing: 1.3 }, inviteCode: { color: '#FFFFFF', fontSize: 23, fontWeight: '900', letterSpacing: 3.5, marginTop: 4 }, regenerate: { minWidth: 56, alignItems: 'center', padding: 7 }, regenerateText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', marginTop: 3 },
  tabs: { flexDirection: 'row', marginHorizontal: 20, marginTop: 22, padding: 5, borderRadius: 18, backgroundColor: '#EAF0F6' }, tab: { flex: 1, minHeight: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 }, activeTab: { backgroundColor: '#FFFFFF', shadowColor: '#617286', shadowOpacity: .12, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 }, activeTabText: { color: '#0878BD', fontSize: 11, fontWeight: '900' }, tabText: { color: '#6F7B89', fontSize: 10, fontWeight: '700' },
  rosterHeading: { paddingHorizontal: 20, paddingTop: 25, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, rosterTitle: { color: '#17212B', fontSize: 20, fontWeight: '900' }, rosterCount: { color: '#788391', fontSize: 12, marginTop: 3 }, countBadge: { minWidth: 35, height: 35, borderRadius: 18, paddingHorizontal: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E1F2FC' }, countBadgeText: { color: '#0878BD', fontSize: 13, fontWeight: '900' }, rosterList: { paddingHorizontal: 20, paddingBottom: 24 }, emptyList: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 24 },
  studentRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 19, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#E9EEF4', shadowColor: '#52677A', shadowOpacity: .06, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 }, avatar: { width: 47, height: 47, borderRadius: 16, backgroundColor: '#DFF2FE', alignItems: 'center', justifyContent: 'center' }, avatarText: { color: '#0878BD', fontWeight: '900' }, studentCopy: { flex: 1, marginLeft: 12 }, studentName: { color: '#17212B', fontSize: 15, fontWeight: '900' }, studentMeta: { color: '#768291', fontSize: 11, marginTop: 3 }, remove: { width: 39, height: 39, borderRadius: 13, backgroundColor: '#FFF0F0', alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, minHeight: 300, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 40 }, emptyIcon: { width: 88, height: 88, borderRadius: 28, backgroundColor: '#E1F3FE', alignItems: 'center', justifyContent: 'center' }, emptyTitle: { color: '#17212B', fontSize: 20, fontWeight: '900', marginTop: 18 }, emptyText: { color: '#6D7886', fontSize: 13, maxWidth: 310, textAlign: 'center', lineHeight: 20, marginTop: 7 }, emptyButton: { height: 48, backgroundColor: '#0878BD', borderRadius: 17, paddingHorizontal: 20, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', marginTop: 22, shadowColor: '#0878BD', shadowOpacity: .22, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  workspaceContent: { paddingHorizontal: 20, paddingTop: 25, paddingBottom: 36 }, workspaceTitle: { color: '#17212B', fontSize: 21, fontWeight: '900' }, workspaceSubtitle: { color: '#6D7886', fontSize: 13, lineHeight: 20, marginTop: 5, marginBottom: 20 },
  termCard: { minHeight: 86, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 20, padding: 14, marginBottom: 11, borderWidth: 1, borderColor: '#E8EDF3' }, termIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF0C9' }, termIconOpen: { backgroundColor: '#DFF3FE' }, termCopy: { flex: 1, marginLeft: 13 }, termTitle: { color: '#17212B', fontSize: 16, fontWeight: '900' }, termStatus: { color: '#778392', fontSize: 11, marginTop: 3 }, termButton: { height: 35, borderRadius: 12, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0878BD' }, termButtonLock: { backgroundColor: '#FFF0F0' }, termButtonText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900', letterSpacing: .4 }, termButtonTextLock: { color: '#B33E43' }, tipCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#EAF6FD', borderRadius: 17, padding: 15, marginTop: 8 }, tipText: { flex: 1, color: '#466578', fontSize: 12, lineHeight: 18 },
  questSectionTitle: { color: '#697686', fontSize: 10, fontWeight: '900', letterSpacing: 1.2, marginTop: 9, marginBottom: 10 }, questCard: { minHeight: 87, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 20, padding: 14, marginBottom: 11, borderWidth: 1, borderColor: '#E7EDF3' }, questIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#DFF3FE', alignItems: 'center', justifyContent: 'center' }, questIconAvailable: { backgroundColor: '#FFF1C9' }, questCopy: { flex: 1, marginLeft: 12 }, questName: { color: '#17212B', fontSize: 15, fontWeight: '900' }, questMeta: { color: '#788493', fontSize: 11, marginTop: 4 }, dueText: { color: '#B06A00', fontSize: 10, fontWeight: '800', marginTop: 4 }, assignedPill: { alignSelf: 'flex-start', backgroundColor: '#DDF5E8', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3, marginTop: 7 }, assignedPillText: { color: '#25784B', fontSize: 8, fontWeight: '900', letterSpacing: .5 }, questRemove: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#FFF0F0', alignItems: 'center', justifyContent: 'center' }, assignButton: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#0878BD', alignItems: 'center', justifyContent: 'center' }, smallEmpty: { alignItems: 'center', backgroundColor: '#F0F4F8', borderRadius: 19, padding: 20, marginBottom: 16 }, smallEmptyTitle: { color: '#344251', fontSize: 14, fontWeight: '800', marginTop: 7 }, smallEmptyText: { color: '#7B8794', fontSize: 11, textAlign: 'center', marginTop: 4 }, questLoader: { paddingVertical: 30 }, analyticsEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 }, pressed: { opacity: .76 },
  overlay: { flex: 1, backgroundColor: 'rgba(18,31,43,0.5)', justifyContent: 'flex-end' }, sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, height: '82%', padding: 20 }, sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 }, sheetTitle: { color: '#17212B', fontSize: 21, fontWeight: '800' }, sheetSubtitle: { color: '#66717F', fontSize: 12, marginTop: 3 }, search: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F0F3F6', borderRadius: 16, paddingHorizontal: 14, marginBottom: 13 }, searchInput: { flex: 1, height: 49, marginLeft: 8, color: '#17212B' }, pickRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderBottomWidth: 1, borderColor: '#EDF0F3' }, confirmButton: { height: 52, borderRadius: 26, backgroundColor: '#0061A5', alignItems: 'center', justifyContent: 'center', marginTop: 12 }, disabled: { opacity: 0.45 },
});

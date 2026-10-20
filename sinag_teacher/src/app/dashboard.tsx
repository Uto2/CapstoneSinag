import { LightArt, Entrance, learningStyles, AppAlert as Alert, MobileScreen as SafeAreaView, SheetBackdrop } from '../../../sinag_shared/mobileUI';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';

export type Classroom = { id: string; name: string; grade_level: number; invite_code: string; student_count: number; current_quest?: string | null; quest_progress?: number | null; term1_locked: boolean; term2_locked: boolean; term3_locked: boolean };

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
  const [updatingQuarter, setUpdatingQuarter] = useState(false);
  const toggleQuarter = async (classroom: Classroom, quarter: number, locked: boolean) => {
    setUpdatingQuarter(true);
    try {
      await api.patch(`/classes/${classroom.id}/curriculum-terms/`, { term_number: quarter, locked: !locked });
      setClasses(current => current.map(item => item.id === classroom.id ? { ...item, [`term${quarter}_locked`]: !locked } : item));
    } catch { Alert.alert('Could not update quarter', 'Please check your connection and try again.'); }
    finally { setUpdatingQuarter(false); }
  };

  const loadClasses = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try { const response = await api.get('/classes/'); setClasses(response.data.results ?? response.data); }
    catch (error: any) {
      if (error.response?.status === 401) {
        await logout();
        Alert.alert('Session expired', 'Please log in again.', [{ text: 'OK', onPress: () => router.replace('/') }]);
      } else Alert.alert('Could not load classes', error.response?.data?.detail ?? 'Check that the SINAG backend is running.');
    }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useFocusEffect(useCallback(() => { loadClasses(); }, [loadClasses]));

  const createClass = async () => {
    const gradeNumber = Number(grade);
    if (!name.trim() || ![7, 8, 9, 10].includes(gradeNumber)) {
      Alert.alert('Invalid class', 'Enter a class name and choose a grade level from 7 to 10.'); return;
    }
    setSaving(true);
    try { await api.post('/classes/', { name: name.trim(), grade_level: gradeNumber }); setName(''); setGrade(''); setShowCreate(false); await loadClasses(true); }
    catch (error: any) { Alert.alert('Could not create class', error.response?.data?.detail ?? 'Please check the class details.'); }
    finally { setSaving(false); }
  };

  const firstName = teacher?.first_name || teacher?.username || 'Teacher';
  const lastName = teacher?.last_name || '';
  const displayName = [firstName, lastName].filter(Boolean).join(' ');
  const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();

  const listHeader = <>
    <View style={styles.topBar}>
      <Pressable accessibilityLabel="Edit profile" onPress={() => router.push('/profile' as any)} style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></Pressable>
      <View style={styles.brandRow}><Text style={styles.brand}>SINAG</Text><Text style={styles.brandLight}> Teacher</Text></View>
      <Pressable accessibilityLabel="Open AI review queue" onPress={() => router.push('/review-queue' as any)} style={styles.notificationButton}><MaterialIcons name="fact-check" size={25} color="#26323E" /></Pressable>
    </View>
    <Entrance><View style={styles.hero}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ flex: 1 }}>
      <Text style={styles.welcome}>Welcome back, {displayName}!</Text>
      <Text style={styles.intro}>Here is a quick overview of your active math quests.</Text>
      </View><LightArt kind="teacher" size={88} /></View>
      <Pressable onPress={() => setShowCreate(true)} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}><MaterialIcons name="add" size={23} color="#FFF" /><Text style={styles.primaryButtonText}>Create class</Text></Pressable>
    </View></Entrance>
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>Your Active Classes</Text>
    </View>
  </>;

  const addAnotherClass = <Pressable onPress={() => setShowCreate(true)} style={({ pressed }) => [styles.addCard, pressed && styles.pressed]}>
    <View style={styles.addIcon}><MaterialIcons name="add-circle-outline" size={31} color="#344150" /></View>
    <Text style={styles.addCardTitle}>Add Another Class</Text><Text style={styles.addCardText}>Set up a new learning environment</Text>
  </Pressable>;

  return <SafeAreaView style={styles.screen}>
    {loading ? <View style={styles.loadingWrap}>{listHeader}<ActivityIndicator style={styles.loader} size="large" color="#874723" /></View> : <FlatList
      data={classes} keyExtractor={(item) => item.id} ListHeaderComponent={listHeader} ListFooterComponent={addAnotherClass}
      ListEmptyComponent={<View style={styles.empty}><Text style={styles.emptyTitle}>No active classes yet</Text><Text style={styles.emptyText}>Create your first class to start building a roster.</Text></View>}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor="#874723" onRefresh={() => { setRefreshing(true); loadClasses(true); }} />}
      renderItem={({ item, index }) => {
        const progress = Math.max(0, Math.min(100, item.quest_progress ?? 0)); const hasQuest = Boolean(item.current_quest);
        return <Pressable onPress={() => router.push(`/class/${item.id}` as any)} style={({ pressed }) => [styles.classCard, index === 0 && styles.featuredCard, pressed && styles.pressed]}>
          <View style={styles.cardDecoration} />
          <View style={styles.cardTopRow}><View style={styles.subjectPill}><Text style={styles.subjectText}>GRADE {item.grade_level}</Text></View><View style={styles.studentRow}><MaterialIcons name="group" size={18} color="#4B5664" /><Text style={styles.studentText}>{item.student_count ?? 0} Students</Text></View></View>
          <Text style={styles.className}>{item.name}</Text><Text style={styles.questText}>Current Quest: {item.current_quest || 'No quest assigned'}</Text>
          <Text style={styles.questText}>Module quarters (also controls curriculum terms)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {([1, 2, 3] as const).map(quarter => {
              const locked = item[`term${quarter}_locked`];
              return <Pressable key={quarter} disabled={updatingQuarter} accessibilityRole="button"
                accessibilityLabel={`${locked ? 'Unlock' : 'Lock'} Quarter ${quarter}`}
                onPress={event => { event.stopPropagation(); toggleQuarter(item, quarter, locked); }}
                style={[styles.viewButton, { opacity: updatingQuarter ? 0.5 : 1 }]}>
                <Text style={styles.viewButtonText}>Q{quarter}: {locked ? 'Unlock' : 'Lock'}</Text>
              </Pressable>;
            })}
          </View>
          <View style={styles.progressLabels}><Text style={styles.progressLabel}>Quest Progress</Text><Text style={styles.progressLabel}>{hasQuest ? `${Math.round(progress)}%` : '—'}</Text></View>
          <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${progress}%` }, index > 0 && styles.secondaryProgress]} /></View>
          <View style={styles.cardFooter}><View style={styles.learnerStack}>
            {[0, 1, 2].slice(0, Math.min(item.student_count ?? 0, 3)).map((student) => <View key={student} style={[styles.miniAvatar, { marginLeft: student ? -7 : 0 }]}><MaterialIcons name="person" size={15} color="#34516B" /></View>)}
            {(item.student_count ?? 0) > 3 && <View style={[styles.moreStudents, { marginLeft: -7 }]}><Text style={styles.moreText}>+{item.student_count - 3}</Text></View>}
          </View><View style={[styles.viewButton, index > 0 && styles.viewButtonMuted]}><Text style={[styles.viewButtonText, index > 0 && styles.viewButtonTextMuted]}>View class</Text></View></View>
        </Pressable>;
      }}
    />}

    <Modal animationType="fade" transparent visible={showCreate} onRequestClose={() => setShowCreate(false)}><SheetBackdrop style={styles.overlay}><ScrollView contentContainerStyle={styles.modalCenter} keyboardShouldPersistTaps="handled"><View style={styles.modalCard}>
      <View style={styles.modalHeader}><View><Text style={styles.modalTitle}>Create a class</Text><Text style={styles.modalText}>A unique invite code will be generated.</Text></View><Pressable onPress={() => setShowCreate(false)}><MaterialIcons name="close" size={24} color="#66717F" /></Pressable></View>
      <Text style={styles.label}>Class name</Text><TextInput placeholder="e.g. Grade 8 - Rizal" placeholderTextColor="#9AA4B2" style={styles.input} value={name} onChangeText={setName} />
      <Text style={styles.label}>Grade level</Text>
      <View style={styles.gradeOptions}>
        {[7, 8, 9, 10].map((level) => <Pressable key={level} accessibilityRole="radio" accessibilityState={{ selected: grade === String(level) }} onPress={() => setGrade(String(level))} style={({ pressed }) => [styles.gradeOption, grade === String(level) && styles.gradeOptionSelected, pressed && styles.pressed]}><Text style={[styles.gradeOptionText, grade === String(level) && styles.gradeOptionTextSelected]}>Grade {level}</Text></Pressable>)}
      </View>
      <Pressable disabled={saving} onPress={createClass} style={styles.createButton}>{saving ? <ActivityIndicator color="#FFF" /> : <Text style={styles.primaryButtonText}>Create class</Text>}</Pressable>
    </View></ScrollView></SheetBackdrop></Modal>
  </SafeAreaView>;
}

const styles = learningStyles({
  screen: { flex: 1, backgroundColor: '#FFF' }, list: { paddingBottom: 36 }, loadingWrap: { flex: 1 }, loader: { flex: 1 },
  topBar: { height: 64, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', backgroundColor: '#F3F7FD' },
  avatar: { width: 39, height: 39, borderRadius: 20, backgroundColor: '#0B75B8', borderWidth: 2, borderColor: '#874723', alignItems: 'center', justifyContent: 'center' }, avatarText: { color: '#FFF', fontSize: 13, fontWeight: '900' },
  brandRow: { flex: 1, flexDirection: 'row', marginLeft: 10 }, brand: { color: '#0667AA', fontSize: 20, fontWeight: '900' }, brandLight: { color: '#0667AA', fontSize: 20, fontWeight: '700' }, notificationButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  hero: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 20 }, welcome: { color: '#171B20', fontSize: 24, lineHeight: 30, fontWeight: '900' }, intro: { color: '#5E6875', fontSize: 14, lineHeight: 21, marginTop: 6, maxWidth: 340 },
  primaryButton: { alignSelf: 'flex-start', height: 46, marginTop: 2, paddingHorizontal: 20, borderRadius: 24, backgroundColor: '#874723', flexDirection: 'row', alignItems: 'center', gap: 11, elevation: 3 }, primaryButtonText: { color: '#FFF', fontSize: 13, fontWeight: '900', letterSpacing: .25 }, pressed: { opacity: .78, transform: [{ scale: .99 }] },
  sectionHeader: { paddingHorizontal: 20, marginBottom: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, sectionTitle: { color: '#20242A', fontSize: 17, fontWeight: '900' }, filterButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EEF3F9', alignItems: 'center', justifyContent: 'center' },
  classCard: { marginHorizontal: 20, marginBottom: 18, padding: 18, borderRadius: 38, overflow: 'hidden', backgroundColor: '#FFF', borderWidth: 1, borderColor: '#EEF1F5', shadowColor: '#546272', shadowOpacity: .11, shadowRadius: 18, shadowOffset: { width: 0, height: 7 }, elevation: 4 }, featuredCard: { borderColor: '#EBDDCC', shadowColor: '#16A9F1', shadowOpacity: .25, elevation: 7 },
  cardDecoration: { position: 'absolute', width: 190, height: 190, borderRadius: 95, right: -60, top: -68, backgroundColor: '#F4F8FC' }, cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, subjectPill: { backgroundColor: '#FBEAC6', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5 }, subjectText: { color: '#2667A0', fontSize: 11, fontWeight: '900', letterSpacing: .25 }, studentRow: { flexDirection: 'row', alignItems: 'center', gap: 4 }, studentText: { color: '#4B5664', fontSize: 13, fontWeight: '700' },
  className: { color: '#171B20', fontSize: 23, lineHeight: 30, fontWeight: '900', marginTop: 14 }, questText: { color: '#596473', fontSize: 14, marginTop: 5 }, progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 18, marginBottom: 5 }, progressLabel: { color: '#4D5865', fontSize: 11 }, progressTrack: { height: 8, backgroundColor: '#E1E6ED', borderRadius: 4, overflow: 'hidden' }, progressFill: { height: '100%', borderRadius: 4, backgroundColor: '#874723' }, secondaryProgress: { backgroundColor: '#874723' },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 18 }, learnerStack: { minHeight: 34, flexDirection: 'row', alignItems: 'center' }, miniAvatar: { width: 29, height: 29, borderRadius: 15, backgroundColor: '#E6EEF7', borderWidth: 2, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center' }, moreStudents: { minWidth: 34, height: 29, paddingHorizontal: 5, borderRadius: 15, backgroundColor: '#EDF2F8', borderWidth: 2, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center' }, moreText: { color: '#586675', fontSize: 10, fontWeight: '800' },
  viewButton: { height: 39, borderRadius: 20, borderWidth: 2, borderColor: '#874723', paddingHorizontal: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF' }, viewButtonMuted: { borderColor: '#BCC8D6' }, viewButtonText: { color: '#874723', fontSize: 12, fontWeight: '900' }, viewButtonTextMuted: { color: '#46515F' },
  empty: { marginHorizontal: 20, padding: 28, alignItems: 'center', backgroundColor: '#F7FAFD', borderRadius: 28 }, emptyTitle: { color: '#17212B', fontSize: 18, fontWeight: '900' }, emptyText: { color: '#66717F', fontSize: 14, textAlign: 'center', marginTop: 7 },
  addCard: { minHeight: 120, marginHorizontal: 20, marginTop: 2, borderRadius: 38, borderWidth: 2, borderStyle: 'dashed', borderColor: '#B8C8DB', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF' }, addIcon: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#EBF1F8', alignItems: 'center', justifyContent: 'center' }, addCardTitle: { color: '#20242A', fontSize: 18, fontWeight: '900', marginTop: 17 }, addCardText: { color: '#6D7785', fontSize: 14, marginTop: 6 },
  overlay: { flex: 1, backgroundColor: 'rgba(18,31,43,0.55)' }, modalCenter: { flexGrow: 1, justifyContent: 'center', padding: 22 }, modalCard: { width: '100%', maxWidth: 440, alignSelf: 'center', backgroundColor: '#FFF', borderRadius: 28, padding: 18 }, modalHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 }, modalTitle: { color: '#17212B', fontSize: 21, fontWeight: '900' }, modalText: { color: '#66717F', fontSize: 13, marginTop: 4 }, label: { color: '#354150', fontSize: 13, fontWeight: '700', marginBottom: 7, marginTop: 10 }, input: { height: 52, backgroundColor: '#F0F3F6', borderRadius: 15, paddingHorizontal: 15, color: '#17212B', fontSize: 15 }, createButton: { height: 52, backgroundColor: '#874723', borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  gradeOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  gradeOption: { minWidth: '47%', flexGrow: 1, height: 48, borderRadius: 15, borderWidth: 1, borderColor: '#D7E0E9', backgroundColor: '#F0F3F6', alignItems: 'center', justifyContent: 'center' },
  gradeOptionSelected: { backgroundColor: '#E1F4FE', borderColor: '#874723', borderWidth: 2 },
  gradeOptionText: { color: '#536170', fontSize: 14, fontWeight: '800' },
  gradeOptionTextSelected: { color: '#874723' },
}, 'teacher');

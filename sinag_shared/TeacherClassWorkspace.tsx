import { FormSheet, learningStyles, AppAlert as Alert, MobileScreen as SafeAreaView, SheetBackdrop } from './mobileUI';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, FlatList, Modal, Pressable, RefreshControl,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import type { TeacherClassroom as Classroom, TeacherApi } from './teacherApi';
import TeacherInsights from './TeacherInsights';
import { workspaceTab, type WorkspaceTab } from './teacherWorkspace';

type Student = {
  id: string; username: string; first_name: string; last_name: string;
  student_id_number: string | null; school_code: string | null;
  last_login_date?: string | null; level?: number;
};
type Enrollment = { id: string; student: Student; enrolled_at: string };
type EducationalQuest = { id: string; name: string; skill_name: string; due_date: string | null; problems: unknown[] };

const studentLabel = (student: Student) => {
  const lrn = student.student_id_number?.trim();
  return `@${student.username}${lrn && student.username.toLowerCase() !== `lrn-${lrn}`.toLowerCase() ? `  ·  LRN ${lrn}` : ''}`;
};

export default function TeacherClassWorkspace({ api, viewerId, remediationRoute, accessRulesRoute, reviewQueueRoute, defaultTab }: { api: TeacherApi; viewerId: string; remediationRoute: string; accessRulesRoute: string; reviewQueueRoute?: string; defaultTab?: WorkspaceTab }) {
  const { classId, initialTab } = useLocalSearchParams<{ classId: string; initialTab?: string }>();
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
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(workspaceTab(initialTab ?? defaultTab));
  const [assignedQuests, setAssignedQuests] = useState<EducationalQuest[]>([]);
  const [availableQuests, setAvailableQuests] = useState<EducationalQuest[]>([]);
  const [questsLoading, setQuestsLoading] = useState(false);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [skills, setSkills] = useState<{ id: string; name: string; term_number: number }[]>([]);
  const [selectedSkill, setSelectedSkill] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  // Student Profile
  const [viewingStudent, setViewingStudent] = useState<any>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);

  // Analytics
  const [aiLessonError, setAILessonError] = useState('');

  // Assign Quest
  const [questToAssign, setQuestToAssign] = useState<EducationalQuest | null>(null);
  const [assignmentMode, setAssignmentMode] = useState<'assessment' | 'practice'>('assessment');

  // Curriculum Skills & Modules
  const [classSkills, setClassSkills] = useState<any[]>([]);
  const [classModules, setClassModules] = useState<any[]>([]);

  const [showAddModule, setShowAddModule] = useState(false);
  const [addModuleSkill, setAddModuleSkill] = useState<string | null>(null);
  const [newModuleTitle, setNewModuleTitle] = useState('');
  const [publishImmediately, setPublishImmediately] = useState(false);
  const [creatingModule, setCreatingModule] = useState(false);

  // Add Item
  const [showAddItem, setShowAddItem] = useState(false);
  const [addItemModuleId, setAddItemModuleId] = useState<string | null>(null);

  // Lecture Note Editor
  const [showNoteEditor, setShowNoteEditor] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Resource Link Editor
  const [showResourceEditor, setShowResourceEditor] = useState(false);
  const [resourceTitle, setResourceTitle] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [savingResource, setSavingResource] = useState(false);

  // Activity Linker
  const [showActivityLinker, setShowActivityLinker] = useState(false);
  const [activityTitle, setActivityTitle] = useState('');
  const [activityQuestId, setActivityQuestId] = useState('');
  const [savingActivity, setSavingActivity] = useState(false);

  // Formative Poll
  const [showPollCreator, setShowPollCreator] = useState(false);
  const [pollTitle, setPollTitle] = useState('');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [savingPoll, setSavingPoll] = useState(false);

  // AI Lesson Generation
  const [showAILessonModal, setShowAILessonModal] = useState(false);
  const [aiLessonFocus, setAiLessonFocus] = useState('');
  const [generatingAILesson, setGeneratingAILesson] = useState(false);

  // AI Lesson Review
  const [showReviewAILesson, setShowReviewAILesson] = useState(false);
  const [reviewItem, setReviewItem] = useState<any>(null);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewContent, setReviewContent] = useState('');
  const [approvingAILesson, setApprovingAILesson] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!classId) return;
    try {
      const [classResponse, rosterResponse, skillsResponse, curriculumResponse] = await Promise.all([
        api.get(`/classes/${classId}/`),
        api.get(`/classes/${classId}/roster/`),
        api.get(`/classes/${classId}/skills/`),
        api.get(`/classes/${classId}/curriculum/`)
      ]);
      setClassroom(classResponse.data);
      setRoster(rosterResponse.data.results ?? rosterResponse.data);
      setClassSkills(skillsResponse.data);
      setClassModules(curriculumResponse.data);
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

  const openStudentProfile = async (studentId: string) => {
    if (!classId) return;
    setShowProfile(true);
    setProfileLoading(true);
    try {
      const response = await api.get(`/classes/${classId}/roster/${studentId}/profile/`);
      setViewingStudent(response.data);
    } catch {
      Alert.alert('Error', 'Could not load student profile.');
      setShowProfile(false);
    } finally {
      setProfileLoading(false);
    }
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

  const handleAddModule = async () => {
    if (!classId || !addModuleSkill || !newModuleTitle.trim()) return;
    setCreatingModule(true);
    try {
      await api.post('/modules/', {
        class_ref: classId,
        skill: addModuleSkill,
        title: newModuleTitle.trim(),
        description: '',
        is_published: publishImmediately
      });
      setShowAddModule(false);
      setNewModuleTitle('');
      setPublishImmediately(false);
      await loadWorkspace();
    } catch (error: any) {
      Alert.alert('Error', 'Could not create module.');
    } finally {
      setCreatingModule(false);
    }
  };

  const toggleModulePublish = async (moduleId: string) => {
    try {
      setClassModules(prev => prev.map(m => m.id === moduleId ? { ...m, is_published: !m.is_published } : m));
      await api.patch(`/modules/${moduleId}/toggle-publish/`);
    } catch {
      setClassModules(prev => prev.map(m => m.id === moduleId ? { ...m, is_published: !m.is_published } : m));
      Alert.alert('Error', 'Could not update status.');
    }
  };

  const toggleItemPublish = async (moduleId: string, itemId: string) => {
    try {
      setClassModules(prev => prev.map(m => {
        if (m.id !== moduleId) return m;
        return { ...m, items: m.items.map((i: any) => i.id === itemId ? { ...i, status: i.status === 'published' ? 'draft' : 'published' } : i) };
      }));
      await api.patch(`/items/${itemId}/toggle-publish/`);
    } catch {
      setClassModules(prev => prev.map(m => {
        if (m.id !== moduleId) return m;
        return { ...m, items: m.items.map((i: any) => i.id === itemId ? { ...i, status: i.status === 'published' ? 'draft' : 'published' } : i) };
      }));
      Alert.alert('Error', 'Could not update status.');
    }
  };

  const handleCreateNote = async () => {
    if (!addItemModuleId || !noteTitle.trim()) return;
    setSavingNote(true);
    try {
      await api.post('/items/', {
        module: addItemModuleId,
        type: 'note',
        title: noteTitle.trim(),
        content: { text: noteContent },
        status: 'published'
      });
      setShowNoteEditor(false);
      setNoteTitle('');
      setNoteContent('');
      await loadWorkspace();
    } catch (error: any) {
      Alert.alert('Error', 'Could not save note.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleGenerateAILesson = async () => {
    if (!addItemModuleId) return;
    setGeneratingAILesson(true);
    setAILessonError('');
    try {
        await api.post('/rag/generate-module-lesson/', {
            module_id: addItemModuleId,
            focus_context: aiLessonFocus
        });
        setShowAILessonModal(false);
        setAiLessonFocus('');
        await loadWorkspace();
    } catch (e: any) {
        setAILessonError(e.response?.data?.error || 'AI lesson drafting failed. No lesson was published.');
    } finally {
        setGeneratingAILesson(false);
    }
  };

  const openReviewAILesson = (item: any) => {
    setAILessonError('');
    setReviewItem(item);
    setReviewTitle(item.title);
    setReviewContent(item.content?.text || '');
    setShowReviewAILesson(true);
  };

  const handleApproveAILesson = async () => {
    if (!reviewItem) return;
    setApprovingAILesson(true);
    setAILessonError('');
    try {
        await api.patch(`/items/${reviewItem.id}/approve/`, {
            title: reviewTitle,
            content: { text: reviewContent }
        });
        setShowReviewAILesson(false);
        setReviewItem(null);
        await loadWorkspace();
    } catch (e: any) {
        setAILessonError(JSON.stringify(e.response?.data || 'Failed to approve. The draft remains available.'));
    } finally {
        setApprovingAILesson(false);
    }
  };

  const handleRejectAILesson = async () => {
    if (!reviewItem) return;
    setApprovingAILesson(true); setAILessonError('');
    try {
        await api.delete(`/items/${reviewItem.id}/reject/`);
        setShowReviewAILesson(false);
        setReviewItem(null);
        await loadWorkspace();
    } catch (e: any) {
        setAILessonError(JSON.stringify(e.response?.data || 'Failed to reject. The draft remains available.'));
    } finally { setApprovingAILesson(false); }
  };

  const handleCreateResource = async () => {
    if (!addItemModuleId || !resourceTitle.trim() || !resourceUrl.trim()) return;
    setSavingResource(true);
    try {
      await api.post('/items/', {
        module: addItemModuleId,
        type: 'resource',
        title: resourceTitle.trim(),
        resource_url: resourceUrl.trim(),
        status: 'published'
      });
      setShowResourceEditor(false);
      setResourceTitle('');
      setResourceUrl('');
      await loadWorkspace();
    } catch (e) {
      Alert.alert('Error', 'Could not save resource.');
    } finally {
      setSavingResource(false);
    }
  };

  const handleCreateActivity = async () => {
    if (!addItemModuleId || !activityTitle.trim() || !activityQuestId) return;
    setSavingActivity(true);
    try {
      await api.post('/items/', {
        module: addItemModuleId,
        type: 'activity',
        title: activityTitle.trim(),
        quest: activityQuestId,
        status: 'published'
      });
      setShowActivityLinker(false);
      setActivityTitle('');
      setActivityQuestId('');
      await loadWorkspace();
    } catch (e) {
      Alert.alert('Error', 'Could not save activity.');
    } finally {
      setSavingActivity(false);
    }
  };

  const handleReorderItem = async (itemId: string, direction: 'up' | 'down') => {
    try {
      // Optimistic update isn't needed here if loadWorkspace is fast enough, but we could do it.
      await api.patch(`/items/${itemId}/reorder/`, { direction });
      await loadWorkspace();
    } catch (e) {
      Alert.alert('Error', 'Could not reorder item.');
    }
  };

  const handleCreatePoll = async () => {
    const validOptions = pollOptions.filter(o => o.trim() !== '');
    if (!addItemModuleId || !pollTitle.trim() || !pollQuestion.trim() || validOptions.length < 2) {
        Alert.alert('Error', 'Please provide a title, question, and at least 2 options.');
        return;
    }
    setSavingPoll(true);
    try {
      await api.post('/items/', {
        module: addItemModuleId,
        type: 'poll',
        title: pollTitle.trim(),
        content: { question: pollQuestion.trim(), options: validOptions },
        status: 'published'
      });
      setShowPollCreator(false);
      setPollTitle('');
      setPollQuestion('');
      setPollOptions(['', '']);
      await loadWorkspace();
    } catch (e) {
      Alert.alert('Error', 'Could not save poll.');
    } finally {
      setSavingPoll(false);
    }
  };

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

  const openGenerateModalForSkill = (skillId: string) => {
    if (!classId) return;
    setSelectedSkill(skillId);
    setGenerating(false);
    setShowGenerateModal(true);
    setSkills(classSkills);
  };

  const openGenerateModal = () => {
    if (!classId) return;
    setShowGenerateModal(true);
    setGenerating(false);
    setSelectedSkill(null);
    setSkills(classSkills);
  };

  useEffect(() => {
    const tab = workspaceTab(initialTab ?? defaultTab);
    setActiveTab(tab);
    if (tab === 'quests') void loadQuests();
  }, [classId, initialTab]);

  const generateQuiz = async () => {
    if (!selectedSkill) return;
    setGenerating(true);
    try {
      await api.post(`/rag/generate-quiz/`, { skill_id: selectedSkill, class_id: classId });
      Alert.alert('Success', 'AI generated a quiz and it is now in your Review Queue.');
      setShowGenerateModal(false);
    } catch (error: any) {
      Alert.alert('Generation failed', error.response?.data?.error ?? 'Please try again.');
    } finally {
      setGenerating(false);
    }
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

  const assignQuest = (quest: EducationalQuest) => {
    setAssignmentMode('assessment');
    setQuestToAssign(quest);
  };

  const confirmAssign = async (days: number) => {
    if (!questToAssign || !classId) return;
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + days);

    try {
      await api.post(`/classes/${classId}/assign-quest/`, {
        quest_id: questToAssign.id,
        due_date: dueDate.toISOString(), mode: assignmentMode, time_limit_seconds: 900,
      });
      setQuestToAssign(null);
      await loadQuests();
    } catch (error: any) {
      Alert.alert('Could not assign quest', error.response?.data?.error ?? 'Please try again.');
    }
  };

  const unassignQuest = (quest: EducationalQuest) => Alert.alert('Remove homework?', `${quest.name} will return to the available quest library.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: async () => {
      try { await api.post(`/classes/${classId}/unassign-quest/${quest.id}/`); await loadQuests(); }
      catch { Alert.alert('Could not remove quest', 'Please try again.'); }
    } },
  ]);

  if (loading || !classroom) return <View style={styles.loading}><ActivityIndicator size="large" color="#874723" /></View>;

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.topbar}>
        <Pressable onPress={() => router.back()} style={styles.iconButton}><MaterialIcons name="arrow-back" size={23} color="#172B4D" /></Pressable>
        <View style={styles.topbarCopy}><Text numberOfLines={1} style={styles.className}>{classroom.name}</Text><Text style={styles.grade}>Grade {classroom.grade_level}</Text></View>
        <Pressable onPress={openAddStudents} style={styles.addButton}><MaterialIcons name="person-add" size={20} color="#FFFFFF" /><Text style={styles.addText}>Add</Text></Pressable>
      </View>

      {reviewQueueRoute && <Pressable accessibilityRole="button" onPress={() => router.push(reviewQueueRoute as any)} style={{ minHeight: 48, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 8 }}><MaterialIcons name="fact-check" size={20} color="#874723" /><Text style={{ color: '#874723', fontSize: 13, fontWeight: '700' }}>AI review queue</Text><MaterialIcons name="chevron-right" size={20} color="#874723" /></Pressable>}
      <View style={styles.inviteCard}>
        <View style={styles.inviteGlow} />
        <View style={styles.inviteIcon}><MaterialIcons name="vpn-key" size={25} color="#874723" /></View>
        <View style={styles.inviteCopy}><Text style={styles.inviteLabel}>STUDENT INVITE CODE</Text><Text selectable style={styles.inviteCode}>{classroom.invite_code}</Text></View>
        <Pressable onPress={regenerateCode} style={styles.regenerate}><MaterialIcons name="refresh" size={21} color="#FFFFFF" /><Text style={styles.regenerateText}>New code</Text></Pressable>
      </View>

      <View style={styles.tabs}>
        <Pressable onPress={() => selectTab('roster')} style={[styles.tab, activeTab === 'roster' && styles.activeTab]}><MaterialIcons name="groups" size={17} color={activeTab === 'roster' ? '#874723' : '#6F7B89'} /><Text style={activeTab === 'roster' ? styles.activeTabText : styles.tabText}>Students</Text></Pressable>
        <Pressable onPress={() => selectTab('curriculum')} style={[styles.tab, activeTab === 'curriculum' && styles.activeTab]}><Text style={activeTab === 'curriculum' ? styles.activeTabText : styles.tabText}>Content</Text></Pressable>
        <Pressable onPress={() => selectTab('quests')} style={[styles.tab, activeTab === 'quests' && styles.activeTab]}><Text style={activeTab === 'quests' ? styles.activeTabText : styles.tabText}>Homework</Text></Pressable>
        <Pressable onPress={() => selectTab('analytics')} style={[styles.tab, activeTab === 'analytics' && styles.activeTab]}><Text style={activeTab === 'analytics' ? styles.activeTabText : styles.tabText}>Insights</Text></Pressable>
      </View>

      {activeTab === 'roster' && <><View style={styles.rosterHeading}><View><Text style={styles.rosterTitle}>Class Roster</Text><Text style={styles.rosterCount}>{roster.length} {roster.length === 1 ? 'student' : 'students'} enrolled</Text></View><View style={styles.countBadge}><Text style={styles.countBadgeText}>{roster.length}</Text></View></View><FlatList
        contentContainerStyle={roster.length ? styles.rosterList : styles.emptyList}
        data={roster}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadWorkspace(); }} />}
        renderItem={({ item }) => {
          const fullName = `${item.student.first_name} ${item.student.last_name}`.trim() || item.student.username;
          const initials = `${item.student.first_name?.[0] ?? ''}${item.student.last_name?.[0] ?? ''}` || item.student.username.slice(0, 2);

          let statusColor = '#718091';
          let statusText = 'Login not recorded';
          let daysSince = 999;
          if (item.student.last_login_date) {
            const lastLogin = new Date(item.student.last_login_date);
            const now = new Date();
            daysSince = Math.floor((now.getTime() - lastLogin.getTime()) / (1000 * 3600 * 24));
            if (daysSince <= 2) {
              statusColor = '#2A8550';
              statusText = 'Active';
            } else if (daysSince <= 7) {
              statusColor = '#D28E00';
              statusText = 'No recent login';
            } else {
              statusColor = '#D28E00';
              statusText = 'Check engagement';
            }
          }

          return <Pressable style={styles.studentRow} onPress={() => openStudentProfile(item.student.id)}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{initials.toUpperCase()}</Text></View>
            <View style={styles.studentCopy}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: statusColor }} />
                <Text style={styles.studentName}>{fullName}</Text>
                {daysSince > 7 && daysSince < 999 && <MaterialIcons name="warning" size={14} color="#D28E00" />}
              </View>
              <Text style={styles.studentMeta}>
                {item.student.username} {'·'} Lvl {item.student.level ?? 1} {'·'} {statusText} {daysSince < 999 ? `(${daysSince}d ago)` : ''}
              </Text>
            </View>
            <Pressable accessibilityLabel={`Remove ${fullName}`} onPress={() => confirmRemove(item)} style={styles.remove}><MaterialIcons name="person-remove" size={21} color="#B3261E" /></Pressable>
          </Pressable>;
        }}
        ListEmptyComponent={<View style={styles.empty}><View style={styles.emptyIcon}><MaterialIcons name="group-add" size={44} color="#874723" /></View><Text style={styles.emptyTitle}>Build your class roster</Text><Text style={styles.emptyText}>Add students from your school, or share the invite code above so they can join.</Text><Pressable onPress={openAddStudents} style={styles.emptyButton}><MaterialIcons name="person-add" size={19} color="#FFFFFF" /><Text style={styles.addText}>Add students</Text></Pressable></View>}
      /></>}

      {activeTab === 'curriculum' && <ScrollView contentContainerStyle={styles.workspaceContent}>
        <Text style={styles.workspaceTitle}>Curriculum Access</Text>
        <Pressable onPress={() => router.push({ pathname: remediationRoute, params: { classId } } as any)} style={styles.pickRow}><MaterialIcons name="assignment-turned-in" size={22} color="#874723" /><Text style={styles.studentName}>Targeted practice and follow-up</Text></Pressable>
        <Pressable onPress={() => router.push({ pathname: accessRulesRoute, params: { classId } } as any)} style={styles.pickRow}><MaterialIcons name="rule" size={22} color="#874723" /><Text style={styles.studentName}>Prerequisites and individual access</Text></Pressable>
        <Text style={styles.workspaceSubtitle}>Manage learning topics and activities by DepEd Trimesters.</Text>

        {([1, 2, 3] as const).map((term) => {
          const locked = classroom[`term${term}_locked` as const];
          const termSkills = classSkills.filter((s) => s.term_number === term);

          return (
            <View key={term} style={{ marginBottom: 20 }}>
              <View style={styles.termCard}>
                <View style={[styles.termIcon, !locked && styles.termIconOpen]}>
                  <MaterialIcons name={locked ? 'lock' : 'lock-open'} size={24} color={locked ? '#8A5A00' : '#874723'} />
                </View>
                <View style={styles.termCopy}>
                  <Text style={styles.termTitle}>Trimester {term}</Text>
                  <Text style={styles.termStatus}>{locked ? 'Locked for students' : 'Open for learning'}</Text>
                </View>
                <Pressable onPress={() => toggleTerm(term)} style={[styles.termButton, !locked && styles.termButtonLock]}>
                  <Text style={[styles.termButtonText, !locked && styles.termButtonTextLock]}>{locked ? 'UNLOCK TERM' : 'LOCK TERM'}</Text>
                </Pressable>
              </View>

              {!locked && termSkills.length > 0 && (
                <View style={{ backgroundColor: '#FFFFFF', borderRadius: 18, padding: 15, marginTop: -15, paddingTop: 25, zIndex: -1, borderWidth: 1, borderColor: '#E8EDF3', borderTopWidth: 0 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#66717F', marginBottom: 12, letterSpacing: 0.5 }}>LESSONS & TOPICS</Text>
                  {termSkills.map((skill, index) => {
                    const modules = classModules.filter(m => m.skill === skill.id);
                    return (
                      <View key={skill.id} style={{ paddingVertical: 12, borderBottomWidth: index === termSkills.length - 1 ? 0 : 1, borderColor: '#F7EDDD' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <MaterialIcons name="push-pin" size={16} color="#874723" />
                            <Text style={{ fontSize: 14, fontWeight: '800', color: '#172B4D' }}>{skill.name}</Text>
                          </View>
                          <Pressable onPress={() => { setAddModuleSkill(skill.id); setShowAddModule(true); }} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#F7EDDD', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, gap: 4 }}>
                            <MaterialIcons name="add" size={14} color="#874723" />
                            <Text style={{ color: '#874723', fontSize: 10, fontWeight: '900' }}>MODULE</Text>
                          </Pressable>
                        </View>

                        {/* Modules */}
                        <View style={{ marginTop: 10, marginLeft: 10, paddingLeft: 12, borderLeftWidth: 2, borderColor: '#F7EDDD' }}>
                          {modules.map(mod => (
                            <View key={mod.id} style={{ marginBottom: 16 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                <Text style={{ fontSize: 13, fontWeight: '700', color: '#344251' }}>{mod.title}</Text>
                                <Pressable onPress={() => toggleModulePublish(mod.id)}>
                                  <Text style={{ fontSize: 9, fontWeight: '900', color: mod.is_published ? '#2A8550' : '#8A5A00', backgroundColor: mod.is_published ? '#E4F8EE' : '#FFF5D6', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                                    {mod.is_published ? 'LIVE' : 'DRAFT'}
                                  </Text>
                                </Pressable>
                              </View>

                              {/* Items */}
                              {mod.items?.map((item: any) => (
                                <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginLeft: 10, paddingRight: 5 }}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                    <MaterialIcons name={item.type === 'note' ? 'description' : (item.type === 'ai_lesson' ? 'auto-awesome' : (item.type === 'activity' ? 'smart-toy' : (item.type === 'poll' ? 'poll' : 'assignment')))} size={15} color={item.type === 'ai_lesson' ? '#673AB7' : (item.type === 'activity' ? '#874723' : (item.type === 'poll' ? '#D97706' : '#66717F'))} />
                                    <Text style={{ fontSize: 12, color: '#4A5568', fontWeight: item.type === 'activity' || item.type === 'ai_lesson' ? '600' : '400' }}>{item.title}</Text>
                                    {item.status === 'pending_review' && <MaterialIcons name="hourglass-empty" size={12} color="#D97706" />}
                                  </View>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#F7EDDD', borderRadius: 4 }}>
                                      <Pressable onPress={() => handleReorderItem(item.id, 'up')} style={{ padding: 2, paddingHorizontal: 4 }}>
                                        <MaterialIcons name="keyboard-arrow-up" size={14} color="#66717F" />
                                      </Pressable>
                                      <Pressable onPress={() => handleReorderItem(item.id, 'down')} style={{ padding: 2, paddingHorizontal: 4 }}>
                                        <MaterialIcons name="keyboard-arrow-down" size={14} color="#66717F" />
                                      </Pressable>
                                    </View>
                                    {item.status === 'pending_review' || item.status === 'rejected' || (item.type === 'ai_lesson' && item.status === 'draft') ? (
                                      <Pressable onPress={async () => {
                                        if (item.status !== 'pending_review') {
                                          try { await api.patch(`/items/${item.id}/`, { status: 'pending_review' }); await loadWorkspace(); }
                                          catch { Alert.alert('Error', 'Could not reopen this lesson for review.'); return; }
                                        }
                                        openReviewAILesson({ ...item, status: 'pending_review' });
                                      }}>
                                        <Text style={{ fontSize: 8, fontWeight: '800', color: '#D97706', backgroundColor: '#FEF3C7', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 }}>
                                          {item.status === 'rejected' ? 'REJECTED · REVIEW AGAIN' : 'REVIEW NEEDED'}
                                        </Text>
                                      </Pressable>
                                    ) : (
                                      <Pressable onPress={() => toggleItemPublish(mod.id, item.id)}>
                                        <Text style={{ fontSize: 8, fontWeight: '800', color: item.status === 'published' ? '#2A8550' : '#8A5A00', backgroundColor: item.status === 'published' ? '#E4F8EE' : '#FFF5D6', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 }}>
                                          {item.status === 'published' ? 'LIVE' : 'DRAFT'}
                                        </Text>
                                      </Pressable>
                                    )}
                                  </View>
                                </View>
                              ))}

                              <Pressable onPress={() => { setAddItemModuleId(mod.id); setShowAddItem(true); }} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, marginLeft: 10, gap: 4 }}>
                                <MaterialIcons name="add-circle-outline" size={14} color="#874723" />
                                <Text style={{ fontSize: 11, color: '#874723', fontWeight: '600' }}>Add lesson item...</Text>
                              </Pressable>
                            </View>
                          ))}

                          {modules.length === 0 && (
                            <Text style={{ fontSize: 11, color: '#9AA4B2', fontStyle: 'italic', marginVertical: 6 }}>No modules yet. Create one to start building lessons.</Text>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          );
        })}

        <View style={styles.tipCard}><MaterialIcons name="info-outline" size={21} color="#874723" /><Text style={styles.tipText}>Unlock terms as your class progresses. Use AI to generate interactive activities for specific topics.</Text></View>
      </ScrollView>}

      {activeTab === 'quests' && <ScrollView contentContainerStyle={styles.workspaceContent} refreshControl={<RefreshControl refreshing={questsLoading} onRefresh={loadQuests} />}>
        <Text style={styles.workspaceTitle}>Educational Homework</Text><Text style={styles.workspaceSubtitle}>Assign grade-level math quests for students to complete outside class.</Text>
        <Text style={styles.questSectionTitle}>ASSIGNED HOMEWORK</Text>
        {!assignedQuests.length && !questsLoading && <View style={styles.smallEmpty}><MaterialIcons name="assignment" size={30} color="#89A0B5" /><Text style={styles.smallEmptyTitle}>No homework assigned</Text><Text style={styles.smallEmptyText}>Choose a quest from the library below.</Text></View>}
        {assignedQuests.map((quest: any) => {
          const completedCount = quest.progress?.filter((p: any) => p.status === 'completed').length || 0;
          const totalCount = quest.progress?.length || roster.length;

          return (
            <View key={quest.id} style={[styles.questCard, { flexDirection: 'column', alignItems: 'stretch' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
                <View style={styles.questIcon}><MaterialIcons name="assignment-turned-in" size={23} color="#874723" /></View>
                <View style={styles.questCopy}>
                  <Text style={styles.questName}>{quest.name}</Text>
                  <Text style={styles.questMeta}>{quest.skill_name} {'·'} Due {quest.due_date ? new Date(quest.due_date).toLocaleDateString() : 'not set'}</Text>

                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 10 }}>
                    <View style={{ flex: 1, height: 6, backgroundColor: '#EDF0F3', borderRadius: 3, overflow: 'hidden' }}>
                      <View style={{ height: '100%', width: `${totalCount > 0 ? (completedCount / totalCount) * 100 : 0}%`, backgroundColor: '#2A8550' }} />
                    </View>
                    <Text style={{ fontSize: 10, color: '#6D7886', fontWeight: '800' }}>{completedCount}/{totalCount} submitted</Text>
                  </View>
                </View>
                <Pressable accessibilityLabel={`Remove ${quest.name}`} onPress={() => unassignQuest(quest)} style={styles.questRemove}><MaterialIcons name="close" size={20} color="#B33E43" /></Pressable>
              </View>

              {/* Submissions List */}
              {quest.progress && quest.progress.length > 0 && (
                <View style={{ marginTop: 15, paddingTop: 15, borderTopWidth: 1, borderColor: '#EDF0F3' }}>
                  <Text style={{ fontSize: 10, fontWeight: '900', color: '#697686', letterSpacing: 1.2, marginBottom: 8 }}>STUDENT SUBMISSIONS</Text>
                  {quest.progress.map((p: any) => (
                    <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <MaterialIcons name={p.status === 'completed' ? 'check-circle' : (p.status === 'overdue' ? 'error' : 'schedule')} size={16} color={p.status === 'completed' ? '#2A8550' : (p.status === 'overdue' ? '#B3261E' : '#8793A1')} />
                        <Text style={{ fontSize: 13, color: '#17212B', fontWeight: '600' }}>{p.student_name}</Text>
                      </View>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: p.status === 'completed' ? '#2A8550' : (p.status === 'overdue' ? '#B3261E' : '#8793A1') }}>
                        {p.status === 'completed' ? (p.completed_at ? new Date(p.completed_at).toLocaleDateString() : 'Done') : (p.status === 'overdue' ? 'Overdue' : 'Pending')}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          );
        })}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.questSectionTitle, { marginTop: 0, marginBottom: 0 }]}>QUEST LIBRARY</Text>
          <Pressable onPress={openGenerateModal} style={styles.generateButton}><MaterialIcons name="auto-awesome" size={14} color="#874723" /><Text style={styles.generateButtonText}>AI GENERATOR</Text></Pressable>
        </View>
        {!availableQuests.length && !questsLoading && <View style={styles.smallEmpty}><Text style={styles.smallEmptyTitle}>No grade-level quests available</Text><Text style={styles.smallEmptyText}>Ask an administrator to add quests for Grade {classroom.grade_level}.</Text></View>}
        {availableQuests.map((quest) => <Pressable key={quest.id} onPress={() => assignQuest(quest)} style={({ pressed }) => [styles.questCard, pressed && styles.pressed]}><View style={[styles.questIcon, styles.questIconAvailable]}><MaterialIcons name="auto-stories" size={23} color="#7A5900" /></View><View style={styles.questCopy}><Text style={styles.questName}>{quest.name}</Text><Text style={styles.questMeta}>{quest.skill_name} {'·'} {quest.problems.length} problems</Text></View><View style={styles.assignButton}><MaterialIcons name="add" size={20} color="#FFFFFF" /></View></Pressable>)}
        {questsLoading && <ActivityIndicator style={styles.questLoader} color="#874723" />}
      </ScrollView>}

      {activeTab === 'analytics' && <TeacherInsights api={api} classId={String(classId)} viewerId={viewerId}
        openPlans={studentId => router.push({ pathname: remediationRoute, params: { classId, ...(studentId ? { studentId } : {}) } } as any)} />}

      <Modal animationType="slide" transparent visible={showAdd} onRequestClose={() => setShowAdd(false)}>
        <SheetBackdrop style={styles.overlay}><View style={styles.sheet}>
          <View style={styles.sheetHeader}><View style={{ flex: 1 }}><Text style={styles.sheetTitle}>Add students</Text><Text style={styles.sheetSubtitle}>Students from your school who are not in this class.</Text></View><Pressable onPress={() => setShowAdd(false)} accessibilityRole="button" accessibilityLabel="Close panel" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="close" size={25} color="#66717F" /></Pressable></View>
          <View style={styles.search}><MaterialIcons name="search" size={22} color="#718091" /><TextInput placeholder="Search name, username, or ID" placeholderTextColor="#9AA4B2" value={search} onChangeText={setSearch} style={styles.searchInput} /></View>
          {saving && !eligible.length ? <ActivityIndicator style={{ flex: 1 }} color="#874723" /> : <FlatList
            data={filteredStudents} keyExtractor={(item) => item.id} contentContainerStyle={filteredStudents.length ? undefined : styles.emptyList}
            renderItem={({ item }) => {
              const checked = selected.includes(item.id);
              const name = `${item.first_name} ${item.last_name}`.trim() || item.username;
              return <Pressable onPress={() => setSelected((current) => checked ? current.filter((id) => id !== item.id) : [...current, item.id])} style={styles.pickRow}>
                <MaterialIcons name={checked ? 'check-box' : 'check-box-outline-blank'} size={25} color={checked ? '#874723' : '#8793A1'} />
                <View style={styles.studentCopy}><Text style={styles.studentName}>{name}</Text><Text style={styles.studentMeta}>{studentLabel(item)}</Text></View>
              </Pressable>;
            }}
            ListEmptyComponent={<View style={styles.empty}><Text style={styles.emptyTitle}>No eligible students</Text><Text style={styles.emptyText}>All available students may already be enrolled.</Text></View>}
          />}
          <Pressable disabled={!selected.length || saving} onPress={addStudents} style={[styles.confirmButton, (!selected.length || saving) && styles.disabled]}>{saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addText}>ADD {selected.length || ''} STUDENT{selected.length === 1 ? '' : 'S'}</Text>}</Pressable>
        </View></SheetBackdrop>
      </Modal>
      <Modal animationType="slide" transparent visible={showAddModule} onRequestClose={() => setShowAddModule(false)}>
        <SheetBackdrop style={styles.overlay}>
          <FormSheet style={[styles.sheet, { height: 'auto', paddingBottom: 40 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Create New Module</Text>
                <Text style={styles.sheetSubtitle}>Add a new learning module to this topic.</Text>
              </View>
              <Pressable onPress={() => setShowAddModule(false)} accessibilityRole="button" accessibilityLabel="Close panel" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="close" size={25} color="#66717F" /></Pressable>
            </View>
            <View style={[styles.search, { marginBottom: 15 }]}>
              <MaterialIcons name="edit" size={22} color="#718091" />
              <TextInput
                placeholder="Module Title (e.g. Week 1: Introduction)"
                placeholderTextColor="#9AA4B2"
                value={newModuleTitle}
                onChangeText={setNewModuleTitle}
                style={styles.searchInput}
                autoFocus
              />
            </View>
            <Pressable onPress={() => setPublishImmediately(!publishImmediately)} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 20, paddingHorizontal: 5 }}>
              <MaterialIcons name={publishImmediately ? 'check-box' : 'check-box-outline-blank'} size={22} color={publishImmediately ? '#2A8550' : '#8793A1'} />
              <Text style={{ marginLeft: 8, fontSize: 13, color: '#17212B', fontWeight: '600' }}>Publish immediately (visible to students)</Text>
            </Pressable>
            <Pressable disabled={!newModuleTitle.trim() || creatingModule} onPress={handleAddModule} style={[styles.confirmButton, (!newModuleTitle.trim() || creatingModule) && styles.disabled]}>
              {creatingModule ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addText}>Create module</Text>}
            </Pressable>
          </FormSheet>
        </SheetBackdrop>
      </Modal>

      <Modal animationType="slide" transparent visible={showAddItem} onRequestClose={() => setShowAddItem(false)}>
        <SheetBackdrop style={styles.overlay}>
          <FormSheet style={[styles.sheet, { height: 'auto', paddingBottom: 40 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Add Lesson Item</Text>
                <Text style={styles.sheetSubtitle}>Choose the type of content to add.</Text>
              </View>
              <Pressable onPress={() => setShowAddItem(false)} accessibilityRole="button" accessibilityLabel="Close panel" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="close" size={25} color="#66717F" /></Pressable>
            </View>

            <Pressable onPress={() => { setShowAddItem(false); setShowNoteEditor(true); }} style={{ flexDirection: 'row', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderColor: '#EDF0F3' }}>
              <MaterialIcons name="description" size={24} color="#874723" />
              <View style={{ marginLeft: 15 }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#17212B' }}>Lecture Note</Text>
                <Text style={{ fontSize: 11, color: '#697686' }}>Write or paste rich text content.</Text>
              </View>
            </Pressable>

            <Pressable onPress={() => { setShowAddItem(false); setShowAILessonModal(true); }} style={{ flexDirection: 'row', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderColor: '#EDF0F3' }}>
              <MaterialIcons name="auto-awesome" size={24} color="#673AB7" />
              <View style={{ marginLeft: 15 }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#17212B' }}>AI-Generated Lesson</Text>
                <Text style={{ fontSize: 11, color: '#697686' }}>Draft a lesson using curriculum RAG.</Text>
              </View>
            </Pressable>

            <Pressable onPress={() => { setShowAddItem(false); setShowActivityLinker(true); }} style={{ flexDirection: 'row', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderColor: '#EDF0F3' }}>
              <MaterialIcons name="smart-toy" size={24} color="#E05D26" />
              <View style={{ marginLeft: 15 }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#17212B' }}>Activity / Quiz</Text>
                <Text style={{ fontSize: 11, color: '#697686' }}>Interactive practice and homework.</Text>
              </View>
            </Pressable>

            <Pressable onPress={() => { setShowAddItem(false); setShowResourceEditor(true); }} style={{ flexDirection: 'row', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderColor: '#EDF0F3' }}>
              <MaterialIcons name="link" size={24} color="#2A8550" />
              <View style={{ marginLeft: 15 }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#17212B' }}>Resource / Link</Text>
                <Text style={{ fontSize: 11, color: '#697686' }}>Embed a video, PDF, or website URL.</Text>
              </View>
            </Pressable>

            <Pressable onPress={() => { setShowAddItem(false); setShowPollCreator(true); }} style={{ flexDirection: 'row', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderColor: '#EDF0F3' }}>
              <MaterialIcons name="poll" size={24} color="#D97706" />
              <View style={{ marginLeft: 15 }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#17212B' }}>Formative Poll</Text>
                <Text style={{ fontSize: 11, color: '#697686' }}>Create a quick pulse-check question.</Text>
              </View>
            </Pressable>
          </FormSheet>
        </SheetBackdrop>
      </Modal>

      <Modal animationType="slide" transparent visible={showNoteEditor} onRequestClose={() => setShowNoteEditor(false)}>
        <SheetBackdrop style={styles.overlay}>
          <View style={[styles.sheet, { height: '90%', paddingBottom: 40 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>New Lecture Note</Text>
                <Text style={styles.sheetSubtitle}>Write lesson content for your students.</Text>
              </View>
              <Pressable onPress={() => setShowNoteEditor(false)} accessibilityRole="button" accessibilityLabel="Close panel" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="close" size={25} color="#66717F" /></Pressable>
            </View>

            <View style={{ marginBottom: 15, paddingHorizontal: 15 }}>
              <TextInput
                placeholder="Title (e.g. Parts of a Fraction)"
                placeholderTextColor="#9AA4B2"
                value={noteTitle}
                onChangeText={setNoteTitle}
                style={{ fontSize: 18, fontWeight: '800', color: '#17212B', borderBottomWidth: 1, borderColor: '#EDF0F3', paddingBottom: 10, marginBottom: 15 }}
              />
              <TextInput
                placeholder="Write your lesson content here... (Markdown supported)"
                placeholderTextColor="#9AA4B2"
                value={noteContent}
                onChangeText={setNoteContent}
                multiline
                textAlignVertical="top"
                style={{ fontSize: 14, color: '#344251', height: 250, backgroundColor: '#F9FAFB', padding: 15, borderRadius: 12 }}
              />
            </View>

            <Pressable disabled={!noteTitle.trim() || savingNote} onPress={handleCreateNote} style={[styles.confirmButton, { marginHorizontal: 15 }, (!noteTitle.trim() || savingNote) && styles.disabled]}>
              {savingNote ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addText}>SAVE & PUBLISH NOTE</Text>}
            </Pressable>
          </View>
        </SheetBackdrop>
      </Modal>

      <Modal animationType="slide" transparent visible={showAILessonModal} onRequestClose={() => setShowAILessonModal(false)}>
        <SheetBackdrop style={styles.overlay}>
          <FormSheet style={[styles.sheet, { height: 'auto', paddingBottom: 40 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Generate AI Lesson</Text>
                <Text style={styles.sheetSubtitle}>{generatingAILesson ? 'Drafting a curriculum-grounded lesson for teacher review.' : 'Add an optional focus. The draft requires review before publication.'}</Text>
              </View>
              <Pressable disabled={generatingAILesson} onPress={() => setShowAILessonModal(false)} accessibilityRole="button" accessibilityLabel="Close panel" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="close" size={25} color="#66717F" /></Pressable>
            </View>
            {aiLessonError ? <Text accessibilityRole="alert" style={{ color: '#A12B33', padding: 15 }}>{aiLessonError}</Text> : null}

            <View style={{ marginBottom: 15, paddingHorizontal: 15 }}>
              <TextInput
                placeholder="E.g. Focus on word problems using fractions..."
                placeholderTextColor="#9AA4B2"
                value={aiLessonFocus}
                onChangeText={setAiLessonFocus}
                style={{ fontSize: 14, color: '#17212B', borderWidth: 1, borderColor: '#EDF0F3', padding: 12, borderRadius: 8, height: 100 }}
                multiline
                textAlignVertical="top"
              />
            </View>

            <Pressable disabled={generatingAILesson} onPress={handleGenerateAILesson} style={[styles.confirmButton, { marginHorizontal: 15, backgroundColor: '#874723' }, generatingAILesson && styles.disabled]}>
              {generatingAILesson ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addText}>Generate lesson draft</Text>}
            </Pressable>
          </FormSheet>
        </SheetBackdrop>
      </Modal>

      <Modal animationType="slide" transparent visible={showReviewAILesson} onRequestClose={() => setShowReviewAILesson(false)}>
        <SheetBackdrop style={styles.overlay}>
          <View style={[styles.sheet, { height: '95%', paddingBottom: 40 }]}>
            <View style={[styles.sheetHeader, { backgroundColor: '#FEF3C7', margin: -15, marginBottom: 15, padding: 15, borderTopLeftRadius: 24, borderTopRightRadius: 24 }]}>
              <View>
                <Text style={[styles.sheetTitle, { color: '#B45309' }]}>Review AI Lesson Draft</Text>
                <Text style={{ fontSize: 11, color: '#D97706', marginTop: 2 }}>Edit the content before publishing to students.</Text>
              </View>
              <Pressable onPress={() => setShowReviewAILesson(false)} accessibilityRole="button" accessibilityLabel="Close panel" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="close" size={25} color="#B45309" /></Pressable>
            </View>
            {aiLessonError ? <Text accessibilityRole="alert" style={{ color: '#A12B33', padding: 15 }}>{aiLessonError}</Text> : null}

            <View style={{ flex: 1, paddingHorizontal: 15 }}>
              <TextInput
                placeholder="Title"
                value={reviewTitle}
                onChangeText={setReviewTitle}
                style={{ fontSize: 18, fontWeight: '800', color: '#17212B', borderBottomWidth: 1, borderColor: '#EDF0F3', paddingBottom: 10, marginBottom: 15 }}
              />
              <TextInput
                value={reviewContent}
                onChangeText={setReviewContent}
                multiline
                textAlignVertical="top"
                style={{ flex: 1, fontSize: 14, color: '#344251', backgroundColor: '#F9FAFB', padding: 15, borderRadius: 12, marginBottom: 15 }}
              />
            </View>

            <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 15 }}>
              <Pressable disabled={approvingAILesson} onPress={handleRejectAILesson} style={[styles.confirmButton, { flex: 1, backgroundColor: '#FEE2E2' }]}>
                <Text style={[styles.addText, { color: '#B3261E' }]}>REJECT</Text>
              </Pressable>
              <Pressable disabled={approvingAILesson} onPress={handleApproveAILesson} style={[styles.confirmButton, { flex: 2, backgroundColor: '#2A8550' }, approvingAILesson && styles.disabled]}>
                {approvingAILesson ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addText}>APPROVE & PUBLISH</Text>}
              </Pressable>
            </View>
          </View>
        </SheetBackdrop>
      </Modal>

      <Modal animationType="slide" transparent visible={showResourceEditor} onRequestClose={() => setShowResourceEditor(false)}>
        <SheetBackdrop style={styles.overlay}>
          <FormSheet style={[styles.sheet, { height: 'auto', paddingBottom: 40 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Add Resource Link</Text>
                <Text style={styles.sheetSubtitle}>Attach a link to a video, document, or webpage.</Text>
              </View>
              <Pressable onPress={() => setShowResourceEditor(false)} accessibilityRole="button" accessibilityLabel="Close panel" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="close" size={25} color="#66717F" /></Pressable>
            </View>

            <View style={{ marginBottom: 15, paddingHorizontal: 15 }}>
              <TextInput
                placeholder="Resource Title (e.g., Intro Video)"
                placeholderTextColor="#9AA4B2"
                value={resourceTitle}
                onChangeText={setResourceTitle}
                style={{ fontSize: 14, color: '#17212B', borderBottomWidth: 1, borderColor: '#EDF0F3', paddingVertical: 10, marginBottom: 15 }}
              />
              <TextInput
                placeholder="https://..."
                placeholderTextColor="#9AA4B2"
                value={resourceUrl}
                onChangeText={setResourceUrl}
                autoCapitalize="none"
                keyboardType="url"
                style={{ fontSize: 14, color: '#17212B', borderBottomWidth: 1, borderColor: '#EDF0F3', paddingVertical: 10 }}
              />
            </View>

            <Pressable disabled={!resourceTitle.trim() || !resourceUrl.trim() || savingResource} onPress={handleCreateResource} style={[styles.confirmButton, { marginHorizontal: 15, backgroundColor: '#2A8550' }, (!resourceTitle.trim() || !resourceUrl.trim() || savingResource) && styles.disabled]}>
              {savingResource ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addText}>SAVE & PUBLISH</Text>}
            </Pressable>
          </FormSheet>
        </SheetBackdrop>
      </Modal>

      <Modal animationType="slide" transparent visible={showActivityLinker} onRequestClose={() => setShowActivityLinker(false)}>
        <SheetBackdrop style={styles.overlay}>
          <View style={[styles.sheet, { height: 'auto', maxHeight: '80%', paddingBottom: 40 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Link an Activity</Text>
                <Text style={styles.sheetSubtitle}>Select an existing Quest to link.</Text>
              </View>
              <Pressable onPress={() => setShowActivityLinker(false)} accessibilityRole="button" accessibilityLabel="Close panel" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="close" size={25} color="#66717F" /></Pressable>
            </View>

            <View style={{ marginBottom: 15, paddingHorizontal: 15 }}>
              <TextInput
                placeholder="Activity Title (e.g., Week 1 Quiz)"
                placeholderTextColor="#9AA4B2"
                value={activityTitle}
                onChangeText={setActivityTitle}
                style={{ fontSize: 14, color: '#17212B', borderBottomWidth: 1, borderColor: '#EDF0F3', paddingVertical: 10, marginBottom: 15 }}
              />
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#66717F', marginBottom: 10 }}>SELECT QUEST:</Text>
              <ScrollView style={{ maxHeight: 200, borderWidth: 1, borderColor: '#EDF0F3', borderRadius: 8 }}>
                {availableQuests.map(quest => (
                  <Pressable key={quest.id} onPress={() => setActivityQuestId(quest.id)} style={{ padding: 12, borderBottomWidth: 1, borderColor: '#EDF0F3', backgroundColor: activityQuestId === quest.id ? '#F7EDDD' : '#FFFFFF' }}>
                    <Text style={{ fontSize: 13, fontWeight: '600', color: activityQuestId === quest.id ? '#874723' : '#344251' }}>{quest.name}</Text>
                    <Text style={{ fontSize: 10, color: '#697686' }}>{quest.skill_name} • Quest</Text>
                  </Pressable>
                ))}
                {availableQuests.length === 0 && (
                  <Text style={{ padding: 15, fontSize: 12, color: '#9AA4B2', fontStyle: 'italic', textAlign: 'center' }}>No quests found in this class.</Text>
                )}
              </ScrollView>
            </View>

            <Pressable disabled={!activityTitle.trim() || !activityQuestId || savingActivity} onPress={handleCreateActivity} style={[styles.confirmButton, { marginHorizontal: 15, backgroundColor: '#E05D26' }, (!activityTitle.trim() || !activityQuestId || savingActivity) && styles.disabled]}>
              {savingActivity ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addText}>LINK & PUBLISH</Text>}
            </Pressable>
          </View>
        </SheetBackdrop>
      </Modal>

      <Modal animationType="slide" transparent visible={showPollCreator} onRequestClose={() => setShowPollCreator(false)}>
        <SheetBackdrop style={styles.overlay}>
          <View style={[styles.sheet, { height: 'auto', maxHeight: '90%', paddingBottom: 40 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Create Formative Poll</Text>
                <Text style={styles.sheetSubtitle}>Ask a question to gauge understanding.</Text>
              </View>
              <Pressable onPress={() => setShowPollCreator(false)} accessibilityRole="button" accessibilityLabel="Close panel" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="close" size={25} color="#66717F" /></Pressable>
            </View>

            <ScrollView style={{ marginBottom: 15, paddingHorizontal: 15 }}>
              <TextInput
                placeholder="Poll Title (e.g., Week 1 Check-in)"
                placeholderTextColor="#9AA4B2"
                value={pollTitle}
                onChangeText={setPollTitle}
                style={{ fontSize: 14, color: '#17212B', borderBottomWidth: 1, borderColor: '#EDF0F3', paddingVertical: 10, marginBottom: 15, fontWeight: '600' }}
              />
              <TextInput
                placeholder="What is your question?"
                placeholderTextColor="#9AA4B2"
                value={pollQuestion}
                onChangeText={setPollQuestion}
                multiline
                style={{ fontSize: 14, color: '#17212B', borderBottomWidth: 1, borderColor: '#EDF0F3', paddingVertical: 10, marginBottom: 15 }}
              />

              <Text style={{ fontSize: 12, fontWeight: '700', color: '#66717F', marginBottom: 10 }}>OPTIONS:</Text>
              {pollOptions.map((opt, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                  <MaterialIcons name="radio-button-unchecked" size={18} color="#9AA4B2" style={{ marginRight: 8 }} />
                  <TextInput
                    placeholder={`Option ${i + 1}`}
                    value={opt}
                    onChangeText={(text) => {
                      const newOpts = [...pollOptions];
                      newOpts[i] = text;
                      setPollOptions(newOpts);
                    }}
                    style={{ flex: 1, fontSize: 14, color: '#17212B', borderBottomWidth: 1, borderColor: '#EDF0F3', paddingVertical: 6 }}
                  />
                  {pollOptions.length > 2 && (
                    <Pressable onPress={() => setPollOptions(pollOptions.filter((_, idx) => idx !== i))} style={{ padding: 4 }}>
                      <MaterialIcons name="close" size={16} color="#B3261E" />
                    </Pressable>
                  )}
                </View>
              ))}
              {pollOptions.length < 5 && (
                <Pressable onPress={() => setPollOptions([...pollOptions, ''])} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
                  <MaterialIcons name="add" size={16} color="#874723" />
                  <Text style={{ color: '#874723', fontSize: 12, fontWeight: '600', marginLeft: 4 }}>Add Option</Text>
                </Pressable>
              )}
            </ScrollView>

            <Pressable disabled={!pollTitle.trim() || !pollQuestion.trim() || savingPoll} onPress={handleCreatePoll} style={[styles.confirmButton, { marginHorizontal: 15, backgroundColor: '#D97706' }, (!pollTitle.trim() || !pollQuestion.trim() || savingPoll) && styles.disabled]}>
              {savingPoll ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addText}>CREATE & PUBLISH</Text>}
            </Pressable>
          </View>
        </SheetBackdrop>
      </Modal>

      <Modal animationType="slide" transparent visible={showGenerateModal} onRequestClose={() => setShowGenerateModal(false)}>
        {/* ... generation modal existing code below ... */}
        <SheetBackdrop style={styles.overlay}><View style={styles.sheet}>
          <View style={styles.sheetHeader}><View style={{ flex: 1 }}><Text style={styles.sheetTitle}>Generate AI Quiz</Text><Text style={styles.sheetSubtitle}>{generating ? 'Generating a grounded draft. It will enter your review queue before it can be assigned.' : 'Select a curriculum skill to generate a quiz draft for teacher review.'}</Text></View><Pressable disabled={generating} onPress={() => setShowGenerateModal(false)} accessibilityRole="button" accessibilityLabel="Close panel" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="close" size={25} color="#66717F" /></Pressable></View>
          {skills.length === 0 ? <ActivityIndicator style={{ flex: 1 }} color="#874723" /> : <FlatList
            data={skills} keyExtractor={(item) => item.id} contentContainerStyle={skills.length ? undefined : styles.emptyList}
            renderItem={({ item }) => {
              const checked = selectedSkill === item.id;
              return <Pressable onPress={() => setSelectedSkill(item.id)} style={styles.pickRow}>
                <MaterialIcons name={checked ? 'radio-button-checked' : 'radio-button-unchecked'} size={25} color={checked ? '#874723' : '#8793A1'} />
                <View style={styles.studentCopy}><Text style={styles.studentName}>{item.name}</Text><Text style={styles.studentMeta}>Term {item.term_number}</Text></View>
              </Pressable>;
            }}
          />}
          <Pressable disabled={!selectedSkill || generating} onPress={generateQuiz} style={[styles.confirmButton, (!selectedSkill || generating) && styles.disabled]}>{generating ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addText}>Generate quiz draft</Text>}</Pressable>
        </View></SheetBackdrop>
      </Modal>

      {/* Student Profile Modal */}
      <Modal animationType="slide" transparent visible={showProfile} onRequestClose={() => setShowProfile(false)}>
        <SheetBackdrop style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Student Profile</Text>
                <Text style={styles.sheetSubtitle}>Learning progress & stats</Text>
              </View>
              <Pressable onPress={() => setShowProfile(false)} accessibilityRole="button" accessibilityLabel="Close panel" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="close" size={25} color="#66717F" /></Pressable>
            </View>

            {profileLoading ? <ActivityIndicator size="large" color="#874723" style={{ flex: 1 }} /> : viewingStudent ? (
              <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
                <View style={styles.profileHeader}>
                  <View style={[styles.avatar, { width: 50, height: 50, borderRadius: 25 }]}><Text style={[styles.avatarText, { fontSize: 18 }]}>{viewingStudent.first_name?.[0] || viewingStudent.username[0]}</Text></View>
                  <View style={{ marginLeft: 15, flex: 1 }}>
                    <Text style={{ fontSize: 18, fontWeight: '800', color: '#172B4D' }}>{viewingStudent.first_name} {viewingStudent.last_name}</Text>
                    <Text style={{ fontSize: 13, color: '#66717F' }}>@{viewingStudent.username} {viewingStudent.student_id_number ? `· LRN ${viewingStudent.student_id_number}` : ''}</Text>
                  </View>
                </View>

                <View style={[styles.statsRow, { flexWrap: 'wrap', gap: 10 }]}>
                  <View style={[styles.statBox, { minWidth: '45%' }]}>
                    <MaterialIcons name="stars" size={20} color="#874723" />
                    <Text style={styles.statVal}>Lvl {viewingStudent.level}</Text>
                    <Text style={styles.statLabel}>{viewingStudent.current_xp} XP</Text>
                  </View>
                  <View style={[styles.statBox, { minWidth: '45%' }]}>
                    <MaterialIcons name="local-fire-department" size={20} color="#E05D26" />
                    <Text style={styles.statVal}>{viewingStudent.login_streak}</Text>
                    <Text style={styles.statLabel}>Day Streak</Text>
                  </View>
                  <View style={[styles.statBox, { minWidth: '45%' }]}>
                    <MaterialIcons name="fact-check" size={20} color="#673AB7" />
                    <Text style={styles.statVal}>{viewingStudent.homework_completed ?? 0}/{viewingStudent.homework_assigned ?? 0}</Text>
                    <Text style={styles.statLabel}>Homework</Text>
                  </View>
                  <View style={[styles.statBox, { minWidth: '45%' }]}>
                    <MaterialIcons name="event" size={20} color="#2A8550" />
                    <Text style={styles.statVal}>{viewingStudent.last_login_date ? new Date(viewingStudent.last_login_date).toLocaleDateString() : 'Never'}</Text>
                    <Text style={styles.statLabel}>Last Active</Text>
                  </View>
                </View>

                <Text style={styles.sectionHeaderTitle}>Skill Mastery</Text>
                {viewingStudent.mastery_stats?.length > 0 ? viewingStudent.mastery_stats.map((m: any, idx: number) => (
                  <View key={idx} style={styles.masteryRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.skillName}>{m.skill_name}</Text>
                    </View>
                    <View style={[styles.masteryPill, m.is_mastered ? styles.masteryPillHigh : (m.p_l < 0.4 ? styles.masteryPillLow : styles.masteryPillMed)]}>
                      <Text style={[styles.masteryText, m.is_mastered ? styles.masteryTextHigh : (m.p_l < 0.4 ? styles.masteryTextLow : styles.masteryTextMed)]}>
                        {m.is_mastered ? 'Mastered' : (m.p_l < 0.4 ? 'Needs Help' : 'Learning')}
                      </Text>
                    </View>
                  </View>
                )) : <Text style={{ color: '#66717F', fontStyle: 'italic', marginTop: 10 }}>No skills practiced yet.</Text>}
              </ScrollView>
            ) : null}
          </View>
        </SheetBackdrop>
      </Modal>

      {/* Assign Quest Modal */}
      <Modal animationType="slide" transparent visible={!!questToAssign} onRequestClose={() => setQuestToAssign(null)}>
        <SheetBackdrop style={styles.overlay}>
          <FormSheet style={[styles.sheet, { height: 'auto', paddingBottom: 40 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Assign Homework</Text>
                <Text style={styles.sheetSubtitle}>{questToAssign?.name}</Text>
              </View>
              <Pressable onPress={() => setQuestToAssign(null)} accessibilityRole="button" accessibilityLabel="Close panel" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="close" size={25} color="#66717F" /></Pressable>
            </View>
            <Text style={{ fontSize: 14, color: '#172B4D', fontWeight: '800', marginBottom: 15 }}>When should this be due?</Text>
            <Pressable style={styles.pickRow} onPress={() => setAssignmentMode(assignmentMode === 'assessment' ? 'practice' : 'assessment')} accessibilityRole="switch" accessibilityState={{ checked: assignmentMode === 'practice' }}>
              <MaterialIcons name={assignmentMode === 'practice' ? 'auto-stories' : 'timer'} size={22} color="#874723" />
              <View style={styles.studentCopy}><Text style={styles.studentName}>{assignmentMode === 'practice' ? 'Untimed practice' : 'Assessment · 15 minutes'}</Text><Text style={styles.studentMeta}>Tap to change timing. Reopening keeps the original assessment deadline.</Text></View>
            </Pressable>

            <Pressable style={styles.pickRow} onPress={() => confirmAssign(1)}>
              <MaterialIcons name="event" size={22} color="#874723" />
              <View style={styles.studentCopy}><Text style={styles.studentName}>Tomorrow</Text><Text style={styles.studentMeta}>Due in 24 hours</Text></View>
            </Pressable>
            <Pressable style={styles.pickRow} onPress={() => confirmAssign(3)}>
              <MaterialIcons name="event" size={22} color="#874723" />
              <View style={styles.studentCopy}><Text style={styles.studentName}>In 3 days</Text><Text style={styles.studentMeta}>Short assignment</Text></View>
            </Pressable>
            <Pressable style={styles.pickRow} onPress={() => confirmAssign(7)}>
              <MaterialIcons name="event" size={22} color="#874723" />
              <View style={styles.studentCopy}><Text style={styles.studentName}>In 1 week (Recommended)</Text><Text style={styles.studentMeta}>Standard weekly homework</Text></View>
            </Pressable>
            <Pressable style={[styles.pickRow, { borderBottomWidth: 0 }]} onPress={() => confirmAssign(14)}>
              <MaterialIcons name="event" size={22} color="#874723" />
              <View style={styles.studentCopy}><Text style={styles.studentName}>In 2 weeks</Text><Text style={styles.studentMeta}>Long-term assignment</Text></View>
            </Pressable>
          </FormSheet>
        </SheetBackdrop>
      </Modal>

    </SafeAreaView>
  );
}

const styles = learningStyles({
  screen: { flex: 1, backgroundColor: '#F8FAFD' }, loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8FAFD' },
  topbar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 18, backgroundColor: '#FFFFFF' }, iconButton: { width: 44, height: 44, borderRadius: 15, backgroundColor: '#F7EDDD', alignItems: 'center', justifyContent: 'center' },
  topbarCopy: { flex: 1, marginHorizontal: 13 }, className: { color: '#152033', fontSize: 21, fontWeight: '900' }, grade: { color: '#778292', fontSize: 12, fontWeight: '600', marginTop: 3 },
  addButton: { height: 44, backgroundColor: '#874723', borderRadius: 16, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 6, shadowColor: '#874723', shadowOpacity: .22, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 }, addText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', letterSpacing: .5 },
  inviteCard: { minHeight: 74, marginHorizontal: 20, marginTop: 8, backgroundColor: '#874723', borderRadius: 26, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', overflow: 'hidden', shadowColor: '#874723', shadowOpacity: .2, shadowRadius: 13, shadowOffset: { width: 0, height: 6 }, elevation: 5 }, inviteGlow: { position: 'absolute', width: 170, height: 170, borderRadius: 85, right: -45, top: -75, backgroundColor: '#F2BD50', opacity: .72 }, inviteIcon: { width: 52, height: 52, borderRadius: 17, backgroundColor: '#F7EDDD', alignItems: 'center', justifyContent: 'center' }, inviteCopy: { flex: 1, marginLeft: 13 }, inviteLabel: { color: '#D7F0FF', fontSize: 9, fontWeight: '900', letterSpacing: 1.3 }, inviteCode: { color: '#FFFFFF', fontSize: 23, fontWeight: '900', letterSpacing: 3.5, marginTop: 4 }, regenerate: { minWidth: 56, alignItems: 'center', padding: 7 }, regenerateText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', marginTop: 3 },
  tabs: { flexDirection: 'row', marginHorizontal: 20, marginTop: 14, padding: 4, borderRadius: 18, backgroundColor: '#F7EDDD' }, tab: { flex: 1, minHeight: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 }, activeTab: { backgroundColor: '#FFFFFF', shadowColor: '#617286', shadowOpacity: .12, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 }, activeTabText: { color: '#874723', fontSize: 11, fontWeight: '900' }, tabText: { color: '#6F7B89', fontSize: 10, fontWeight: '700' },
  rosterHeading: { paddingHorizontal: 20, paddingTop: 25, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, rosterTitle: { color: '#17212B', fontSize: 20, fontWeight: '900' }, rosterCount: { color: '#788391', fontSize: 12, marginTop: 3 }, countBadge: { minWidth: 35, height: 35, borderRadius: 18, paddingHorizontal: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7EDDD' }, countBadgeText: { color: '#874723', fontSize: 13, fontWeight: '900' }, rosterList: { paddingHorizontal: 20, paddingBottom: 24 }, emptyList: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 24 },
  studentRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 19, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#E9EEF4', shadowColor: '#52677A', shadowOpacity: .06, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 }, avatar: { width: 47, height: 47, borderRadius: 16, backgroundColor: '#F7EDDD', alignItems: 'center', justifyContent: 'center' }, avatarText: { color: '#874723', fontWeight: '900' }, studentCopy: { flex: 1, marginLeft: 12 }, studentName: { color: '#17212B', fontSize: 15, fontWeight: '900' }, studentMeta: { color: '#768291', fontSize: 11, marginTop: 3 }, remove: { width: 39, height: 39, borderRadius: 13, backgroundColor: '#FFF0F0', alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, minHeight: 300, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 40 }, emptyIcon: { width: 88, height: 88, borderRadius: 28, backgroundColor: '#F7EDDD', alignItems: 'center', justifyContent: 'center' }, emptyTitle: { color: '#17212B', fontSize: 20, fontWeight: '900', marginTop: 18 }, emptyText: { color: '#6D7886', fontSize: 13, maxWidth: 310, textAlign: 'center', lineHeight: 20, marginTop: 7 }, emptyButton: { height: 48, backgroundColor: '#874723', borderRadius: 17, paddingHorizontal: 20, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', marginTop: 22, shadowColor: '#874723', shadowOpacity: .22, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  workspaceContent: { paddingHorizontal: 20, paddingTop: 25, paddingBottom: 36 }, workspaceTitle: { color: '#17212B', fontSize: 21, fontWeight: '900' }, workspaceSubtitle: { color: '#6D7886', fontSize: 13, lineHeight: 20, marginTop: 5, marginBottom: 20 },
  termCard: { minHeight: 86, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 20, padding: 14, marginBottom: 11, borderWidth: 1, borderColor: '#E8EDF3' }, termIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF0C9' }, termIconOpen: { backgroundColor: '#F7EDDD' }, termCopy: { flex: 1, marginLeft: 13 }, termTitle: { color: '#17212B', fontSize: 16, fontWeight: '900' }, termStatus: { color: '#778392', fontSize: 11, marginTop: 3 }, termButton: { height: 35, borderRadius: 12, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#874723' }, termButtonLock: { backgroundColor: '#FFF0F0' }, termButtonText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900', letterSpacing: .4 }, termButtonTextLock: { color: '#B33E43' }, tipCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F7EDDD', borderRadius: 17, padding: 15, marginTop: 8 }, tipText: { flex: 1, color: '#466578', fontSize: 12, lineHeight: 18 },
  questSectionTitle: { color: '#697686', fontSize: 10, fontWeight: '900', letterSpacing: 1.2, marginTop: 9, marginBottom: 10 }, sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 9, marginBottom: 10 }, generateButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F7EDDD', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, gap: 4 }, generateButtonText: { color: '#874723', fontSize: 10, fontWeight: '900', letterSpacing: .5 }, questCard: { minHeight: 87, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 20, padding: 14, marginBottom: 11, borderWidth: 1, borderColor: '#E7EDF3' }, questIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#F7EDDD', alignItems: 'center', justifyContent: 'center' }, questIconAvailable: { backgroundColor: '#FFF1C9' }, questCopy: { flex: 1, marginLeft: 12 }, questName: { color: '#17212B', fontSize: 15, fontWeight: '900' }, questMeta: { color: '#788493', fontSize: 11, marginTop: 4 }, dueText: { color: '#B06A00', fontSize: 10, fontWeight: '800', marginTop: 4 }, assignedPill: { alignSelf: 'flex-start', backgroundColor: '#DDF5E8', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3, marginTop: 7 }, assignedPillText: { color: '#25784B', fontSize: 8, fontWeight: '900', letterSpacing: .5 }, questRemove: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#FFF0F0', alignItems: 'center', justifyContent: 'center' }, assignButton: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#874723', alignItems: 'center', justifyContent: 'center' }, smallEmpty: { alignItems: 'center', backgroundColor: '#F7EDDD', borderRadius: 19, padding: 20, marginBottom: 16 }, smallEmptyTitle: { color: '#344251', fontSize: 14, fontWeight: '800', marginTop: 7 }, smallEmptyText: { color: '#7B8794', fontSize: 11, textAlign: 'center', marginTop: 4 }, questLoader: { paddingVertical: 30 }, analyticsEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 }, pressed: { opacity: .76 },
  overlay: { flex: 1, backgroundColor: 'rgba(18,31,43,0.5)', justifyContent: 'flex-end' }, sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, height: '82%', padding: 20 }, sheetHeader: { gap: 8, flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 }, sheetTitle: { flexShrink: 1, color: '#17212B', fontSize: 21, fontWeight: '800' }, sheetSubtitle: { flexShrink: 1, color: '#66717F', fontSize: 12, marginTop: 3 }, search: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F0F3F6', borderRadius: 16, paddingHorizontal: 14, marginBottom: 13 }, searchInput: { flex: 1, height: 49, marginLeft: 8, color: '#17212B' }, pickRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderBottomWidth: 1, borderColor: '#EDF0F3' }, confirmButton: { height: 52, borderRadius: 26, backgroundColor: '#874723', alignItems: 'center', justifyContent: 'center', marginTop: 12 }, disabled: { opacity: 0.45 },

  profileHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 25, backgroundColor: '#F8FAFD', padding: 15, borderRadius: 16 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 25 },
  statBox: { flex: 1, backgroundColor: '#FFF', padding: 15, borderRadius: 16, alignItems: 'center', marginHorizontal: 4, shadowColor: '#874723', shadowOpacity: .05, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  statVal: { fontSize: 16, fontWeight: '900', color: '#172B4D', marginTop: 8, marginBottom: 2 },
  statLabel: { fontSize: 11, color: '#66717F', fontWeight: '600' },
  sectionHeaderTitle: { fontSize: 16, fontWeight: '900', color: '#172B4D', marginBottom: 15 },
  masteryRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F7EDDD' },
  masteryPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  masteryPillHigh: { backgroundColor: '#E4F8EE' },
  masteryPillMed: { backgroundColor: '#FFF5D6' },
  masteryPillLow: { backgroundColor: '#FDECEB' },
  masteryText: { fontSize: 11, fontWeight: '800' },
  masteryTextHigh: { color: '#1A7A43' },
  masteryTextMed: { color: '#8A5A00' },
  masteryTextLow: { color: '#B3261E' },
  skillName: { fontSize: 15, fontWeight: '800', color: '#172B4D' },
}, 'teacher');

import MathEngineView from './visual/MathEngineView';
import { validWidget, type WidgetConfig } from './visual/bridge';
import { FormSheet, AppAlert as Alert, MobileScreen as SafeAreaView, SheetBackdrop } from './mobileUI';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Platform, FlatList, SectionList, Modal, Pressable, RefreshControl,
  ScrollView, Share, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { AI_REQUEST_TIMEOUT_MS, formatCreatedAt, formatRelativeAge, type TeacherClassroom as Classroom, type TeacherApi } from './teacherApi';
import TeacherTieredPool from './TeacherTieredPool';
import { ChoiceSheetHostModal, CompactChoiceField, type ChoiceOption } from './MobileChoiceSheet';
import TeacherInsights from './TeacherInsights';
import { TeacherQuizManagerPanel } from './TeacherQuizStudioModal';
import TeacherMarkdownPreview, { formatTeacherError } from './TeacherMarkdownPreview';
import { workspaceTab, type WorkspaceTab } from './teacherWorkspace';
import { useReadRefresh } from './useReadRefresh';
import { beginJourney, useJourneyReady } from './journeyMetrics';
import {
  gradePalette,
  StudioBadge,
  StudioProgressBar,
  teacherCardShadow,
  teacherColors,
} from './teacherTheme';

type Student = {
  id: string; username: string; first_name: string; last_name: string;
  student_id_number: string | null; school_code: string | null;
  last_login_date?: string | null; level?: number;
};
type Enrollment = { id: string; student: Student; enrolled_at: string };
type EducationalQuest = {
  id: string;
  name: string;
  skill?: string;
  skill_name: string;
  skill_display_name?: string;
  skill_term_number?: number;
  skill_deped_code?: string;
  skill_week_label?: string;
  skill_week_start?: number | null;
  source_kind?: 'teacher_ai' | 'deped_starter';
  is_teacher_quiz?: boolean;
  is_module_quiz?: boolean;
  item_id?: string;
  module_id?: string;
  module_title?: string;
  module_is_published?: boolean;
  item_status?: string;
  is_live?: boolean;
  is_assigned?: boolean;
  due_date: string | null;
  problem_count?: number;
  problems?: unknown[];
  progress?: any[];
};
type RemedialAssignmentItem = {
  id: string;
  assignment_id: string;
  quest_id: string;
  name: string;
  skill: string;
  skill_name: string;
  skill_display_name?: string;
  skill_term_number?: number;
  skill_deped_code?: string;
  skill_week_label?: string;
  skill_week_start?: number | null;
  target_student_id: string;
  target_student_name: string;
  remedial_kind: 'practice' | 'followup' | 'mastery_followup';
  remedial_label: string;
  remedial_reason_label?: string;
  requested_by_student?: boolean;
  status: 'completed' | 'in_progress' | 'overdue' | 'pending';
  completed_at: string | null;
  due_date: string | null;
  assigned_at: string | null;
  problem_count?: number;
};

const LESSON_QUICK_CHIPS = [
  'Simplify explanation for struggling learners',
  'Add a Filipino real-world example',
  'Add another step-by-step worked example',
  'Make concise with a summary table',
];

const studentLabel = (student: Student) => {
  const lrn = student.student_id_number?.trim();
  return `@${student.username}${lrn && student.username.toLowerCase() !== `lrn-${lrn}`.toLowerCase() ? `  ·  LRN ${lrn}` : ''}`;
};

export default function TeacherClassWorkspace({
  api,
  viewerId,
  remediationRoute,
  accessRulesRoute,
  reviewQueueRoute,
  defaultTab,
}: {
  api: TeacherApi;
  viewerId: string;
  remediationRoute: string;
  accessRulesRoute: string;
  reviewQueueRoute?: string;
  defaultTab?: WorkspaceTab;
}) {
  const { classId, initialTab } = useLocalSearchParams<{ classId: string; initialTab?: string }>();
  const router = useRouter();
  const [classroom, setClassroom] = useState<Classroom | null>(null);
  const [roster, setRoster] = useState<Enrollment[]>([]);
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterFilter, setRosterFilter] = useState<'all' | 'active' | 'checkin'>('all');
  const [itemActionTarget, setItemActionTarget] = useState<{ moduleId: string; item: any } | null>(null);
  const [eligible, setEligible] = useState<Student[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const workspaceSequence = useRef(0);
  const [sectionPending, setSectionPending] = useState(false);
  const [sectionError, setSectionError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(workspaceTab(initialTab ?? defaultTab));
  const [assignedQuests, setAssignedQuests] = useState<EducationalQuest[]>([]);
  const [remedialAssignments, setRemedialAssignments] = useState<RemedialAssignmentItem[]>([]);
  const [availableQuests, setAvailableQuests] = useState<EducationalQuest[]>([]);
  const [moduleQuizzes, setModuleQuizzes] = useState<EducationalQuest[]>([]);
  const [teacherQuizzesAssigned, setTeacherQuizzesAssigned] = useState<EducationalQuest[]>([]);
  const [teacherQuizzesReady, setTeacherQuizzesReady] = useState<EducationalQuest[]>([]);
  const [quizSourceFilter, setQuizSourceFilter] = useState<'all' | 'module' | 'teacher'>('all');
  const [expandedQuizGroups, setExpandedQuizGroups] = useState<Set<string>>(() => new Set());
  const [questsLoading, setQuestsLoading] = useState(false);
  const [homeworkSubTab, setHomeworkSubTab] = useState<'assigned' | 'remedials' | 'library'>('assigned');
  const [homeworkTermFilter, setHomeworkTermFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [homeworkSort, setHomeworkSort] = useState<'due' | 'term' | 'pending'>('due');
  const [remedialStatusFilter, setRemedialStatusFilter] = useState<'active' | 'completed' | 'all'>('all');
  const [remedialSort, setRemedialSort] = useState<'topic' | 'student' | 'newest'>('topic');
  const [librarySourceFilter, setLibrarySourceFilter] = useState<'all' | 'teacher_ai' | 'deped_starter'>('all');
  const [librarySort, setLibrarySort] = useState<'topic' | 'alpha' | 'problems'>('topic');
  const [expandedHwGroups, setExpandedHwGroups] = useState<Set<string>>(() => new Set());
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  const [expandedTopics, setExpandedTopics] = useState<Set<string>>(() => new Set());
  const [expandedModuleId, setExpandedModuleId] = useState<string | null>(null);
  const [termFilter, setTermFilter] = useState<'all' | 1 | 2 | 3>('all');

  // Multi-Question AI Quiz Generator State
  const QUIZ_COUNT_PRESETS = [1, 3, 5, 8, 10, 15, 20] as const;
  const MIN_QUIZ_QUESTIONS = 1;
  const MAX_QUIZ_QUESTIONS = 20;
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [skills, setSkills] = useState<{ id: string; name: string; term_number: number }[]>([]);
  const [selectedSkill, setSelectedSkill] = useState<string | null>(null);
  const [quizTargetModule, setQuizTargetModule] = useState<{ id: string; title: string } | null>(null);
  const [quizQuestionCountInput, setQuizQuestionCountInput] = useState<string>('5');
  const [quizFormat, setQuizFormat] = useState<'mixed' | 'multiple_choice' | 'scaffolded'>('multiple_choice');
  const [quizDifficulty, setQuizDifficulty] = useState<'easy' | 'average' | 'challenging'>('average');
  const [quizFocus, setQuizFocus] = useState('');
  const [tieredDraft,setTieredDraft]=useState(false);
  const [generating, setGenerating] = useState(false);
  const [quizGenError, setQuizGenError] = useState('');
  const [quizGenSuccess, setQuizGenSuccess] = useState<{ title: string; note: string } | null>(null);

  const quizCountState = useMemo(() => {
    const raw = quizQuestionCountInput.trim();
    if (!raw) {
      return { value: null as number | null, error: `Enter how many questions to generate (${MIN_QUIZ_QUESTIONS}–${MAX_QUIZ_QUESTIONS}).` };
    }
    if (raw.startsWith('-')) {
      return { value: null as number | null, error: `Minimum is ${MIN_QUIZ_QUESTIONS} question.` };
    }
    if (!/^\d+$/.test(raw)) {
      return { value: null as number | null, error: `Whole numbers only (${MIN_QUIZ_QUESTIONS} to ${MAX_QUIZ_QUESTIONS}).` };
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < MIN_QUIZ_QUESTIONS) {
      return { value: null as number | null, error: `Minimum is ${MIN_QUIZ_QUESTIONS} question.` };
    }
    if (parsed > MAX_QUIZ_QUESTIONS) {
      return { value: null as number | null, error: `Maximum is ${MAX_QUIZ_QUESTIONS} questions per draft so AI stays fast and accurate.` };
    }
    return { value: parsed, error: '' };
  }, [quizQuestionCountInput]);
  const quizQuestionCount = quizCountState.value;
  const [topicChangeNotice, setTopicChangeNotice] = useState('');
  const [questSearch, setQuestSearch] = useState('');
  const [expandedQuestIds, setExpandedQuestIds] = useState<string[]>([]);

  // Student Profile
  const [viewingStudent, setViewingStudent] = useState<any>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);

  // AI Lesson Errors / Notices
  const [aiLessonError, setAILessonError] = useState('');
  const [aiLessonNotice, setAILessonNotice] = useState('');

  // Assign Quest
  const [questToAssign, setQuestToAssign] = useState<EducationalQuest | null>(null);
  const [assignmentMode, setAssignmentMode] = useState<'assessment' | 'practice'>('assessment');

  // Curriculum Skills & Modules
  const [classSkills, setClassSkills] = useState<any[]>([]);
  const classSkillsRef = useRef<any[]>([]);
  classSkillsRef.current = classSkills;
  const [classModules, setClassModules] = useState<any[]>([]);
  const curriculumSections = useMemo(() => {
    const terms = termFilter === 'all' ? ([1, 2, 3] as const) : ([termFilter] as const);
    return terms.map((term) => {
      const locked = !classroom || classroom[`term${term}_locked`];
      return { key: String(term), term, locked, data: locked ? [] : classSkills.filter((skill) => skill.term_number === term) };
    }).filter(section => termFilter !== 'all' || !section.locked);
  }, [classroom, classSkills, termFilter]);

  const modulesBySkill = useMemo(() => {
    const grouped = new Map<string, any[]>();
    for (const module of classModules) {
      const modules = grouped.get(module.skill) ?? [];
      modules.push(module);
      grouped.set(module.skill, modules);
    }
    return grouped;
  }, [classModules]);

  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return roster.filter((item) => {
      const s = item.student;
      if (rosterFilter !== 'all') {
        const daysSince = s.last_login_date
          ? Math.floor((Date.now() - new Date(s.last_login_date).getTime()) / (1000 * 3600 * 24))
          : 999;
        if (rosterFilter === 'active' && daysSince > 2) return false;
        if (rosterFilter === 'checkin' && daysSince <= 2) return false;
      }
      if (!q) return true;
      return `${s.first_name} ${s.last_name} ${s.username} ${s.student_id_number ?? ''}`.toLowerCase().includes(q);
    });
  }, [roster, rosterSearch, rosterFilter]);

  // Create / Rename Module
  const [showAddModule, setShowAddModule] = useState(false);
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [addModuleSkill, setAddModuleSkill] = useState<string | null>(null);
  const [newModuleTitle, setNewModuleTitle] = useState('');
  const [publishImmediately, setPublishImmediately] = useState(false);
  const [creatingModule, setCreatingModule] = useState(false);

  // Bulk Live / Draft Content Manager
  const [bulkPublishing, setBulkPublishing] = useState(false);
  const [bulkFeedback, setBulkFeedback] = useState<{ text: string; tone: 'success' | 'warning' } | null>(null);
  const bulkFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showBulkPublishModal, setShowBulkPublishModal] = useState(false);
  const [bulkModalTerm, setBulkModalTerm] = useState<'all' | 1 | 2 | 3>('all');
  const [bulkSelectedModuleIds, setBulkSelectedModuleIds] = useState<string[]>([]);
  const [bulkSelectedItemIds, setBulkSelectedItemIds] = useState<string[]>([]);
  const [bulkExpandedModuleIds, setBulkExpandedModuleIds] = useState<string[]>([]);

  useEffect(() => () => {
    if (bulkFeedbackTimerRef.current) clearTimeout(bulkFeedbackTimerRef.current);
  }, []);

  // Add Item Sheet
  const [showAddItem, setShowAddItem] = useState(false);
  const [addItemModuleId, setAddItemModuleId] = useState<string | null>(null);

  // Lecture Note Editor & Published Lesson Viewer (with "Refine with AI -> Draft Clone")
  const [showNoteEditor, setShowNoteEditor] = useState(false);
  const [editingNoteItem, setEditingNoteItem] = useState<any>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteViewMode, setNoteViewMode] = useState<'preview' | 'edit'>('edit');
  const [noteAiPrompt, setNoteAiPrompt] = useState('');
  const [cloningWithAI, setCloningWithAI] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  // Resource Link Editor
  const [showResourceEditor, setShowResourceEditor] = useState(false);
  const [editingResourceId, setEditingResourceId] = useState<string | null>(null);
  const [resourceTitle, setResourceTitle] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [resourceFile, setResourceFile] = useState<File | null>(null);
  const [savingResource, setSavingResource] = useState(false);

  // Activity Linker
  const [showActivityLinker, setShowActivityLinker] = useState(false);
  const [activityTitle, setActivityTitle] = useState('');
  const [activityQuestId, setActivityQuestId] = useState('');
  const [savingActivity, setSavingActivity] = useState(false);
  const [previewingActivityItem, setPreviewingActivityItem] = useState<any | null>(null);
  const [previewingQuest, setPreviewingQuest] = useState<any | null>(null);
  const [loadingActivityPreview, setLoadingActivityPreview] = useState(false);

  // Formative Poll Creator / Editor
  const [showPollCreator, setShowPollCreator] = useState(false);
  const [editingPollId, setEditingPollId] = useState<string | null>(null);
  const [pollTitle, setPollTitle] = useState('');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [savingPoll, setSavingPoll] = useState(false);
  const [pollError, setPollError] = useState('');

  // Sequence native modal handoffs on iOS so one <Modal> fully dismisses before the next presents.
  const pendingAddActionRef = useRef<(() => void) | null>(null);
  const pendingAddTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingItemActionRef = useRef<(() => void) | null>(null);
  const pendingItemTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingGenerateActionRef = useRef<(() => void) | null>(null);
  const pendingGenerateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generateScrollRef = useRef<any>(null);

  useEffect(() => {
    if (quizGenError || quizGenSuccess) {
      generateScrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [quizGenError, quizGenSuccess]);

  const flushPendingGenerateAction = useCallback(() => {
    if (pendingGenerateTimerRef.current) {
      clearTimeout(pendingGenerateTimerRef.current);
      pendingGenerateTimerRef.current = null;
    }
    const action = pendingGenerateActionRef.current;
    pendingGenerateActionRef.current = null;
    action?.();
  }, []);

  const closeGenerateModalThen = useCallback((action?: () => void) => {
    if (pendingGenerateTimerRef.current) {
      clearTimeout(pendingGenerateTimerRef.current);
      pendingGenerateTimerRef.current = null;
    }
    pendingGenerateActionRef.current = action ?? null;
    setShowGenerateModal(false);
    if (action) {
      pendingGenerateTimerRef.current = setTimeout(flushPendingGenerateAction, Platform.OS === 'ios' ? 420 : 80);
    }
  }, [flushPendingGenerateAction]);

  const flushPendingAddAction = useCallback(() => {
    if (pendingAddTimerRef.current) {
      clearTimeout(pendingAddTimerRef.current);
      pendingAddTimerRef.current = null;
    }
    const action = pendingAddActionRef.current;
    pendingAddActionRef.current = null;
    action?.();
  }, []);

  const closeAddItemThen = useCallback((action?: () => void) => {
    if (pendingAddTimerRef.current) {
      clearTimeout(pendingAddTimerRef.current);
      pendingAddTimerRef.current = null;
    }
    pendingAddActionRef.current = action ?? null;
    setShowAddItem(false);
    if (action) {
      pendingAddTimerRef.current = setTimeout(flushPendingAddAction, Platform.OS === 'ios' ? 400 : 50);
    }
  }, [flushPendingAddAction]);

  const flushPendingItemAction = useCallback(() => {
    if (pendingItemTimerRef.current) {
      clearTimeout(pendingItemTimerRef.current);
      pendingItemTimerRef.current = null;
    }
    const action = pendingItemActionRef.current;
    pendingItemActionRef.current = null;
    action?.();
  }, []);

  const closeItemActionThen = useCallback((action?: () => void) => {
    if (pendingItemTimerRef.current) {
      clearTimeout(pendingItemTimerRef.current);
      pendingItemTimerRef.current = null;
    }
    pendingItemActionRef.current = action ?? null;
    setItemActionTarget(null);
    if (action) {
      pendingItemTimerRef.current = setTimeout(flushPendingItemAction, Platform.OS === 'ios' ? 400 : 50);
    }
  }, [flushPendingItemAction]);

  useEffect(() => () => {
    if (pendingAddTimerRef.current) clearTimeout(pendingAddTimerRef.current);
    if (pendingItemTimerRef.current) clearTimeout(pendingItemTimerRef.current);
    if (pendingGenerateTimerRef.current) clearTimeout(pendingGenerateTimerRef.current);
  }, []);

  // AI Lesson Initial Generation Modal
  const [showAILessonModal, setShowAILessonModal] = useState(false);
  const [aiLessonFocus, setAiLessonFocus] = useState('');
  const [generatingAILesson, setGeneratingAILesson] = useState(false);

  // AI Lesson Co-Pilot Review Studio
  const [showReviewAILesson, setShowReviewAILesson] = useState(false);
  const [reviewItem, setReviewItem] = useState<any>(null);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewContent, setReviewContent] = useState('');
  const [reviewViewMode, setReviewViewMode] = useState<'preview' | 'edit'>('preview');
  const [copilotPrompt, setCopilotPrompt] = useState('');
  const [refiningAILesson, setRefiningAILesson] = useState(false);
  const [approvingAILesson, setApprovingAILesson] = useState(false);

  useEffect(() => {
    setClassroom(null); setRoster([]); setClassSkills([]); setClassModules([]); setLoading(true);
    setExpandedTopics(new Set()); setExpandedModuleId(null);
    setSkills([]); setSelectedSkill(null); setQuizTargetModule(null); setTopicChangeNotice('');
    setQuizFocus(''); setTieredDraft(false); setShowGenerateModal(false);
    setQuizGenError(''); setQuizGenSuccess(null);
    setAssignedQuests([]); setRemedialAssignments([]); setAvailableQuests([]); setModuleQuizzes([]); setTeacherQuizzesAssigned([]); setTeacherQuizzesReady([]);
    setQuizSourceFilter('all');
    setExpandedQuizGroups(new Set());
    setHomeworkSubTab('assigned');
    setHomeworkTermFilter('all');
    setHomeworkSort('due');
    setRemedialStatusFilter('all');
    setRemedialSort('topic');
    setLibrarySourceFilter('all');
    setLibrarySort('topic');
    setExpandedHwGroups(new Set());
    setQuestSearch(''); setExpandedQuestIds([]);
  }, [classId, viewerId]);

  const skillChoiceOptions = useMemo<ChoiceOption[]>(() => {
    const source = skills.length > 0 ? skills : classSkills;
    const filtered = classroom?.grade_level
      ? source.filter((s: any) => !s.grade_level || Number(s.grade_level) === Number(classroom.grade_level))
      : source;
    return filtered
      .map((item: any, index: number) => ({ item, index }))
      .sort((a, b) =>
        (a.item.term_number || 1) - (b.item.term_number || 1)
        || (a.item.week_start ?? 999) - (b.item.week_start ?? 999)
        || (a.item.week_end ?? 999) - (b.item.week_end ?? 999)
        || a.index - b.index
      )
      .map(({ item }) => ({
        id: item.id,
        name: item.display_name || item.name,
        group: `Term ${item.term_number || 1}`,
        subtitle: [
          `Grade ${classroom?.grade_level ?? ''}`,
          `Term ${item.term_number || 1}`,
          item.week_label || null,
        ].filter(Boolean).join(' · '),
      }));
  }, [skills, classSkills, classroom?.grade_level]);

  const toggleHwGroup = useCallback((key: string) => {
    setExpandedHwGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const filteredAssignedQuests = useMemo(() => {
    const q = questSearch.trim().toLowerCase();
    const list = assignedQuests.filter((quest) => {
      if (homeworkTermFilter !== 'all' && (quest.skill_term_number || 1) !== homeworkTermFilter) {
        return false;
      }
      if (!q) return true;
      return `${quest.name} ${quest.skill_display_name || quest.skill_name} ${quest.skill_week_label || ''} term ${quest.skill_term_number || 1}`
        .toLowerCase()
        .includes(q);
    });
    const pendingRatio = (quest: EducationalQuest) => {
      const total = quest.progress?.length || roster.length || 1;
      const done = quest.progress?.filter((p: any) => p.status === 'completed').length || 0;
      return done / total;
    };
    return [...list].sort((a, b) => {
      if (homeworkSort === 'due') {
        const at = a.due_date ? new Date(a.due_date).getTime() : Number.MAX_SAFE_INTEGER;
        const bt = b.due_date ? new Date(b.due_date).getTime() : Number.MAX_SAFE_INTEGER;
        return at - bt || a.name.localeCompare(b.name);
      }
      if (homeworkSort === 'pending') {
        return pendingRatio(a) - pendingRatio(b) || a.name.localeCompare(b.name);
      }
      return (
        (a.skill_term_number || 1) - (b.skill_term_number || 1) ||
        (a.skill_week_start ?? 999) - (b.skill_week_start ?? 999) ||
        (a.skill_display_name || a.skill_name || '').localeCompare(b.skill_display_name || b.skill_name || '') ||
        a.name.localeCompare(b.name)
      );
    });
  }, [assignedQuests, homeworkTermFilter, homeworkSort, questSearch, roster.length]);

  const groupedAssignedByTerm = useMemo(() => {
    const map = new Map<number, EducationalQuest[]>();
    for (const q of filteredAssignedQuests) {
      const term = q.skill_term_number || 1;
      const list = map.get(term) ?? [];
      list.push(q);
      map.set(term, list);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([term, quests]) => ({ term, quests }));
  }, [filteredAssignedQuests]);

  const activeRemedialCount = useMemo(
    () => remedialAssignments.filter((r) => r.status !== 'completed').length,
    [remedialAssignments],
  );

  const filteredRemedials = useMemo(() => {
    const q = questSearch.trim().toLowerCase();
    const statusOrder: Record<string, number> = { in_progress: 0, overdue: 1, pending: 2, completed: 3 };
    const list = remedialAssignments.filter((r) => {
      if (homeworkTermFilter !== 'all' && (r.skill_term_number || 1) !== homeworkTermFilter) {
        return false;
      }
      if (remedialStatusFilter === 'active' && r.status === 'completed') return false;
      if (remedialStatusFilter === 'completed' && r.status !== 'completed') return false;
      if (!q) return true;
      return `${r.name} ${r.skill_display_name || r.skill_name} ${r.skill_week_label || ''} ${r.target_student_name} ${r.remedial_label} term ${r.skill_term_number || 1}`
        .toLowerCase()
        .includes(q);
    });
    return [...list].sort((a, b) => {
      if (remedialSort === 'newest') {
        const at = a.assigned_at ? new Date(a.assigned_at).getTime() : 0;
        const bt = b.assigned_at ? new Date(b.assigned_at).getTime() : 0;
        return bt - at || (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9);
      }
      if (remedialSort === 'student') {
        return (
          (a.target_student_name || '').localeCompare(b.target_student_name || '') ||
          (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9) ||
          (a.skill_term_number || 1) - (b.skill_term_number || 1)
        );
      }
      return (
        (a.skill_term_number || 1) - (b.skill_term_number || 1) ||
        (a.skill_week_start ?? 999) - (b.skill_week_start ?? 999) ||
        (a.skill_display_name || a.skill_name || '').localeCompare(b.skill_display_name || b.skill_name || '') ||
        (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9) ||
        (a.target_student_name || '').localeCompare(b.target_student_name || '')
      );
    });
  }, [remedialAssignments, homeworkTermFilter, remedialStatusFilter, remedialSort, questSearch]);

  const groupedRemedials = useMemo(() => {
    if (remedialSort === 'newest') {
      return [] as Array<{ key: string; title: string; subtitle: string; badge: string; items: RemedialAssignmentItem[] }>;
    }
    const map = new Map<string, { key: string; title: string; subtitle: string; sortTerm: number; sortWeek: number; items: RemedialAssignmentItem[] }>();
    for (const rem of filteredRemedials) {
      const termNum = rem.skill_term_number || 1;
      const topic = rem.skill_display_name || rem.skill_name || 'Mathematics';
      const key = remedialSort === 'student'
        ? `rem-student:${rem.target_student_id || rem.target_student_name}`
        : `rem-topic:${termNum}:${rem.skill || topic}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(rem);
      } else {
        map.set(key, {
          key,
          title: remedialSort === 'student' ? rem.target_student_name : topic,
          subtitle:
            remedialSort === 'student'
              ? `${Array.from(new Set(filteredRemedials.filter((x) => (x.target_student_id || x.target_student_name) === (rem.target_student_id || rem.target_student_name)).map((x) => `Term ${x.skill_term_number || 1}`))).join(' · ')}`
              : [`Term ${termNum}`, rem.skill_week_label || null].filter(Boolean).join(' · '),
          sortTerm: termNum,
          sortWeek: rem.skill_week_start ?? 999,
          items: [rem],
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) =>
        remedialSort === 'student'
          ? a.title.localeCompare(b.title)
          : a.sortTerm - b.sortTerm || a.sortWeek - b.sortWeek || a.title.localeCompare(b.title),
      )
      .map((g) => {
        const doneCount = g.items.filter((i) => i.status === 'completed').length;
        const pendingCount = g.items.length - doneCount;
        const badge = pendingCount > 0 ? `${pendingCount} active` : `${doneCount} done`;
        return { key: g.key, title: g.title, subtitle: g.subtitle, badge, items: g.items };
      });
  }, [filteredRemedials, remedialSort]);

  const filteredAvailableQuests = useMemo(() => {
    const q = questSearch.trim().toLowerCase();
    const list = availableQuests.filter((quest) => {
      if (homeworkTermFilter !== 'all' && (quest.skill_term_number || 1) !== homeworkTermFilter) {
        return false;
      }
      if (librarySourceFilter !== 'all') {
        const src = quest.source_kind || 'deped_starter';
        if (src !== librarySourceFilter) return false;
      }
      if (!q) return true;
      return `${quest.name} ${quest.skill_display_name || quest.skill_name} ${quest.skill_week_label || ''} term ${quest.skill_term_number || 1}`
        .toLowerCase()
        .includes(q);
    });
    return [...list].sort((a, b) => {
      if (librarySort === 'alpha') {
        return a.name.localeCompare(b.name);
      }
      if (librarySort === 'problems') {
        const ap = a.problem_count ?? a.problems?.length ?? 0;
        const bp = b.problem_count ?? b.problems?.length ?? 0;
        return bp - ap || a.name.localeCompare(b.name);
      }
      return (
        (a.skill_term_number || 1) - (b.skill_term_number || 1) ||
        (a.skill_week_start ?? 999) - (b.skill_week_start ?? 999) ||
        (a.skill_display_name || a.skill_name || '').localeCompare(b.skill_display_name || b.skill_name || '') ||
        a.name.localeCompare(b.name)
      );
    });
  }, [availableQuests, questSearch, homeworkTermFilter, librarySourceFilter, librarySort]);

  const groupedAvailableQuests = useMemo(() => {
    const byTerm = new Map<
      number,
      Map<string, { key: string; topic: string; weekLabel: string; weekStart: number; quests: EducationalQuest[] }>
    >();
    for (const quest of filteredAvailableQuests) {
      const term = quest.skill_term_number || 1;
      const topic = quest.skill_display_name || quest.skill_name || 'Mathematics';
      const topicKey = `lib:${term}:${quest.skill || topic}`;
      let topics = byTerm.get(term);
      if (!topics) {
        topics = new Map();
        byTerm.set(term, topics);
      }
      const existing = topics.get(topicKey);
      if (existing) {
        existing.quests.push(quest);
      } else {
        topics.set(topicKey, {
          key: topicKey,
          topic,
          weekLabel: quest.skill_week_label || '',
          weekStart: quest.skill_week_start ?? 999,
          quests: [quest],
        });
      }
    }
    return Array.from(byTerm.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([term, topics]) => {
        const topicGroups = Array.from(topics.values()).sort(
          (a, b) => a.weekStart - b.weekStart || a.topic.localeCompare(b.topic),
        );
        const total = topicGroups.reduce((sum, g) => sum + g.quests.length, 0);
        return { term, total, topicGroups };
      });
  }, [filteredAvailableQuests]);

  const activityQuestOptions = useMemo<ChoiceOption[]>(() => {
    return availableQuests.map((quest) => ({
      id: quest.id,
      name: quest.name,
      group: quest.skill_name || 'Curriculum Quest',
      subtitle: `${quest.skill_name} · ${quest.problem_count ?? quest.problems?.length ?? 0} ${(quest.problem_count ?? quest.problems?.length ?? 0) === 1 ? 'problem' : 'problems'}`,
    }));
  }, [availableQuests]);

  const refreshReviewSummary = useCallback(() => {
    const req = api.readGet
      ? api.readGet('/teacher/review-queue/summary/', { params: { counts_only: 1 }, staleTime: 30000 })
      : api.get('/teacher/review-queue/summary/', { params: { counts_only: 1 } });
    req
      .then((res) => setPendingReviewCount(Number(res.data?.total_pending ?? 0)))
      .catch(() => {});
  }, [api]);

  const loadWorkspace = useCallback(async (force = false) => {
    if (!classId) return;
    const sequence = ++workspaceSequence.current;
    const current = () => sequence === workspaceSequence.current;
    const get = (url: string) => api.readGet ? api.readGet(url, { force }) : api.get(url);
    setSectionPending(true); setSectionError('');
    refreshReviewSummary();
    const extra = activeTab === 'roster'
      ? get(`/classes/${classId}/roster/`).then(({ data }) => { if (current()) setRoster(data.results ?? data); })
      : activeTab === 'curriculum'
        ? Promise.all([
            get(`/classes/${classId}/skills/`).then(({ data }) => { if (current()) setClassSkills(data); }),
            get(`/classes/${classId}/curriculum/`).then(({ data }) => { if (current()) setClassModules(data); }),
          ]) : Promise.resolve();
    const section = extra.catch((error: any) => {
      if (!current()) return;
      setSectionError('This section could not be refreshed. Please retry.');
      if ([401, 403, 404].includes(error.response?.status)) {
        workspaceSequence.current += 1;
        setClassroom(null); setRoster([]); setClassSkills([]); setClassModules([]);
        Alert.alert('Class access changed', 'Return to your classes and try again.', [{ text: 'Back', onPress: () => router.back() }]);
      }
    }).finally(() => { if (current()) setSectionPending(false); });
    try {
      const classResponse = await get(`/classes/${classId}/`);
      if (current()) { setClassroom(classResponse.data); setLoading(false); }
      await section;
    } catch (error: any) {
      if (!current()) return;
      if ([401, 403, 404].includes(error.response?.status)) {
        workspaceSequence.current += 1;
        setClassroom(null); setRoster([]); setClassSkills([]); setClassModules([]);
      }
      Alert.alert('Could not open class', error.response?.status === 404 ? 'This class was not found or does not belong to you.' : 'Please try again.', [
        { text: 'Back', onPress: () => router.back() },
      ]);
    } finally { if (current()) { setLoading(false); setRefreshing(false); } }
  }, [classId, router, activeTab, api, refreshReviewSummary]);

  useReadRefresh(useCallback(() => { void loadWorkspace(); return () => { workspaceSequence.current += 1; }; }, [loadWorkspace]));

  const loadQuests = useCallback(async () => {
    if (!classId) return;
    setQuestsLoading(true);
    try {
      const [response, skillsRes] = await Promise.all([
        api.get(`/classes/${classId}/educational-quests/`),
        classSkillsRef.current.length > 0
          ? Promise.resolve({ data: classSkillsRef.current })
          : api.get(`/classes/${classId}/skills/`).catch(() => ({ data: [] })),
      ]);
      const skillList: any[] = Array.isArray(skillsRes.data) ? skillsRes.data : [];
      if (classSkillsRef.current.length === 0 && skillList.length > 0) {
        setClassSkills(skillList);
      }
      const skillById = new Map<string, any>(skillList.map((s: any) => [String(s.id), s]));
      const skillByName = new Map<string, any>(skillList.map((s: any) => [String(s.name || '').toLowerCase(), s]));
      const enrichQuest = (q: EducationalQuest): EducationalQuest => {
        const meta = (q.skill ? skillById.get(String(q.skill)) : null)
          || skillByName.get(String(q.skill_name || '').toLowerCase());
        return {
          ...q,
          skill_display_name: q.skill_display_name || meta?.display_name || q.skill_name,
          skill_term_number: q.skill_term_number || meta?.term_number || 1,
          skill_week_label: q.skill_week_label || meta?.week_label || '',
          skill_week_start: q.skill_week_start ?? meta?.week_start ?? null,
          skill_deped_code: q.skill_deped_code || meta?.deped_code || '',
        };
      };

      const rawAssigned: EducationalQuest[] = (response.data.assigned ?? []).map(enrichQuest);
      const rawAvailable: EducationalQuest[] = (response.data.available ?? []).map(enrichQuest);
      const rawModuleQuizzes: EducationalQuest[] = Array.isArray(response.data.module_quizzes)
        ? response.data.module_quizzes.map(enrichQuest)
        : [];
      setModuleQuizzes(rawModuleQuizzes);

      if (Array.isArray(response.data.remedials)) {
        setAssignedQuests(rawAssigned);
        setRemedialAssignments(response.data.remedials);
        setAvailableQuests(rawAvailable);
        const tqObj = response.data.teacher_quizzes;
        if (tqObj && typeof tqObj === 'object') {
          setTeacherQuizzesAssigned((tqObj.assigned ?? []).map(enrichQuest));
          setTeacherQuizzesReady((tqObj.ready ?? []).map(enrichQuest));
        } else {
          setTeacherQuizzesAssigned(
            rawAssigned.filter((q) => Boolean(q.is_teacher_quiz || q.source_kind === 'teacher_ai')),
          );
          setTeacherQuizzesReady(
            rawAvailable.filter((q) => Boolean(q.is_teacher_quiz || q.source_kind === 'teacher_ai')),
          );
        }
      } else {
        // Fallback for older backend servers (e.g. live Azure before backend deploy):
        // pull student-targeted BKT remedials & follow-ups out of `assigned` cleanly.
        const plansRes = await api.get(`/remediations/?class_id=${classId}`).catch(() => ({ data: [] }));
        const plans: any[] = Array.isArray(plansRes.data) ? plansRes.data : [];
        const planByQuestId = new Map<string, { plan: any; kind: 'practice' | 'followup'; label: string }>();
        for (const plan of plans) {
          if (plan?.practice?.quest_id) {
            planByQuestId.set(String(plan.practice.quest_id), { plan, kind: 'practice', label: 'Remedial Practice' });
          }
          if (plan?.followup?.quest_id) {
            planByQuestId.set(String(plan.followup.quest_id), {
              plan,
              kind: 'followup',
              label: plan.practice ? 'Remedial Follow-up' : 'BKT Remedial',
            });
          }
        }

        const hwOnly: EducationalQuest[] = [];
        const extractedRemedials: RemedialAssignmentItem[] = [];
        const seenRemQuestIds = new Set<string>();

        for (const q of rawAssigned) {
          const matchedPlan = planByQuestId.get(String(q.id));
          const progressList = Array.isArray(q.progress) ? q.progress : [];
          // On older backends, AI mastery follow-ups have due_date=null and a single targeted student in progress.
          const looksLikeTargetedFollowup = !q.due_date && progressList.length === 1;
          if (matchedPlan || looksLikeTargetedFollowup) {
            seenRemQuestIds.add(String(q.id));
            const p0 = progressList[0];
            const remStatus: RemedialAssignmentItem['status'] =
              p0?.status === 'completed'
                ? 'completed'
                : p0?.status === 'overdue'
                  ? 'overdue'
                  : 'pending';
            extractedRemedials.push({
              id: matchedPlan ? String(matchedPlan.plan[matchedPlan.kind]?.id || q.id) : String(q.id),
              assignment_id: matchedPlan ? String(matchedPlan.plan[matchedPlan.kind]?.id || q.id) : String(q.id),
              quest_id: String(q.id),
              name: q.name,
              skill: String(q.skill || matchedPlan?.plan?.skill_id || ''),
              skill_name: q.skill_name,
              skill_display_name: q.skill_display_name || q.skill_name,
              skill_term_number: q.skill_term_number || 1,
              skill_week_label: q.skill_week_label || '',
              skill_week_start: q.skill_week_start ?? null,
              target_student_id: String(matchedPlan?.plan?.student_id || p0?.student || ''),
              target_student_name: matchedPlan?.plan?.student_name || p0?.student_name || 'Targeted Student',
              remedial_kind: matchedPlan ? matchedPlan.kind : 'mastery_followup',
              remedial_label: matchedPlan ? matchedPlan.label : 'Additional mastery questions',
              remedial_reason_label: matchedPlan?.plan?.remedial_reason_label || (!matchedPlan ? 'Additional mastery questions (question bank exhausted)' : undefined),
              requested_by_student: Boolean(matchedPlan?.plan?.requested_by_student),
              status: remStatus,
              completed_at: p0?.completed_at || null,
              due_date: q.due_date,
              assigned_at: matchedPlan?.plan?.released_at || null,
              problem_count: q.problem_count ?? q.problems?.length ?? 0,
            });
          } else {
            hwOnly.push(q);
          }
        }

        // Also surface any released RemediationPlan assignments that were excluded from `assigned` on older backends
        for (const plan of plans) {
          for (const kind of ['practice', 'followup'] as const) {
            const asgn = plan?.[kind];
            if (!asgn?.quest_id || seenRemQuestIds.has(String(asgn.quest_id))) continue;
            seenRemQuestIds.add(String(asgn.quest_id));
            const meta = skillById.get(String(plan.skill_id));
            const isDone = kind === 'followup'
              ? (plan.state === 'followup_complete' || plan.followup_attempt_state === 'finalized')
              : plan.practice_attempt_state === 'finalized';
            extractedRemedials.push({
              id: String(asgn.id),
              assignment_id: String(asgn.id),
              quest_id: String(asgn.quest_id),
              name: asgn.name || plan.skill_name,
              skill: String(plan.skill_id || ''),
              skill_name: plan.skill_name || meta?.name || '',
              skill_display_name: meta?.display_name || plan.skill_name || '',
              skill_term_number: meta?.term_number || 1,
              skill_week_label: meta?.week_label || '',
              skill_week_start: meta?.week_start ?? null,
              target_student_id: String(plan.student_id || ''),
              target_student_name: plan.student_name || 'Targeted Student',
              remedial_kind: kind,
              remedial_label: kind === 'practice' ? 'Remedial Practice' : (plan.practice ? 'Remedial Follow-up' : 'Remedial Quiz'),
              remedial_reason_label: plan.remedial_reason_label || undefined,
              requested_by_student: Boolean(plan.requested_by_student),
              status: isDone ? 'completed' : 'pending',
              completed_at: null,
              due_date: null,
              assigned_at: plan.released_at || null,
              problem_count: 1,
            });
          }
        }

        const availOnly = rawAvailable.filter((q) => !planByQuestId.has(String(q.id)));
        setAssignedQuests(hwOnly);
        setRemedialAssignments(extractedRemedials);
        setAvailableQuests(availOnly);
        setTeacherQuizzesAssigned(
          hwOnly.filter((q) => Boolean(q.is_teacher_quiz || q.source_kind === 'teacher_ai')),
        );
        setTeacherQuizzesReady(
          availOnly.filter((q) => Boolean(q.is_teacher_quiz || q.source_kind === 'teacher_ai')),
        );
      }
    } catch (error: any) {
      Alert.alert(
        'Could not load homework',
        formatTeacherError(error, 'Check your connection and try again.'),
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Retry', onPress: () => void loadQuests() },
        ],
      );
    }
    finally { setQuestsLoading(false); }
  }, [api, classId]);

  useEffect(() => {
    if (showActivityLinker) {
      void loadQuests();
    }
  }, [showActivityLinker, loadQuests]);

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
      await loadWorkspace(true);
    } catch (error: any) {
      Alert.alert('Could not add students', formatTeacherError(error, 'Please try again.'));
    } finally { setSaving(false); }
  };

  const confirmRemove = (enrollment: Enrollment) => {
    const name = `${enrollment.student.first_name} ${enrollment.student.last_name}`.trim() || enrollment.student.username;
    Alert.alert('Remove student?', `${name} will be removed from this class, but their account will not be deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        try { await api.delete(`/classes/${classId}/roster/${enrollment.student.id}/`); await loadWorkspace(true); }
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

  const shareInviteCode = async () => {
    if (!classroom) return;
    try {
      await Share.share({
        message: `Join "${classroom.name}" (Grade ${classroom.grade_level}) on SINAG with invite code: ${classroom.invite_code}`,
      });
    } catch {
      Alert.alert('Invite Code', `Share code "${classroom.invite_code}" with your students.`);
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

  const openCreateModule = (skillId: string) => {
    setEditingModuleId(null);
    setAddModuleSkill(skillId);
    setNewModuleTitle('');
    setPublishImmediately(false);
    setShowAddModule(true);
  };

  const openEditModule = (mod: any) => {
    setEditingModuleId(mod.id);
    setAddModuleSkill(mod.skill);
    setNewModuleTitle(mod.title || '');
    setPublishImmediately(Boolean(mod.is_published));
    setShowAddModule(true);
  };

  const handleSaveModule = async () => {
    if (!classId || !newModuleTitle.trim()) return;
    setCreatingModule(true);
    try {
      if (editingModuleId) {
        await api.patch(`/modules/${editingModuleId}/`, {
          title: newModuleTitle.trim(),
        });
      } else {
        if (!addModuleSkill) return;
        await api.post('/modules/', {
          class_ref: classId,
          skill: addModuleSkill,
          title: newModuleTitle.trim(),
          description: '',
          is_published: publishImmediately,
        });
      }
      setShowAddModule(false);
      setEditingModuleId(null);
      setNewModuleTitle('');
      setPublishImmediately(false);
      await loadWorkspace(true);
    } catch (error: any) {
      Alert.alert('Could not save module', formatTeacherError(error, 'Could not save module.'));
    } finally {
      setCreatingModule(false);
    }
  };

  const confirmDeleteModule = (mod: any) => {
    Alert.alert(
      'Delete module?',
      `Delete "${mod.title}"? Modules with recorded student progress cannot be deleted (unpublish instead).`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`/modules/${mod.id}/`);
              await loadWorkspace(true);
            } catch (error: any) {
              Alert.alert('Cannot delete module', formatTeacherError(error, 'Unpublish this module instead.'));
            }
          },
        },
      ],
    );
  };

  const confirmDeleteItem = (item: any) => {
    Alert.alert(
      'Delete lesson item?',
      `Remove "${item.title}" from this module? Items with recorded student progress cannot be deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`/items/${item.id}/`);
              await loadWorkspace(true);
            } catch (error: any) {
              Alert.alert('Cannot delete item', formatTeacherError(error, 'Unpublish this item instead.'));
            }
          },
        },
      ],
    );
  };

  const toggleModulePublish = async (moduleId: string) => {
    try {
      setClassModules((prev) => prev.map((m) => (m.id === moduleId ? { ...m, is_published: !m.is_published } : m)));
      await api.patch(`/modules/${moduleId}/toggle-publish/`);
    } catch {
      setClassModules((prev) => prev.map((m) => (m.id === moduleId ? { ...m, is_published: !m.is_published } : m)));
      Alert.alert('Error', 'Could not update module visibility.');
    }
  };

  const isBulkSelectableItem = useCallback((item: any) => {
    if (!item || item.type === 'poll' || item.type === 'resource') return false;
    const awaitingAiReview =
      item.status === 'pending_review' ||
      item.status === 'rejected' ||
      (item.type === 'ai_lesson' && item.status === 'draft');
    return !awaitingAiReview;
  }, []);

  const skillMetaById = useMemo(() => {
    const map = new Map<string, any>();
    for (const s of classSkills) map.set(s.id, s);
    return map;
  }, [classSkills]);

  const orderedBulkModules = useMemo(() => {
    return [...classModules]
      .map((mod) => {
        const sk = skillMetaById.get(mod.skill);
        const termNum: number = Number(sk?.term_number ?? mod.skill_term_number ?? 1);
        const visibleItems = (mod.items ?? []).filter(
          (item: any) => item.type !== 'poll' && item.type !== 'resource',
        );
        const selectableItems = visibleItems.filter(isBulkSelectableItem);
        return {
          mod,
          termNum,
          skillLabel: sk?.display_name || sk?.name || mod.skill_name || 'Curriculum Topic',
          weekLabel: sk?.week_label || '',
          visibleItems,
          selectableItems,
        };
      })
      .sort((a, b) => {
        if (a.termNum !== b.termNum) return a.termNum - b.termNum;
        const skA = skillMetaById.get(a.mod.skill);
        const skB = skillMetaById.get(b.mod.skill);
        const idxA = skA ? classSkills.indexOf(skA) : 9999;
        const idxB = skB ? classSkills.indexOf(skB) : 9999;
        if (idxA !== idxB) return idxA - idxB;
        return (a.mod.order ?? 0) - (b.mod.order ?? 0);
      });
  }, [classModules, classSkills, skillMetaById, isBulkSelectableItem]);

  const filteredBulkModules = useMemo(() => {
    if (bulkModalTerm === 'all') return orderedBulkModules;
    return orderedBulkModules.filter((entry) => entry.termNum === bulkModalTerm);
  }, [orderedBulkModules, bulkModalTerm]);

  const showBulkToast = useCallback((text: string, tone: 'success' | 'warning') => {
    if (bulkFeedbackTimerRef.current) clearTimeout(bulkFeedbackTimerRef.current);
    setBulkFeedback({ text, tone });
    bulkFeedbackTimerRef.current = setTimeout(() => {
      setBulkFeedback(null);
    }, 3200);
  }, []);

  const applyBulkVisibilityOptimistic = useCallback(
    (
      modules: any[],
      action: 'publish' | 'draft',
      payload?: { term_number?: number; module_ids?: string[]; item_ids?: string[] },
    ) => {
      const targetPub = action === 'publish';
      const hasModuleIds = payload?.module_ids !== undefined;
      const hasItemIds = payload?.item_ids !== undefined;
      const modIdSet = new Set(payload?.module_ids ?? []);
      const itemIdSet = new Set(payload?.item_ids ?? []);
      const termTarget = payload?.term_number;

      const updateItem = (item: any, inScope: boolean) => {
        if (!inScope) return item;
        if (targetPub) {
          if (item.status === 'draft' && item.type !== 'ai_lesson' && !item.ai_generated) {
            return { ...item, status: 'published' };
          }
          return item;
        }
        if (item.status === 'published') {
          return { ...item, status: 'draft' };
        }
        return item;
      };

      return modules.map((mod) => {
        const sk = skillMetaById.get(mod.skill);
        const modTerm = Number(sk?.term_number ?? mod.skill_term_number ?? 1);
        const origItems = Array.isArray(mod.items) ? mod.items : [];

        if (hasItemIds) {
          let hasPublishableSelectedChild = false;
          const nextItems = origItems.map((it: any) => {
            const selected = itemIdSet.has(it.id);
            if (selected && targetPub && it.type !== 'ai_lesson' && !it.ai_generated) {
              hasPublishableSelectedChild = true;
            }
            return updateItem(it, selected);
          });
          const nextPublished = targetPub
            ? (modIdSet.has(mod.id) || hasPublishableSelectedChild ? true : mod.is_published)
            : (modIdSet.has(mod.id) ? false : mod.is_published);
          return { ...mod, is_published: nextPublished, items: nextItems };
        }

        const modInScope = hasModuleIds
          ? modIdSet.has(mod.id)
          : termTarget !== undefined
            ? modTerm === termTarget
            : true;

        if (!modInScope) return mod;
        return {
          ...mod,
          is_published: targetPub,
          items: origItems.map((it: any) => updateItem(it, true)),
        };
      });
    },
    [skillMetaById],
  );

  const runBulkPublish = async (
    action: 'publish' | 'draft',
    payload?: { term_number?: number; module_ids?: string[]; item_ids?: string[] },
  ) => {
    if (!classId || bulkPublishing) return;
    const prevModules = classModules;
    setBulkPublishing(true);
    setShowBulkPublishModal(false);
    setBulkSelectedModuleIds([]);
    setBulkSelectedItemIds([]);
    setClassModules((prev) => applyBulkVisibilityOptimistic(prev, action, payload));
    try {
      const response = await api.post(`/classes/${classId}/bulk-publish-content/`, {
        action,
        ...(payload ?? {}),
      });
      const updatedMods = Number(response.data?.updated_modules ?? 0);
      const updatedItems = Number(response.data?.updated_items ?? 0);
      const tone = action === 'publish' ? 'success' : 'warning';
      if (updatedMods === 0 && updatedItems === 0) {
        showBulkToast(
          action === 'publish' ? 'All selected content is already LIVE.' : 'All selected content is already DRAFT.',
          tone,
        );
      } else {
        showBulkToast(
          `${action === 'publish' ? 'Set LIVE' : 'Moved to DRAFT'}: ${updatedMods} ${updatedMods === 1 ? 'module' : 'modules'}, ${updatedItems} ${updatedItems === 1 ? 'item' : 'items'}.`,
          tone,
        );
      }
    } catch (error: any) {
      setClassModules(prevModules);
      Alert.alert(
        'Could not update content',
        formatTeacherError(error, 'Please check your connection and try again.'),
      );
    } finally {
      setBulkPublishing(false);
    }
  };

  const confirmQuickBulkPublish = (action: 'publish' | 'draft') => {
    const scopeLabel = termFilter === 'all' ? 'all modules and lessons' : `all Term ${termFilter} modules and lessons`;
    const title = action === 'publish'
      ? (termFilter === 'all' ? 'Set all content to LIVE?' : `Set Term ${termFilter} to LIVE?`)
      : (termFilter === 'all' ? 'Set all content to DRAFT?' : `Set Term ${termFilter} to DRAFT?`);
    const message = action === 'publish'
      ? `Make ${scopeLabel} visible to students? AI drafts awaiting review will stay untouched.`
      : `Hide ${scopeLabel} from students and move them back to DRAFT?`;

    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: action === 'publish' ? 'Set Live' : 'Set Draft',
        style: action === 'draft' ? 'destructive' : 'default',
        onPress: () => {
          void runBulkPublish(
            action,
            termFilter === 'all' ? undefined : { term_number: termFilter },
          );
        },
      },
    ]);
  };

  const openBulkPickerModal = () => {
    setBulkModalTerm(termFilter);
    setBulkSelectedModuleIds([]);
    setBulkSelectedItemIds([]);
    setBulkExpandedModuleIds([]);
    setShowBulkPublishModal(true);
  };

  const toggleBulkModuleSelection = (entry: (typeof orderedBulkModules)[number]) => {
    const modId = entry.mod.id;
    const itemIds = entry.selectableItems.map((i: any) => i.id);
    const modSet = new Set(bulkSelectedModuleIds);
    const itemSet = new Set(bulkSelectedItemIds);
    const allItemsSelected = itemIds.length === 0 || itemIds.every((id: string) => itemSet.has(id));
    const isFullySelected = modSet.has(modId) && allItemsSelected;

    if (isFullySelected) {
      modSet.delete(modId);
      for (const id of itemIds) itemSet.delete(id);
    } else {
      modSet.add(modId);
      for (const id of itemIds) itemSet.add(id);
    }
    setBulkSelectedModuleIds(Array.from(modSet));
    setBulkSelectedItemIds(Array.from(itemSet));
  };

  const toggleBulkItemSelection = (entry: (typeof orderedBulkModules)[number], itemId: string) => {
    const modId = entry.mod.id;
    const itemIds = entry.selectableItems.map((i: any) => i.id);
    const modSet = new Set(bulkSelectedModuleIds);
    const itemSet = new Set(bulkSelectedItemIds);

    if (itemSet.has(itemId)) {
      itemSet.delete(itemId);
      // Unchecking a child item removes whole-module selection so drafting won't hide sibling items unintentionally.
      modSet.delete(modId);
    } else {
      itemSet.add(itemId);
      if (itemIds.length > 0 && itemIds.every((id: string) => itemSet.has(id))) {
        modSet.add(modId);
      }
    }
    setBulkSelectedModuleIds(Array.from(modSet));
    setBulkSelectedItemIds(Array.from(itemSet));
  };

  const applyBulkPreset = (preset: 'all' | 'drafts' | 'live' | 'clear') => {
    if (preset === 'clear') {
      setBulkSelectedModuleIds([]);
      setBulkSelectedItemIds([]);
      return;
    }
    const modSet = new Set<string>();
    const itemSet = new Set<string>();
    for (const entry of filteredBulkModules) {
      if (preset === 'all') {
        modSet.add(entry.mod.id);
        for (const it of entry.selectableItems) itemSet.add(it.id);
      } else if (preset === 'drafts') {
        if (!entry.mod.is_published) modSet.add(entry.mod.id);
        for (const it of entry.selectableItems) {
          if (it.status !== 'published') itemSet.add(it.id);
        }
      } else if (preset === 'live') {
        if (entry.mod.is_published) modSet.add(entry.mod.id);
        for (const it of entry.selectableItems) {
          if (it.status === 'published') itemSet.add(it.id);
        }
      }
    }
    setBulkSelectedModuleIds(Array.from(modSet));
    setBulkSelectedItemIds(Array.from(itemSet));
  };

  const toggleItemPublish = async (moduleId: string, item: any) => {
    const nextStatus = item.status === 'published' ? (item.ai_generated || item.type === 'ai_lesson' ? 'pending_review' : 'draft') : 'published';
    try {
      setClassModules((prev) =>
        prev.map((m) => {
          if (m.id !== moduleId) return m;
          return { ...m, items: m.items.map((i: any) => (i.id === item.id ? { ...i, status: nextStatus } : i)) };
        }),
      );
      await api.patch(`/items/${item.id}/toggle-publish/`);
      refreshReviewSummary();
    } catch (error: any) {
      await loadWorkspace(true);
      Alert.alert('Could not update status', formatTeacherError(error, 'Approve AI content through its review studio.'));
    }
  };

  // ===== Note Viewer / Editor + Non-Disruptive AI Draft Clone =====
  const openNewNoteModal = () => {
    setEditingNoteItem(null);
    setNoteTitle('');
    setNoteContent('');
    setNoteAiPrompt('');
    setNoteViewMode('edit');
    setShowNoteEditor(true);
  };

  const openQuestPreview = useCallback((questId: string, title?: string) => {
    if (!questId) return;
    setPreviewingActivityItem({ title: title || 'Quiz Preview', quest_id: questId });
    setPreviewingQuest(null);
    setLoadingActivityPreview(true);
    api
      .get(`/quests/${questId}/`)
      .then((res) => setPreviewingQuest(res.data))
      .catch((err) => {
        Alert.alert('Could not load quiz preview', formatTeacherError(err, 'Unable to load quiz questions.'));
        setPreviewingActivityItem(null);
      })
      .finally(() => setLoadingActivityPreview(false));
  }, [api]);

  const openExistingItem = (item: any) => {
    if (item.type === 'ai_lesson' && item.status !== 'published') {
      void reopenAndOpenReviewStudio(item);
      return;
    }
    if (item.type === 'note' || (item.type === 'ai_lesson' && item.status === 'published')) {
      setEditingNoteItem(item);
      setNoteTitle(item.title || '');
      setNoteContent(item.content?.text || '');
      setNoteAiPrompt('');
      setNoteViewMode('preview');
      setShowNoteEditor(true);
      return;
    }
    if (item.type === 'resource') {
      setEditingResourceId(item.id);
      setResourceTitle(item.title || '');
      setResourceUrl(item.resource_url || '');
      setShowResourceEditor(true);
      return;
    }
    if (item.type === 'poll') {
      setEditingPollId(item.id);
      setPollTitle(item.title || '');
      setPollQuestion(item.content?.question || '');
      const rawOpts = Array.isArray(item.content?.options)
        ? item.content.options.map((o: any) => (typeof o === 'string' ? o : o?.text || o?.label || ''))
        : ['', ''];
      setPollOptions(rawOpts.length >= 2 ? rawOpts : ['', '']);
      setPollError('');
      setShowPollCreator(true);
      return;
    }
    const linkedQuestId = item.quest_id || item.quest;
    if (item.type === 'activity' && linkedQuestId) {
      openQuestPreview(String(linkedQuestId), item.title);
    }
  };

  const handleSaveNote = async () => {
    if (!noteTitle.trim()) return;
    setSavingNote(true);
    try {
      if (editingNoteItem) {
        await api.patch(`/items/${editingNoteItem.id}/`, {
          title: noteTitle.trim(),
          content: { text: noteContent },
        });
      } else {
        if (!addItemModuleId) return;
        await api.post('/items/', {
          module: addItemModuleId,
          type: 'note',
          title: noteTitle.trim(),
          content: { text: noteContent },
          status: 'published',
        });
      }
      setShowNoteEditor(false);
      setEditingNoteItem(null);
      setNoteTitle('');
      setNoteContent('');
      await loadWorkspace(true);
    } catch (error: any) {
      Alert.alert('Could not save note', formatTeacherError(error, 'Could not save note.'));
    } finally {
      setSavingNote(false);
    }
  };

  const handleRefinePublishedLessonAsDraftClone = async (customInstruction?: string) => {
    if (!editingNoteItem) return;
    const instruction = (customInstruction ?? noteAiPrompt).trim();
    if (!instruction) return;
    setCloningWithAI(true);
    try {
      const { data } = await api.post('/rag/refine-module-lesson/', {
        item_id: editingNoteItem.id,
        instruction,
        clone_as_draft: true,
      }, { timeout: AI_REQUEST_TIMEOUT_MS });
      setShowNoteEditor(false);
      setEditingNoteItem(null);
      setNoteAiPrompt('');
      await loadWorkspace(true);
      openReviewAILesson(
        data.item,
        `Created a pending AI draft copy so live students keep reading the current version uninterrupted. ${data.change_summary || ''}`,
      );
    } catch (error: any) {
      Alert.alert('AI refinement failed', formatTeacherError(error, 'Live lesson was not changed.'));
    } finally {
      setCloningWithAI(false);
    }
  };

  // ===== AI Lesson Generation & Co-Pilot Studio =====
  const handleGenerateAILesson = async () => {
    if (!addItemModuleId) return;
    setGeneratingAILesson(true);
    setAILessonError('');
    try {
      const { data } = await api.post('/rag/generate-module-lesson/', {
        module_id: addItemModuleId,
        focus_context: aiLessonFocus,
      }, { timeout: AI_REQUEST_TIMEOUT_MS });
      setShowAILessonModal(false);
      setAiLessonFocus('');
      await loadWorkspace(true);
      openReviewAILesson(data, 'Draft generated! Preview below, talk to SINAG AI to adjust anything, or approve to publish.');
    } catch (e: any) {
      setAILessonError(formatTeacherError(e, 'AI lesson drafting failed. No lesson was published.'));
    } finally {
      setGeneratingAILesson(false);
    }
  };

  const reopenAndOpenReviewStudio = async (item: any) => {
    if (item.status !== 'pending_review') {
      try {
        await api.patch(`/items/${item.id}/reopen-review/`);
        await loadWorkspace(true);
      } catch (error: any) {
        Alert.alert('Could not reopen review', formatTeacherError(error, 'Could not reopen this lesson for review.'));
        return;
      }
    }
    openReviewAILesson({ ...item, status: 'pending_review' });
  };

  const openReviewAILesson = (item: any, initialNotice = '') => {
    setAILessonError('');
    setAILessonNotice(initialNotice);
    setCopilotPrompt('');
    setReviewViewMode('preview');
    setReviewItem(item);
    setReviewTitle(item.title || '');
    setReviewContent(item.content?.text || '');
    setShowReviewAILesson(true);
  };

  const handleRefineAILessonInStudio = async (customInstruction?: string) => {
    if (!reviewItem) return;
    const instruction = (customInstruction ?? copilotPrompt).trim();
    if (!instruction) return;
    setRefiningAILesson(true);
    setAILessonError('');
    setAILessonNotice('');
    try {
      const { data } = await api.post('/rag/refine-module-lesson/', {
        item_id: reviewItem.id,
        instruction,
      }, { timeout: AI_REQUEST_TIMEOUT_MS });
      const updated = data.item;
      setReviewItem(updated);
      setReviewTitle(updated.title || '');
      setReviewContent(updated.content?.text || '');
      setCopilotPrompt('');
      setAILessonNotice(data.change_summary || 'AI updated the draft. Review below before approving.');
      await loadWorkspace(true);
    } catch (e: any) {
      setAILessonError(formatTeacherError(e, 'AI refinement failed. Your draft was not modified.'));
    } finally {
      setRefiningAILesson(false);
    }
  };

  const handleUndoAILessonInStudio = async () => {
    if (!reviewItem) return;
    setRefiningAILesson(true);
    setAILessonError('');
    setAILessonNotice('');
    try {
      const { data } = await api.post('/rag/undo-module-lesson/', {
        item_id: reviewItem.id,
      });
      const updated = data.item;
      setReviewItem(updated);
      setReviewTitle(updated.title || '');
      setReviewContent(updated.content?.text || '');
      setAILessonNotice('Reverted to the previous draft snapshot. Still pending teacher approval.');
      await loadWorkspace(true);
    } catch (e: any) {
      setAILessonError(formatTeacherError(e, 'Could not undo revision.'));
    } finally {
      setRefiningAILesson(false);
    }
  };

  const handleSaveAILessonDraft = async () => {
    if (!reviewItem) return;
    setApprovingAILesson(true);
    setAILessonError('');
    try {
      await api.patch(`/items/${reviewItem.id}/`, {
        title: reviewTitle.trim(),
        content: { text: reviewContent },
      });
      setShowReviewAILesson(false);
      setReviewItem(null);
      await loadWorkspace(true);
    } catch (e: any) {
      setAILessonError(formatTeacherError(e, 'Failed to save draft changes.'));
    } finally {
      setApprovingAILesson(false);
    }
  };

  const handleApproveAILesson = async () => {
    if (!reviewItem) return;
    setApprovingAILesson(true);
    setAILessonError('');
    try {
      await api.patch(`/items/${reviewItem.id}/approve/`, {
        title: reviewTitle.trim(),
        content: { text: reviewContent },
      });
      setShowReviewAILesson(false);
      setReviewItem(null);
      await loadWorkspace(true);
    } catch (e: any) {
      setAILessonError(formatTeacherError(e, 'Failed to approve. The draft remains available.'));
    } finally {
      setApprovingAILesson(false);
    }
  };

  const handleRejectAILesson = async () => {
    if (!reviewItem) return;
    setApprovingAILesson(true);
    setAILessonError('');
    try {
      await api.delete(`/items/${reviewItem.id}/reject/`);
      setShowReviewAILesson(false);
      setReviewItem(null);
      await loadWorkspace(true);
    } catch (e: any) {
      setAILessonError(formatTeacherError(e, 'Failed to reject. The draft remains available.'));
    } finally {
      setApprovingAILesson(false);
    }
  };

  const handleSaveResource = async () => {
    if (!resourceTitle.trim() || (!resourceUrl.trim() && !resourceFile)) return;
    setSavingResource(true);
    try {
      let savedResourceId = editingResourceId;
      if (editingResourceId) {
        await api.patch(`/items/${editingResourceId}/`, {
          title: resourceTitle.trim(),
          resource_url: resourceUrl.trim(),
        });
      } else {
        if (!addItemModuleId) return;
        const created = await api.post('/items/', {
          module: addItemModuleId,
          type: 'resource',
          title: resourceTitle.trim(),
          resource_url: resourceUrl.trim(),
          status: 'published',
        });
        savedResourceId = created.data.id;
        setEditingResourceId(savedResourceId);
      }
      if (resourceFile && savedResourceId) {
        const form = new FormData(); form.append('file', resourceFile);
        await api.post(`/items/${savedResourceId}/document/`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      }
      setResourceFile(null);
      setShowResourceEditor(false);
      setEditingResourceId(null);
      setResourceTitle('');
      setResourceUrl('');
      await loadWorkspace(true);
    } catch (e: any) {
      Alert.alert('Error', formatTeacherError(e, 'Could not save resource.'));
    } finally {
      setSavingResource(false);
    }
  };

  const handleCreateActivity = async () => {
    if (!addItemModuleId || !activityQuestId) return;
    setSavingActivity(true);
    try {
      await api.post(`/modules/${addItemModuleId}/link-activity/`, {
        quest_id: activityQuestId,
        title: activityTitle.trim() || undefined,
      });
      setShowActivityLinker(false);
      setActivityTitle('');
      setActivityQuestId('');
      await loadWorkspace(true);
    } catch (e: any) {
      Alert.alert('Could not link activity', formatTeacherError(e, 'Could not link activity to this module.'));
    } finally {
      setSavingActivity(false);
    }
  };

  const handleReorderItem = async (itemId: string, direction: 'up' | 'down') => {
    try {
      await api.patch(`/items/${itemId}/reorder/`, { direction });
      await loadWorkspace(true);
    } catch {
      Alert.alert('Error', 'Could not reorder item.');
    }
  };

  const handleSavePoll = async () => {
    setPollError('');
    const validOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!pollTitle.trim()) {
      setPollError('Enter a poll title first.');
      return;
    }
    if (!pollQuestion.trim()) {
      setPollError('Enter your poll question first.');
      return;
    }
    if (validOptions.length < 2) {
      setPollError('Enter at least 2 poll options.');
      return;
    }
    if (!editingPollId && !addItemModuleId) {
      setPollError('No target module selected. Close and tap "Add lesson, poll, quiz, or resource" again.');
      return;
    }
    setSavingPoll(true);
    try {
      if (editingPollId) {
        await api.patch(`/items/${editingPollId}/`, {
          title: pollTitle.trim(),
          content: { question: pollQuestion.trim(), options: validOptions },
        });
      } else {
        await api.post('/items/', {
          module: addItemModuleId,
          type: 'poll',
          title: pollTitle.trim(),
          content: { question: pollQuestion.trim(), options: validOptions },
          status: 'published',
        });
      }
      setShowPollCreator(false);
      setEditingPollId(null);
      setPollTitle('');
      setPollQuestion('');
      setPollOptions(['', '']);
      setPollError('');
      await loadWorkspace(true);
    } catch (e: any) {
      setPollError(formatTeacherError(e, 'Could not save poll.'));
    } finally {
      setSavingPoll(false);
    }
  };

  const ensureSkillsLoaded = async () => {
    if (classSkills.length > 0) {
      setSkills(classSkills);
      return;
    }
    if (!classId) return;
    try {
      const { data } = await api.get(`/classes/${classId}/skills/`);
      setClassSkills(data);
      setSkills(data);
    } catch {}
  };

  const openGenerateQuizForModule = (moduleId: string | null) => {
    if (!classId) return;
    const mod = classModules.find((m) => m.id === moduleId);
    // Teacher-generated AI quizzes belong to Homework / Quest Library (never the BKT Skill Tree).
    setQuizTargetModule(null);
    setSelectedSkill(mod ? mod.skill : null);
    setTopicChangeNotice('');
    setQuizGenError('');
    setQuizGenSuccess(null);
    setTieredDraft(false);
    setQuizQuestionCountInput('5');
    setQuizFormat('mixed');
    setQuizDifficulty('average');
    setQuizFocus('');
    setGenerating(false);
    setShowGenerateModal(true);
    void ensureSkillsLoaded();
  };

  const openGenerateModal = () => {
    if (!classId) return;
    if (quizTargetModule) {
      setQuizTargetModule(null);
      setSelectedSkill(null);
      setTieredDraft(false);
      setQuizQuestionCountInput('5');
      setQuizFormat('mixed');
      setQuizDifficulty('average');
      setQuizFocus('');
      setTopicChangeNotice('');
    }
    setQuizGenError('');
    setQuizGenSuccess(null);
    setGenerating(false);
    setShowGenerateModal(true);
    void ensureSkillsLoaded();
  };

  useEffect(() => {
    const tab = workspaceTab(initialTab ?? defaultTab);
    setActiveTab(tab);
    if (tab === 'quests' || tab === 'quizzes') void loadQuests();
  }, [classId, initialTab, defaultTab, loadQuests]);

  const generateQuiz = async () => {
    if ((!selectedSkill && !quizTargetModule) || generating) return;
    if (quizQuestionCount === null) {
      setQuizGenError(quizCountState.error || `Enter a whole number of questions between ${MIN_QUIZ_QUESTIONS} and ${MAX_QUIZ_QUESTIONS}.`);
      return;
    }
    setGenerating(true);
    setQuizGenError('');
    setQuizGenSuccess(null);
    try {
      await api.post('/rag/generate-quiz/', {
        skill_id: selectedSkill || undefined,
        class_id: classId,
        module_id: quizTargetModule?.id || undefined,
        question_count: quizQuestionCount,
        question_format: quizFormat,
        difficulty: quizDifficulty,
        focus_context: quizFocus.trim() || undefined,
      }, { timeout: AI_REQUEST_TIMEOUT_MS });
      setTopicChangeNotice('');
      if (!quizTargetModule) {
        setQuizFocus('');
      }
      refreshReviewSummary();
      const destinationNote = quizTargetModule
        ? `Once you approve it in the AI Review Queue, it will publish directly inside "${quizTargetModule.title}".`
        : 'Review, adjust with AI Co-Pilot, and approve it in your AI Review Queue. Once approved, it appears in your Quizzes tab ready to assign to your class (separate from Skill Tree & BKT mastery).';
      setQuizGenSuccess({
        title: 'Quiz Draft Sent for Teacher Approval',
        note: destinationNote,
      });
    } catch (error: any) {
      setQuizGenError(
        formatTeacherError(
          error,
          'AI quiz drafting failed or timed out. Please try again (or try 3 questions).',
        ),
      );
    } finally {
      setGenerating(false);
    }
  };

  const selectTab = (tab: WorkspaceTab) => {
    if (tab === 'roster' || tab === 'curriculum' || tab === 'analytics') beginJourney(`teacher.${tab}`);
    setActiveTab(tab);
    if (tab === 'quests' || tab === 'quizzes') void loadQuests();
  };

  const [loadingFiveModuleExpansion, setLoadingFiveModuleExpansion] = useState(false);
  const handleProvisionFiveModuleExpansion = async () => {
    if (!classroom || loadingFiveModuleExpansion) return;
    setLoadingFiveModuleExpansion(true);
    try {
      const res = await api.post(`/classes/${classId}/starter-packages/`, {
        apply: true,
        include_measurement_pilot: true,
        include_five_module_expansion: true,
      });
      await loadWorkspace(true);
      const createdCount = res.data?.class_upgrade?.modules_created?.length ?? 0;
      Alert.alert(
        '5/5 DepEd Curriculum Ready',
        createdCount > 0
          ? `Added ${createdCount} DepEd expansion module(s). All topics in this grade now have 5/5 modules.`
          : 'All 5/5 DepEd modules for this grade are already loaded in this class.'
      );
    } catch (error: any) {
      Alert.alert('Could not load 5/5 modules', formatTeacherError(error, 'Please try again.'));
    } finally {
      setLoadingFiveModuleExpansion(false);
    }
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
        due_date: dueDate.toISOString(),
        mode: assignmentMode,
        time_limit_seconds: 900,
      });
      setQuestToAssign(null);
      await loadQuests();
    } catch (error: any) {
      Alert.alert('Could not assign quest', formatTeacherError(error, 'Please try again.'));
    }
  };

  const unassignQuest = (quest: EducationalQuest) => Alert.alert('Remove homework?', `${quest.name} will return to the available quest library.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: async () => {
      try { await api.post(`/classes/${classId}/unassign-quest/${quest.id}/`); await loadQuests(); }
      catch (e: any) { Alert.alert('Could not remove quest', formatTeacherError(e, 'Students may already have recorded attempts.')); }
    } },
  ]);

  useJourneyReady('teacher.roster', activeTab === 'roster' && !loading && !!classroom && !sectionPending && !sectionError);
  useJourneyReady('teacher.curriculum', activeTab === 'curriculum' && !loading && !!classroom && !sectionPending && !sectionError);
  if (loading || !classroom) return <View style={styles.loading}><ActivityIndicator size="large" color={teacherColors.primary} /></View>;

  const reviewHistory = reviewItem?.generation_metadata?.revision_history || [];
  const gradeTone = gradePalette(classroom.grade_level);
  const learnerCount = roster.length || classroom.student_count || 0;
  const learnerCountLabel = `${learnerCount} ${learnerCount === 1 ? 'learner' : 'learners'}`;

  return (
    <SafeAreaView style={styles.screen}>
      {/* Clean Studio Class Header */}
      <View style={styles.topbar}>
        <Pressable onPress={() => router.back()} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="Back to classes">
          <MaterialIcons name="arrow-back" size={21} color={teacherColors.ink} />
        </Pressable>
        <View style={styles.topbarCopy}>
          <Text numberOfLines={1} style={styles.className}>{classroom.name}</Text>
          <View style={styles.topbarMetaRow}>
            <View style={[styles.gradePill, { backgroundColor: gradeTone.bg, borderColor: gradeTone.border }]}>
              <Text style={[styles.gradePillText, { color: gradeTone.text }]}>GRADE {classroom.grade_level}</Text>
            </View>
            <Text style={styles.grade}>{learnerCountLabel}</Text>
          </View>
        </View>
        <Pressable onPress={openAddStudents} style={({ pressed }) => [styles.addButton, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="Add students">
          <MaterialIcons name="person-add" size={17} color="#FFFFFF" />
          <Text style={styles.addText}>Add</Text>
        </Pressable>
      </View>

      {/* Compact Single-Row Utility Strip: Invite Code + AI Queue */}
      <View style={styles.headerStripRow}>
        <View style={styles.inviteBar}>
          <Pressable
            onPress={shareInviteCode}
            accessibilityRole="button"
            accessibilityLabel={`Share invite code ${classroom.invite_code}`}
            style={styles.inviteBarMain}
          >
            <View style={styles.inviteKeyBadge}>
              <MaterialIcons name="vpn-key" size={14} color={teacherColors.primary} />
            </View>
            <View style={{ minWidth: 0, flexShrink: 1 }}>
              <Text style={styles.inviteLabel}>INVITE CODE</Text>
              <Text selectable numberOfLines={1} style={styles.inviteCode}>{classroom.invite_code}</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={regenerateCode}
            style={styles.regenerateBtn}
            accessibilityRole="button"
            accessibilityLabel="Generate new invite code"
          >
            <MaterialIcons name="refresh" size={15} color={teacherColors.primary} />
          </Pressable>
        </View>

        {reviewQueueRoute && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open AI Review Queue"
            onPress={() => router.push(reviewQueueRoute as any)}
            style={({ pressed }) => [
              styles.aiBannerBtn,
              pendingReviewCount > 0 && styles.aiBannerBtnActive,
              pressed && styles.pressed,
            ]}
          >
            <MaterialIcons name="auto-awesome" size={16} color={teacherColors.aiViolet} />
            <Text style={styles.aiBannerText} numberOfLines={1}>
              Review
            </Text>
            {pendingReviewCount > 0 && (
              <View style={styles.aiCountBadge}>
                <Text style={styles.aiCountBadgeText}>
                  {pendingReviewCount > 99 ? '99+' : pendingReviewCount}
                </Text>
              </View>
            )}
          </Pressable>
        )}
      </View>

      {/* 5-Tab Segmented Workspace Navigation */}
      <View style={styles.tabs}>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: activeTab === 'roster' }} onPress={() => selectTab('roster')} style={[styles.tab, activeTab === 'roster' && styles.activeTab]}>
          <MaterialIcons name="groups" size={14} color={activeTab === 'roster' ? teacherColors.primary : teacherColors.inkMuted} />
          <Text numberOfLines={1} style={activeTab === 'roster' ? styles.activeTabText : styles.tabText}>Students</Text>
        </Pressable>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: activeTab === 'curriculum' }} onPress={() => selectTab('curriculum')} style={[styles.tab, activeTab === 'curriculum' && styles.activeTab]}>
          <MaterialIcons name="menu-book" size={14} color={activeTab === 'curriculum' ? teacherColors.primary : teacherColors.inkMuted} />
          <Text numberOfLines={1} style={activeTab === 'curriculum' ? styles.activeTabText : styles.tabText}>Content</Text>
        </Pressable>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: activeTab === 'quests' }} onPress={() => selectTab('quests')} style={[styles.tab, activeTab === 'quests' && styles.activeTab]}>
          <MaterialIcons name="assignment" size={14} color={activeTab === 'quests' ? teacherColors.primary : teacherColors.inkMuted} />
          <Text numberOfLines={1} style={activeTab === 'quests' ? styles.activeTabText : styles.tabText}>Homework</Text>
        </Pressable>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: activeTab === 'quizzes' }} onPress={() => selectTab('quizzes')} style={[styles.tab, activeTab === 'quizzes' && styles.activeTab]}>
          <MaterialIcons name="quiz" size={14} color={activeTab === 'quizzes' ? teacherColors.primary : teacherColors.inkMuted} />
          <Text numberOfLines={1} style={activeTab === 'quizzes' ? styles.activeTabText : styles.tabText}>Quizzes</Text>
        </Pressable>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: activeTab === 'analytics' }} onPress={() => selectTab('analytics')} style={[styles.tab, activeTab === 'analytics' && styles.activeTab]}>
          <MaterialIcons name="insights" size={14} color={activeTab === 'analytics' ? teacherColors.primary : teacherColors.inkMuted} />
          <Text numberOfLines={1} style={activeTab === 'analytics' ? styles.activeTabText : styles.tabText}>Insights</Text>
        </Pressable>
      </View>

      {!!sectionError && (
        <Pressable accessibilityRole="button" onPress={() => loadWorkspace(true)} style={styles.errorBanner}>
          <Text accessibilityRole="alert" style={styles.emptyText}>{sectionError}</Text>
          <Text style={styles.retryLink}>Retry section</Text>
        </Pressable>
      )}
      {sectionPending && (activeTab !== 'roster' || roster.length === 0) && (
        <ActivityIndicator accessibilityLabel="Refreshing class section" color={teacherColors.primary} style={{ marginVertical: 8 }} />
      )}

      {/* ================= TAB 1: STUDENTS (ROSTER) ================= */}
      {activeTab === 'roster' && (!sectionPending || roster.length > 0) && !sectionError && (
        <>
          <View style={styles.rosterHeaderBlock}>
            <View style={styles.rosterHeading}>
              <Text style={styles.rosterTitle}>Students</Text>
              <Text style={styles.rosterCount}>{learnerCount}</Text>
            </View>
            {roster.length > 0 && (
              <>
                <View style={styles.rosterFilterRow}>
                  {([
                    { id: 'all', label: 'All' },
                    { id: 'active', label: 'Active' },
                    { id: 'checkin', label: 'Needs Check-in' },
                  ] as const).map((chip) => {
                    const active = rosterFilter === chip.id;
                    return (
                      <Pressable
                        key={chip.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => setRosterFilter(chip.id)}
                        style={[styles.rosterFilterPill, active && styles.rosterFilterPillActive]}
                      >
                        <Text style={[styles.rosterFilterText, active && styles.rosterFilterTextActive]}>
                          {chip.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.rosterSearchRow}>
                  <MaterialIcons name="search" size={18} color={teacherColors.inkMuted} />
                  <TextInput
                    value={rosterSearch}
                    onChangeText={setRosterSearch}
                    placeholder="Search students"
                    placeholderTextColor={teacherColors.inkMuted}
                    style={styles.rosterSearchInput}
                  />
                  {rosterSearch.length > 0 && (
                    <Pressable onPress={() => setRosterSearch('')} hitSlop={8}>
                      <MaterialIcons name="close" size={17} color={teacherColors.inkMuted} />
                    </Pressable>
                  )}
                </View>
              </>
            )}
          </View>
          <FlatList
            contentContainerStyle={filteredRoster.length ? styles.rosterList : styles.emptyList}
            data={filteredRoster}
            keyExtractor={(item) => item.id}
            refreshControl={<RefreshControl refreshing={refreshing} tintColor={teacherColors.primary} onRefresh={() => { setRefreshing(true); loadWorkspace(true); }} />}
            renderItem={({ item }) => {
              const fullName = `${item.student.first_name} ${item.student.last_name}`.trim() || item.student.username;
              const initials = `${item.student.first_name?.[0] ?? ''}${item.student.last_name?.[0] ?? ''}` || item.student.username.slice(0, 2);
              const lrn = item.student.student_id_number?.trim();
              const username = item.student.username?.trim();
              const usernameIsGeneratedLrn = Boolean(lrn && username && (
                username.toLowerCase() === lrn.toLowerCase()
                || username.toLowerCase() === `lrn-${lrn}`.toLowerCase()
              ));
              const identityParts = [
                lrn ? `LRN ${lrn}` : (username ? `@${username}` : ''),

              ];
              if (lrn && username && !usernameIsGeneratedLrn) identityParts.unshift(`@${username}`);

              let statusTone: 'success' | 'warning' | 'neutral' = 'neutral';
              let statusText = 'No login yet';
              let daysSince = 999;
              if (item.student.last_login_date) {
                const lastLogin = new Date(item.student.last_login_date);
                daysSince = Math.floor((Date.now() - lastLogin.getTime()) / (1000 * 3600 * 24));
                if (daysSince <= 2) {
                  statusTone = 'success';
                  statusText = 'Active';
                } else if (daysSince <= 7) {
                  statusTone = 'warning';
                  statusText = `${daysSince}d ago`;
                } else {
                  statusTone = 'warning';
                  statusText = 'Check-in';
                }
              }

              return (
                <View style={styles.studentRow}>
                  <Pressable
                    style={({ pressed }) => [styles.studentProfileLink, pressed && styles.pressed]}
                    onPress={() => openStudentProfile(item.student.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${fullName}'s profile`}
                  >
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{initials.toUpperCase()}</Text>
                    </View>
                    <View style={styles.studentCopy}>
                      <View style={styles.studentNameRow}>
                        <Text style={styles.studentName} numberOfLines={1}>{fullName}</Text>
                        
                      </View>
                      <Text style={[styles.studentActivity, { color: statusTone === 'success' ? teacherColors.success : teacherColors.inkMuted }]}>{statusText}</Text>
                      <Text style={styles.studentMeta} numberOfLines={1}>{identityParts.filter(Boolean).join(' · ')}</Text>
                    </View>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Actions for ${fullName}`}
                    onPress={() => Alert.alert(fullName, undefined, [
                      { text: 'View profile', onPress: () => openStudentProfile(item.student.id) },
                      { text: 'Assign support', onPress: () => router.push({ pathname: remediationRoute, params: { classId, studentId: item.student.id } } as any) },
                      { text: 'Remove from class', style: 'destructive', onPress: () => confirmRemove(item) },
                      { text: 'Cancel', style: 'cancel' },
                    ])} style={styles.studentMenuButton}>
                    <MaterialIcons name="more-horiz" size={23} color={teacherColors.primary} />
                  </Pressable>
                </View>
              );
            }}
            ListEmptyComponent={
              <View style={styles.empty}>
                <View style={styles.emptyIcon}>
                  <MaterialIcons name="group-add" size={40} color={teacherColors.primary} />
                </View>
                <Text style={styles.emptyTitle}>{roster.length ? 'No matching learners' : 'Build your class roster'}</Text>
                <Text style={styles.emptyText}>
                  {roster.length
                    ? 'Try clearing your filter or search query.'
                    : 'Add students from your school, or share the invite code above so they can join.'}
                </Text>
                {!roster.length && (
                  <Pressable onPress={openAddStudents} style={styles.emptyButton}>
                    <MaterialIcons name="person-add" size={18} color="#FFFFFF" />
                    <Text style={styles.addText}>Add students</Text>
                  </Pressable>
                )}
              </View>
            }
          />
        </>
      )}

      {/* ================= TAB 2: CONTENT (CURRICULUM & AI CO-PILOT) ================= */}
      {activeTab === 'curriculum' && (!sectionPending || classSkills.length > 0) && !sectionError && (
        <SectionList
          extraData={`${Array.from(expandedTopics).join(',')}:${expandedModuleId ?? ''}`}
          sections={curriculumSections}
          keyExtractor={(skill) => skill.id}
          contentContainerStyle={styles.workspaceContent}
          stickySectionHeadersEnabled={false}
          initialNumToRender={3}
          maxToRenderPerBatch={3}
          windowSize={5}
          updateCellsBatchingPeriod={32}
          ListHeaderComponent={
            <View style={{ marginBottom: 8 }}>
              <View style={styles.contentHeaderRow}>
                <Text style={[styles.workspaceTitle, { marginBottom: 0 }]}>Content</Text>
                {classModules.length > 0 && (
                  <View style={styles.contentSummaryBadge}>
                    <Text style={styles.contentSummaryBadgeText}>
                      {classModules.filter((m) => m.is_published).length}/{classModules.length} live
                    </Text>
                  </View>
                )}
              </View>

              {/* Bulk Live / Draft Controls */}
              {classModules.length > 0 && (
                <View style={styles.bulkBar}>
                  <Pressable
                    disabled={bulkPublishing}
                    accessibilityRole="button"
                    accessibilityLabel={termFilter === 'all' ? 'Set all content live' : `Set Term ${termFilter} content live`}
                    onPress={() => confirmQuickBulkPublish('publish')}
                    style={({ pressed }) => [
                      styles.bulkBtn,
                      styles.bulkBtnLive,
                      (pressed || bulkPublishing) && { opacity: 0.65 },
                    ]}
                  >
                    <MaterialIcons name="visibility" size={14} color={teacherColors.success} />
                    <Text style={[styles.bulkBtnText, { color: teacherColors.success }]} numberOfLines={1}>
                      {termFilter === 'all' ? 'Live All' : `Live Term ${termFilter}`}
                    </Text>
                  </Pressable>

                  <Pressable
                    disabled={bulkPublishing}
                    accessibilityRole="button"
                    accessibilityLabel={termFilter === 'all' ? 'Set all content to draft' : `Set Term ${termFilter} content to draft`}
                    onPress={() => confirmQuickBulkPublish('draft')}
                    style={({ pressed }) => [
                      styles.bulkBtn,
                      styles.bulkBtnDraft,
                      (pressed || bulkPublishing) && { opacity: 0.65 },
                    ]}
                  >
                    <MaterialIcons name="visibility-off" size={14} color={teacherColors.warning} />
                    <Text style={[styles.bulkBtnText, { color: teacherColors.warning }]} numberOfLines={1}>
                      {termFilter === 'all' ? 'Draft All' : `Draft Term ${termFilter}`}
                    </Text>
                  </Pressable>

                  <Pressable
                    disabled={bulkPublishing}
                    accessibilityRole="button"
                    accessibilityLabel="Select specific modules or items to publish or draft"
                    onPress={openBulkPickerModal}
                    style={({ pressed }) => [
                      styles.bulkBtn,
                      styles.bulkBtnSelect,
                      (pressed || bulkPublishing) && { opacity: 0.65 },
                    ]}
                  >
                    <MaterialIcons name="checklist" size={15} color={teacherColors.primary} />
                    <Text style={[styles.bulkBtnText, { color: teacherColors.primary }]} numberOfLines={1}>
                      Select
                    </Text>
                  </Pressable>
                </View>
              )}

              {(bulkPublishing || bulkFeedback) && (
                <View
                  style={[
                    styles.bulkStatusPill,
                    bulkPublishing
                      ? styles.bulkStatusPillSync
                      : bulkFeedback?.tone === 'success'
                        ? styles.bulkStatusPillSuccess
                        : styles.bulkStatusPillWarning,
                  ]}
                >
                  {bulkPublishing ? (
                    <ActivityIndicator size="small" color={teacherColors.primary} />
                  ) : (
                    <MaterialIcons
                      name={bulkFeedback?.tone === 'success' ? 'check-circle' : 'visibility-off'}
                      size={15}
                      color={bulkFeedback?.tone === 'success' ? teacherColors.success : teacherColors.warning}
                    />
                  )}
                  <Text
                    style={[
                      styles.bulkStatusPillText,
                      bulkPublishing
                        ? { color: teacherColors.primary }
                        : bulkFeedback?.tone === 'success'
                          ? { color: teacherColors.success }
                          : { color: teacherColors.warning },
                    ]}
                  >
                    {bulkPublishing ? 'Saving visibility changes…' : bulkFeedback?.text}
                  </Text>
                </View>
              )}

              {/* Term Filter Pills */}
              <View style={styles.termFilterRow}>
                {([
                  { id: 'all', label: 'All Terms' },
                  { id: 1, label: 'Term 1' },
                  { id: 2, label: 'Term 2' },
                  { id: 3, label: 'Term 3' },
                ] as const).map((t) => {
                  const active = termFilter === t.id;
                  return (
                    <Pressable
                      key={String(t.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => setTermFilter(t.id)}
                      style={[styles.termFilterPill, active && styles.termFilterPillActive]}
                    >
                      <Text style={[styles.termFilterPillText, active && styles.termFilterPillTextActive]}>{t.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          }
          renderSectionHeader={({ section }) => {
            const { term, locked } = section;
            return (
              <View style={{ marginTop: 12 }}>
                <View style={styles.termCard}>
                  <View style={[styles.termIcon, !locked && styles.termIconOpen]}>
                    <MaterialIcons
                      name={locked ? 'lock' : 'lock-open'}
                      size={20}
                      color={locked ? teacherColors.warning : teacherColors.success}
                    />
                  </View>
                  <View style={styles.termCopy}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={styles.termTitle}>Term {term}</Text>
                      <StudioBadge
                        label={locked ? 'LOCKED' : 'OPEN'}
                        tone={locked ? 'warning' : 'success'}
                      />
                    </View>
                    <Text style={styles.termStatus}>
                      {locked ? 'Locked for students' : `${section.data.length} DepEd competencies`}
                    </Text>
                  </View>
                  <Pressable onPress={() => toggleTerm(term)} style={[styles.termButton, !locked && styles.termButtonLock]}>
                    <Text style={[styles.termButtonText, !locked && styles.termButtonTextLock]}>
                      {locked ? 'UNLOCK' : 'LOCK'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          }}
          renderItem={({ item: skill }) => {
            const modules = modulesBySkill.get(skill.id) ?? [];
            const liveCount = modules.filter((m) => m.is_published).length;
            const expanded = expandedTopics.has(skill.id);
            return (
              <View style={styles.skillCard}>
                {/* Skill Header */}
                <View style={styles.skillHeaderRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={skill.name}
                    accessibilityState={{ expanded }}
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 10 }}
                    onPress={() => {
                      setExpandedModuleId(null);
                      setExpandedTopics(current =>
                        current.has(skill.id) ? new Set() : new Set([skill.id]),
                      );
                    }}
                  >
                    <View style={styles.skillPinWrap}>
                      <MaterialIcons name="school" size={16} color={teacherColors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.skillCardTitle}>{skill.display_name || skill.name}</Text>
                      <Text style={styles.skillCardMeta}>
                        {skill.week_label ? `${skill.week_label} · ` : ''}
                        {modules.length} {modules.length === 1 ? 'module' : 'modules'}
                        {modules.length > 0 ? ` · ${liveCount} live` : ''}
                      </Text>
                    </View>
                    <MaterialIcons name={expanded ? 'expand-less' : 'expand-more'} size={22} color={teacherColors.inkSecondary} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Add module to ${skill.name}`}
                    onPress={() => { setExpandedTopics(new Set([skill.id])); openCreateModule(skill.id); }}
                    style={styles.newModuleBtn}
                  >
                    <MaterialIcons name="add" size={15} color={teacherColors.primary} />
                    <Text style={styles.newModuleBtnText}>Module</Text>
                  </Pressable>
                </View>

                {/* Modules inside Skill */}
                {expanded && <View style={styles.moduleListWrap}>
                  {modules.map((mod) => {
                    const visibleItems = (mod.items ?? []).filter(
                      (item: any) => item.type !== 'poll' && item.type !== 'resource',
                    );
                    const modExpanded = expandedModuleId === mod.id;
                    return (
                    <View key={mod.id} style={styles.moduleSubCard}>
                      <View style={styles.moduleHeaderRow}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ expanded: modExpanded }}
                          onPress={() => setExpandedModuleId((current) => (current === mod.id ? null : mod.id))}
                          style={styles.moduleTitleTap}
                        >
                          <MaterialIcons name={modExpanded ? 'folder-open' : 'folder'} size={16} color={teacherColors.primary} />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.moduleTitleText}>{mod.title}</Text>
                            <Text style={{ fontSize: 11, color: teacherColors.inkMuted, marginTop: 1 }}>
                              {visibleItems.length} {visibleItems.length === 1 ? 'item' : 'items'}
                            </Text>
                          </View>
                          <MaterialIcons
                            name={modExpanded ? 'expand-less' : 'expand-more'}
                            size={19}
                            color={teacherColors.inkSecondary}
                          />
                        </Pressable>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Rename ${mod.title}`}
                            onPress={() => openEditModule(mod)}
                            style={styles.iconActionMini}
                          >
                            <MaterialIcons name="edit" size={16} color={teacherColors.inkMuted} />
                          </Pressable>
                          <Pressable accessibilityRole="button" onPress={() => toggleModulePublish(mod.id)}>
                            <Text
                              style={[
                                styles.statusBadgeMini,
                                mod.is_published ? styles.statusBadgeLive : styles.statusBadgeDraft,
                              ]}
                            >
                              {mod.is_published ? 'LIVE' : 'DRAFT'}
                            </Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Delete ${mod.title}`}
                            onPress={() => confirmDeleteModule(mod)}
                            style={styles.iconActionMini}
                          >
                            <MaterialIcons name="delete-outline" size={18} color={teacherColors.inkMuted} />
                          </Pressable>
                        </View>
                      </View>

                      {/* Module Items — Shown only when this module is expanded */}
                      {modExpanded && <>
                      {!mod.is_published && visibleItems.some((item: any) => item.status === 'published') && (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => toggleModulePublish(mod.id)}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 8,
                            backgroundColor: '#FFFBEB',
                            borderWidth: 1,
                            borderColor: '#F59E0B',
                            borderRadius: 10,
                            paddingHorizontal: 10,
                            paddingVertical: 8,
                            marginBottom: 8,
                          }}
                        >
                          <MaterialIcons name="visibility-off" size={16} color="#B45309" />
                          <Text style={{ flex: 1, fontSize: 11.5, fontWeight: '700', color: '#92400E', lineHeight: 16 }}>
                            This module is DRAFT — students cannot see its LIVE items yet. Tap here or tap DRAFT above to publish this module.
                          </Text>
                        </Pressable>
                      )}
                      {mod.is_published && visibleItems.length > 0 && visibleItems.every((item: any) => item.status !== 'published') && (
                        <Pressable
                          accessibilityRole="button"
                          disabled={bulkPublishing}
                          onPress={() => void runBulkPublish('publish', { module_ids: [mod.id] })}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 8,
                            backgroundColor: teacherColors.successSoft,
                            borderWidth: 1,
                            borderColor: teacherColors.successBorder,
                            borderRadius: 10,
                            paddingHorizontal: 10,
                            paddingVertical: 8,
                            marginTop: 6,
                            marginBottom: 4,
                          }}
                        >
                          <MaterialIcons name="publish" size={16} color={teacherColors.success} />
                          <Text style={{ flex: 1, fontSize: 11.5, fontWeight: '700', color: teacherColors.success, lineHeight: 16 }}>
                            All items inside are still DRAFT. Tap here to set this module&apos;s lessons &amp; quizzes LIVE.
                          </Text>
                        </Pressable>
                      )}
                      {visibleItems.map((item: any) => {
                        const linkedQuestId = item.quest_id || item.quest;
                        const canOpen =
                          item.type === 'note' ||
                          item.type === 'ai_lesson' ||
                          item.type === 'poll' ||
                          item.type === 'resource' ||
                          (item.type === 'activity' && Boolean(linkedQuestId));
                        const isAI = item.type === 'ai_lesson' || item.ai_generated;
                        const needsReview =
                          item.status === 'pending_review' ||
                          item.status === 'rejected' ||
                          (item.type === 'ai_lesson' && item.status === 'draft');
                        const typeLabel =
                          item.type === 'ai_lesson'
                            ? 'AI Lesson'
                            : item.type === 'note'
                              ? 'Lesson Note'
                              : item.type === 'activity'
                                ? 'Quiz'
                                : item.type === 'poll'
                                  ? 'Formative Poll'
                                  : 'Resource';

                        const createdLabel = formatCreatedAt(item.created_at);
                        const relativeAge = formatRelativeAge(item.created_at);
                        return (
                          <View key={item.id} style={styles.lessonItemRow}>
                            <Pressable
                              disabled={!canOpen}
                              onPress={() => openExistingItem(item)}
                              style={styles.lessonItemMain}
                            >
                              <View
                                style={[
                                  styles.lessonItemIconWrap,
                                  isAI && { backgroundColor: teacherColors.aiVioletSoft },
                                ]}
                              >
                                <MaterialIcons
                                  name={
                                    item.type === 'note'
                                      ? 'description'
                                      : item.type === 'ai_lesson'
                                        ? 'auto-awesome'
                                        : item.type === 'activity'
                                          ? 'quiz'
                                          : item.type === 'poll'
                                            ? 'poll'
                                            : 'link'
                                  }
                                  size={16}
                                  color={
                                    isAI
                                      ? teacherColors.aiViolet
                                      : item.type === 'activity'
                                        ? teacherColors.primary
                                        : item.type === 'poll'
                                          ? teacherColors.warning
                                          : teacherColors.success
                                  }
                                />
                              </View>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text numberOfLines={2} style={styles.lessonItemTitle}>
                                  {item.title}
                                </Text>
                                <Text style={styles.lessonItemSub} numberOfLines={1}>
                                  {typeLabel}
                                  {item.type === 'activity' && linkedQuestId ? ' · Tap to view' : ''}
                                  {isAI && relativeAge ? ` · ${relativeAge.isRecent ? `NEW (${relativeAge.label})` : relativeAge.label}` : ''}
                                </Text>
                                {isAI && createdLabel ? (
                                  <Text style={styles.lessonItemSub} numberOfLines={1}>
                                    Created {createdLabel}
                                  </Text>
                                ) : null}
                              </View>
                            </Pressable>

                            <View style={styles.lessonItemActions}>
                              {needsReview ? (
                                <Pressable
                                  accessibilityRole="button"
                                  onPress={() => reopenAndOpenReviewStudio(item)}
                                  style={styles.reviewPillBtn}
                                >
                                  <Text style={styles.reviewActionBadge}>
                                    {item.status === 'rejected' ? 'REJECTED' : 'REVIEW'}
                                  </Text>
                                </Pressable>
                              ) : (
                                <Pressable accessibilityRole="button" onPress={() => toggleItemPublish(mod.id, item)}>
                                  <Text
                                    style={[
                                      styles.statusBadgeMini,
                                      item.status === 'published' ? styles.statusBadgeLive : styles.statusBadgeDraft,
                                    ]}
                                  >
                                    {item.status === 'published' ? 'LIVE' : 'DRAFT'}
                                  </Text>
                                </Pressable>
                              )}
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`More actions for ${item.title}`}
                                onPress={() => setItemActionTarget({ moduleId: mod.id, item })}
                                style={styles.itemMoreBtn}
                              >
                                <MaterialIcons name="more-vert" size={18} color={teacherColors.inkSecondary} />
                              </Pressable>
                            </View>
                          </View>
                        );
                      })}

                      {/* Add Lesson or AI Item Button */}
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => { setAddItemModuleId(mod.id); setShowAddItem(true); }}
                        style={styles.addItemTrigger}
                      >
                        <MaterialIcons name="add-circle-outline" size={16} color={teacherColors.primary} />
                        <Text style={styles.addItemTriggerText}>Add lesson or quiz</Text>
                      </Pressable>
                      </>}
                    </View>
                    );
                  })}

                  {modules.length === 0 && (
                    <Text style={styles.noModulesHint}>
                      No modules yet. Tap + Module above to organize lessons or AI drafts.
                    </Text>
                  )}
                </View>}
              </View>
            );
          }}
          ListFooterComponent={
            <View style={styles.tipCard}>
              <MaterialIcons name="verified-user" size={19} color={teacherColors.primary} />
              <Text style={styles.tipText}>
                Teacher-in-the-Loop: Every AI-generated lesson, quiz, and Co-Pilot revision stays hidden from students until you approve it.
              </Text>
            </View>
          }
        />
      )}

      {/* ================= TAB 3: HOMEWORK (QUESTS) ================= */}
      {activeTab === 'quests' && (
        <ScrollView
          contentContainerStyle={styles.workspaceContent}
          refreshControl={<RefreshControl refreshing={questsLoading} onRefresh={loadQuests} />}
        >
          {/* Top Header + Primary Generate Homework CTA */}
          <View style={styles.hwTopHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.workspaceTitle, { marginBottom: 0 }]}>Homework</Text>
              <Text style={styles.hwSectionSub}>
                Create & assign class Homework, or track BKT Remedials
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Generate AI Homework"
              onPress={openGenerateModal}
              style={({ pressed }) => [styles.generatePrimaryCta, pressed && styles.pressed]}
            >
              <MaterialIcons name="auto-awesome" size={16} color="#FFFFFF" />
              <Text style={styles.generatePrimaryCtaText}>Generate</Text>
            </Pressable>
          </View>

          {/* 3-Subtab Switcher: Assigned Homework | BKT Remedials | Quest Library */}
          <View style={styles.hwSubTabRow}>
            {([
              { id: 'assigned', label: 'Homework', count: assignedQuests.length },
              { id: 'remedials', label: 'Remedials', count: remedialAssignments.length, highlight: activeRemedialCount > 0 },
              { id: 'library', label: 'Quest Library', count: availableQuests.length },
            ] as const).map((sub) => {
              const active = homeworkSubTab === sub.id;
              return (
                <Pressable
                  key={sub.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setHomeworkSubTab(sub.id)}
                  style={[styles.hwSubTab, active && styles.hwSubTabActive]}
                >
                  <Text numberOfLines={1} style={[styles.hwSubTabText, active && styles.hwSubTabTextActive]}>
                    {sub.label}
                  </Text>
                  <View
                    style={[
                      styles.hwSubTabCount,
                      active && styles.hwSubTabCountActive,
                      'highlight' in sub && sub.highlight && !active && { backgroundColor: teacherColors.aiVioletSoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.hwSubTabCountText,
                        active && styles.hwSubTabCountTextActive,
                        'highlight' in sub && sub.highlight && !active && { color: teacherColors.aiViolet },
                      ]}
                    >
                      {sub.count}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* Shared Term Filter Pills */}
          <View style={[styles.termFilterRow, { marginBottom: 10 }]}>
            {([
              { id: 'all', label: 'All Terms' },
              { id: 1, label: 'Term 1' },
              { id: 2, label: 'Term 2' },
              { id: 3, label: 'Term 3' },
            ] as const).map((t) => {
              const active = homeworkTermFilter === t.id;
              return (
                <Pressable
                  key={String(t.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setHomeworkTermFilter(t.id)}
                  style={[styles.termFilterPill, active && styles.termFilterPillActive]}
                >
                  <Text style={[styles.termFilterPillText, active && styles.termFilterPillTextActive]}>
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Shared Search Bar */}
          <View style={[styles.rosterSearchRow, { marginTop: 0, marginBottom: 10 }]}>
            <MaterialIcons name="search" size={18} color={teacherColors.inkSubtle} />
            <TextInput
              value={questSearch}
              onChangeText={setQuestSearch}
              placeholder={
                homeworkSubTab === 'assigned'
                  ? 'Search homework by title, topic, or week...'
                  : homeworkSubTab === 'remedials'
                    ? 'Search remedials by student, topic, or title...'
                    : 'Search quest library by title, topic, or week...'
              }
              placeholderTextColor={teacherColors.inkSubtle}
              style={styles.rosterSearchInput}
            />
            {questSearch.length > 0 && (
              <Pressable onPress={() => setQuestSearch('')}>
                <MaterialIcons name="close" size={17} color={teacherColors.inkSubtle} />
              </Pressable>
            )}
          </View>

          {/* ========== SUB-TAB 1: CLASS HOMEWORK ========== */}
          {homeworkSubTab === 'assigned' && (() => {
            const renderHomeworkCard = (quest: any) => {
              const completedCount = quest.progress?.filter((p: any) => p.status === 'completed').length || 0;
              const totalCount = quest.progress?.length || roster.length;
              const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
              const topicLabel = quest.skill_display_name || quest.skill_name;
              const termNum = quest.skill_term_number || 1;
              return (
                <View key={quest.id} style={[styles.questCard, { flexDirection: 'column', alignItems: 'stretch' }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
                    <View style={styles.questIcon}>
                      <MaterialIcons name="assignment-turned-in" size={22} color={teacherColors.primary} />
                    </View>
                    <View style={styles.questCopy}>
                      <View style={styles.questTagRow}>
                        <View style={[styles.questTagPill, styles.questTagHomework]}>
                          <Text style={[styles.questTagText, { color: teacherColors.primary }]}>HOMEWORK</Text>
                        </View>
                        <View style={[styles.questTagPill, styles.questTagTerm]}>
                          <Text style={[styles.questTagText, { color: teacherColors.inkSecondary }]}>TERM {termNum}</Text>
                        </View>
                        {quest.skill_week_label ? (
                          <Text style={styles.questWeekText}>{quest.skill_week_label}</Text>
                        ) : null}
                      </View>
                      <Text style={styles.questName}>{quest.name}</Text>
                      <Text style={styles.questMeta}>
                        {topicLabel} {'·'} Due {quest.due_date ? new Date(quest.due_date).toLocaleDateString() : 'not set'}
                      </Text>

                      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 10 }}>
                        <View style={{ flex: 1 }}>
                          <StudioProgressBar value={pct} tone="success" height={7} />
                        </View>
                        <Text style={{ fontSize: 11, color: teacherColors.inkMuted, fontWeight: '800' }}>
                          {completedCount}/{totalCount} submitted
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      accessibilityLabel={`Preview ${quest.name}`}
                      onPress={() => openQuestPreview(quest.id, quest.name)}
                      style={[styles.questRemove, { backgroundColor: teacherColors.primarySoft, borderColor: teacherColors.border, marginRight: 6 }]}
                    >
                      <MaterialIcons name="visibility" size={18} color={teacherColors.primary} />
                    </Pressable>
                    <Pressable
                      accessibilityLabel={`Remove ${quest.name}`}
                      onPress={() => unassignQuest(quest)}
                      style={styles.questRemove}
                    >
                      <MaterialIcons name="close" size={18} color={teacherColors.danger} />
                    </Pressable>
                  </View>

                  {quest.progress && quest.progress.length > 0 && (
                    <View style={styles.submissionDrawer}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          setExpandedQuestIds((prev) =>
                            prev.includes(quest.id)
                              ? prev.filter((id) => id !== quest.id)
                              : [...prev, quest.id],
                          )
                        }
                        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }}
                      >
                        <Text style={[styles.submissionHeaderLabel, { marginBottom: 0 }]}>
                          STUDENT SUBMISSIONS ({quest.progress.length})
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Text style={{ fontSize: 11, fontWeight: '800', color: teacherColors.primary }}>
                            {expandedQuestIds.includes(quest.id) ? 'Hide details' : 'Show details'}
                          </Text>
                          <MaterialIcons
                            name={expandedQuestIds.includes(quest.id) ? 'expand-less' : 'expand-more'}
                            size={18}
                            color={teacherColors.primary}
                          />
                        </View>
                      </Pressable>
                      {expandedQuestIds.includes(quest.id) && quest.progress.map((p: any) => (
                        <View key={p.id} style={styles.submissionRow}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <MaterialIcons
                              name={p.status === 'completed' ? 'check-circle' : p.status === 'overdue' ? 'error' : 'schedule'}
                              size={16}
                              color={
                                p.status === 'completed'
                                  ? teacherColors.success
                                  : p.status === 'overdue'
                                    ? teacherColors.danger
                                    : teacherColors.inkSubtle
                              }
                            />
                            <Text style={styles.submissionStudentName}>{p.student_name}</Text>
                          </View>
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '800',
                              color:
                                p.status === 'completed'
                                  ? teacherColors.success
                                  : p.status === 'overdue'
                                    ? teacherColors.danger
                                    : teacherColors.inkSubtle,
                            }}
                          >
                            {p.status === 'completed'
                              ? p.completed_at
                                ? new Date(p.completed_at).toLocaleDateString()
                                : 'Done'
                              : p.status === 'overdue'
                                ? 'Overdue'
                                : 'Pending'}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            };

            return (
              <>
                <View style={styles.hwSortBar}>
                  <Text style={styles.hwSortLabel}>SORT:</Text>
                  {([
                    { id: 'due', label: 'Due Soon' },
                    { id: 'term', label: 'Term & Topic' },
                    { id: 'pending', label: 'Most Pending' },
                  ] as const).map((opt) => {
                    const active = homeworkSort === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setHomeworkSort(opt.id)}
                        style={[styles.hwSortChip, active && styles.hwSortChipActive]}
                      >
                        <Text style={[styles.hwSortChipText, active && styles.hwSortChipTextActive]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.hwSectionSub, { marginBottom: 10 }]}>
                  Class-wide Homework · Graded with XP · Does not affect BKT mastery
                </Text>

                {!filteredAssignedQuests.length && !questsLoading ? (
                  <View style={styles.smallEmpty}>
                    <MaterialIcons name="assignment" size={30} color={teacherColors.inkSubtle} />
                    <Text style={styles.smallEmptyTitle}>
                      {assignedQuests.length === 0 ? 'No class homework assigned yet' : 'No matching homework'}
                    </Text>
                    <Text style={styles.smallEmptyText}>
                      {assignedQuests.length === 0
                        ? 'Tap "Generate" above to draft a new AI quiz (approve in Review Queue), or assign an existing quiz from Quest Library.'
                        : 'Try clearing your search or switching the Term filter.'}
                    </Text>
                    {assignedQuests.length === 0 && (
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                        <Pressable onPress={() => setHomeworkSubTab('library')} style={styles.hwEmptySecondaryBtn}>
                          <MaterialIcons name="auto-stories" size={15} color={teacherColors.primary} />
                          <Text style={styles.hwEmptySecondaryText}>Open Quest Library</Text>
                        </Pressable>
                        <Pressable onPress={openGenerateModal} style={styles.generateButton}>
                          <MaterialIcons name="auto-awesome" size={14} color={teacherColors.aiViolet} />
                          <Text style={styles.generateButtonText}>Generate AI Quiz</Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                ) : homeworkSort === 'term' ? (
                  groupedAssignedByTerm.map((group) => {
                    const gKey = `hw-term:${group.term}`;
                    const collapsed = expandedHwGroups.has(gKey);
                    return (
                      <View key={gKey} style={{ marginBottom: 10 }}>
                        <Pressable onPress={() => toggleHwGroup(gKey)} style={styles.hwGroupHeader}>
                          <MaterialIcons name={collapsed ? 'folder' : 'folder-open'} size={17} color={teacherColors.primary} />
                          <Text style={styles.hwGroupTitle}>Term {group.term}</Text>
                          <View style={styles.hwGroupCountPill}>
                            <Text style={styles.hwGroupCountText}>{group.quests.length}</Text>
                          </View>
                          <MaterialIcons name={collapsed ? 'expand-more' : 'expand-less'} size={20} color={teacherColors.inkMuted} />
                        </Pressable>
                        {!collapsed && group.quests.map(renderHomeworkCard)}
                      </View>
                    );
                  })
                ) : (
                  filteredAssignedQuests.map(renderHomeworkCard)
                )}
              </>
            );
          })()}

          {/* ========== SUB-TAB 2: BKT REMEDIALS & FOLLOW-UPS ========== */}
          {homeworkSubTab === 'remedials' && (() => {
            const renderRemedialCard = (rem: RemedialAssignmentItem) => {
              const topicLabel = rem.skill_display_name || rem.skill_name;
              const termNum = rem.skill_term_number || 1;
              const statusTone =
                rem.status === 'completed'
                  ? { bg: teacherColors.successSoft, fg: teacherColors.success, label: rem.completed_at ? `Done ${new Date(rem.completed_at).toLocaleDateString()}` : 'Completed' }
                  : rem.status === 'in_progress'
                    ? { bg: '#FEF3C7', fg: '#B45309', label: 'In Progress' }
                    : rem.status === 'overdue'
                      ? { bg: teacherColors.dangerSoft, fg: teacherColors.danger, label: 'Overdue' }
                      : { bg: teacherColors.aiVioletSoft, fg: teacherColors.aiViolet, label: 'Pending' };
              return (
                <View key={rem.assignment_id} style={[styles.questCard, styles.remedialAssignCard]}>
                  <View style={[styles.questIcon, { backgroundColor: teacherColors.aiVioletSoft }]}>
                    <MaterialIcons name="auto-awesome" size={20} color={teacherColors.aiViolet} />
                  </View>
                  <View style={styles.questCopy}>
                    <View style={styles.questTagRow}>
                      <View style={[styles.questTagPill, styles.questTagRemedial]}>
                        <Text style={[styles.questTagText, { color: teacherColors.aiViolet }]}>
                          {rem.remedial_label.toUpperCase()}
                        </Text>
                      </View>
                      <View style={[styles.questTagPill, styles.questTagTerm]}>
                        <Text style={[styles.questTagText, { color: teacherColors.inkSecondary }]}>TERM {termNum}</Text>
                      </View>
                      {rem.skill_week_label ? (
                        <Text style={styles.questWeekText}>{rem.skill_week_label}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.questName}>{rem.name}</Text>
                    {rem.remedial_reason_label ? (
                      <Text style={[styles.questMeta, { color: teacherColors.inkSecondary, fontWeight: '700' }]}>
                        {rem.remedial_reason_label}
                      </Text>
                    ) : null}
                    <Text style={styles.questMeta}>
                      {topicLabel} {'·'} {rem.problem_count ?? 0} {(rem.problem_count ?? 0) === 1 ? 'problem' : 'problems'}
                    </Text>
                    <View style={styles.remedialFooterRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 }}>
                        <MaterialIcons name="person" size={14} color={teacherColors.aiViolet} />
                        <Text style={styles.remedialStudentLabel} numberOfLines={1}>
                          For: {rem.target_student_name}
                        </Text>
                      </View>
                      <View style={[styles.questTagPill, { backgroundColor: statusTone.bg }]}>
                        <Text style={[styles.questTagText, { color: statusTone.fg }]}>{statusTone.label}</Text>
                      </View>
                    </View>
                  </View>
                </View>
              );
            };

            const isSearching = questSearch.trim().length > 0;
            return (
              <>
                <View style={[styles.hwSortBar, { justifyContent: 'space-between' }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 }}>
                    {([
                      { id: 'all', label: `All (${remedialAssignments.length})` },
                      { id: 'active', label: `Active (${activeRemedialCount})` },
                      { id: 'completed', label: `Done (${remedialAssignments.length - activeRemedialCount})` },
                    ] as const).map((st) => {
                      const active = remedialStatusFilter === st.id;
                      return (
                        <Pressable
                          key={st.id}
                          onPress={() => setRemedialStatusFilter(st.id)}
                          style={[styles.hwSortChip, active && styles.hwSortChipPurple]}
                        >
                          <Text style={[styles.hwSortChipText, active && styles.hwSortChipTextPurple]}>
                            {st.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: remediationRoute, params: { classId } } as any)}
                    style={styles.remedialLinkBtn}
                  >
                    <MaterialIcons name="healing" size={14} color={teacherColors.aiViolet} />
                    <Text style={styles.remedialLinkBtnText}>Manage</Text>
                  </Pressable>
                </View>

                <View style={styles.hwSortBar}>
                  <Text style={styles.hwSortLabel}>GROUP / SORT:</Text>
                  {([
                    { id: 'topic', label: 'By Topic' },
                    { id: 'student', label: 'By Student' },
                    { id: 'newest', label: 'Newest' },
                  ] as const).map((opt) => {
                    const active = remedialSort === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setRemedialSort(opt.id)}
                        style={[styles.hwSortChip, active && styles.hwSortChipPurple]}
                      >
                        <Text style={[styles.hwSortChipText, active && styles.hwSortChipTextPurple]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.hwSectionSub, { marginBottom: 10 }]}>
                  Student-targeted BKT mastery checks · Updates Skill Tree mastery · Hidden from student Assignments
                </Text>

                {!filteredRemedials.length && !questsLoading ? (
                  <View style={[styles.smallEmpty, { backgroundColor: '#FAF5FF', borderColor: '#E9D5FF' }]}>
                    <MaterialIcons name="healing" size={28} color={teacherColors.aiViolet} />
                    <Text style={styles.smallEmptyTitle}>
                      {remedialAssignments.length === 0 ? 'No BKT remedials yet' : 'No matching remedials'}
                    </Text>
                    <Text style={styles.smallEmptyText}>
                      {remedialAssignments.length === 0
                        ? 'Approved student remedials and BKT follow-up quizzes appear here, organized by Topic or Student.'
                        : 'Try switching status filter (All / Active / Done) or clearing search.'}
                    </Text>
                  </View>
                ) : remedialSort === 'newest' ? (
                  filteredRemedials.map(renderRemedialCard)
                ) : (
                  groupedRemedials.map((group, idx) => {
                    // Auto-expand while searching or if there are <= 2 groups; otherwise tap to expand so long lists stay compact.
                    const isExpanded = isSearching || groupedRemedials.length <= 2
                      ? !expandedHwGroups.has(`collapse:${group.key}`)
                      : expandedHwGroups.has(group.key) || (idx === 0 && expandedHwGroups.size === 0);
                    const toggleKey = isSearching || groupedRemedials.length <= 2 ? `collapse:${group.key}` : group.key;
                    return (
                      <View key={group.key} style={{ marginBottom: 10 }}>
                        <Pressable
                          onPress={() => toggleHwGroup(toggleKey)}
                          style={[styles.hwGroupHeader, styles.hwGroupHeaderPurple]}
                        >
                          <MaterialIcons
                            name={remedialSort === 'student' ? 'person' : isExpanded ? 'folder-open' : 'folder'}
                            size={18}
                            color={teacherColors.aiViolet}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.hwGroupTitle} numberOfLines={1}>{group.title}</Text>
                            {!!group.subtitle && (
                              <Text style={styles.hwGroupSub} numberOfLines={1}>{group.subtitle}</Text>
                            )}
                          </View>
                          <View style={[styles.hwGroupCountPill, { backgroundColor: teacherColors.aiVioletSoft }]}>
                            <Text style={[styles.hwGroupCountText, { color: teacherColors.aiViolet }]}>
                              {group.items.length} · {group.badge}
                            </Text>
                          </View>
                          <MaterialIcons name={isExpanded ? 'expand-less' : 'expand-more'} size={20} color={teacherColors.aiViolet} />
                        </Pressable>
                        {isExpanded && group.items.map(renderRemedialCard)}
                      </View>
                    );
                  })
                )}
              </>
            );
          })()}

          {/* ========== SUB-TAB 3: QUEST LIBRARY ========== */}
          {homeworkSubTab === 'library' && (() => {
            const renderLibraryCard = (quest: EducationalQuest) => {
              const topicLabel = quest.skill_display_name || quest.skill_name;
              const isTeacherAI = quest.source_kind === 'teacher_ai';
              const problemCount = quest.problem_count ?? quest.problems?.length ?? 0;
              return (
                <Pressable
                  key={quest.id}
                  onPress={() => assignQuest(quest)}
                  style={styles.questCard}
                >
                  <View style={[styles.questIcon, isTeacherAI ? { backgroundColor: teacherColors.aiVioletSoft } : styles.questIconAvailable]}>
                    <MaterialIcons
                      name={isTeacherAI ? 'auto-awesome' : 'auto-stories'}
                      size={21}
                      color={isTeacherAI ? teacherColors.aiViolet : teacherColors.accentGoldText}
                    />
                  </View>
                  <View style={styles.questCopy}>
                    <View style={styles.questTagRow}>
                      <View style={[styles.questTagPill, isTeacherAI ? styles.questTagRemedial : styles.questTagStarter]}>
                        <Text style={[styles.questTagText, { color: isTeacherAI ? teacherColors.aiViolet : teacherColors.accentGoldText }]}>
                          {isTeacherAI ? 'TEACHER / AI' : 'DEPED STARTER'}
                        </Text>
                      </View>
                      <View style={[styles.questTagPill, styles.questTagTerm]}>
                        <Text style={[styles.questTagText, { color: teacherColors.inkSecondary }]}>
                          TERM {quest.skill_term_number || 1}
                        </Text>
                      </View>
                      {quest.skill_week_label ? (
                        <Text style={styles.questWeekText}>{quest.skill_week_label}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.questName}>{quest.name}</Text>
                    <Text style={styles.questMeta}>
                      {topicLabel} {'·'} {problemCount} {problemCount === 1 ? 'problem' : 'problems'}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Preview ${quest.name}`}
                      onPress={(e) => {
                        e.stopPropagation?.();
                        openQuestPreview(quest.id, quest.name);
                      }}
                      style={[styles.assignButton, { backgroundColor: teacherColors.primarySoft }]}
                    >
                      <MaterialIcons name="visibility" size={18} color={teacherColors.primary} />
                    </Pressable>
                    <View style={styles.assignButton}>
                      <MaterialIcons name="add" size={20} color="#FFFFFF" />
                    </View>
                  </View>
                </Pressable>
              );
            };

            const isSearching = questSearch.trim().length > 0;
            return (
              <>
                <View style={styles.hwSortBar}>
                  {([
                    { id: 'all', label: 'All Sources' },
                    { id: 'teacher_ai', label: 'My AI / Teacher' },
                    { id: 'deped_starter', label: 'DepEd Starter' },
                  ] as const).map((src) => {
                    const active = librarySourceFilter === src.id;
                    return (
                      <Pressable
                        key={src.id}
                        onPress={() => setLibrarySourceFilter(src.id)}
                        style={[styles.hwSortChip, active && styles.hwSortChipActive]}
                      >
                        <Text style={[styles.hwSortChipText, active && styles.hwSortChipTextActive]}>
                          {src.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.hwSortBar}>
                  <Text style={styles.hwSortLabel}>SORT:</Text>
                  {([
                    { id: 'topic', label: 'Term & Topic' },
                    { id: 'alpha', label: 'A–Z' },
                    { id: 'problems', label: 'Most Problems' },
                  ] as const).map((opt) => {
                    const active = librarySort === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setLibrarySort(opt.id)}
                        style={[styles.hwSortChip, active && styles.hwSortChipActive]}
                      >
                        <Text style={[styles.hwSortChipText, active && styles.hwSortChipTextActive]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.hwSectionSub, { marginBottom: 10 }]}>
                  Reusable Grade {classroom.grade_level} quizzes · Tap any quiz (+ button) to assign as Class Homework, or tap Generate above to create a new one.
                </Text>

                {!filteredAvailableQuests.length && !questsLoading ? (
                  <View style={styles.smallEmpty}>
                    <Text style={styles.smallEmptyTitle}>
                      {availableQuests.length === 0 ? 'No grade-level quests available' : 'No matching quests'}
                    </Text>
                    <Text style={styles.smallEmptyText}>
                      {availableQuests.length === 0
                        ? `Tap Generate above to draft a new homework quiz for Grade ${classroom.grade_level}.`
                        : 'Try clearing your search or switching Term / Source filters.'}
                    </Text>
                  </View>
                ) : librarySort !== 'topic' ? (
                  filteredAvailableQuests.map(renderLibraryCard)
                ) : (
                  groupedAvailableQuests.map((termGroup) => (
                    <View key={termGroup.term} style={{ marginBottom: 10 }}>
                      <View style={styles.libraryTermDivider}>
                        <Text style={styles.libraryTermDividerText}>
                          TERM {termGroup.term} · {termGroup.total} {termGroup.total === 1 ? 'QUEST' : 'QUESTS'}
                        </Text>
                      </View>
                      {termGroup.topicGroups.map((tg) => {
                        const isExpanded = isSearching || expandedHwGroups.has(tg.key);
                        return (
                          <View key={tg.key} style={{ marginBottom: 8 }}>
                            <Pressable onPress={() => toggleHwGroup(tg.key)} style={styles.hwGroupHeader}>
                              <MaterialIcons
                                name={isExpanded ? 'folder-open' : 'folder'}
                                size={17}
                                color={teacherColors.primary}
                              />
                              <View style={{ flex: 1 }}>
                                <Text style={styles.hwGroupTitle} numberOfLines={2}>{tg.topic}</Text>
                                {!!tg.weekLabel && (
                                  <Text style={styles.hwGroupSub} numberOfLines={1}>{tg.weekLabel}</Text>
                                )}
                              </View>
                              <View style={styles.hwGroupCountPill}>
                                <Text style={styles.hwGroupCountText}>
                                  {tg.quests.length} {tg.quests.length === 1 ? 'quiz' : 'quizzes'}
                                </Text>
                              </View>
                              <MaterialIcons
                                name={isExpanded ? 'expand-less' : 'expand-more'}
                                size={20}
                                color={teacherColors.inkMuted}
                              />
                            </Pressable>
                            {isExpanded && tg.quests.map(renderLibraryCard)}
                          </View>
                        );
                      })}
                    </View>
                  ))
                )}
              </>
            );
          })()}

          {questsLoading && <ActivityIndicator style={styles.questLoader} color={teacherColors.primary} />}
        </ScrollView>
      )}

      {/* ================= TAB 4: QUIZZES (MODULE & TEACHER QUIZZES BY TERM & TOPIC) ================= */}
      {activeTab === 'quizzes' && (
        <ScrollView
          contentContainerStyle={styles.workspaceContent}
          refreshControl={<RefreshControl refreshing={questsLoading} onRefresh={loadQuests} />}
        >
          <View style={styles.hwTopHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.workspaceTitle, { marginBottom: 0 }]}>Quizzes</Text>
              <Text style={styles.hwSectionSub}>
                Teacher Quizzes, Extra Practice &amp; Topic Progression
              </Text>
            </View>
          </View>

          {classroom ? (
            <TeacherQuizManagerPanel
              api={api}
              classroom={classroom}
              skills={classSkills.map((sk: any) => ({
                id: String(sk.id),
                name: sk.name,
                display_name: sk.display_name || sk.name,
                term_number: Number(sk.term_number || 1),
                grade_level: Number(sk.grade_level || classroom.grade_level),
              }))}
            />
          ) : null}

          {pendingReviewCount > 0 && reviewQueueRoute ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(reviewQueueRoute as any)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                backgroundColor: teacherColors.aiVioletSoft,
                borderWidth: 1,
                borderColor: teacherColors.aiVioletBorder,
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 10,
                marginBottom: 12,
              }}
            >
              <MaterialIcons name="rate-review" size={17} color={teacherColors.aiViolet} />
              <Text style={{ flex: 1, fontSize: 12.5, fontWeight: '700', color: teacherColors.aiViolet }}>
                {pendingReviewCount} pending {pendingReviewCount === 1 ? 'review' : 'reviews'} awaiting teacher approval
              </Text>
              <MaterialIcons name="chevron-right" size={18} color={teacherColors.aiViolet} />
            </Pressable>
          ) : null}

          {/* Shared Term Filter Pills */}
          <View style={[styles.termFilterRow, { marginBottom: 10 }]}>
            {([
              { id: 'all', label: 'All Terms' },
              { id: 1, label: 'Term 1' },
              { id: 2, label: 'Term 2' },
              { id: 3, label: 'Term 3' },
            ] as const).map((t) => {
              const active = homeworkTermFilter === t.id;
              return (
                <Pressable
                  key={String(t.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setHomeworkTermFilter(t.id)}
                  style={[styles.termFilterPill, active && styles.termFilterPillActive]}
                >
                  <Text style={[styles.termFilterPillText, active && styles.termFilterPillTextActive]}>
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Search Bar */}
          <View style={styles.search}>
            <MaterialIcons name="search" size={18} color={teacherColors.inkSubtle} />
            <TextInput
              value={questSearch}
              onChangeText={setQuestSearch}
              placeholder="Search quizzes, modules, or topics…"
              placeholderTextColor={teacherColors.inkSubtle}
              style={styles.searchInput}
            />
            {questSearch ? (
              <Pressable accessibilityLabel="Clear search" onPress={() => setQuestSearch('')}>
                <MaterialIcons name="close" size={18} color={teacherColors.inkMuted} />
              </Pressable>
            ) : null}
          </View>

          {(() => {
            // Sync live/draft state from classModules if already loaded so bulk changes in Content reflect immediately.
            const liveModuleMap = new Map<string, any>();
            const liveItemMap = new Map<string, { mod: any; item: any }>();
            for (const mod of classModules) {
              liveModuleMap.set(String(mod.id), mod);
              for (const it of (mod.items ?? [])) {
                if (it.type === 'activity' && (it.quest_id || it.quest)) {
                  liveItemMap.set(String(it.id), { mod, item: it });
                }
              }
            }

            // Build fallback module quizzes from classModules if backend module_quizzes hasn't loaded or older API is active.
            const baseModuleQuizzes: EducationalQuest[] =
              moduleQuizzes.length > 0
                ? moduleQuizzes.map((mq) => {
                    const liveEntry = mq.item_id ? liveItemMap.get(String(mq.item_id)) : undefined;
                    if (!liveEntry) return mq;
                    const modPub = Boolean(liveEntry.mod.is_published);
                    const itStatus = liveEntry.item.status;
                    return {
                      ...mq,
                      module_is_published: modPub,
                      item_status: itStatus,
                      is_live: modPub && itStatus === 'published',
                    };
                  })
                : classModules.flatMap((mod) => {
                    const sk = skillMetaById.get(mod.skill);
                    return (mod.items ?? [])
                      .filter((it: any) => it.type === 'activity' && Boolean(it.quest_id || it.quest))
                      .map((it: any): EducationalQuest => {
                        const qid = String(it.quest_id || it.quest);
                        const isAi = Boolean(it.ai_generated);
                        return {
                          id: qid,
                          item_id: String(it.id),
                          module_id: String(mod.id),
                          module_title: mod.title,
                          module_is_published: Boolean(mod.is_published),
                          item_status: it.status,
                          is_live: Boolean(mod.is_published && it.status === 'published'),
                          name: it.title || mod.title,
                          skill: String(mod.skill || ''),
                          skill_name: sk?.name || mod.skill_name || 'Curriculum Topic',
                          skill_display_name: sk?.display_name || sk?.name || mod.skill_name || 'Curriculum Topic',
                          skill_term_number: Number(sk?.term_number ?? mod.skill_term_number ?? 1),
                          skill_week_label: sk?.week_label || '',
                          skill_week_start: sk?.week_start ?? null,
                          source_kind: isAi ? 'teacher_ai' : 'deped_starter',
                          is_teacher_quiz: isAi,
                          is_module_quiz: true,
                          is_assigned: false,
                          due_date: null,
                          progress: [],
                        };
                      });
                  });

            // Merge module quizzes + standalone teacher quizzes without duplicating quests already inside modules.
            const combinedQuizzes: EducationalQuest[] = [];
            const seenQuestIds = new Set<string>();
            for (const mq of baseModuleQuizzes) {
              combinedQuizzes.push(mq);
              seenQuestIds.add(String(mq.id));
            }
            for (const tq of teacherQuizzesAssigned) {
              if (!seenQuestIds.has(String(tq.id))) {
                combinedQuizzes.push({ ...tq, is_module_quiz: false, is_assigned: true, is_live: true });
                seenQuestIds.add(String(tq.id));
              }
            }
            for (const tq of teacherQuizzesReady) {
              if (!seenQuestIds.has(String(tq.id))) {
                combinedQuizzes.push({ ...tq, is_module_quiz: false, is_assigned: false, is_live: false });
                seenQuestIds.add(String(tq.id));
              }
            }

            const q = questSearch.trim().toLowerCase();
            const filteredQuizzes = combinedQuizzes.filter((item) => {
              if (homeworkTermFilter !== 'all' && Number(item.skill_term_number || 1) !== homeworkTermFilter) {
                return false;
              }
              if (quizSourceFilter === 'module' && !item.is_module_quiz) return false;
              if (quizSourceFilter === 'teacher' && !item.is_teacher_quiz) return false;
              if (!q) return true;
              const hay = `${item.name} ${item.module_title || ''} ${item.skill_display_name || item.skill_name || ''} ${item.skill_week_label || ''} term ${item.skill_term_number || 1}`.toLowerCase();
              return hay.includes(q);
            });

            // Group & sort by Term -> Curriculum Topic (week order + topic name) -> Quiz Title
            const byTerm = new Map<
              number,
              Map<string, { key: string; topic: string; weekLabel: string; weekStart: number; quizzes: EducationalQuest[] }>
            >();
            for (const quiz of filteredQuizzes) {
              const term = Number(quiz.skill_term_number || 1);
              const topic = quiz.skill_display_name || quiz.skill_name || 'Mathematics';
              const topicKey = `quiz:${term}:${quiz.skill || topic}`;
              let topics = byTerm.get(term);
              if (!topics) {
                topics = new Map();
                byTerm.set(term, topics);
              }
              const existing = topics.get(topicKey);
              if (existing) {
                existing.quizzes.push(quiz);
              } else {
                topics.set(topicKey, {
                  key: topicKey,
                  topic,
                  weekLabel: quiz.skill_week_label || '',
                  weekStart: quiz.skill_week_start ?? 999,
                  quizzes: [quiz],
                });
              }
            }

            const groupedQuizzesByTerm = Array.from(byTerm.entries())
              .sort((a, b) => a[0] - b[0])
              .map(([term, topics]) => {
                const topicGroups = Array.from(topics.values())
                  .map((g) => ({
                    ...g,
                    quizzes: [...g.quizzes].sort((a, b) => (a.name || '').localeCompare(b.name || '')),
                  }))
                  .sort((a, b) => a.weekStart - b.weekStart || a.topic.localeCompare(b.topic));
                const total = topicGroups.reduce((sum, g) => sum + g.quizzes.length, 0);
                return { term, total, topicGroups };
              });

            const allTopicKeys = groupedQuizzesByTerm.flatMap((tg) => tg.topicGroups.map((g) => g.key));
            const allExpanded = allTopicKeys.length > 0 && allTopicKeys.every((k) => expandedQuizGroups.has(k));
            const isSearching = q.length > 0;

            const toggleQuizTopicGroup = (key: string) => {
              setExpandedQuizGroups((prev) => {
                const next = new Set(prev);
                if (next.has(key)) next.delete(key);
                else next.add(key);
                return next;
              });
            };

            const renderQuizCard = (quest: EducationalQuest) => {
              const progress = Array.isArray(quest.progress) ? quest.progress : [];
              const done = progress.filter((p: any) => p.status === 'completed').length;
              const total = progress.length || learnerCount;
              const expanded = expandedQuestIds.includes(quest.id);
              const isModule = Boolean(quest.is_module_quiz);
              const isReadyStandalone = !isModule && !quest.is_assigned;
              const isLive = Boolean(quest.is_live);
              const sourceLabel = isModule
                ? (quest.is_teacher_quiz ? 'AI Module Quiz' : 'DepEd Module Quiz')
                : 'Teacher Quiz';

              if (isReadyStandalone) {
                return (
                  <View key={`${quest.id}:${quest.item_id || 'standalone'}`} style={styles.questCard}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                          <Text style={[styles.statusBadgeMini, { color: teacherColors.aiViolet, backgroundColor: teacherColors.aiVioletSoft }]}>
                            READY
                          </Text>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: teacherColors.inkMuted }} numberOfLines={1}>
                            {sourceLabel}
                          </Text>
                        </View>
                        <Text style={styles.questName}>{quest.name}</Text>
                        <Text style={{ fontSize: 11.5, color: teacherColors.inkMuted, marginTop: 3 }}>
                          {quest.problem_count ?? 0} {(quest.problem_count ?? 0) === 1 ? 'problem' : 'problems'}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Preview ${quest.name}`}
                          onPress={() => openQuestPreview(quest.id, quest.name)}
                          style={[styles.questRemove, { backgroundColor: teacherColors.primarySoft, borderColor: teacherColors.border }]}
                        >
                          <MaterialIcons name="visibility" size={18} color={teacherColors.primary} />
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            setAssignmentMode('assessment');
                            setQuestToAssign(quest);
                          }}
                          style={styles.generatePrimaryCta}
                        >
                          <Text style={styles.generatePrimaryCtaText}>Assign</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              }

              return (
                <View key={`${quest.id}:${quest.item_id || 'live'}`} style={styles.questCard}>
                  <Pressable
                    onPress={() =>
                      setExpandedQuestIds((prev) =>
                        prev.includes(quest.id) ? prev.filter((id) => id !== quest.id) : [...prev, quest.id],
                      )
                    }
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3, flexWrap: 'wrap' }}>
                          <Text
                            style={[
                              styles.statusBadgeMini,
                              isLive ? styles.statusBadgeLive : styles.statusBadgeDraft,
                            ]}
                          >
                            {isLive ? 'LIVE' : 'DRAFT'}
                          </Text>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: teacherColors.inkMuted }} numberOfLines={1}>
                            {sourceLabel}
                          </Text>
                        </View>
                        <Text style={styles.questName}>{quest.name}</Text>
                        {!!quest.module_title && (
                          <Text style={{ fontSize: 11, color: teacherColors.inkMuted, marginTop: 2 }} numberOfLines={1}>
                            Module: {quest.module_title}
                          </Text>
                        )}
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {quest.problem_count != null && (
                          <View style={styles.hwGroupCountPill}>
                            <Text style={styles.hwGroupCountText}>{quest.problem_count} Q</Text>
                          </View>
                        )}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Preview ${quest.name}`}
                          onPress={(e) => {
                            e.stopPropagation?.();
                            openQuestPreview(quest.id, quest.name);
                          }}
                          style={{ padding: 4 }}
                        >
                          <MaterialIcons name="visibility" size={18} color={teacherColors.primary} />
                        </Pressable>
                        <MaterialIcons
                          name={expanded ? 'expand-less' : 'expand-more'}
                          size={20}
                          color={teacherColors.inkMuted}
                        />
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: teacherColors.primary }}>
                        {done}/{total} submitted
                      </Text>
                      <Text style={{ fontSize: 11, color: teacherColors.inkMuted }}>
                        {quest.due_date
                          ? `Due ${new Date(quest.due_date).toLocaleDateString()}`
                          : isModule
                            ? (isLive ? 'Visible in Content' : 'Hidden (Draft in Content)')
                            : 'Class Quiz'}
                      </Text>
                    </View>
                  </Pressable>
                  {expanded && progress.length > 0 && (
                    <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: teacherColors.borderSubtle, paddingTop: 8, gap: 6 }}>
                      {progress.map((p: any) => (
                        <View key={p.id || p.student} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <Text style={{ fontSize: 12, color: teacherColors.ink, fontWeight: '600' }}>
                            {p.student_name || p.student_username || 'Student'}
                          </Text>
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '800',
                              color:
                                p.status === 'completed'
                                  ? teacherColors.success
                                  : p.status === 'overdue'
                                    ? teacherColors.danger
                                    : teacherColors.inkMuted,
                            }}
                          >
                            {p.status === 'completed' ? 'Submitted' : p.status === 'overdue' ? 'Overdue' : 'Pending'}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            };

            return (
              <>
                <View style={[styles.hwSortBar, { justifyContent: 'space-between' }]}>
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', flex: 1 }}>
                    {([
                      { id: 'all', label: 'All Quizzes' },
                      { id: 'module', label: 'Module' },
                      { id: 'teacher', label: 'Teacher AI' },
                    ] as const).map((src) => {
                      const active = quizSourceFilter === src.id;
                      return (
                        <Pressable
                          key={src.id}
                          onPress={() => setQuizSourceFilter(src.id)}
                          style={[styles.hwSortChip, active && styles.hwSortChipActive]}
                        >
                          <Text style={[styles.hwSortChipText, active && styles.hwSortChipTextActive]}>
                            {src.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {allTopicKeys.length > 0 && (
                    <Pressable
                      onPress={() =>
                        setExpandedQuizGroups(allExpanded ? new Set() : new Set(allTopicKeys))
                      }
                      style={styles.hwSortChip}
                    >
                      <Text style={styles.hwSortChipText}>
                        {allExpanded ? 'Collapse All' : 'Expand All'}
                      </Text>
                    </Pressable>
                  )}
                </View>

                {!questsLoading && groupedQuizzesByTerm.length === 0 ? (
                  <View style={styles.smallEmpty}>
                    <MaterialIcons name="quiz" size={34} color={teacherColors.primary} />
                    <Text style={styles.smallEmptyTitle}>
                      {q || homeworkTermFilter !== 'all' || quizSourceFilter !== 'all'
                        ? 'No matching quizzes'
                        : 'No quizzes yet'}
                    </Text>
                    <Text style={styles.smallEmptyText}>
                      Quizzes inside your Content modules and approved teacher quizzes will appear here, sorted by term and topic.
                    </Text>
                  </View>
                ) : (
                  groupedQuizzesByTerm.map((termGroup) => (
                    <View key={termGroup.term} style={{ marginBottom: 10 }}>
                      <View style={styles.libraryTermDivider}>
                        <Text style={styles.libraryTermDividerText}>
                          TERM {termGroup.term} · {termGroup.total} {termGroup.total === 1 ? 'QUIZ' : 'QUIZZES'}
                        </Text>
                      </View>
                      {termGroup.topicGroups.map((tg) => {
                        const isExpanded = isSearching || expandedQuizGroups.has(tg.key);
                        const liveInTopic = tg.quizzes.filter((qz) => qz.is_live).length;
                        return (
                          <View key={tg.key} style={{ marginBottom: 8 }}>
                            <Pressable onPress={() => toggleQuizTopicGroup(tg.key)} style={styles.hwGroupHeader}>
                              <MaterialIcons
                                name={isExpanded ? 'folder-open' : 'folder'}
                                size={17}
                                color={teacherColors.primary}
                              />
                              <View style={{ flex: 1 }}>
                                <Text style={styles.hwGroupTitle} numberOfLines={2}>{tg.topic}</Text>
                                <Text style={styles.hwGroupSub} numberOfLines={1}>
                                  {[tg.weekLabel || null, `${liveInTopic}/${tg.quizzes.length} live`].filter(Boolean).join(' · ')}
                                </Text>
                              </View>
                              <View style={styles.hwGroupCountPill}>
                                <Text style={styles.hwGroupCountText}>
                                  {tg.quizzes.length} {tg.quizzes.length === 1 ? 'quiz' : 'quizzes'}
                                </Text>
                              </View>
                              <MaterialIcons
                                name={isExpanded ? 'expand-less' : 'expand-more'}
                                size={20}
                                color={teacherColors.inkMuted}
                              />
                            </Pressable>
                            {isExpanded && tg.quizzes.map(renderQuizCard)}
                          </View>
                        );
                      })}
                    </View>
                  ))
                )}
              </>
            );
          })()}

          {questsLoading && <ActivityIndicator style={styles.questLoader} color={teacherColors.primary} />}
        </ScrollView>
      )}

      {/* ================= TAB 5: INSIGHTS (ANALYTICS) ================= */}
      {activeTab === 'analytics' && (
        <TeacherInsights
          api={api}
          classId={String(classId)}
          viewerId={viewerId}
          openPlans={(studentId) =>
            router.push({ pathname: remediationRoute, params: { classId, ...(studentId ? { studentId } : {}) } } as any)
          }
        />
      )}

      {/* Add Students Modal */}
      <Modal animationType="slide" transparent visible={showAdd} onRequestClose={() => setShowAdd(false)}>
        <SheetBackdrop style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Add students</Text>
              </View>
              <Pressable
                onPress={() => setShowAdd(false)}
                accessibilityRole="button"
                accessibilityLabel="Close panel"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={23} color={teacherColors.inkMuted} />
              </Pressable>
            </View>
            <View style={styles.search}>
              <MaterialIcons name="search" size={20} color={teacherColors.inkSubtle} />
              <TextInput
                placeholder="Search name, username, or ID"
                placeholderTextColor={teacherColors.inkSubtle}
                value={search}
                onChangeText={setSearch}
                style={styles.searchInput}
              />
            </View>
            {saving && !eligible.length ? (
              <ActivityIndicator style={{ flex: 1 }} color={teacherColors.primary} />
            ) : (
              <FlatList
                data={filteredStudents}
                keyExtractor={(item) => item.id}
                contentContainerStyle={filteredStudents.length ? undefined : styles.emptyList}
                renderItem={({ item }) => {
                  const checked = selected.includes(item.id);
                  const name = `${item.first_name} ${item.last_name}`.trim() || item.username;
                  return (
                    <Pressable
                      onPress={() =>
                        setSelected((current) =>
                          checked ? current.filter((id) => id !== item.id) : [...current, item.id],
                        )
                      }
                      style={styles.pickRow}
                    >
                      <MaterialIcons
                        name={checked ? 'check-box' : 'check-box-outline-blank'}
                        size={24}
                        color={checked ? teacherColors.primary : teacherColors.inkSubtle}
                      />
                      <View style={styles.studentCopy}>
                        <Text style={styles.studentName}>{name}</Text>
                        <Text style={styles.studentMeta}>{studentLabel(item)}</Text>
                      </View>
                    </Pressable>
                  );
                }}
                ListEmptyComponent={
                  <View style={styles.empty}>
                    <Text style={styles.emptyTitle}>No eligible students</Text>
                    <Text style={styles.emptyText}>All available students may already be enrolled.</Text>
                  </View>
                }
              />
            )}
            <Pressable
              disabled={!selected.length || saving}
              onPress={addStudents}
              style={[styles.confirmButton, (!selected.length || saving) && styles.disabled]}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.addText}>
                  ADD {selected.length || ''} STUDENT{selected.length === 1 ? '' : 'S'}
                </Text>
              )}
            </Pressable>
          </View>
        </SheetBackdrop>
      </Modal>

      {/* Create / Edit Module Modal */}
      <Modal animationType="slide" transparent visible={showAddModule} onRequestClose={() => setShowAddModule(false)}>
        <SheetBackdrop style={styles.overlay}>
          <FormSheet style={[styles.sheet, { height: 'auto', paddingBottom: 36 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>{editingModuleId ? 'Rename Module' : 'Create New Module'}</Text>
                <Text style={styles.sheetSubtitle}>
                  {editingModuleId ? 'Update the module title.' : 'Add a new learning module to this topic.'}
                </Text>
              </View>
              <Pressable
                onPress={() => setShowAddModule(false)}
                accessibilityRole="button"
                accessibilityLabel="Close panel"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={23} color={teacherColors.inkMuted} />
              </Pressable>
            </View>
            <View style={[styles.search, { marginBottom: 15 }]}>
              <MaterialIcons name="edit" size={20} color={teacherColors.inkSubtle} />
              <TextInput
                placeholder="Module Title (e.g. Week 1: Introduction)"
                placeholderTextColor={teacherColors.inkSubtle}
                value={newModuleTitle}
                onChangeText={setNewModuleTitle}
                style={styles.searchInput}
                autoFocus
              />
            </View>
            {!editingModuleId && (
              <Pressable
                onPress={() => setPublishImmediately(!publishImmediately)}
                style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 20, paddingHorizontal: 4 }}
              >
                <MaterialIcons
                  name={publishImmediately ? 'check-box' : 'check-box-outline-blank'}
                  size={22}
                  color={publishImmediately ? teacherColors.success : teacherColors.inkSubtle}
                />
                <Text style={{ marginLeft: 8, fontSize: 13, color: teacherColors.ink, fontWeight: '700' }}>
                  Publish immediately (visible to students)
                </Text>
              </Pressable>
            )}
            <Pressable
              disabled={!newModuleTitle.trim() || creatingModule}
              onPress={handleSaveModule}
              style={[styles.confirmButton, (!newModuleTitle.trim() || creatingModule) && styles.disabled]}
            >
              {creatingModule ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.addText}>{editingModuleId ? 'Save module title' : 'Create module'}</Text>
              )}
            </Pressable>
          </FormSheet>
        </SheetBackdrop>
      </Modal>

      {/* Add Lesson Item Sheet */}
      {/* Keep mounted and sequence child modal opens through onDismiss so iOS
          finishes dismissing this native modal before presenting the next one. */}
      <Modal
        animationType="fade"
        transparent
        visible={showAddItem}
        onRequestClose={() => closeAddItemThen()}
        onDismiss={flushPendingAddAction}
      >
        <SheetBackdrop style={styles.overlay}>
          <FormSheet style={[styles.sheet, { height: 'auto', paddingBottom: 32 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Add content</Text>
              </View>
              <Pressable
                onPress={() => closeAddItemThen()}
                accessibilityRole="button"
                accessibilityLabel="Close panel"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={23} color={teacherColors.inkMuted} />
              </Pressable>
            </View>

            <Pressable
              onPress={() => closeAddItemThen(() => { setAILessonError(''); setShowAILessonModal(true); })}
              style={styles.addItemSheetOptionAI}
            >
              <MaterialIcons name="auto-awesome" size={24} color={teacherColors.aiViolet} />
              <View style={{ marginLeft: 14, flex: 1 }}>
                <Text style={styles.addItemSheetOptionTitle}>AI lesson draft</Text>
                <Text style={styles.addItemSheetOptionSub}>
                  Generate, review, and approve.
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => { const mId = addItemModuleId; closeAddItemThen(() => openGenerateQuizForModule(mId)); }}
              style={styles.addItemSheetOptionAI}
            >
              <MaterialIcons name="quiz" size={24} color={teacherColors.aiViolet} />
              <View style={{ marginLeft: 14, flex: 1 }}>
                <Text style={styles.addItemSheetOptionTitle}>AI homework quiz draft</Text>
                <Text style={styles.addItemSheetOptionSub}>
                  For Homework / Quest Library (separate from Skill Tree & BKT mastery).
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => closeAddItemThen(() => openNewNoteModal())}
              style={[styles.addItemSheetOption, { borderBottomWidth: 0 }]}
            >
              <MaterialIcons name="description" size={23} color={teacherColors.primary} />
              <View style={{ marginLeft: 14, flex: 1 }}>
                <Text style={styles.addItemSheetOptionTitle}>Lesson Note</Text>
                <Text style={styles.addItemSheetOptionSub}>Write or paste Markdown lesson notes.</Text>
              </View>
            </Pressable>
          </FormSheet>
        </SheetBackdrop>
      </Modal>

      {/* Lesson Note Viewer / Editor + Non-Disruptive AI Draft Clone */}
      <Modal animationType="slide" transparent visible={showNoteEditor} onRequestClose={() => setShowNoteEditor(false)}>
        <SheetBackdrop style={styles.overlay}>
          <View style={[styles.sheet, { height: '92%', paddingBottom: 24 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>{editingNoteItem ? 'Lesson Note & AI Co-Pilot' : 'New Lesson Note'}</Text>
                <Text style={styles.sheetSubtitle}>
                  {editingNoteItem
                    ? editingNoteItem.status === 'published'
                      ? 'LIVE to students · Asking AI to adjust creates a safe pending draft copy.'
                      : 'Edit lesson content.'
                    : 'Write lesson content for your students (Markdown & LaTeX supported).'}
                </Text>
              </View>
              <Pressable
                onPress={() => setShowNoteEditor(false)}
                accessibilityRole="button"
                accessibilityLabel="Close panel"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={23} color={teacherColors.inkMuted} />
              </Pressable>
            </View>

            <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {editingNoteItem && (
                <View style={styles.copilotPanel}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                    <MaterialIcons name="auto-awesome" size={17} color={teacherColors.aiViolet} />
                    <Text style={styles.copilotPanelTitle}>Refine with SINAG AI (Creates Pending Draft)</Text>
                  </View>
                  <Text style={{ fontSize: 11, color: teacherColors.aiViolet, marginBottom: 8, lineHeight: 16 }}>
                    Students keep reading the live version uninterrupted while you adjust and approve the new AI draft copy.
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {LESSON_QUICK_CHIPS.map((chip) => (
                        <Pressable
                          key={chip}
                          disabled={cloningWithAI}
                          onPress={() => handleRefinePublishedLessonAsDraftClone(chip)}
                          style={styles.quickChip}
                        >
                          <Text style={styles.quickChipText}>{chip}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                    <TextInput
                      style={[styles.copilotInput, { flex: 1 }]}
                      value={noteAiPrompt}
                      onChangeText={setNoteAiPrompt}
                      placeholder="Ask AI to customize this lesson for your class..."
                      placeholderTextColor={teacherColors.inkSubtle}
                      multiline
                    />
                    <Pressable
                      disabled={!noteAiPrompt.trim() || cloningWithAI}
                      onPress={() => handleRefinePublishedLessonAsDraftClone()}
                      style={[styles.askAiBtn, (!noteAiPrompt.trim() || cloningWithAI) && { opacity: 0.5 }]}
                    >
                      {cloningWithAI ? (
                        <ActivityIndicator color="#FFF" size="small" />
                      ) : (
                        <MaterialIcons name="send" size={18} color="#FFF" />
                      )}
                    </Pressable>
                  </View>
                </View>
              )}

              <TextInput
                placeholder="Title (e.g. Parts of a Fraction)"
                placeholderTextColor={teacherColors.inkSubtle}
                value={noteTitle}
                onChangeText={setNoteTitle}
                editable={!editingNoteItem || editingNoteItem.type === 'note'}
                style={styles.noteTitleInput}
              />

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <Text style={styles.configLabel}>CONTENT</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pressable
                    onPress={() => setNoteViewMode('preview')}
                    style={[styles.togglePill, noteViewMode === 'preview' && styles.togglePillActive]}
                  >
                    <Text style={[styles.togglePillText, noteViewMode === 'preview' && styles.togglePillTextActive]}>
                      Student Preview
                    </Text>
                  </Pressable>
                  {(!editingNoteItem || editingNoteItem.type === 'note') && (
                    <Pressable
                      onPress={() => setNoteViewMode('edit')}
                      style={[styles.togglePill, noteViewMode === 'edit' && styles.togglePillActive]}
                    >
                      <Text style={[styles.togglePillText, noteViewMode === 'edit' && styles.togglePillTextActive]}>
                        Edit Markdown
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>

              {noteViewMode === 'preview' ? (
                <View style={styles.previewContainer}>
                  <TeacherMarkdownPreview content={noteContent} />
                </View>
              ) : (
                <TextInput
                  placeholder="Write your lesson content here... (Markdown supported)"
                  placeholderTextColor={teacherColors.inkSubtle}
                  value={noteContent}
                  onChangeText={setNoteContent}
                  multiline
                  textAlignVertical="top"
                  style={styles.markdownEditorInput}
                />
              )}
              <View style={{ height: 16 }} />
            </ScrollView>

            {(!editingNoteItem || editingNoteItem.type === 'note') && (
              <Pressable
                disabled={!noteTitle.trim() || savingNote}
                onPress={handleSaveNote}
                style={[styles.confirmButton, (!noteTitle.trim() || savingNote) && styles.disabled]}
              >
                {savingNote ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.addText}>{editingNoteItem ? 'SAVE CHANGES' : 'SAVE & PUBLISH NOTE'}</Text>
                )}
              </Pressable>
            )}
          </View>
        </SheetBackdrop>
      </Modal>

      {/* Initial Generate AI Lesson Modal */}
      <Modal animationType="slide" transparent visible={showAILessonModal} onRequestClose={() => setShowAILessonModal(false)}>
        <SheetBackdrop style={styles.overlay}>
          <FormSheet style={[styles.sheet, { height: 'auto', paddingBottom: 36 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Draft Lesson with SINAG AI</Text>
                <Text style={styles.sheetSubtitle}>
                  {generatingAILesson
                    ? 'Drafting a DepEd MATATAG-grounded lesson...'
                    : 'Add optional instructions. You can chat with AI to adjust the draft before approving.'}
                </Text>
              </View>
              <Pressable
                disabled={generatingAILesson}
                onPress={() => setShowAILessonModal(false)}
                accessibilityRole="button"
                accessibilityLabel="Close panel"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={23} color={teacherColors.inkMuted} />
              </Pressable>
            </View>
            {aiLessonError ? (
              <Text accessibilityRole="alert" style={{ color: teacherColors.danger, paddingHorizontal: 4, paddingBottom: 10, fontSize: 13, fontWeight: '700' }}>
                {aiLessonError}
              </Text>
            ) : null}

            <View style={{ marginBottom: 14 }}>
              <TextInput
                placeholder="Optional teacher focus (e.g. Include jeepney fare & palengke discount examples, keep reading level accessible)..."
                placeholderTextColor={teacherColors.inkSubtle}
                value={aiLessonFocus}
                onChangeText={setAiLessonFocus}
                style={styles.focusTextarea}
                multiline
                textAlignVertical="top"
              />
            </View>

            <Pressable
              disabled={generatingAILesson}
              onPress={handleGenerateAILesson}
              style={[styles.confirmButton, { backgroundColor: teacherColors.aiViolet }, generatingAILesson && styles.disabled]}
            >
              {generatingAILesson ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addText}>GENERATE LESSON DRAFT</Text>}
            </Pressable>
          </FormSheet>
        </SheetBackdrop>
      </Modal>

      {/* AI Lesson Co-Pilot Review & Approval Studio */}
      <Modal animationType="slide" transparent visible={showReviewAILesson} onRequestClose={() => setShowReviewAILesson(false)}>
        <SheetBackdrop style={styles.overlay}>
          <View style={[styles.sheet, { height: '95%', paddingBottom: 22 }]}>
            <View style={styles.studioApprovalBanner}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sheetTitle, { color: teacherColors.warning, fontSize: 18 }]}>AI Lesson Co-Pilot Studio</Text>
                <Text style={{ fontSize: 11, color: teacherColors.warning, fontWeight: '700', marginTop: 2 }}>
                  Pending Teacher Approval
                  {formatCreatedAt(reviewItem?.created_at) ? ` · Created ${formatCreatedAt(reviewItem?.created_at)}` : ''}
                  {' · Hidden from students until you click Approve & Publish'}
                </Text>
              </View>
              <Pressable
                onPress={() => setShowReviewAILesson(false)}
                accessibilityRole="button"
                accessibilityLabel="Close panel"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={23} color={teacherColors.warning} />
              </Pressable>
            </View>

            {aiLessonNotice ? (
              <View style={styles.noticeBanner}>
                <MaterialIcons name="check-circle" size={16} color={teacherColors.success} />
                <Text style={styles.noticeBannerText}>{aiLessonNotice}</Text>
              </View>
            ) : null}
            {aiLessonError ? (
              <View style={styles.errorBannerBox}>
                <Text accessibilityRole="alert" style={styles.errorBannerText}>{aiLessonError}</Text>
              </View>
            ) : null}

            <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* Conversational AI Refinement Box */}
              <View style={styles.copilotPanel}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <MaterialIcons name="auto-awesome" size={18} color={teacherColors.aiViolet} />
                    <Text style={styles.copilotPanelTitle}>Talk to SINAG AI to Adjust Draft</Text>
                  </View>
                  {reviewHistory.length > 0 && (
                    <Pressable disabled={refiningAILesson} onPress={handleUndoAILessonInStudio} style={styles.undoBtn}>
                      <MaterialIcons name="undo" size={14} color={teacherColors.aiViolet} />
                      <Text style={styles.undoBtnText}>Undo ({reviewHistory.length})</Text>
                    </Pressable>
                  )}
                </View>

                {reviewHistory.length > 0 && (
                  <View style={{ marginBottom: 8, gap: 4 }}>
                    {reviewHistory.slice(-2).map((turn: any, idx: number) => (
                      <View key={idx} style={styles.historyBubble}>
                        <Text style={styles.historyPrompt}>You: “{turn.instruction}”</Text>
                        {turn.change_summary ? <Text style={styles.historyReply}>AI: {turn.change_summary}</Text> : null}
                      </View>
                    ))}
                  </View>
                )}

                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {LESSON_QUICK_CHIPS.map((chip) => (
                      <Pressable
                        key={chip}
                        disabled={refiningAILesson}
                        onPress={() => handleRefineAILessonInStudio(chip)}
                        style={styles.quickChip}
                      >
                        <Text style={styles.quickChipText}>{chip}</Text>
                      </Pressable>
                    ))}
                  </View>
                </ScrollView>

                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                  <TextInput
                    style={[styles.copilotInput, { flex: 1 }]}
                    value={copilotPrompt}
                    onChangeText={setCopilotPrompt}
                    placeholder="Tell AI what to change (e.g. Add 2 more worked examples with negative integers)..."
                    placeholderTextColor={teacherColors.inkSubtle}
                    multiline
                  />
                  <Pressable
                    disabled={!copilotPrompt.trim() || refiningAILesson}
                    onPress={() => handleRefineAILessonInStudio()}
                    style={[styles.askAiBtn, (!copilotPrompt.trim() || refiningAILesson) && { opacity: 0.5 }]}
                  >
                    {refiningAILesson ? (
                      <ActivityIndicator color="#FFF" size="small" />
                    ) : (
                      <MaterialIcons name="send" size={18} color="#FFF" />
                    )}
                  </Pressable>
                </View>
              </View>

              <Text style={styles.configLabel}>LESSON TITLE</Text>
              <TextInput
                placeholder="Lesson Title"
                value={reviewTitle}
                onChangeText={setReviewTitle}
                style={styles.studioTitleInput}
              />

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <Text style={styles.configLabel}>LESSON BODY</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pressable
                    onPress={() => setReviewViewMode('preview')}
                    style={[styles.togglePill, reviewViewMode === 'preview' && styles.togglePillActive]}
                  >
                    <Text style={[styles.togglePillText, reviewViewMode === 'preview' && styles.togglePillTextActive]}>
                      Student Preview
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setReviewViewMode('edit')}
                    style={[styles.togglePill, reviewViewMode === 'edit' && styles.togglePillActive]}
                  >
                    <Text style={[styles.togglePillText, reviewViewMode === 'edit' && styles.togglePillTextActive]}>
                      Edit Markdown
                    </Text>
                  </Pressable>
                </View>
              </View>

              {reviewViewMode === 'preview' ? (
                <View style={styles.previewContainer}>
                  <TeacherMarkdownPreview content={reviewContent} />
                </View>
              ) : (
                <TextInput
                  value={reviewContent}
                  onChangeText={setReviewContent}
                  multiline
                  textAlignVertical="top"
                  style={styles.markdownEditorInput}
                />
              )}
              <View style={{ height: 18 }} />
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 8, paddingTop: 10 }}>
              <Pressable
                disabled={approvingAILesson || refiningAILesson}
                onPress={handleRejectAILesson}
                style={[styles.confirmButton, { flex: 0.8, backgroundColor: teacherColors.dangerSoft, marginTop: 0 }]}
              >
                <Text style={[styles.addText, { color: teacherColors.danger }]}>REJECT</Text>
              </Pressable>
              <Pressable
                disabled={approvingAILesson || refiningAILesson}
                onPress={handleSaveAILessonDraft}
                style={[styles.confirmButton, { flex: 1, backgroundColor: teacherColors.primarySoft, marginTop: 0 }]}
              >
                <Text style={[styles.addText, { color: teacherColors.primary }]}>SAVE DRAFT</Text>
              </Pressable>
              <Pressable
                disabled={approvingAILesson || refiningAILesson}
                onPress={handleApproveAILesson}
                style={[
                  styles.confirmButton,
                  { flex: 1.5, backgroundColor: teacherColors.success, marginTop: 0 },
                  (approvingAILesson || refiningAILesson) && styles.disabled,
                ]}
              >
                {approvingAILesson ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addText}>APPROVE & PUBLISH</Text>}
              </Pressable>
            </View>
          </View>
        </SheetBackdrop>
      </Modal>

      {/* Resource Link Editor */}
      <Modal animationType="slide" transparent visible={showResourceEditor} onRequestClose={() => setShowResourceEditor(false)}>
        <SheetBackdrop style={styles.overlay}>
          <FormSheet style={[styles.sheet, { height: 'auto', paddingBottom: 40 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>{editingResourceId ? 'Edit Resource Link' : 'Add Resource Link'}</Text>
                <Text style={styles.sheetSubtitle}>Attach a link to a video, document, or webpage.</Text>
              </View>
              <Pressable
                onPress={() => setShowResourceEditor(false)}
                accessibilityRole="button"
                accessibilityLabel="Close panel"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={23} color={teacherColors.inkMuted} />
              </Pressable>
            </View>

            <View style={{ marginBottom: 15 }}>
              <TextInput
                placeholder="Resource Title (e.g., Intro Video)"
                placeholderTextColor={teacherColors.inkSubtle}
                value={resourceTitle}
                onChangeText={setResourceTitle}
                style={styles.modalUnderlineInput}
              />
              {Platform.OS === 'web' && <Pressable style={styles.confirmButton} onPress={() => {
                const input = document.createElement('input');
                input.type = 'file'; input.accept = '.pdf,.doc,.docx';
                input.onchange = () => {
                  const file = input.files?.[0];
                  if (file) { setResourceFile(file); if (!resourceTitle) setResourceTitle(file.name); }
                };
                input.click();
              }}><Text>{resourceFile ? resourceFile.name : 'Upload PDF or Word document'}</Text></Pressable>}
              <TextInput
                placeholder="https://..."
                placeholderTextColor={teacherColors.inkSubtle}
                value={resourceUrl}
                onChangeText={setResourceUrl}
                autoCapitalize="none"
                keyboardType="url"
                style={styles.modalUnderlineInput}
              />
            </View>

            <Pressable
              disabled={!resourceTitle.trim() || (!resourceUrl.trim() && !resourceFile) || savingResource}
              onPress={handleSaveResource}
              style={[
                styles.confirmButton,
                { backgroundColor: teacherColors.success },
                (!resourceTitle.trim() || (!resourceUrl.trim() && !resourceFile) || savingResource) && styles.disabled,
              ]}
            >
              {savingResource ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.addText}>{editingResourceId ? 'SAVE CHANGES' : 'SAVE & PUBLISH'}</Text>
              )}
            </Pressable>
          </FormSheet>
        </SheetBackdrop>
      </Modal>

      {/* Link Existing Activity Modal */}
      <ChoiceSheetHostModal animationType="slide" transparent visible={showActivityLinker} onRequestClose={() => setShowActivityLinker(false)}>
        <SheetBackdrop style={styles.overlay}>
          <View style={[styles.sheet, { height: 'auto', maxHeight: '82%', paddingBottom: 36 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Link Quiz / Activity</Text>
                <Text style={styles.sheetSubtitle}>Select an approved quiz or DepEd starter quest to embed in this module.</Text>
              </View>
              <Pressable
                onPress={() => setShowActivityLinker(false)}
                accessibilityRole="button"
                accessibilityLabel="Close panel"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={23} color={teacherColors.inkMuted} />
              </Pressable>
            </View>

            <View style={{ marginBottom: 15 }}>
              <TextInput
                placeholder="Activity Title (e.g., Module Check Quiz)"
                placeholderTextColor={teacherColors.inkSubtle}
                value={activityTitle}
                onChangeText={setActivityTitle}
                style={styles.modalUnderlineInput}
              />
              <CompactChoiceField
                label="SELECT AVAILABLE QUEST"
                value={activityQuestId}
                options={activityQuestOptions}
                loading={questsLoading}
                placeholder="Choose an approved quiz or starter quest…"
                sheetTitle="Select Quest for Module"
                sheetSubtitle={`Grade ${classroom.grade_level} approved quizzes & starter activities`}
                searchPlaceholder="Search quests by title or topic…"
                emptyTitle="No available quests yet"
                emptyMessage={`No available Grade ${classroom.grade_level} quests yet. Use "AI-Generated Quiz" to draft one!`}
                onChange={(id) => {
                  setActivityQuestId(id);
                  const picked = availableQuests.find((q) => q.id === id);
                  if (picked && !activityTitle.trim()) {
                    setActivityTitle(`Activity: ${picked.name}`);
                  }
                }}
              />
            </View>

            <Pressable
              disabled={!activityQuestId || savingActivity}
              onPress={handleCreateActivity}
              style={[styles.confirmButton, (!activityQuestId || savingActivity) && styles.disabled]}
            >
              {savingActivity ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addText}>LINK & PUBLISH TO MODULE</Text>}
            </Pressable>
          </View>
        </SheetBackdrop>
      </ChoiceSheetHostModal>

      {/* Poll Creator / Editor */}
      <Modal animationType="slide" transparent visible={showPollCreator} onRequestClose={() => setShowPollCreator(false)}>
        <SheetBackdrop style={styles.overlay}>
          <FormSheet style={[styles.sheet, { height: 'auto', paddingBottom: 36 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>{editingPollId ? 'Edit Formative Poll' : 'Create Formative Poll'}</Text>
                <Text style={styles.sheetSubtitle}>Ask a quick check-in question to gauge understanding.</Text>
              </View>
              <Pressable
                onPress={() => {
                  setPollError('');
                  setShowPollCreator(false);
                }}
                accessibilityRole="button"
                accessibilityLabel="Close panel"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={23} color={teacherColors.inkMuted} />
              </Pressable>
            </View>

            {pollError ? (
              <View style={styles.errorBannerBox}>
                <Text accessibilityRole="alert" style={styles.errorBannerText}>{pollError}</Text>
              </View>
            ) : null}

            <View style={{ marginBottom: 15 }}>
              <TextInput
                placeholder="Poll Title (e.g., Quick Concept Check)"
                placeholderTextColor={teacherColors.inkSubtle}
                value={pollTitle}
                onChangeText={(text) => {
                  setPollTitle(text);
                  if (pollError) setPollError('');
                }}
                style={[styles.modalUnderlineInput, { fontWeight: '700' }]}
              />
              <TextInput
                placeholder="What is your question?"
                placeholderTextColor={teacherColors.inkSubtle}
                value={pollQuestion}
                onChangeText={(text) => {
                  setPollQuestion(text);
                  if (pollError) setPollError('');
                }}
                multiline
                style={styles.modalUnderlineInput}
              />

              <Text style={styles.configLabel}>OPTIONS:</Text>
              {pollOptions.map((opt, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                  <MaterialIcons name="radio-button-unchecked" size={18} color={teacherColors.inkSubtle} style={{ marginRight: 8 }} />
                  <TextInput
                    placeholder={`Option ${i + 1}`}
                    placeholderTextColor={teacherColors.inkSubtle}
                    value={opt}
                    onChangeText={(text) => {
                      const newOpts = [...pollOptions];
                      newOpts[i] = text;
                      setPollOptions(newOpts);
                      if (pollError) setPollError('');
                    }}
                    style={{
                      flex: 1,
                      fontSize: 14,
                      color: teacherColors.ink,
                      borderBottomWidth: 1,
                      borderColor: teacherColors.border,
                      paddingVertical: 6,
                    }}
                  />
                  {pollOptions.length > 2 && (
                    <Pressable onPress={() => setPollOptions(pollOptions.filter((_, idx) => idx !== i))} style={{ padding: 4 }}>
                      <MaterialIcons name="close" size={16} color={teacherColors.danger} />
                    </Pressable>
                  )}
                </View>
              ))}
              {pollOptions.length < 5 && (
                <Pressable onPress={() => setPollOptions([...pollOptions, ''])} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
                  <MaterialIcons name="add" size={16} color={teacherColors.primary} />
                  <Text style={{ color: teacherColors.primary, fontSize: 12, fontWeight: '800', marginLeft: 4 }}>Add Option</Text>
                </Pressable>
              )}
            </View>

            <Pressable
              disabled={savingPoll}
              onPress={handleSavePoll}
              style={[
                styles.confirmButton,
                { backgroundColor: teacherColors.warning },
                (!pollTitle.trim() || !pollQuestion.trim() || pollOptions.filter((o) => o.trim()).length < 2 || savingPoll) && styles.disabled,
              ]}
            >
              {savingPoll ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.addText}>{editingPollId ? 'SAVE POLL CHANGES' : 'CREATE & PUBLISH'}</Text>
              )}
            </Pressable>
          </FormSheet>
        </SheetBackdrop>
      </Modal>

      {/* Multi-Question AI Quiz Generator Modal */}
      <ChoiceSheetHostModal
        animationType="slide"
        transparent
        visible={showGenerateModal}
        onDismiss={flushPendingGenerateAction}
        onRequestClose={() => closeGenerateModalThen()}
      >
        <SheetBackdrop style={styles.overlay}>
          <View style={[styles.sheet, { height: '90%' }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Generate AI Quiz Draft</Text>
                <Text style={styles.sheetSubtitle}>
                  {quizTargetModule
                    ? `Target module: "${quizTargetModule.title}" · Publishes only after your approval.`
                    : 'Enters your AI Review Queue so you can chat with AI, edit, and approve before assigning.'}
                </Text>
              </View>
              <Pressable
                onPress={() => closeGenerateModalThen()}
                accessibilityRole="button"
                accessibilityLabel="Close panel"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={23} color={teacherColors.inkMuted} />
              </Pressable>
            </View>

            <ScrollView ref={generateScrollRef} style={{ flex: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {!!quizGenError && (
                <View style={styles.errorBannerBox}>
                  <Text accessibilityRole="alert" style={styles.errorBannerText}>{quizGenError}</Text>
                </View>
              )}

              {!!quizGenSuccess && (
                <View style={styles.quizSuccessBox}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <MaterialIcons name="check-circle" size={20} color={teacherColors.success} />
                    <Text style={styles.quizSuccessTitle}>{quizGenSuccess.title}</Text>
                  </View>
                  <Text style={styles.quizSuccessNote}>{quizGenSuccess.note}</Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                    {reviewQueueRoute ? (
                      <Pressable
                        onPress={() => closeGenerateModalThen(() => router.push(reviewQueueRoute as any))}
                        style={[styles.confirmButton, { flex: 1, height: 42, marginTop: 0, backgroundColor: teacherColors.aiViolet }]}
                      >
                        <Text style={[styles.addText, { fontSize: 12.5 }]}>Review & Chat Now</Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => setQuizGenSuccess(null)}
                      style={[styles.confirmButton, { flex: reviewQueueRoute ? 0.75 : 1, height: 42, marginTop: 0, backgroundColor: teacherColors.surface, borderWidth: 1, borderColor: teacherColors.border }]}
                    >
                      <Text style={[styles.addText, { fontSize: 12.5, color: teacherColors.ink }]}>Generate Another</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              <Text style={styles.configLabel}>STEP 1 · CHOOSE QUIZ GENERATION MODE</Text>
              <View style={{flexDirection:'row',gap:8,marginBottom:14}}>
                {[false,true].map(adaptive=>{
                  const active = tieredDraft === adaptive;
                  return (
                    <Pressable
                      key={String(adaptive)}
                      accessibilityRole="radio"
                      accessibilityState={{selected:active}}
                      onPress={()=>{ setTieredDraft(adaptive); setQuizGenError(''); setQuizGenSuccess(null); }}
                      style={[styles.choiceChip, active && styles.choiceChipActive]}
                    >
                      <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                        {adaptive?'Generate tiered pool':'Fixed quiz'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ marginBottom: 14 }}>
                <CompactChoiceField
                  label="STEP 2 · DEPED CURRICULUM SKILL (TOPIC)"
                  value={selectedSkill}
                  options={skillChoiceOptions}
                  loading={skillChoiceOptions.length === 0 && !quizTargetModule}
                  disabled={generating}
                  locked={Boolean(quizTargetModule)}
                  lockedNote={
                    quizTargetModule
                      ? `Bound to module "${quizTargetModule.title}"`
                      : undefined
                  }
                  placeholder={`Choose a Grade ${classroom.grade_level} curriculum topic…`}
                  actionLabel={selectedSkill ? 'Change' : 'Choose topic'}
                  sheetTitle={`Select Grade ${classroom.grade_level} Curriculum Topic`}
                  sheetSubtitle="Grouped by term. Cancelling keeps your current selection and draft settings intact."
                  searchPlaceholder={`Search Grade ${classroom.grade_level} topics…`}
                  notice={topicChangeNotice}
                  onChange={(nextId) => {
                    setTopicChangeNotice('');
                    setQuizGenError('');
                    setQuizGenSuccess(null);
                    setSelectedSkill(nextId);
                  }}
                />
              </View>

              {tieredDraft&&<TeacherTieredPool key={`${viewerId}:${classId}`} api={api} ownerId={viewerId} classId={classId} skillId={selectedSkill} moduleId={quizTargetModule?.id} onVisualModeInvalidated={(_mode, msg)=>setTopicChangeNotice(msg)} onReview={()=>{refreshReviewSummary();closeGenerateModalThen(()=>{if(reviewQueueRoute)router.push(reviewQueueRoute as any);});}}/>}
              {!tieredDraft&&<>
              <Text style={styles.configLabel}>NUMBER OF QUESTIONS ({MIN_QUIZ_QUESTIONS}–{MAX_QUIZ_QUESTIONS})</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                {QUIZ_COUNT_PRESETS.map((cnt) => {
                  const active = quizQuestionCount === cnt;
                  return (
                    <Pressable
                      key={cnt}
                      disabled={generating}
                      onPress={() => {
                        setQuizQuestionCountInput(String(cnt));
                        setQuizGenError('');
                      }}
                      style={[styles.countPresetChip, active && styles.choiceChipActive]}
                    >
                      <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                        {cnt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.customCountRow}>
                <Text style={styles.customCountLabel}>Custom amount</Text>
                <View style={styles.customCountControls}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Decrease question count"
                    disabled={generating || (quizQuestionCount !== null && quizQuestionCount <= MIN_QUIZ_QUESTIONS)}
                    onPress={() => {
                      const base = quizQuestionCount ?? MIN_QUIZ_QUESTIONS;
                      const next = Math.max(MIN_QUIZ_QUESTIONS, base - 1);
                      setQuizQuestionCountInput(String(next));
                      setQuizGenError('');
                    }}
                    style={[
                      styles.stepperBtn,
                      (generating || (quizQuestionCount !== null && quizQuestionCount <= MIN_QUIZ_QUESTIONS)) && styles.disabled,
                    ]}
                  >
                    <MaterialIcons name="remove" size={18} color={teacherColors.ink} />
                  </Pressable>
                  <TextInput
                    accessibilityLabel="Custom number of questions"
                    value={quizQuestionCountInput}
                    onChangeText={(txt) => {
                      setQuizQuestionCountInput(txt.replace(/\s+/g, ''));
                      setQuizGenError('');
                    }}
                    editable={!generating}
                    keyboardType="number-pad"
                    maxLength={3}
                    placeholder="1–20"
                    placeholderTextColor={teacherColors.inkSubtle}
                    style={[
                      styles.customCountInput,
                      !!quizCountState.error && styles.customCountInputError,
                    ]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Increase question count"
                    disabled={generating || (quizQuestionCount !== null && quizQuestionCount >= MAX_QUIZ_QUESTIONS)}
                    onPress={() => {
                      const base = quizQuestionCount ?? 0;
                      const next = Math.min(MAX_QUIZ_QUESTIONS, Math.max(MIN_QUIZ_QUESTIONS, base + 1));
                      setQuizQuestionCountInput(String(next));
                      setQuizGenError('');
                    }}
                    style={[
                      styles.stepperBtn,
                      (generating || (quizQuestionCount !== null && quizQuestionCount >= MAX_QUIZ_QUESTIONS)) && styles.disabled,
                    ]}
                  >
                    <MaterialIcons name="add" size={18} color={teacherColors.ink} />
                  </Pressable>
                </View>
              </View>
              {!!quizCountState.error ? (
                <Text accessibilityRole="alert" style={styles.countTrapErrorText}>
                  {quizCountState.error}
                </Text>
              ) : quizQuestionCount !== null && quizQuestionCount > 10 ? (
                <Text style={styles.countHelperHintText}>
                  Generating {quizQuestionCount} questions takes a bit longer (~20–40s). Keep this window open until it finishes.
                </Text>
              ) : (
                <Text style={styles.countHelperText}>
                  Pick a quick preset or type any whole number from {MIN_QUIZ_QUESTIONS} to {MAX_QUIZ_QUESTIONS}.
                </Text>
              )}

              <Text style={styles.configLabel}>QUESTION FORMAT</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
                {([
                  { id: 'mixed', label: 'Mixed' },
                  { id: 'multiple_choice', label: 'Multiple Choice' },
                  { id: 'scaffolded', label: 'Scaffolded Steps' },
                ] as const).map((opt) => (
                  <Pressable
                    key={opt.id}
                    disabled={generating}
                    onPress={() => setQuizFormat(opt.id)}
                    style={[styles.choiceChip, quizFormat === opt.id && styles.choiceChipActive]}
                  >
                    <Text style={[styles.choiceChipText, quizFormat === opt.id && styles.choiceChipTextActive]}>{opt.label}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.countHelperText}>
                {quizFormat === 'scaffolded'
                  ? 'Every question will be broken into 2–3 guided step-by-step inputs.'
                  : quizFormat === 'multiple_choice'
                    ? 'Every question will have 4 choices with one exact correct option.'
                    : 'Balanced mix of multiple-choice and multi-step scaffolded questions.'}
              </Text>

              <Text style={styles.configLabel}>DIFFICULTY</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
                {([
                  { id: 'easy', label: 'Easy' },
                  { id: 'average', label: 'Average' },
                  { id: 'challenging', label: 'Challenging' },
                ] as const).map((opt) => (
                  <Pressable
                    key={opt.id}
                    disabled={generating}
                    onPress={() => setQuizDifficulty(opt.id)}
                    style={[styles.choiceChip, quizDifficulty === opt.id && styles.choiceChipActive]}
                  >
                    <Text style={[styles.choiceChipText, quizDifficulty === opt.id && styles.choiceChipTextActive]}>{opt.label}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.configLabel}>OPTIONAL TEACHER FOCUS / CONTEXT</Text>
              <TextInput
                value={quizFocus}
                onChangeText={setQuizFocus}
                placeholder="e.g. Include word problems on sari-sari store discounts and jeepney fares..."
                placeholderTextColor={teacherColors.inkSubtle}
                multiline
                style={styles.focusTextarea}
              />

              </>}
              <View style={{ height: 16 }} />
            </ScrollView>

            {!tieredDraft && (
              <>
                {!!quizGenError && (
                  <Text
                    numberOfLines={2}
                    style={{ fontSize: 11.5, fontWeight: '700', color: teacherColors.danger, marginTop: 6, textAlign: 'center' }}
                  >
                    {quizGenError}
                  </Text>
                )}
                <Pressable
                  disabled={(!selectedSkill && !quizTargetModule) || generating || quizQuestionCount === null}
                  onPress={generateQuiz}
                  style={[
                    styles.confirmButton,
                    { backgroundColor: teacherColors.aiViolet },
                    ((!selectedSkill && !quizTargetModule) || generating || quizQuestionCount === null) && styles.disabled,
                  ]}
                >
                  {generating ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <ActivityIndicator color="#FFFFFF" size="small" />
                      <Text style={styles.addText}>
                        GENERATING {quizQuestionCount} {quizQuestionCount === 1 ? 'QUESTION' : 'QUESTIONS'}…
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.addText}>
                      {quizQuestionCount !== null
                        ? `GENERATE ${quizQuestionCount}-QUESTION DRAFT`
                        : `ENTER ${MIN_QUIZ_QUESTIONS}–${MAX_QUIZ_QUESTIONS} QUESTIONS`}
                    </Text>
                  )}
                </Pressable>
              </>
            )}
          </View>
        </SheetBackdrop>
      </ChoiceSheetHostModal>

      {/* Student Profile Modal */}
      <Modal animationType="slide" transparent visible={showProfile} onRequestClose={() => setShowProfile(false)}>
        <SheetBackdrop style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Student Profile</Text>
                <Text style={styles.sheetSubtitle}>Learning progress & stats</Text>
              </View>
              <Pressable
                onPress={() => setShowProfile(false)}
                accessibilityRole="button"
                accessibilityLabel="Close panel"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={23} color={teacherColors.inkMuted} />
              </Pressable>
            </View>

            {profileLoading ? (
              <ActivityIndicator size="large" color={teacherColors.primary} style={{ flex: 1 }} />
            ) : viewingStudent ? (
              <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
                <View style={styles.profileHeader}>
                  <View style={[styles.avatar, { width: 52, height: 52, borderRadius: 18 }]}>
                    <Text style={[styles.avatarText, { fontSize: 18 }]}>
                      {viewingStudent.first_name?.[0] || viewingStudent.username[0]}
                    </Text>
                  </View>
                  <View style={{ marginLeft: 14, flex: 1 }}>
                    <Text style={{ fontSize: 18, fontWeight: '900', color: teacherColors.ink }}>
                      {viewingStudent.first_name} {viewingStudent.last_name}
                    </Text>
                    <Text style={{ fontSize: 13, color: teacherColors.inkMuted }}>
                      @{viewingStudent.username} {viewingStudent.student_id_number ? `· LRN ${viewingStudent.student_id_number}` : ''}
                    </Text>
                  </View>
                </View>

                <View style={[styles.statsRow, { flexWrap: 'wrap', gap: 10 }]}>
                  <View style={[styles.statBox, { minWidth: '45%' }]}>
                    <MaterialIcons name="stars" size={20} color={teacherColors.primary} />
                    <Text style={styles.statVal}>Lvl {viewingStudent.level}</Text>
                    <Text style={styles.statLabel}>{viewingStudent.current_xp} XP</Text>
                  </View>
                  <View style={[styles.statBox, { minWidth: '45%' }]}>
                    <MaterialIcons name="local-fire-department" size={20} color={teacherColors.warning} />
                    <Text style={styles.statVal}>{viewingStudent.login_streak}</Text>
                    <Text style={styles.statLabel}>Day Streak</Text>
                  </View>
                  <View style={[styles.statBox, { minWidth: '45%' }]}>
                    <MaterialIcons name="fact-check" size={20} color={teacherColors.aiViolet} />
                    <Text style={styles.statVal}>{viewingStudent.homework_completed ?? 0}/{viewingStudent.homework_assigned ?? 0}</Text>
                    <Text style={styles.statLabel}>Homework</Text>
                  </View>
                  <View style={[styles.statBox, { minWidth: '45%' }]}>
                    <MaterialIcons name="event" size={20} color={teacherColors.success} />
                    <Text style={styles.statVal}>
                      {viewingStudent.last_login_date ? new Date(viewingStudent.last_login_date).toLocaleDateString() : 'Never'}
                    </Text>
                    <Text style={styles.statLabel}>Last Active</Text>
                  </View>
                </View>

                <Text style={styles.sectionHeaderTitle}>Skill Mastery</Text>
                {viewingStudent.mastery_stats?.length > 0 ? (
                  viewingStudent.mastery_stats.map((m: any, idx: number) => (
                    <View key={idx} style={styles.masteryRow}>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={styles.skillName}>{m.skill_name}</Text>
                      </View>
                      <StudioBadge
                        label={m.is_mastered ? 'Mastered' : m.p_l < 0.4 ? 'Needs Help' : 'Learning'}
                        tone={m.is_mastered ? 'success' : m.p_l < 0.4 ? 'danger' : 'warning'}
                      />
                    </View>
                  ))
                ) : (
                  <Text style={{ color: teacherColors.inkSubtle, fontStyle: 'italic', marginTop: 10 }}>
                    No skills practiced yet.
                  </Text>
                )}
              </ScrollView>
            ) : null}
          </View>
        </SheetBackdrop>
      </Modal>

      {/* Teacher Activity Preview Modal (including Visual Math Engine Preview) */}
      <Modal
        animationType="slide"
        transparent
        visible={Boolean(previewingActivityItem)}
        onRequestClose={() => {
          setPreviewingActivityItem(null);
          setPreviewingQuest(null);
        }}
      >
        <SheetBackdrop style={styles.overlay}>
          <View style={[styles.sheet, { height: '88%' }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.sheetTitle}>{previewingActivityItem?.title || 'Activity Preview'}</Text>
                <Text style={styles.sheetSubtitle}>
                  {previewingQuest?.name || 'Teacher Preview · Problems, Visual Widgets & Expected Answers'}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  setPreviewingActivityItem(null);
                  setPreviewingQuest(null);
                }}
                accessibilityRole="button"
                accessibilityLabel="Close activity preview"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={23} color={teacherColors.inkMuted} />
              </Pressable>
            </View>

            {loadingActivityPreview ? (
              <ActivityIndicator size="large" color={teacherColors.primary} style={{ flex: 1 }} />
            ) : previewingQuest?.problems?.length ? (
              <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
                {previewingQuest.problems.map((prob: any, pIdx: number) => {
                  const hasVisualWidget = validWidget(prob.visual_widget_config);
                  return (
                    <View
                      key={prob.id || pIdx}
                      style={{
                        backgroundColor: teacherColors.surfaceSubtle,
                        borderRadius: 16,
                        padding: 14,
                        marginBottom: 14,
                        borderWidth: 1,
                        borderColor: teacherColors.border,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                        <Text style={{ fontSize: 11, fontWeight: '900', color: teacherColors.primary, letterSpacing: 0.5 }}>
                          QUESTION {pIdx + 1} OF {previewingQuest.problems.length}
                        </Text>
                        {hasVisualWidget && (
                          <StudioBadge
                            label={`VISUAL · ${String(prob.visual_widget_config.mode || '').toUpperCase()}`}
                            tone="primary"
                          />
                        )}
                      </View>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: teacherColors.ink, lineHeight: 20, marginBottom: 10 }}>
                        {prob.text}
                      </Text>
                      {hasVisualWidget && (
                        <View style={{ marginBottom: 10 }}>
                          <MathEngineView
                            stepKey={`preview:${prob.id || pIdx}`}
                            config={{ ...(prob.visual_widget_config as WidgetConfig), readonly: true }}
                          />
                        </View>
                      )}
                      {(prob.steps || []).map((st: any, sIdx: number) => (
                        <View
                          key={st.id || sIdx}
                          style={{
                            backgroundColor: '#FFFFFF',
                            borderRadius: 12,
                            padding: 10,
                            marginTop: 6,
                            borderWidth: 1,
                            borderColor: teacherColors.border,
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                            <Text style={{ fontSize: 10, fontWeight: '900', color: teacherColors.inkMuted }}>
                              STEP {sIdx + 1} ·{' '}
                              {st.step_type === 'multiple_choice'
                                ? 'MULTIPLE CHOICE'
                                : st.step_type === 'widget'
                                  ? 'VISUAL WIDGET'
                                  : 'TEXT / MATH INPUT'}
                            </Text>
                            {Boolean(st.expected_display) && (
                              <Text style={{ fontSize: 11, fontWeight: '800', color: teacherColors.success }}>
                                Expected: {st.expected_display}
                              </Text>
                            )}
                          </View>
                          <Text style={{ fontSize: 13, color: teacherColors.ink, lineHeight: 18 }}>{st.instruction}</Text>
                          {Array.isArray(st.options) && st.options.length > 0 && (
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                              {st.options.map((opt: string, oIdx: number) => (
                                <View
                                  key={oIdx}
                                  style={{
                                    paddingHorizontal: 8,
                                    paddingVertical: 4,
                                    borderRadius: 8,
                                    backgroundColor:
                                      opt === st.expected_display ? '#DCFCE7' : teacherColors.surfaceSubtle,
                                    borderWidth: 1,
                                    borderColor: opt === st.expected_display ? '#86EFAC' : teacherColors.border,
                                  }}
                                >
                                  <Text
                                    style={{
                                      fontSize: 11,
                                      fontWeight: opt === st.expected_display ? '800' : '600',
                                      color: opt === st.expected_display ? '#166534' : teacherColors.ink,
                                    }}
                                  >
                                    {opt}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          )}
                          {Array.isArray(st.hints) && st.hints.length > 0 && (
                            <View style={{ marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: teacherColors.borderSubtle }}>
                              <Text style={{ fontSize: 10, fontWeight: '800', color: teacherColors.inkMuted, marginBottom: 2 }}>
                                HINTS
                              </Text>
                              {st.hints.map((h: any, hIdx: number) => (
                                <Text key={h.id || hIdx} style={{ fontSize: 11.5, color: teacherColors.inkSecondary, lineHeight: 16 }}>
                                  {hIdx + 1}. {typeof h === 'string' ? h : h.hint_text}
                                </Text>
                              ))}
                            </View>
                          )}
                        </View>
                      ))}
                    </View>
                  );
                })}
              </ScrollView>
            ) : (
              <Text style={{ color: teacherColors.inkSubtle, fontStyle: 'italic', marginTop: 14 }}>
                No questions found in this activity.
              </Text>
            )}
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
              <Pressable
                onPress={() => setQuestToAssign(null)}
                accessibilityRole="button"
                accessibilityLabel="Close panel"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={23} color={teacherColors.inkMuted} />
              </Pressable>
            </View>
            <Text style={{ fontSize: 12, color: teacherColors.inkMuted, marginBottom: 14, lineHeight: 17 }}>
              Class Homework is graded and awards XP to students, without changing their Skill Tree BKT mastery.
            </Text>
            <Text style={{ fontSize: 14, color: teacherColors.ink, fontWeight: '800', marginBottom: 12 }}>
              When should this homework be due?
            </Text>

            <Pressable style={styles.pickRow} onPress={() => confirmAssign(1)}>
              <MaterialIcons name="event" size={22} color={teacherColors.primary} />
              <View style={styles.studentCopy}>
                <Text style={styles.studentName}>Tomorrow</Text>
                <Text style={styles.studentMeta}>Due in 24 hours</Text>
              </View>
            </Pressable>
            <Pressable style={styles.pickRow} onPress={() => confirmAssign(3)}>
              <MaterialIcons name="event" size={22} color={teacherColors.primary} />
              <View style={styles.studentCopy}>
                <Text style={styles.studentName}>In 3 days</Text>
                <Text style={styles.studentMeta}>Short assignment</Text>
              </View>
            </Pressable>
            <Pressable style={styles.pickRow} onPress={() => confirmAssign(7)}>
              <MaterialIcons name="event" size={22} color={teacherColors.primary} />
              <View style={styles.studentCopy}>
                <Text style={styles.studentName}>In 1 week (Recommended)</Text>
                <Text style={styles.studentMeta}>Standard weekly homework</Text>
              </View>
            </Pressable>
            <Pressable style={[styles.pickRow, { borderBottomWidth: 0 }]} onPress={() => confirmAssign(14)}>
              <MaterialIcons name="event" size={22} color={teacherColors.primary} />
              <View style={styles.studentCopy}>
                <Text style={styles.studentName}>In 2 weeks</Text>
                <Text style={styles.studentMeta}>Long-term assignment</Text>
              </View>
            </Pressable>
          </FormSheet>
        </SheetBackdrop>
      </Modal>

      {/* Clean Studio Module Item Actions Sheet */}
      <Modal
        animationType="slide"
        transparent
        visible={!!itemActionTarget}
        onRequestClose={() => closeItemActionThen()}
        onDismiss={flushPendingItemAction}
      >
        <SheetBackdrop style={styles.overlay}>
          <FormSheet style={[styles.sheet, { height: 'auto', paddingBottom: 32 }]}>
            {itemActionTarget && (() => {
              const { moduleId, item } = itemActionTarget;
              const isReviewable =
                item.status === 'pending_review' ||
                item.status === 'rejected' ||
                (item.type === 'ai_lesson' && item.status === 'draft');
              const canRefine =
                item.type === 'note' ||
                (item.type === 'ai_lesson' && item.status === 'published');
              return (
                <>
                  <View style={styles.sheetHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sheetTitle} numberOfLines={2}>{item.title}</Text>
                      <Text style={styles.sheetSubtitle}>Item actions & ordering</Text>
                    </View>
                    <Pressable
                      onPress={() => closeItemActionThen()}
                      accessibilityRole="button"
                      accessibilityLabel="Close item actions"
                      style={styles.closeBtn}
                    >
                      <MaterialIcons name="close" size={22} color={teacherColors.inkMuted} />
                    </Pressable>
                  </View>

                  {isReviewable ? (
                    <Pressable
                      style={styles.addItemSheetOptionAI}
                      onPress={() => closeItemActionThen(() => { void reopenAndOpenReviewStudio(item); })}
                    >
                      <MaterialIcons name="auto-awesome" size={21} color={teacherColors.aiViolet} style={{ marginRight: 12 }} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.addItemSheetOptionTitle, { color: teacherColors.aiViolet }]}>
                          Open AI Co-Pilot & Review Studio
                        </Text>
                        <Text style={styles.addItemSheetOptionSub}>Inspect, refine, or approve this draft</Text>
                      </View>
                    </Pressable>
                  ) : (
                    <Pressable
                      style={styles.addItemSheetOption}
                      onPress={() => closeItemActionThen(() => openExistingItem(item))}
                    >
                      <MaterialIcons
                        name={canRefine ? 'auto-awesome' : 'visibility'}
                        size={21}
                        color={canRefine ? teacherColors.aiViolet : teacherColors.primary}
                        style={{ marginRight: 12 }}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.addItemSheetOptionTitle}>
                          {canRefine
                            ? 'Preview, Edit, or Refine with AI'
                            : item.type === 'activity'
                              ? 'Preview Quiz Questions'
                              : 'Open / Edit Item'}
                        </Text>
                        <Text style={styles.addItemSheetOptionSub}>
                          {item.type === 'activity'
                            ? 'View all problems, choices & expected answers'
                            : 'View content or adjust details'}
                        </Text>
                      </View>
                    </Pressable>
                  )}

                  {!isReviewable && (
                    <Pressable
                      style={styles.addItemSheetOption}
                      onPress={() => closeItemActionThen(() => { void toggleItemPublish(moduleId, item); })}
                    >
                      <MaterialIcons
                        name={item.status === 'published' ? 'visibility-off' : 'publish'}
                        size={21}
                        color={item.status === 'published' ? teacherColors.warning : teacherColors.success}
                        style={{ marginRight: 12 }}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.addItemSheetOptionTitle}>
                          {item.status === 'published' ? 'Unpublish (Move to Draft)' : 'Publish Live to Students'}
                        </Text>
                        <Text style={styles.addItemSheetOptionSub}>Control visibility for enrolled learners</Text>
                      </View>
                    </Pressable>
                  )}

                  <Pressable
                    style={styles.addItemSheetOption}
                    onPress={() => closeItemActionThen(() => { void handleReorderItem(item.id, 'up'); })}
                  >
                    <MaterialIcons name="arrow-upward" size={21} color={teacherColors.inkSecondary} style={{ marginRight: 12 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.addItemSheetOptionTitle}>Move Up</Text>
                      <Text style={styles.addItemSheetOptionSub}>Show earlier in this module</Text>
                    </View>
                  </Pressable>

                  <Pressable
                    style={styles.addItemSheetOption}
                    onPress={() => closeItemActionThen(() => { void handleReorderItem(item.id, 'down'); })}
                  >
                    <MaterialIcons name="arrow-downward" size={21} color={teacherColors.inkSecondary} style={{ marginRight: 12 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.addItemSheetOptionTitle}>Move Down</Text>
                      <Text style={styles.addItemSheetOptionSub}>Show later in this module</Text>
                    </View>
                  </Pressable>

                  <Pressable
                    style={[styles.addItemSheetOption, { borderBottomWidth: 0 }]}
                    onPress={() => closeItemActionThen(() => confirmDeleteItem(item))}
                  >
                    <MaterialIcons name="delete-outline" size={21} color={teacherColors.danger} style={{ marginRight: 12 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.addItemSheetOptionTitle, { color: teacherColors.danger }]}>Delete Item</Text>
                      <Text style={styles.addItemSheetOptionSub}>Permanently remove from this module</Text>
                    </View>
                  </Pressable>
                </>
              );
            })()}
          </FormSheet>
        </SheetBackdrop>
      </Modal>

      {/* Bulk Live / Draft Content Selection Modal */}
      <Modal
        animationType="slide"
        transparent
        visible={showBulkPublishModal}
        onRequestClose={() => {
          if (!bulkPublishing) setShowBulkPublishModal(false);
        }}
      >
        <SheetBackdrop style={styles.overlay}>
          <FormSheet style={[styles.sheet, { maxHeight: '86%', paddingBottom: 22 }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Manage Live / Draft</Text>
                <Text style={styles.sheetSubtitle}>
                  Select modules or expand to pick specific lessons &amp; quizzes
                </Text>
              </View>
              <Pressable
                disabled={bulkPublishing}
                onPress={() => setShowBulkPublishModal(false)}
                accessibilityRole="button"
                accessibilityLabel="Close bulk visibility manager"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={22} color={teacherColors.inkMuted} />
              </Pressable>
            </View>

            {/* Modal Term Filter */}
            <View style={[styles.termFilterRow, { marginBottom: 10 }]}>
              {([
                { id: 'all', label: 'All' },
                { id: 1, label: 'Term 1' },
                { id: 2, label: 'Term 2' },
                { id: 3, label: 'Term 3' },
              ] as const).map((t) => {
                const active = bulkModalTerm === t.id;
                return (
                  <Pressable
                    key={String(t.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setBulkModalTerm(t.id)}
                    style={[styles.termFilterPill, active && styles.termFilterPillActive]}
                  >
                    <Text style={[styles.termFilterPillText, active && styles.termFilterPillTextActive]}>
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Quick Select Presets */}
            <View style={styles.bulkPresetRow}>
              <Pressable onPress={() => applyBulkPreset('all')} style={styles.bulkPresetChip}>
                <Text style={styles.bulkPresetChipText}>Select All</Text>
              </Pressable>
              <Pressable onPress={() => applyBulkPreset('drafts')} style={styles.bulkPresetChip}>
                <Text style={styles.bulkPresetChipText}>Drafts Only</Text>
              </Pressable>
              <Pressable onPress={() => applyBulkPreset('live')} style={styles.bulkPresetChip}>
                <Text style={styles.bulkPresetChipText}>Live Only</Text>
              </Pressable>
              <Pressable onPress={() => applyBulkPreset('clear')} style={styles.bulkPresetChip}>
                <Text style={[styles.bulkPresetChipText, { color: teacherColors.inkMuted }]}>Clear</Text>
              </Pressable>
            </View>

            {/* Modules & Inner Items Checklist */}
            <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
              {filteredBulkModules.length === 0 ? (
                <Text style={[styles.noModulesHint, { textAlign: 'center', paddingVertical: 24 }]}>
                  No modules in this term yet.
                </Text>
              ) : (
                filteredBulkModules.map((entry) => {
                  const { mod, termNum, skillLabel, visibleItems, selectableItems } = entry;
                  const modSelected = bulkSelectedModuleIds.includes(mod.id);
                  const selectedChildCount = selectableItems.filter((it: any) =>
                    bulkSelectedItemIds.includes(it.id),
                  ).length;
                  const allChildrenSelected =
                    selectableItems.length === 0 || selectedChildCount === selectableItems.length;
                  const isChecked = modSelected && allChildrenSelected;
                  const isPartial = !isChecked && (modSelected || selectedChildCount > 0);
                  const isExpanded = bulkExpandedModuleIds.includes(mod.id);
                  const liveItemCount = visibleItems.filter((it: any) => it.status === 'published').length;

                  return (
                    <View key={mod.id} style={styles.bulkModuleCard}>
                      <View style={styles.bulkModuleRow}>
                        <Pressable
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: isChecked ? true : isPartial ? 'mixed' : false }}
                          onPress={() => toggleBulkModuleSelection(entry)}
                          style={styles.bulkCheckTap}
                        >
                          <MaterialIcons
                            name={
                              isChecked
                                ? 'check-box'
                                : isPartial
                                  ? 'indeterminate-check-box'
                                  : 'check-box-outline-blank'
                            }
                            size={22}
                            color={isChecked || isPartial ? teacherColors.primary : teacherColors.inkSubtle}
                          />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.bulkModuleMeta} numberOfLines={1}>
                              Term {termNum} · {skillLabel}
                            </Text>
                            <Text style={styles.bulkModuleTitle} numberOfLines={2}>
                              {mod.title}
                            </Text>
                            <Text style={styles.bulkModuleSub}>
                              {liveItemCount}/{visibleItems.length} {visibleItems.length === 1 ? 'item' : 'items'} live
                            </Text>
                          </View>
                        </Pressable>

                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text
                            style={[
                              styles.statusBadgeMini,
                              mod.is_published ? styles.statusBadgeLive : styles.statusBadgeDraft,
                            ]}
                          >
                            {mod.is_published ? 'LIVE' : 'DRAFT'}
                          </Text>
                          {visibleItems.length > 0 && (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`${isExpanded ? 'Collapse' : 'Expand'} items in ${mod.title}`}
                              onPress={() =>
                                setBulkExpandedModuleIds((prev) =>
                                  prev.includes(mod.id)
                                    ? prev.filter((id) => id !== mod.id)
                                    : [...prev, mod.id],
                                )
                              }
                              style={styles.iconActionMini}
                            >
                              <MaterialIcons
                                name={isExpanded ? 'expand-less' : 'expand-more'}
                                size={20}
                                color={teacherColors.inkSecondary}
                              />
                            </Pressable>
                          )}
                        </View>
                      </View>

                      {isExpanded && visibleItems.length > 0 && (
                        <View style={styles.bulkItemList}>
                          {visibleItems.map((it: any) => {
                            const selectable = isBulkSelectableItem(it);
                            const checked = bulkSelectedItemIds.includes(it.id);
                            const itemTypeLabel =
                              it.type === 'note'
                                ? 'Lesson Note'
                                : it.type === 'activity'
                                  ? 'Quiz'
                                  : it.type === 'ai_lesson'
                                    ? 'AI Lesson'
                                    : 'Item';
                            return (
                              <Pressable
                                key={it.id}
                                disabled={!selectable}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked, disabled: !selectable }}
                                onPress={() => toggleBulkItemSelection(entry, it.id)}
                                style={[styles.bulkItemRow, !selectable && { opacity: 0.55 }]}
                              >
                                <MaterialIcons
                                  name={checked ? 'check-box' : 'check-box-outline-blank'}
                                  size={19}
                                  color={checked ? teacherColors.primary : teacherColors.inkSubtle}
                                />
                                <View style={{ flex: 1, minWidth: 0 }}>
                                  <Text style={styles.bulkItemTitle} numberOfLines={2}>
                                    {it.title}
                                  </Text>
                                  <Text style={styles.bulkItemSub}>{itemTypeLabel}</Text>
                                </View>
                                <Text
                                  style={[
                                    styles.statusBadgeMini,
                                    !selectable
                                      ? styles.reviewActionBadge
                                      : it.status === 'published'
                                        ? styles.statusBadgeLive
                                        : styles.statusBadgeDraft,
                                  ]}
                                >
                                  {!selectable ? 'AI REVIEW' : it.status === 'published' ? 'LIVE' : 'DRAFT'}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </ScrollView>

            {/* Footer Action Buttons */}
            <View style={styles.bulkModalFooter}>
              <Text style={styles.bulkSelectionCount}>
                {bulkSelectedModuleIds.length}{' '}
                {bulkSelectedModuleIds.length === 1 ? 'module' : 'modules'} ·{' '}
                {bulkSelectedItemIds.length}{' '}
                {bulkSelectedItemIds.length === 1 ? 'item' : 'items'} selected
              </Text>
              <View style={styles.bulkModalActions}>
                <Pressable
                  disabled={
                    bulkPublishing ||
                    (bulkSelectedModuleIds.length === 0 && bulkSelectedItemIds.length === 0)
                  }
                  onPress={() =>
                    void runBulkPublish('draft', {
                      module_ids: bulkSelectedModuleIds,
                      item_ids: bulkSelectedItemIds,
                    })
                  }
                  style={({ pressed }) => [
                    styles.bulkActionBtn,
                    styles.bulkActionBtnDraft,
                    (pressed ||
                      bulkPublishing ||
                      (bulkSelectedModuleIds.length === 0 && bulkSelectedItemIds.length === 0)) && {
                      opacity: 0.5,
                    },
                  ]}
                >
                  {bulkPublishing ? (
                    <ActivityIndicator size="small" color={teacherColors.warning} />
                  ) : (
                    <>
                      <MaterialIcons name="visibility-off" size={16} color={teacherColors.warning} />
                      <Text style={[styles.bulkActionBtnText, { color: teacherColors.warning }]}>
                        Set Draft
                      </Text>
                    </>
                  )}
                </Pressable>

                <Pressable
                  disabled={
                    bulkPublishing ||
                    (bulkSelectedModuleIds.length === 0 && bulkSelectedItemIds.length === 0)
                  }
                  onPress={() =>
                    void runBulkPublish('publish', {
                      module_ids: bulkSelectedModuleIds,
                      item_ids: bulkSelectedItemIds,
                    })
                  }
                  style={({ pressed }) => [
                    styles.bulkActionBtn,
                    styles.bulkActionBtnLive,
                    (pressed ||
                      bulkPublishing ||
                      (bulkSelectedModuleIds.length === 0 && bulkSelectedItemIds.length === 0)) && {
                      opacity: 0.5,
                    },
                  ]}
                >
                  {bulkPublishing ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <MaterialIcons name="visibility" size={16} color="#FFFFFF" />
                      <Text style={[styles.bulkActionBtnText, { color: '#FFFFFF' }]}>
                        Set Live
                      </Text>
                    </>
                  )}
                </Pressable>
              </View>
            </View>
          </FormSheet>
        </SheetBackdrop>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: teacherColors.canvas },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: teacherColors.canvas },

  // Clean Studio Top Header
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 11,
    backgroundColor: '#FFFDF8',
    borderBottomWidth: 1,
    borderBottomColor: teacherColors.border,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 1,
    borderColor: teacherColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topbarCopy: { flex: 1, marginHorizontal: 12 },
  className: { color: teacherColors.ink, fontSize: 18, fontWeight: '900' },
  topbarMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 },
  gradePill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 7, borderWidth: 1 },
  gradePillText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  grade: { color: teacherColors.inkMuted, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  addButton: {
    height: 40,
    backgroundColor: teacherColors.primary,
    borderRadius: 12,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  addText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800', letterSpacing: 0.2 },

  // Single-Row Utility Strip: Invite Code + AI Queue
  headerStripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 8,
  },
  inviteBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: teacherColors.surface,
    borderRadius: 13,
    paddingLeft: 10,
    paddingRight: 6,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  inviteBarMain: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  inviteKeyBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: teacherColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteLabel: { color: teacherColors.inkMuted, fontSize: 9, fontWeight: '800', letterSpacing: 0.7 },
  inviteCode: {
    color: teacherColors.ink,
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1.5,
    fontVariant: ['tabular-nums'],
  },
  regenerateBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: teacherColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiBannerBtn: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: teacherColors.surface,
    borderRadius: 13,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: teacherColors.aiVioletBorder,
    ...teacherCardShadow,
  },
  aiBannerBtnActive: { backgroundColor: teacherColors.primarySoft },
  aiBannerText: { color: teacherColors.primary, fontSize: 12, fontWeight: '800' },
  aiCountBadge: {
    minWidth: 19,
    height: 19,
    borderRadius: 9.5,
    paddingHorizontal: 5,
    backgroundColor: teacherColors.aiViolet,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiCountBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },

  // Clean 4-Tab Segmented Bar
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 18,
    marginTop: 10,
    padding: 4,
    borderRadius: 14,
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  tab: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 4,
  },
  activeTab: {
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.borderSubtle,
    ...teacherCardShadow,
  },
  activeTabText: { color: teacherColors.primary, fontSize: 12, fontWeight: '800' },
  tabText: { color: teacherColors.inkMuted, fontSize: 12, fontWeight: '700' },

  errorBanner: { marginHorizontal: 18, marginTop: 10, padding: 14, borderRadius: 14, backgroundColor: teacherColors.dangerSoft, borderWidth: 1, borderColor: teacherColors.dangerBorder },
  retryLink: { color: teacherColors.primary, fontSize: 12, fontWeight: '800', marginTop: 4 },

  // Roster Tab
  rosterHeaderBlock: { paddingHorizontal: 18, paddingTop: 13, paddingBottom: 9 },
  rosterHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rosterTitle: { color: teacherColors.ink, fontSize: 18, fontWeight: '800' },
  rosterCount: { color: teacherColors.inkMuted, fontSize: 12, fontWeight: '700' },
  countBadge: {
    minWidth: 32,
    height: 32,
    borderRadius: 11,
    paddingHorizontal: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
  },
  countBadgeText: { color: teacherColors.primary, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  rosterFilterRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  rosterFilterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  rosterFilterPillActive: {
    backgroundColor: teacherColors.primary,
    borderColor: teacherColors.primary,
  },
  rosterFilterText: { fontSize: 12, fontWeight: '700', color: teacherColors.inkSecondary },
  rosterFilterTextActive: { color: '#FFFFFF' },
  rosterSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: teacherColors.surface,
    borderRadius: 13,
    paddingHorizontal: 12,
    height: 44,
    marginTop: 10,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  rosterSearchInput: { flex: 1, marginLeft: 8, fontSize: 13.5, color: teacherColors.ink },
  rosterList: { paddingHorizontal: 18, paddingBottom: 28 },
  emptyList: { flexGrow: 1, paddingHorizontal: 18, paddingBottom: 28 },
  studentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: teacherColors.surface,
    borderRadius: 15,
    padding: 11,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  studentMenuButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#FBF5EF' },
  studentActivity: { fontSize: 11, fontWeight: '600', marginTop: 3 },
  studentProfileLink: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: teacherColors.primary, fontWeight: '800', fontSize: 14 },
  studentCopy: { flex: 1, minWidth: 0, marginLeft: 11, marginRight: 8 },
  studentNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  studentName: { color: teacherColors.ink, fontSize: 14.5, fontWeight: '800', flexShrink: 1 },
  studentMeta: { color: teacherColors.inkMuted, fontSize: 11.5, marginTop: 3 },
  practiceShortcutBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  remove: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: teacherColors.dangerSoft,
    borderWidth: 1,
    borderColor: teacherColors.dangerBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { flex: 1, minHeight: 260, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 36 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { color: teacherColors.ink, fontSize: 18, fontWeight: '800', marginTop: 14 },
  emptyText: { color: teacherColors.inkSecondary, fontSize: 13, maxWidth: 310, textAlign: 'center', lineHeight: 19, marginTop: 6 },
  emptyButton: {
    height: 46,
    backgroundColor: teacherColors.primary,
    borderRadius: 13,
    paddingHorizontal: 20,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },

  // Curriculum Tab
  workspaceContent: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 36 },
  workspaceTitle: { color: teacherColors.ink, fontSize: 19, fontWeight: '900' },
  workspaceSubtitle: { color: teacherColors.inkSecondary, fontSize: 13, lineHeight: 19, marginTop: 3, marginBottom: 14 },
  studioQuickGrid: { gap: 10, marginBottom: 14 },
  studioQuickRow: { flexDirection: 'row', gap: 10 },
  studioQuickTile: {
    flex: 1,
    backgroundColor: teacherColors.surface,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 6,
    ...teacherCardShadow,
  },
  studioQuickCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: teacherColors.surface,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  studioQuickIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: teacherColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studioQuickTitle: { color: teacherColors.ink, fontSize: 13.5, fontWeight: '800' },
  studioQuickSub: { color: teacherColors.inkMuted, fontSize: 11.5, lineHeight: 16, marginTop: 1 },
  policyCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  policyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  toggleTrack: {
    width: 48,
    height: 28,
    borderRadius: 14,
    padding: 3,
    backgroundColor: teacherColors.surfaceMuted,
    borderWidth: 1,
    borderColor: teacherColors.borderStrong,
    justifyContent: 'center',
  },
  toggleTrackOn: {
    backgroundColor: teacherColors.primary,
    borderColor: teacherColors.primary,
  },
  toggleThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  toggleThumbOn: {
    alignSelf: 'flex-end',
  },

  termFilterRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  contentHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  contentSummaryBadge: {
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  contentSummaryBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: teacherColors.inkSecondary,
  },
  bulkBar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  bulkBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 11,
    borderWidth: 1,
  },
  bulkBtnLive: {
    backgroundColor: teacherColors.successSoft,
    borderColor: teacherColors.successBorder,
  },
  bulkBtnDraft: {
    backgroundColor: teacherColors.warningSoft,
    borderColor: teacherColors.warningBorder,
  },
  bulkBtnSelect: {
    backgroundColor: teacherColors.primarySoft,
    borderColor: teacherColors.primaryBorder,
  },
  bulkBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  bulkStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
  },
  bulkStatusPillSync: {
    backgroundColor: teacherColors.primarySoft,
    borderColor: teacherColors.primaryBorder,
  },
  bulkStatusPillSuccess: {
    backgroundColor: teacherColors.successSoft,
    borderColor: teacherColors.successBorder,
  },
  bulkStatusPillWarning: {
    backgroundColor: teacherColors.warningSoft,
    borderColor: teacherColors.warningBorder,
  },
  bulkStatusPillText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  bulkPresetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 10,
  },
  bulkPresetChip: {
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  bulkPresetChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: teacherColors.primary,
  },
  bulkModuleCard: {
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 13,
    padding: 10,
    marginBottom: 8,
  },
  bulkModuleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bulkCheckTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minWidth: 0,
  },
  bulkModuleMeta: {
    fontSize: 10.5,
    fontWeight: '700',
    color: teacherColors.inkMuted,
  },
  bulkModuleTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: teacherColors.ink,
    marginTop: 1,
  },
  bulkModuleSub: {
    fontSize: 11,
    fontWeight: '600',
    color: teacherColors.inkMuted,
    marginTop: 1,
  },
  bulkItemList: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: teacherColors.borderSubtle,
    gap: 6,
  },
  bulkItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 5,
    paddingHorizontal: 6,
    backgroundColor: teacherColors.surface,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: teacherColors.borderSubtle,
  },
  bulkItemTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: teacherColors.ink,
  },
  bulkItemSub: {
    fontSize: 10.5,
    fontWeight: '600',
    color: teacherColors.inkMuted,
  },
  bulkModalFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: teacherColors.border,
  },
  bulkSelectionCount: {
    fontSize: 12,
    fontWeight: '700',
    color: teacherColors.inkSecondary,
    textAlign: 'center',
    marginBottom: 10,
  },
  bulkModalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  bulkActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  bulkActionBtnDraft: {
    backgroundColor: teacherColors.warningSoft,
    borderColor: teacherColors.warningBorder,
  },
  bulkActionBtnLive: {
    backgroundColor: teacherColors.success,
    borderColor: teacherColors.success,
  },
  bulkActionBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  termFilterPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 11,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
    alignItems: 'center',
  },
  termFilterPillActive: {
    backgroundColor: teacherColors.primary,
    borderColor: teacherColors.primary,
  },
  termFilterPillText: { fontSize: 12, fontWeight: '700', color: teacherColors.inkSecondary },
  termFilterPillTextActive: { color: '#FFFFFF', fontWeight: '800' },

  termCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: teacherColors.surface,
    borderRadius: 16,
    padding: 13,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  termIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: teacherColors.warningSoft,
  },
  termIconOpen: { backgroundColor: teacherColors.successSoft },
  termCopy: { flex: 1, marginLeft: 11 },
  termTitle: { color: teacherColors.ink, fontSize: 15.5, fontWeight: '800' },
  termStatus: { color: teacherColors.inkMuted, fontSize: 11.5, marginTop: 2 },
  termButton: {
    height: 34,
    borderRadius: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: teacherColors.primary,
  },
  termButtonLock: {
    backgroundColor: teacherColors.dangerSoft,
    borderWidth: 1,
    borderColor: teacherColors.dangerBorder,
  },
  termButtonText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  termButtonTextLock: { color: teacherColors.danger },

  skillCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 16,
    padding: 13,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  skillHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  skillPinWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: teacherColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skillCardTitle: { fontSize: 14, fontWeight: '800', color: teacherColors.ink, lineHeight: 19 },
  skillCardMeta: { fontSize: 11.5, fontWeight: '600', color: teacherColors.inkMuted, marginTop: 2 },
  newModuleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    gap: 3,
  },
  newModuleBtnText: { color: teacherColors.primary, fontSize: 11, fontWeight: '800' },

  moduleListWrap: { marginTop: 10, gap: 10 },
  moduleSubCard: {
    backgroundColor: teacherColors.surfaceWarm,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  moduleHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  moduleTitleTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  moduleTitleText: { flexShrink: 1, fontSize: 13.5, fontWeight: '800', color: teacherColors.ink },
  statusBadgeMini: {
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 7,
    overflow: 'hidden',
  },
  statusBadgeLive: { color: teacherColors.success, backgroundColor: teacherColors.successSoft },
  statusBadgeDraft: { color: teacherColors.warning, backgroundColor: teacherColors.warningSoft },
  iconActionMini: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },

  lessonItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    backgroundColor: teacherColors.surface,
    borderRadius: 12,
    paddingLeft: 10,
    paddingRight: 6,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: teacherColors.borderSubtle,
    gap: 8,
  },
  lessonItemMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, minWidth: 0 },
  lessonItemIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: teacherColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lessonItemTitle: { fontSize: 13, color: teacherColors.ink, fontWeight: '700', lineHeight: 18 },
  lessonItemSub: { fontSize: 11, color: teacherColors.inkMuted, fontWeight: '600', marginTop: 1 },
  lessonItemActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reviewPillBtn: {
    borderRadius: 7,
    overflow: 'hidden',
  },
  reviewActionBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: teacherColors.aiViolet,
    backgroundColor: teacherColors.aiVioletSoft,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 7,
    overflow: 'hidden',
  },
  itemMoreBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: teacherColors.surfaceWarm,
  },
  addItemTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: teacherColors.primaryBorder,
    backgroundColor: teacherColors.primarySoft,
    gap: 6,
  },
  addItemTriggerText: { fontSize: 12, color: teacherColors.primary, fontWeight: '800' },
  noModulesHint: { fontSize: 12, color: teacherColors.inkMuted, fontStyle: 'italic', marginVertical: 4 },

  tipCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    borderRadius: 14,
    padding: 13,
    marginTop: 8,
  },
  tipText: { flex: 1, color: teacherColors.inkSecondary, fontSize: 12, lineHeight: 18 },

  // Homework / Quests Tab
  hwTopHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  generatePrimaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: teacherColors.aiViolet,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 12,
    gap: 6,
  },
  generatePrimaryCtaText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  hwSubTabRow: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: teacherColors.surfaceMuted,
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: teacherColors.border,
    marginBottom: 12,
  },
  hwSubTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 10,
  },
  hwSubTabActive: {
    backgroundColor: teacherColors.surface,
    ...teacherCardShadow,
  },
  hwSubTabText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: teacherColors.inkMuted,
    flexShrink: 1,
  },
  hwSubTabTextActive: {
    color: teacherColors.primary,
    fontWeight: '900',
  },
  hwSubTabCount: {
    minWidth: 20,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 999,
    backgroundColor: teacherColors.borderSubtle,
    alignItems: 'center',
  },
  hwSubTabCountActive: {
    backgroundColor: teacherColors.primarySoft,
  },
  hwSubTabCountText: {
    fontSize: 10,
    fontWeight: '900',
    color: teacherColors.inkMuted,
  },
  hwSubTabCountTextActive: {
    color: teacherColors.primary,
  },
  hwSortBar: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  hwSortLabel: {
    fontSize: 10,
    fontWeight: '900',
    color: teacherColors.inkSubtle,
    letterSpacing: 0.6,
    marginRight: 2,
  },
  hwSortChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  hwSortChipActive: {
    backgroundColor: teacherColors.primarySoft,
    borderColor: teacherColors.primary,
  },
  hwSortChipPurple: {
    backgroundColor: teacherColors.aiVioletSoft,
    borderColor: teacherColors.aiViolet,
  },
  hwSortChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: teacherColors.inkMuted,
  },
  hwSortChipTextActive: {
    color: teacherColors.primary,
    fontWeight: '800',
  },
  hwSortChipTextPurple: {
    color: teacherColors.aiViolet,
    fontWeight: '800',
  },
  hwGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  hwGroupHeaderPurple: {
    backgroundColor: '#FAF5FF',
    borderColor: '#E9D5FF',
  },
  hwGroupTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  hwGroupSub: {
    fontSize: 11,
    fontWeight: '600',
    color: teacherColors.inkMuted,
    marginTop: 1,
  },
  hwGroupCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: teacherColors.surfaceMuted,
  },
  hwGroupCountText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: teacherColors.inkSecondary,
  },
  hwEmptySecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 11,
  },
  hwEmptySecondaryText: {
    color: teacherColors.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  questSectionTitle: { color: teacherColors.inkMuted, fontSize: 11, fontWeight: '800', letterSpacing: 0.8, marginTop: 8, marginBottom: 10 },
  hwSectionHeaderBlock: { marginTop: 2, marginBottom: 10 },
  hwSectionSub: { fontSize: 11.5, color: teacherColors.inkMuted, lineHeight: 16 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 10 },
  remedialLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: teacherColors.aiVioletSoft,
    borderWidth: 1,
    borderColor: teacherColors.aiVioletBorder,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    gap: 4,
  },
  remedialLinkBtnText: { color: teacherColors.aiViolet, fontSize: 11, fontWeight: '800' },
  remedialAssignCard: {
    backgroundColor: '#FDFBFF',
    borderColor: '#E9D5FF',
  },
  remedialFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 7,
  },
  remedialStudentLabel: { fontSize: 12, fontWeight: '800', color: teacherColors.ink },
  questTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    marginBottom: 4,
  },
  questTagPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  questTagHomework: { backgroundColor: teacherColors.primarySoft },
  questTagRemedial: { backgroundColor: teacherColors.aiVioletSoft },
  questTagStarter: { backgroundColor: teacherColors.goldSoft },
  questTagTerm: { backgroundColor: teacherColors.surfaceMuted },
  questTagText: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.5 },
  questWeekText: { fontSize: 10.5, fontWeight: '700', color: teacherColors.inkMuted },
  libraryTermDivider: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.borderSubtle,
    marginBottom: 8,
  },
  libraryTermDividerText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: teacherColors.primary,
    letterSpacing: 0.6,
  },
  quizSuccessBox: {
    backgroundColor: teacherColors.successSoft,
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 14,
    padding: 13,
    marginBottom: 14,
  },
  quizSuccessTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#166534',
    flex: 1,
  },
  quizSuccessNote: {
    fontSize: 12,
    color: '#166534',
    lineHeight: 17,
  },
  generateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: teacherColors.aiVioletSoft,
    borderWidth: 1,
    borderColor: teacherColors.aiVioletBorder,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 11,
    gap: 5,
  },
  generateButtonText: { color: teacherColors.aiViolet, fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  questCard: {
    minHeight: 80,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: teacherColors.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  questIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: teacherColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questIconAvailable: { backgroundColor: teacherColors.goldSoft },
  questCopy: { flex: 1, marginLeft: 12 },
  questName: { color: teacherColors.ink, fontSize: 14.5, fontWeight: '800' },
  questMeta: { color: teacherColors.inkMuted, fontSize: 11.5, marginTop: 3 },
  questRemove: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: teacherColors.dangerSoft,
    borderWidth: 1,
    borderColor: teacherColors.dangerBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assignButton: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: teacherColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submissionDrawer: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: teacherColors.borderSubtle,
  },
  submissionHeaderLabel: { fontSize: 10.5, fontWeight: '800', color: teacherColors.inkMuted, letterSpacing: 0.8, marginBottom: 6 },
  submissionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 5 },
  submissionStudentName: { fontSize: 13, color: teacherColors.ink, fontWeight: '700' },

  smallEmpty: {
    alignItems: 'center',
    backgroundColor: teacherColors.surfaceWarm,
    borderRadius: 16,
    padding: 20,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  smallEmptyTitle: { color: teacherColors.ink, fontSize: 14, fontWeight: '800', marginTop: 6 },
  smallEmptyText: { color: teacherColors.inkSecondary, fontSize: 12, textAlign: 'center', marginTop: 4 },
  questLoader: { paddingVertical: 30 },
  pressed: { opacity: 0.84 },

  // Modals & Sheets
  overlay: { flex: 1, backgroundColor: 'rgba(28,25,23,0.52)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: teacherColors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    height: '82%',
    padding: 20,
  },
  sheetHeader: { gap: 8, flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  sheetTitle: { flexShrink: 1, color: teacherColors.ink, fontSize: 20, fontWeight: '900' },
  sheetSubtitle: { flexShrink: 1, color: teacherColors.inkMuted, fontSize: 12, marginTop: 3 },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: teacherColors.surfaceMuted,
    borderRadius: 14,
    paddingHorizontal: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  searchInput: { flex: 1, height: 46, marginLeft: 8, color: teacherColors.ink },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderColor: teacherColors.borderSubtle,
  },
  confirmButton: {
    height: 50,
    borderRadius: 16,
    backgroundColor: teacherColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  disabled: { opacity: 0.45 },

  addItemSheetOptionAI: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    backgroundColor: teacherColors.aiVioletSoft,
    borderWidth: 1,
    borderColor: teacherColors.aiVioletBorder,
    borderRadius: 14,
    marginBottom: 8,
  },
  addItemSheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    borderBottomWidth: 1,
    borderColor: teacherColors.borderSubtle,
  },
  addItemSheetOptionTitle: { fontSize: 14, fontWeight: '800', color: teacherColors.ink },
  addItemSheetOptionSub: { fontSize: 11, color: teacherColors.inkMuted, marginTop: 2 },

  // Co-Pilot Studio & Quiz Config Styles
  copilotPanel: {
    backgroundColor: teacherColors.aiVioletSoft,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: teacherColors.aiVioletBorder,
    marginBottom: 14,
  },
  copilotPanelTitle: { fontSize: 13, fontWeight: '900', color: teacherColors.aiViolet },
  copilotInput: {
    backgroundColor: teacherColors.surface,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: teacherColors.ink,
    borderWidth: 1,
    borderColor: teacherColors.aiVioletBorder,
    minHeight: 44,
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.aiVioletBorder,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  undoBtnText: { color: teacherColors.aiViolet, fontSize: 11, fontWeight: '800' },
  historyBubble: {
    backgroundColor: teacherColors.surface,
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: teacherColors.aiVioletBorder,
  },
  historyPrompt: { fontSize: 11, fontWeight: '700', color: teacherColors.ink },
  historyReply: { fontSize: 11, color: teacherColors.aiViolet, marginTop: 2 },
  quickChip: {
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.aiVioletBorder,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
  },
  quickChipText: { color: teacherColors.aiViolet, fontSize: 11, fontWeight: '700' },
  askAiBtn: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: teacherColors.aiViolet,
    alignItems: 'center',
    justifyContent: 'center',
  },
  togglePill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: teacherColors.surfaceMuted,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  togglePillActive: { backgroundColor: teacherColors.primary, borderColor: teacherColors.primary },
  togglePillText: { fontSize: 11, fontWeight: '800', color: teacherColors.inkMuted },
  togglePillTextActive: { color: '#FFFFFF' },
  previewContainer: {
    backgroundColor: teacherColors.surfaceWarm,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: teacherColors.border,
    minHeight: 200,
  },
  configLabel: { fontSize: 10, fontWeight: '900', color: teacherColors.inkMuted, letterSpacing: 0.9, marginBottom: 7 },
  choiceChip: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceMuted,
    borderWidth: 1,
    borderColor: teacherColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceChipActive: { backgroundColor: teacherColors.primarySoft, borderColor: teacherColors.primary, borderWidth: 1.5 },
  choiceChipText: { fontSize: 12, fontWeight: '800', color: teacherColors.inkMuted, textAlign: 'center' },
  choiceChipTextActive: { color: teacherColors.primary },
  countPresetChip: {
    minWidth: 46,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceMuted,
    borderWidth: 1,
    borderColor: teacherColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: teacherColors.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 6,
  },
  customCountLabel: { fontSize: 12, fontWeight: '700', color: teacherColors.ink },
  customCountControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepperBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customCountInput: {
    width: 64,
    height: 36,
    borderRadius: 10,
    backgroundColor: teacherColors.surface,
    borderWidth: 1.5,
    borderColor: teacherColors.border,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
    color: teacherColors.ink,
    paddingVertical: 0,
  },
  customCountInputError: {
    borderColor: teacherColors.danger,
    backgroundColor: teacherColors.dangerSoft,
    color: teacherColors.danger,
  },
  countTrapErrorText: { fontSize: 11.5, fontWeight: '700', color: teacherColors.danger, marginBottom: 12 },
  countHelperHintText: { fontSize: 11.5, fontWeight: '600', color: teacherColors.warning, marginBottom: 12 },
  countHelperText: { fontSize: 11.5, color: teacherColors.inkMuted, marginBottom: 12 },

  noteTitleInput: {
    fontSize: 18,
    fontWeight: '800',
    color: teacherColors.ink,
    borderBottomWidth: 1,
    borderColor: teacherColors.border,
    paddingBottom: 10,
    marginBottom: 12,
  },
  markdownEditorInput: {
    fontSize: 14,
    color: teacherColors.ink,
    minHeight: 260,
    backgroundColor: teacherColors.surfaceWarm,
    padding: 15,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  focusTextarea: {
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    color: teacherColors.ink,
    minHeight: 80,
    marginBottom: 14,
  },
  studioApprovalBanner: {
    backgroundColor: teacherColors.warningSoft,
    marginHorizontal: -20,
    marginTop: -20,
    marginBottom: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  noticeBanner: {
    backgroundColor: teacherColors.successSoft,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  noticeBannerText: { flex: 1, color: teacherColors.success, fontSize: 12, fontWeight: '700' },
  errorBannerBox: {
    backgroundColor: teacherColors.dangerSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  errorBannerText: { color: teacherColors.danger, fontSize: 12, fontWeight: '700' },
  studioTitleInput: {
    fontSize: 16,
    fontWeight: '800',
    color: teacherColors.ink,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  modalUnderlineInput: {
    fontSize: 14,
    color: teacherColors.ink,
    borderBottomWidth: 1,
    borderColor: teacherColors.border,
    paddingVertical: 10,
    marginBottom: 15,
  },

  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    backgroundColor: teacherColors.surfaceWarm,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 22 },
  statBox: {
    flex: 1,
    backgroundColor: teacherColors.surface,
    padding: 14,
    borderRadius: 16,
    alignItems: 'center',
    marginHorizontal: 4,
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  statVal: { fontSize: 16, fontWeight: '900', color: teacherColors.ink, marginTop: 6, marginBottom: 2 },
  statLabel: { fontSize: 11, color: teacherColors.inkMuted, fontWeight: '700' },
  sectionHeaderTitle: { fontSize: 16, fontWeight: '900', color: teacherColors.ink, marginBottom: 12 },
  masteryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: teacherColors.borderSubtle,
  },
  skillName: { fontSize: 14, fontWeight: '800', color: teacherColors.ink },
});

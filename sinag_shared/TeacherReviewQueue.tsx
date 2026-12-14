import MathEngineView from './visual/MathEngineView';
import { validWidget, type WidgetConfig } from './visual/bridge';
import { AppAlert as Alert, MobileScreen as SafeAreaView, SheetBackdrop } from './mobileUI';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, Modal, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { latexToReadable } from './latexToReadable';
import { AI_REQUEST_TIMEOUT_MS, formatCreatedAt, formatRelativeAge, parseIsoDate, type TeacherApi } from './teacherApi';
import SinagDiagram from './TeacherDiagram';
import TeacherMarkdownPreview, { formatTeacherError } from './TeacherMarkdownPreview';
import { ChoiceSheetHostModal, MobileChoiceSheet, type ChoiceOption } from './MobileChoiceSheet';
import { teacherCardShadow, teacherColors } from './teacherTheme';
import { teacherTabRoute, type TeacherHost } from './teacherNavigation';
import { TeacherBottomNav } from './ui/TeacherBottomNav';

type Step = {
  presentation?: 'direct'|'scaffold'; micro_skill_code?: string|null;
  instruction?: string;
  step_type?: 'text_input' | 'multiple_choice' | 'equation_input' | 'widget';
  answer_spec?: {kind: string; expected: any; variables?: string[]; tolerance?: number};
  options?: string[];
  answer_plain?: string;
  answer_latex?: string;
  hints?: (string | { hint_text?: string })[];
  expected_display?: string;
  regex?: string;
};

type ProblemPayload = {
  difficulty_tier?: string; family_id?: string;
  visual_widget_config?: WidgetConfig;
  problem_text?: string;
  diagram_type?: 'none' | 'svg' | 'image_url';
  diagram_data?: string | null;
  diagram_alt_text?: string;
  steps?: Step[];
};

type ContentPayload = ProblemPayload & {
  schema?: string; per_tier?: number; warnings?: {code:string;problem:number}[];
  quest_name?: string;
  concept_refresher?: string;
  explanation?: string;
  problems?: ProblemPayload[];
};

type RevisionEntry = {
  instruction?: string;
  change_summary?: string;
  timestamp?: string;
};

type GenerationMeta = {
  mastery_followup?: boolean; student_name?: string;
  tiered_pool?: boolean; micro_skills?: {code:string;name:string;description:string}[]; visual_modes?: string[];
  sources?: unknown[];
  grade?: number;
  config_version?: string;
  target_module_id?: string;
  target_module_title?: string;
  last_change_summary?: string | null;
  revision_history?: RevisionEntry[];
  cloned_from_title?: string;
};

type StudentReviewInfo = {
  student_id?: string;
  student_name?: string;
  student_lrn?: string;
  student_username?: string;
  class_id?: string | null;
  class_name?: string;
  grade_level?: number | null;
  remediation_id?: string | null;
  purpose?: string | null;
  is_remedial?: boolean;
  reason_label?: string;
};

type LessonReview = {
  id: string;
  skill: string;
  skill_name?: string;
  student_info?: StudentReviewInfo | null;
  tier: string;
  created_at: string;
  status: 'pending' | 'in_review' | 'approved' | 'rejected';
  template?: {
    id: string;
    content_payload: ContentPayload;
    target_class: string | null;
    published_quest: string | null;
    remediation?: string | null;
    purpose?: string;
    created_at?: string;
    approved_at?: string | null;
    generation_metadata?: GenerationMeta;
  };
};

type RemedialDraftEntry = {
  queue_id: string;
  payload: ContentPayload;
  generation_metadata?: GenerationMeta;
  published_quest_id: string | null;
};

type RemedialPlanReview = {
  id: string;
  origin?: string;
  parent_quiz_name?: string;
  score_correct?: number | null;
  score_total?: number | null;
  score_percent?: number | null;
  passing_score_percent?: number | null;
  class_id: string;
  class_name?: string;
  grade_level?: number;
  student_id: string;
  student_lrn?: string;
  student_username?: string;
  student_name: string;
  skill_id: string;
  skill_name: string;
  micro_skill_name?: string | null;
  explanation?: string;
  state: string;
  released_at: string | null;
  created_at?: string | null;
  remedial_reason_label?: string;
  consecutive_failures?: number;
  mastery_band_label?: string;
  weak_kcs?: { code: string; name: string; p_l: number; needs_support?: boolean }[];
  draft_status: Record<'practice' | 'followup', string | null>;
  drafts?: Record<'practice' | 'followup', RemedialDraftEntry | null>;
};

function formatStudentLrn(lrn?: string, name?: string, username?: string): string {
  const cleanLrn = (lrn || '').trim();
  const cleanName = (name || username || 'Student').trim();
  return cleanLrn ? `LRN ${cleanLrn} · ${cleanName}` : cleanName;
}

type ModuleLessonItem = {
  id: string;
  module: string;
  module_title?: string;
  class_id?: string;
  class_name?: string;
  grade_level?: number;
  skill_id?: string;
  skill_name?: string;
  type: string;
  status: 'pending_review' | 'published' | 'rejected' | 'draft';
  title: string;
  content?: { text?: string };
  created_at: string;
  reviewed_at?: string | null;
  generation_metadata?: GenerationMeta;
};

type EditableStep = {
  presentation?: 'direct'|'scaffold'; micro_skill_code?: string|null;
  instruction: string;
  step_type: 'text_input' | 'multiple_choice' | 'widget';
  answer_spec?: Step['answer_spec'];
  options: string[];
  answer_plain: string;
  answer_latex: string;
  hints: string[];
};

type EditableProblem = {
  difficulty_tier?: string; family_id?: string; visual_config_json?: string;
  visual_widget_config?: WidgetConfig;
  problem_text: string;
  diagram_type?: 'none' | 'svg' | 'image_url';
  diagram_data?: string | null;
  diagram_alt_text?: string;
  steps: EditableStep[];
};

type EditState = {
  quest_name: string;
  explanation?: string;
  problems: EditableProblem[];
};

const QUIZ_QUICK_CHIPS = [
  'Use simpler numbers',
  'Add a Filipino real-world word problem',
  'Convert questions to 4-option Multiple Choice',
  'Improve guiding hints without spoilers',
];

const LESSON_QUICK_CHIPS = [
  'Simplify explanation for struggling learners',
  'Add a Filipino real-world example',
  'Add another step-by-step worked example',
  'Make concise with a quick summary table',
];

function extractProblems(cp?: ContentPayload): ProblemPayload[] {
  if (!cp) return [];
  if (Array.isArray(cp.problems) && cp.problems.length > 0) return cp.problems;
  if (cp.problem_text || (cp.steps && cp.steps.length > 0)) {
    return [{
      visual_widget_config: cp.visual_widget_config,
      problem_text: cp.problem_text,
      diagram_type: cp.diagram_type,
      diagram_data: cp.diagram_data,
      diagram_alt_text: cp.diagram_alt_text,
      steps: cp.steps,
    }];
  }
  return [];
}

function normalizeHints(raw?: (string | { hint_text?: string })[]): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((h) => (typeof h === 'string' ? h : h?.hint_text || ''))
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Get the best readable label for a step answer */
function getStepDisplay(step: Step): string {
  if (step.answer_latex) return latexToReadable(step.answer_latex);
  if (step.answer_plain) return step.answer_plain;
  if (step.expected_display) return step.expected_display;
  if (step.answer_spec && step.answer_spec.expected !== undefined) {
    const exp = step.answer_spec.expected;
    if (typeof exp === 'string' || typeof exp === 'number') return String(exp);
    if (exp && typeof exp === 'object') {
      if (typeof exp.value === 'number') return String(exp.value);
      if (Array.isArray(exp.point) && exp.point.length === 2) {
        return `(${exp.point[0]}, ${exp.point[1]})`;
      }
      if (typeof exp.ratio === 'string' && typeof exp.value === 'number') {
        return `${exp.ratio} = ${exp.opposite}/${exp.adjacent} (${exp.value})`;
      }
      return JSON.stringify(exp);
    }
  }
  return '—';
}

function AnswerChip({ step }: { step: Step }) {
  const text = getStepDisplay(step);
  return (
    <View style={styles.answerChip}>
      <Text style={styles.answerChipText}>{text}</Text>
    </View>
  );
}

export default function TeacherReviewQueue({
  host,
  api,
  readGet,
  readsCache,
  classRoute,
  remediationRoute,
}: {
  host: TeacherHost;
  api: TeacherApi;
  readGet?: <T = any>(url: string, options?: any) => Promise<{ data: T }>;
  readsCache?: { peek: <T = any>(url: string, options?: any) => { data: T } | undefined };
  classRoute: string;
  remediationRoute: string;
}) {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [contentKind, setContentKind] = useState<'remedials' | 'quizzes' | 'lessons'>(
    params.tab === 'remedials'
      ? 'remedials'
      : params.tab === 'quizzes'
        ? 'quizzes'
        : params.tab === 'lessons'
          ? 'lessons'
          : 'remedials',
  );
  const userPickedTabRef = useRef(Boolean(params.tab));
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedRemedialStudents, setExpandedRemedialStudents] = useState<Record<string, boolean>>({});

  const [queue, setQueue] = useState<LessonReview[]>(() => {
    const cached = readsCache?.peek<any>('/teacher/review-queue/', { params: { status: 'pending' } })?.data;
    return cached ? (cached.results ?? cached ?? []) : [];
  });
  const reviewInsets = useSafeAreaInsets();
  const [reviewSelection, setReviewSelection] = useState<{ kind: 'remedials' | 'quizzes' | 'lessons'; id: string } | null>(null);
  const [remedialPlans, setRemedialPlans] = useState<RemedialPlanReview[]>(() => {
    const cached = readsCache?.peek<any>('/teacher/review-queue/summary/', { params: { lesson_status: 'pending_review', remedial_status: 'pending' } })?.data;
    return cached?.remedial_plans ?? [];
  });
  const [remedialBusy, setRemedialBusy] = useState(false);
  const [lessonItems, setLessonItems] = useState<ModuleLessonItem[]>(() => {
    const cached = readsCache?.peek<any>('/teacher/review-queue/summary/', { params: { lesson_status: 'pending_review', remedial_status: 'pending' } })?.data;
    return cached?.lesson_items ?? [];
  });
  const [pendingCounts, setPendingCounts] = useState(() => {
    const cached =
      readsCache?.peek<any>('/teacher/review-queue/summary/', { params: { lesson_status: 'pending_review', remedial_status: 'pending' } })?.data ??
      readsCache?.peek<any>('/teacher/review-queue/summary/', { params: { counts_only: 1 } })?.data;
    return {
      remedials: Number(cached?.pending_remedials ?? 0),
      quizzes: Number(cached?.pending_quizzes ?? 0),
      lessons: Number(cached?.pending_lessons ?? 0),
    };
  });
  const [loading, setLoading] = useState(() => {
    const hasQuizzes = Boolean(readsCache?.peek('/teacher/review-queue/', { params: { status: 'pending' } }));
    const hasSummary = Boolean(readsCache?.peek('/teacher/review-queue/summary/', { params: { lesson_status: 'pending_review', remedial_status: 'pending' } }));
    return !(hasQuizzes && hasSummary);
  });
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const queueLoad = useRef(0);
  const [notice, setNotice] = useState('');
  const [errorText, setErrorText] = useState('');
  const [quizProblemIndex, setQuizProblemIndex] = useState(0);
  const reviewScrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const pendingReviewActionRef = useRef<(() => void) | null>(null);
  const pendingReviewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushPendingReviewAction = useCallback(() => {
    if (pendingReviewTimerRef.current) {
      clearTimeout(pendingReviewTimerRef.current);
      pendingReviewTimerRef.current = null;
    }
    const action = pendingReviewActionRef.current;
    pendingReviewActionRef.current = null;
    action?.();
  }, []);

  const closeReviewThen = useCallback((action?: () => void) => {
    if (pendingReviewTimerRef.current) {
      clearTimeout(pendingReviewTimerRef.current);
      pendingReviewTimerRef.current = null;
    }
    pendingReviewActionRef.current = action ?? null;
    setReviewSelection(null);
    if (action) {
      pendingReviewTimerRef.current = setTimeout(flushPendingReviewAction, Platform.OS === 'ios' ? 400 : 50);
    }
  }, [flushPendingReviewAction]);

  useEffect(() => () => {
    if (pendingReviewTimerRef.current) clearTimeout(pendingReviewTimerRef.current);
  }, []);

  // Quiz Manual Edit & AI Co-Pilot Modal
  const [editingItem, setEditingItem] = useState<LessonReview | null>(null);
  const [visualPreview, setVisualPreview] = useState<{config: WidgetConfig; key: string} | null>(null);
  const [editState, setEditState] = useState<EditState | null>(null);
  const [saving, setSaving] = useState(false);
  const [quizPrompt, setQuizPrompt] = useState('');
  const [refiningQuiz, setRefiningQuiz] = useState(false);
  const [quizModalError, setQuizModalError] = useState('');
  const [quizModalNotice, setQuizModalNotice] = useState('');
  const [showPoolCatalogue, setShowPoolCatalogue] = useState(false);
  const [microSkillPickerTarget, setMicroSkillPickerTarget] = useState<{ pIdx: number; sIdx: number } | null>(null);

  // Module Lesson Co-Pilot Studio Modal
  const [activeLesson, setActiveLesson] = useState<ModuleLessonItem | null>(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonMarkdown, setLessonMarkdown] = useState('');
  const [lessonViewMode, setLessonViewMode] = useState<'preview' | 'edit'>('preview');
  const [lessonPrompt, setLessonPrompt] = useState('');
  const [refiningLesson, setRefiningLesson] = useState(false);
  const [actingLesson, setActingLesson] = useState(false);
  const [lessonModalError, setLessonModalError] = useState('');
  const [lessonModalNotice, setLessonModalNotice] = useState('');

  const buildEditState = (cp?: ContentPayload): EditState => {
    const probs = extractProblems(cp);
    const mapped: EditableProblem[] = (probs.length ? probs : [{ problem_text: '', steps: [{}] }]).map((p) => ({
      difficulty_tier:p.difficulty_tier,family_id:p.family_id,
      visual_config_json: p.visual_widget_config?JSON.stringify(p.visual_widget_config,null,2):'',
      visual_widget_config: p.visual_widget_config,
      problem_text: p.problem_text || '',
      diagram_type: p.diagram_type || 'none',
      diagram_data: p.diagram_data || null,
      diagram_alt_text: p.diagram_alt_text || '',
      steps: ((p.steps && p.steps.length ? p.steps : [{}]) as Step[]).map((s) => {
        const isMC = s.step_type === 'multiple_choice';
        const rawOpts = Array.isArray(s.options) ? s.options : [];
        const paddedOpts = isMC
          ? [rawOpts[0] || '', rawOpts[1] || '', rawOpts[2] || '', rawOpts[3] || '']
          : rawOpts;
        const expected=s.answer_spec?.expected;const ans = expected!==undefined?(typeof expected==='string'?expected:JSON.stringify(expected)):(s.answer_plain || s.expected_display || (isMC ? paddedOpts[0] : ''));
        const hints = normalizeHints(s.hints);
        return {
          presentation:s.presentation,micro_skill_code:s.micro_skill_code,
          instruction: s.instruction || '',
          step_type: s.step_type === 'widget' ? 'widget' : isMC ? 'multiple_choice' : 'text_input',
          answer_spec: s.answer_spec,
          options: paddedOpts,
          answer_plain: ans,
          answer_latex: s.answer_latex || '',
          hints: [hints[0] || '', hints[1] || ''],
        };
      }),
    }));
    return {
      quest_name: cp?.quest_name || '',
      ...(typeof cp?.explanation === 'string' ? { explanation: cp.explanation } : {}),
      problems: mapped,
    };
  };

  const loadQueue = useCallback(async (force = true) => {
    const loadId = ++queueLoad.current;
    setErrorText('');
    const lessonStatusParam =
      statusFilter === 'pending' ? 'pending_review' : statusFilter === 'approved' ? 'published' : 'rejected';
    const cachedQ = !force ? readsCache?.peek<any>('/teacher/review-queue/', { params: { status: statusFilter } })?.data : null;
    const cachedS = !force ? readsCache?.peek<any>('/teacher/review-queue/summary/', { params: { lesson_status: lessonStatusParam, remedial_status: statusFilter } })?.data : null;
    if (cachedQ && cachedS) {
      setQueue(cachedQ.results ?? cachedQ ?? []);
      setLessonItems(cachedS.lesson_items ?? []);
      setRemedialPlans(cachedS.remedial_plans ?? []);
      setPendingCounts({
        remedials: Number(cachedS.pending_remedials ?? 0),
        quizzes: Number(cachedS.pending_quizzes ?? 0),
        lessons: Number(cachedS.pending_lessons ?? 0),
      });
      setLoading(false);
    } else if (!force) {
      setLoading(true);
    }
    try {
      const [quizRes, summaryRes] = await Promise.all([
        readGet
          ? readGet<any>('/teacher/review-queue/', { params: { status: statusFilter }, staleTime: 25000, force })
          : api.get('/teacher/review-queue/', { params: { status: statusFilter } }),
        readGet
          ? readGet<any>('/teacher/review-queue/summary/', { params: { lesson_status: lessonStatusParam, remedial_status: statusFilter }, staleTime: 25000, force })
          : api.get('/teacher/review-queue/summary/', { params: { lesson_status: lessonStatusParam, remedial_status: statusFilter } }),
      ]);
      if (loadId !== queueLoad.current) return;
      const nextRemedials = Number(summaryRes.data?.pending_remedials ?? 0);
      const nextQuizzes = Number(summaryRes.data?.pending_quizzes ?? 0);
      const nextLessons = Number(summaryRes.data?.pending_lessons ?? 0);
      setQueue(quizRes.data.results ?? quizRes.data ?? []);
      setLessonItems(summaryRes.data?.lesson_items ?? []);
      setRemedialPlans(summaryRes.data?.remedial_plans ?? []);
      setPendingCounts({
        remedials: nextRemedials,
        quizzes: nextQuizzes,
        lessons: nextLessons,
      });
      if (!userPickedTabRef.current) {
        userPickedTabRef.current = true;
        if (nextRemedials > 0) setContentKind('remedials');
        else if (nextQuizzes > 0) setContentKind('quizzes');
        else if (nextLessons > 0) setContentKind('lessons');
      }
    } catch {
      if (loadId === queueLoad.current && !(cachedQ && cachedS)) {
        setErrorText('Could not load the review queue. Connect and refresh.');
      }
    } finally {
      if (loadId === queueLoad.current) setLoading(false);
    }
  }, [api, readGet, readsCache, statusFilter]);

  useEffect(() => {
    void loadQueue(false);
  }, [loadQueue]);

  const [editorQuestion, setEditorQuestion] = useState(0);
  const [showAdvancedEditor, setShowAdvancedEditor] = useState(false);
  const editorScrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  const openQuizStudio = (item: LessonReview) => {
    setEditorQuestion(0);
    setShowAdvancedEditor(false);
    setQuizModalError('');
    setQuizModalNotice('');
    setQuizPrompt('');
    setShowPoolCatalogue(false);
    setMicroSkillPickerTarget(null);
    setEditState(buildEditState(item.template?.content_payload));
    setEditingItem(item);
  };

  const updateProblemText = (pIdx: number, text: string) => {
    if (!editState) return;
    const next = [...editState.problems];
    next[pIdx] = { ...next[pIdx], problem_text: text };
    setEditState({ ...editState, problems: next });
  };

  const addProblem = () => {
    if (!editState || editState.problems.length >= (editingItem?.template?.generation_metadata?.tiered_pool?15:20)) return;
    setEditState({
      ...editState,
      problems: [
        ...editState.problems,
        {
          difficulty_tier:editingItem?.template?.generation_metadata?.tiered_pool?'easy':undefined,family_id:editingItem?.template?.generation_metadata?.tiered_pool?'':undefined,
          problem_text: '',
          diagram_type: 'none',
          diagram_data: null,
          diagram_alt_text: '',
          steps: [{
            presentation:editingItem?.template?.generation_metadata?.tiered_pool?'direct':undefined,
            instruction: 'Solve the problem',
            step_type: 'text_input',
            options: [],
            answer_plain: '',
            answer_latex: '',
            hints: ['', ''],
          }],
        },
      ],
    });
  };

  const removeProblem = (pIdx: number) => {
    if (!editState || editState.problems.length <= 1) return;
    setEditState({
      ...editState,
      problems: editState.problems.filter((_, i) => i !== pIdx),
    });
  };

  const updateStepField = (pIdx: number, sIdx: number, updater: (prev: EditableStep) => EditableStep) => {
    if (!editState) return;
    const probs = [...editState.problems];
    const steps = [...probs[pIdx].steps];
    steps[sIdx] = updater(steps[sIdx]);
    probs[pIdx] = { ...probs[pIdx], steps };
    setEditState({ ...editState, problems: probs });
  };

  const addStep = (pIdx: number) => {
    if (!editState) return;
    const probs = [...editState.problems];
    if (probs[pIdx].steps.length >= (editingItem?.template?.generation_metadata?.tiered_pool?7:10)) return;
    probs[pIdx] = {
      ...probs[pIdx],
      steps: [
        ...probs[pIdx].steps,
        {
          presentation:editingItem?.template?.generation_metadata?.tiered_pool?'scaffold':undefined,
          instruction: '',
          step_type: 'text_input',
          options: [],
          answer_plain: '',
          answer_latex: '',
          hints: ['', ''],
        },
      ],
    };
    setEditState({ ...editState, problems: probs });
  };

  const removeStep = (pIdx: number, sIdx: number) => {
    if (!editState) return;
    const probs = [...editState.problems];
    if (probs[pIdx].steps.length <= 1) return;
    probs[pIdx] = {
      ...probs[pIdx],
      steps: probs[pIdx].steps.filter((_, idx) => idx !== sIdx),
    };
    setEditState({ ...editState, problems: probs });
  };

  const serializeEditPayload = (): ContentPayload => {
    const original = editingItem?.template?.content_payload || {};
    const problemsOut: ProblemPayload[] = (editState?.problems || []).map((p) => ({
      difficulty_tier:p.difficulty_tier,family_id:p.family_id,
      visual_widget_config: p.visual_config_json===undefined?p.visual_widget_config:p.visual_config_json.trim()?JSON.parse(p.visual_config_json):undefined,
      problem_text: p.problem_text.trim(),
      diagram_type: p.diagram_type || 'none',
      diagram_data: p.diagram_data || null,
      diagram_alt_text: p.diagram_alt_text || '',
      steps: p.steps.map((s) => {
        const cleanOptions = s.step_type === 'multiple_choice'
          ? s.options.map((o) => o.trim()).filter(Boolean)
          : [];
        const cleanHints = s.hints.map((h) => h.trim()).filter(Boolean);
        return {
          presentation:s.presentation,micro_skill_code:s.micro_skill_code,
          instruction: s.instruction.trim(),
          step_type: s.step_type,
          ...(s.step_type === 'widget' ? {answer_spec: {...s.answer_spec, kind: s.answer_spec?.kind||'expression', expected: s.answer_spec?.kind&&s.answer_spec.kind!=='expression'?JSON.parse(s.answer_plain):s.answer_plain.trim()}} : {}),
          options: cleanOptions,
          answer_plain: s.step_type==='widget'?'':s.answer_plain.trim(),
          answer_latex: s.answer_latex.trim(),
          hints: cleanHints,
        };
      }),
    }));
    const first = problemsOut[0] || { problem_text: '', steps: [] };
    const editedExplanation = typeof editState?.explanation === 'string' ? editState.explanation.trim() : '';
    if (editingItem?.template?.remediation && problemsOut.length === 1) {
      const copy: Record<string, unknown> = { ...original };
      delete copy.problems;
      return {
        ...(copy as ContentPayload),
        quest_name: (editState?.quest_name || '').trim(),
        ...(editedExplanation ? { explanation: editedExplanation } : {}),
        visual_widget_config: first.visual_widget_config,
        problem_text: first.problem_text,
        diagram_type: first.diagram_type,
        diagram_data: first.diagram_data,
        diagram_alt_text: first.diagram_alt_text,
        steps: first.steps,
      };
    }
    return {
      ...original,
      quest_name: (editState?.quest_name || '').trim(),
      ...(editedExplanation ? { explanation: editedExplanation } : {}),
      visual_widget_config: first.visual_widget_config,
      problem_text: first.problem_text,
      diagram_type: first.diagram_type,
      diagram_data: first.diagram_data,
      diagram_alt_text: first.diagram_alt_text,
      steps: first.steps,
      problems: problemsOut,
    };
  };

  const saveEdit = async (andApprove = false) => {
    if (!editingItem || !editState) return;
    const itemToSave = editingItem;
    setSaving(true);
    setQuizModalError('');
    setQuizModalNotice('');
    try {
      const updated = serializeEditPayload();
      await api.patch(`/teacher/review-queue/${itemToSave.id}/update-content/`, {
        content_payload: updated,
      }, { timeout: 60000 });
      if (andApprove) {
        const { data } = await api.post(`/teacher/review-queue/${itemToSave.id}/approve/`, undefined, { timeout: 60000 });
        let msg = data.message || 'Approved quiz published.';
        if (itemToSave.template?.remediation) {
          const released = await api.post(`/remediations/${itemToSave.template.remediation}/release/`).catch(() => null);
          if (released) {
            msg = 'Both remediation drafts approved — remedial plan has been automatically released to the student!';
          }
        }
        setReviewSelection(null);
        setEditingItem(null);
        if (statusFilter === 'pending') {
          setQueue((prev) => prev.filter((item) => item.id !== itemToSave.id));
          setPendingCounts((prev) => ({ ...prev, quizzes: Math.max(0, prev.quizzes - 1) }));
        }
        setNotice(msg);
      } else {
        setReviewSelection(null);
        setEditingItem(null);
        setNotice('Changes saved. Draft remains pending teacher approval.');
      }
      void loadQueue();
    } catch (error: any) {
      setQuizModalError(formatTeacherError(error, 'Failed to save changes. Check that every step has a valid answer.'));
    } finally {
      setSaving(false);
    }
  };

  const handleRefineQuizWithAI = async (customInstruction?: string) => {
    if (!editingItem) return;
    const instruction = (customInstruction ?? quizPrompt).trim();
    if (!instruction) return;
    setRefiningQuiz(true);
    setQuizModalError('');
    setQuizModalNotice('');
    try {
      const { data } = await api.post('/rag/refine-quiz-draft/', {
        queue_id: editingItem.id,
        instruction,
      }, { timeout: AI_REQUEST_TIMEOUT_MS });
      const updatedQueueItem: LessonReview = data.queue_item;
      setEditingItem(updatedQueueItem);
      setEditState(buildEditState(updatedQueueItem.template?.content_payload));
      setQuizPrompt('');
      setQuizModalNotice(data.change_summary || 'AI updated the draft. Review below before approving.');
      await loadQueue();
    } catch (error: any) {
      setQuizModalError(formatTeacherError(error, 'AI quiz refinement failed. Your draft was not modified.'));
    } finally {
      setRefiningQuiz(false);
    }
  };

  const handleUndoQuizRevision = async () => {
    if (!editingItem) return;
    setRefiningQuiz(true);
    setQuizModalError('');
    setQuizModalNotice('');
    try {
      const { data } = await api.post('/rag/undo-quiz-draft/', {
        queue_id: editingItem.id,
      });
      const updatedQueueItem: LessonReview = data.queue_item;
      setEditingItem(updatedQueueItem);
      setEditState(buildEditState(updatedQueueItem.template?.content_payload));
      setQuizModalNotice('Reverted to the previous draft snapshot. Still pending approval.');
      await loadQueue();
    } catch (error: any) {
      setQuizModalError(formatTeacherError(error, 'Could not undo revision.'));
    } finally {
      setRefiningQuiz(false);
    }
  };

  const approveLesson = async (id: string) => {
    if (reviewingId) return;
    const targetItem = queue.find((i) => i.id === id);
    const wasPending = statusFilter === 'pending';
    setReviewingId(id);
    setErrorText('');
    setReviewSelection(null);
    if (wasPending) {
      setQueue((prev) => prev.filter((item) => item.id !== id));
      setPendingCounts((prev) => ({ ...prev, quizzes: Math.max(0, prev.quizzes - 1) }));
    }
    setNotice('Approving quiz…');
    try {
      const { data } = await api.post(`/teacher/review-queue/${id}/approve/`, undefined, { timeout: 60000 });
      let msg = data.message || 'Approved content is retained in your private library.';
      if (targetItem?.template?.remediation) {
        const released = await api.post(`/remediations/${targetItem.template.remediation}/release/`).catch(() => null);
        if (released) {
          msg = 'Both remediation drafts approved — remedial plan has been automatically released to the student!';
        }
      }
      setNotice(msg);
      void loadQueue();
    } catch (error: any) {
      setNotice('');
      setErrorText(formatTeacherError(error, 'Failed to approve. The draft remains available.'));
      void loadQueue();
    } finally {
      setReviewingId(null);
    }
  };

  const rejectLesson = async (id: string) => {
    if (reviewingId) return;
    const wasPending = statusFilter === 'pending';
    setReviewingId(id);
    setErrorText('');
    setReviewSelection(null);
    if (wasPending) {
      setQueue((prev) => prev.filter((item) => item.id !== id));
      setPendingCounts((prev) => ({ ...prev, quizzes: Math.max(0, prev.quizzes - 1) }));
    }
    setNotice('Rejecting draft…');
    try {
      await api.post(`/teacher/review-queue/${id}/reject/`);
      setNotice('Rejected draft retained in history.');
      void loadQueue();
    } catch (error: any) {
      setNotice('');
      setErrorText(formatTeacherError(error, 'Failed to reject. The draft remains available.'));
      void loadQueue();
    } finally {
      setReviewingId(null);
    }
  };

  // ===== Module Lesson Co-Pilot Handlers =====
  const openLessonStudio = (item: ModuleLessonItem) => {
    setLessonModalError('');
    setLessonModalNotice('');
    setLessonPrompt('');
    setLessonViewMode('preview');
    setActiveLesson(item);
    setLessonTitle(item.title || '');
    setLessonMarkdown(item.content?.text || '');
  };

  const handleRefineModuleLesson = async (customInstruction?: string) => {
    if (!activeLesson) return;
    const instruction = (customInstruction ?? lessonPrompt).trim();
    if (!instruction) return;
    setRefiningLesson(true);
    setLessonModalError('');
    setLessonModalNotice('');
    try {
      const { data } = await api.post('/rag/refine-module-lesson/', {
        item_id: activeLesson.id,
        instruction,
      }, { timeout: AI_REQUEST_TIMEOUT_MS });
      const updated: ModuleLessonItem = {
        ...activeLesson,
        ...data.item,
      };
      setActiveLesson(updated);
      setLessonTitle(updated.title || '');
      setLessonMarkdown(updated.content?.text || '');
      setLessonPrompt('');
      setLessonModalNotice(
        data.cloned_from_published
          ? `Created a new pending review draft copy (live lesson untouched). ${data.change_summary || ''}`
          : data.change_summary || 'AI updated the lesson draft. Review before approving.',
      );
      await loadQueue();
    } catch (error: any) {
      setLessonModalError(formatTeacherError(error, 'AI lesson refinement failed. Your draft was not modified.'));
    } finally {
      setRefiningLesson(false);
    }
  };

  const handleUndoModuleLesson = async () => {
    if (!activeLesson) return;
    setRefiningLesson(true);
    setLessonModalError('');
    setLessonModalNotice('');
    try {
      const { data } = await api.post('/rag/undo-module-lesson/', {
        item_id: activeLesson.id,
      });
      const updated: ModuleLessonItem = { ...activeLesson, ...data.item };
      setActiveLesson(updated);
      setLessonTitle(updated.title || '');
      setLessonMarkdown(updated.content?.text || '');
      setLessonModalNotice('Reverted to the previous draft snapshot. Still pending approval.');
      await loadQueue();
    } catch (error: any) {
      setLessonModalError(formatTeacherError(error, 'Could not undo revision.'));
    } finally {
      setRefiningLesson(false);
    }
  };

  const handleApproveModuleLesson = async () => {
    if (!activeLesson) return;
    const lessonToApprove = activeLesson;
    const titleToSave = lessonTitle.trim();
    const markdownToSave = lessonMarkdown;
    const wasPending = statusFilter === 'pending';
    setActingLesson(true);
    setLessonModalError('');
    setReviewSelection(null);
    setActiveLesson(null);
    if (wasPending) {
      setLessonItems((prev) => prev.filter((item) => item.id !== lessonToApprove.id));
      setPendingCounts((prev) => ({ ...prev, lessons: Math.max(0, prev.lessons - 1) }));
    }
    setNotice('Approving lesson…');
    try {
      if (lessonToApprove.status === 'rejected') {
        await api.patch(`/items/${lessonToApprove.id}/reopen-review/`);
      }
      await api.patch(`/items/${lessonToApprove.id}/approve/`, {
        title: titleToSave,
        content: { text: markdownToSave },
      });
      setNotice('AI Module Lesson approved and published to your class module.');
      void loadQueue();
    } catch (error: any) {
      setNotice('');
      setErrorText(formatTeacherError(error, 'Could not approve lesson.'));
      void loadQueue();
    } finally {
      setActingLesson(false);
    }
  };

  const handleSaveModuleLessonDraft = async () => {
    if (!activeLesson) return;
    setActingLesson(true);
    setLessonModalError('');
    try {
      await api.patch(`/items/${activeLesson.id}/`, {
        title: lessonTitle.trim(),
        content: { text: lessonMarkdown },
      });
      setReviewSelection(null);
      setActiveLesson(null);
      setNotice('Draft edits saved. Lesson remains pending teacher approval.');
      void loadQueue();
    } catch (error: any) {
      setLessonModalError(formatTeacherError(error, 'Could not save draft changes.'));
    } finally {
      setActingLesson(false);
    }
  };

  const handleRejectModuleLesson = async () => {
    if (!activeLesson) return;
    const lessonToReject = activeLesson;
    const wasPending = statusFilter === 'pending';
    setActingLesson(true);
    setLessonModalError('');
    setReviewSelection(null);
    setActiveLesson(null);
    if (wasPending) {
      setLessonItems((prev) => prev.filter((item) => item.id !== lessonToReject.id));
      setPendingCounts((prev) => ({ ...prev, lessons: Math.max(0, prev.lessons - 1) }));
    }
    setNotice('Rejecting lesson draft…');
    try {
      await api.delete(`/items/${lessonToReject.id}/reject/`);
      setNotice('Lesson draft rejected and retained in Rejected history.');
      void loadQueue();
    } catch (error: any) {
      setNotice('');
      setErrorText(formatTeacherError(error, 'Could not reject lesson.'));
      void loadQueue();
    } finally {
      setActingLesson(false);
    }
  };

  const renderQuizItem = ({ item }: { item: LessonReview }) => {
    const cp = item.template?.content_payload;
    const problems = extractProblems(cp);
    const meta = item.template?.generation_metadata;
    const currentProblem = Math.min(quizProblemIndex, Math.max(0, problems.length - 1));
    const visibleProblems = problems.slice(currentProblem, currentProblem + 1);
    const createdIso = item.created_at || item.template?.created_at;
    const createdLabel = formatCreatedAt(createdIso);
    const relativeAge = formatRelativeAge(createdIso);
    const approvedLabel = item.status === 'approved' ? formatCreatedAt(item.template?.approved_at) : '';
    const accentColor =
      item.status === 'approved'
        ? teacherColors.success
        : item.status === 'rejected'
          ? teacherColors.danger
          : teacherColors.aiViolet;

    return (
      <View style={styles.card}>
        <View style={[styles.cardAccentBar, { backgroundColor: accentColor }]} />
        <View style={styles.cardHeader}>
          <View style={styles.skillBadge}>
            <MaterialIcons name="auto-awesome" size={13} color={teacherColors.primary} />
            <Text style={styles.skillBadgeText}>{item.skill_name || 'Curriculum Skill'}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>{problems.length} {problems.length === 1 ? 'Problem' : 'Problems'}</Text>
            </View>
            <View style={[styles.tierPill, item.status === 'approved' ? styles.tierHigh : item.status === 'rejected' ? styles.tierRejected : styles.tierLow]}>
              <Text style={[styles.tierText, item.status === 'approved' ? styles.tierHigh_text : item.status === 'rejected' ? styles.tierRejected_text : styles.tierLow_text]}>
                {(item.status === 'pending' || item.status === 'in_review') ? 'Needs Approval' : item.status === 'approved' ? 'Approved' : 'Rejected'}
              </Text>
            </View>
          </View>
        </View>

        {createdLabel ? (
          <View style={styles.dateStrip}>
            <View style={styles.dateStripMain}>
              <MaterialIcons name="calendar-today" size={12.5} color={teacherColors.inkSecondary} />
              <Text style={styles.dateStripText}>Created {createdLabel}</Text>
            </View>
            {relativeAge ? (
              <View
                style={[
                  styles.agePill,
                  relativeAge.isRecent
                    ? styles.agePillNew
                    : relativeAge.isToday
                      ? styles.agePillToday
                      : styles.agePillOlder,
                ]}
              >
                <Text
                  style={[
                    styles.agePillText,
                    relativeAge.isRecent
                      ? styles.agePillTextNew
                      : relativeAge.isToday
                        ? styles.agePillTextToday
                        : styles.agePillTextOlder,
                  ]}
                >
                  {relativeAge.isRecent ? `NEW · ${relativeAge.label}` : relativeAge.isToday ? `Today · ${relativeAge.label}` : relativeAge.label}
                </Text>
              </View>
            ) : null}
            {approvedLabel ? (
              <Text style={styles.approvedDateNote}>Approved {approvedLabel}</Text>
            ) : null}
          </View>
        ) : null}

        {cp ? (
          <View style={styles.contentBox}>
            {cp.quest_name ? <Text style={styles.questName}>{cp.quest_name}</Text> : null}
            {meta?.mastery_followup ? (
              <View style={styles.studentAlertBannerInfo}>
                <MaterialIcons name="person" size={16} color={teacherColors.primary} />
                <Text style={styles.studentAlertBannerInfoText}>
                  {formatStudentLrn(item.student_info?.student_lrn, item.student_info?.student_name || meta.student_name, item.student_info?.student_username)} — Additional mastery questions (fresh questions, not a remedial). Approval assigns only to this student.
                </Text>
              </View>
            ) : null}
            {meta?.target_module_title ? (
              <View style={styles.moduleLinkBadge}>
                <MaterialIcons name="folder-special" size={14} color={teacherColors.primary} />
                <Text style={styles.moduleLinkText}>Publishes directly to module: {meta.target_module_title}</Text>
              </View>
            ) : null}
            {item.template?.remediation ? (
              <Text style={styles.metaLine}>Targeted Remediation ({item.template.purpose}) · release through student’s recorded plan.</Text>
            ) : null}
            {meta?.last_change_summary ? (
              <View style={styles.summaryBanner}>
                <MaterialIcons name="chat" size={14} color={teacherColors.aiViolet} />
                <Text style={styles.summaryBannerText}>Last AI adjustment: {meta.last_change_summary}</Text>
              </View>
            ) : null}

            {visibleProblems.map((prob, offset) => {
              const pIdx = currentProblem + offset;
              return (
              <View key={pIdx} style={styles.problemCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, flexWrap: 'wrap', gap: 6 }}>
                  {problems.length > 1 ? (
                    <Text style={[styles.problemIndexLabel, { marginBottom: 0 }]}>PROBLEM {pIdx + 1} OF {problems.length}</Text>
                  ) : (
                    <Text style={[styles.problemIndexLabel, { marginBottom: 0 }]}>PROBLEM 1</Text>
                  )}
                  {(meta?.tiered_pool || prob.difficulty_tier) ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={styles.countPill}>
                        <Text style={styles.countPillText}>Tier: {(prob.difficulty_tier || 'unset').toUpperCase()}</Text>
                      </View>

                    </View>
                  ) : null}
                </View>
                {validWidget(prob.visual_widget_config) && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setVisualPreview({config: prob.visual_widget_config!, key: `${item.id}:${pIdx}`})}
                    style={styles.visualPreviewChip}
                  >
                    <MaterialIcons name="preview" size={14} color={teacherColors.primary} />
                    <Text style={styles.moduleLinkText}>Preview visual activity</Text>
                  </Pressable>
                )}
                {prob.problem_text ? <Text style={styles.problemText}>{prob.problem_text}</Text> : null}
                {prob.diagram_type && prob.diagram_type !== 'none' && (
                  <SinagDiagram type={prob.diagram_type} data={prob.diagram_data || null} altText={prob.diagram_alt_text} />
                )}

                {prob.steps && prob.steps.length > 0 && (
                  <View style={styles.stepsArea}>
                    <Text style={styles.stepsLabel}>Answers & hints</Text>
                    {prob.steps.map((step: Step, idx: number) => {
                      const stepHints = normalizeHints(step.hints);
                      const activeMicroSkills = meta?.micro_skills || [];
                      const stepCode = (step.micro_skill_code || '').trim();
                      const matchedSkill = activeMicroSkills.find((m) => m.code === stepCode);
                      const isMissingTag = Boolean(meta?.tiered_pool) && !stepCode;
                      const isInvalidTag = Boolean(meta?.tiered_pool) && Boolean(stepCode) && activeMicroSkills.length > 0 && !matchedSkill;
                      return (
                        <View key={idx} style={styles.stepRow}>
                          <View style={styles.stepBadge}>
                            <Text style={styles.stepBadgeText}>{idx + 1}</Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            {(isMissingTag || isInvalidTag) && (
                              <Text style={{ color: teacherColors.danger, fontSize: 12, marginBottom: 6 }}>
                                {isMissingTag ? 'Skill required ? edit to assign.' : 'Skill needs correction ? edit to fix.'}
                              </Text>
                            )}
                            {step.instruction ? <Text style={styles.stepInstruction}>{step.instruction}</Text> : null}
                            {step.step_type === 'multiple_choice' && Array.isArray(step.options) && step.options.length > 0 && (
                              <View style={{ gap: 4, marginBottom: 8 }}>
                                {step.options.map((opt, oIdx) => {
                                  const isCorrect = opt.trim() === (step.answer_plain || '').trim();
                                  return (
                                    <View key={oIdx} style={[styles.mcOptionPill, isCorrect && styles.mcOptionPillCorrect]}>
                                      <MaterialIcons
                                        name={isCorrect ? 'check-circle' : 'radio-button-unchecked'}
                                        size={14}
                                        color={isCorrect ? teacherColors.success : teacherColors.inkMuted}
                                      />
                                      <Text style={[styles.mcOptionText, isCorrect && styles.mcOptionTextCorrect]}>{opt}</Text>
                                    </View>
                                  );
                                })}
                              </View>
                            )}
                            <AnswerChip step={step} />
                            <View style={styles.hintsPreview}>
                              <MaterialIcons name="lightbulb-outline" size={15} color={teacherColors.inkMuted} />
                              <View style={{ flex: 1, gap: 6 }}>
                                {stepHints.length ? stepHints.map((hint, hintIndex) => (
                                  <Text key={hintIndex} style={styles.hintsPreviewText}>
                                    <Text style={{ fontWeight: '700' }}>{stepHints.length > 1 ? `Hint ${hintIndex + 1}: ` : 'Hint: '}</Text>{hint}
                                  </Text>
                                )) : <Text style={styles.hintsPreviewText}>No hints added</Text>}
                              </View>
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            ); })}


          </View>
        ) : (
          <Text style={styles.noContent}>No content generated.</Text>
        )}

        {!!item.template?.content_payload?.concept_refresher && (
          <View style={styles.refresherBox}>
            <Text style={styles.refresherLabel}>CONCEPT REFRESHER</Text>
            <Text style={styles.refresherText}>{item.template.content_payload.concept_refresher}</Text>
          </View>
        )}
        {(item.status === 'pending' || item.status === 'in_review') ? (
          <View style={styles.actions}>
            <Pressable disabled={!!reviewingId} style={styles.copilotBtn} onPress={() => closeReviewThen(() => openQuizStudio(item))}>
              <MaterialIcons name="auto-awesome" size={15} color={teacherColors.aiViolet} />
              <Text style={styles.copilotBtnText}>Edit</Text>
            </Pressable>
            <View style={{ flex: 1 }} />
            <Pressable disabled={!!reviewingId} style={styles.rejectBtn} onPress={() => rejectLesson(item.id)}>
              <Text style={styles.rejectBtnText}>Reject</Text>
            </Pressable>
            <Pressable disabled={!!reviewingId} style={styles.approveBtn} onPress={() => approveLesson(item.id)}>
              <Text style={styles.approveBtnText}>Approve</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.actions}>
            <Text style={[styles.metaLine, { flex: 1, marginBottom: 0 }]}>
              {item.status === 'rejected'
                ? 'Rejected · retained for reference'
                : item.template?.published_quest
                  ? meta?.mastery_followup
                    ? 'Approved and assigned to the source student'
                    : meta?.target_module_title
                    ? `Approved · published in ${meta.target_module_title}`
                    : 'Approved · available in your homework library'
                  : 'Approved earlier · publication needs repair'}
            </Text>
            {item.status === 'approved' && !item.template?.published_quest && (
              <Pressable disabled={!!reviewingId} style={styles.approveBtn} onPress={() => approveLesson(item.id)}>
                <Text style={styles.approveBtnText}>Publish</Text>
              </Pressable>
            )}
            {item.status === 'approved' && item.template?.published_quest && item.template?.target_class && (
              <Pressable
                style={styles.approveBtn}
                onPress={() =>
                  closeReviewThen(() =>
                    router.push({
                      pathname: item.template?.remediation ? remediationRoute : classRoute,
                      params: {
                        classId: item.template!.target_class!,
                        initialTab: meta?.target_module_id ? 'curriculum' : 'quests',
                      },
                    } as any),
                  )
                }
              >
                <Text style={styles.approveBtnText}>
                  {item.template.remediation ? 'Open plan' : meta?.target_module_id ? 'Open module' : 'Open homework'}
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
    );
  };

  const renderModuleLessonItem = ({ item }: { item: ModuleLessonItem }) => {
    const snippet = (item.content?.text || '').slice(0, 320);
    const meta = item.generation_metadata;
    const revCount = meta?.revision_history?.length || 0;
    const createdLabel = formatCreatedAt(item.created_at);
    const relativeAge = formatRelativeAge(item.created_at);
    const reviewedLabel = item.status === 'published' ? formatCreatedAt(item.reviewed_at) : '';
    const accentColor =
      item.status === 'published'
        ? teacherColors.success
        : item.status === 'rejected'
          ? teacherColors.danger
          : teacherColors.aiViolet;

    return (
      <View style={styles.card}>
        <View style={[styles.cardAccentBar, { backgroundColor: accentColor }]} />
        <View style={styles.cardHeader}>
          <View style={styles.lessonSkillBadge}>
            <MaterialIcons name="menu-book" size={13} color={teacherColors.aiViolet} />
            <Text style={styles.lessonSkillBadgeText}>
              {item.class_name ? `${item.class_name} (G${item.grade_level}) · ` : ''}{item.module_title || 'Module Lesson'}
            </Text>
          </View>
          <View style={[styles.tierPill, item.status === 'published' ? styles.tierHigh : item.status === 'rejected' ? styles.tierRejected : styles.tierLow]}>
            <Text style={[styles.tierText, item.status === 'published' ? styles.tierHigh_text : item.status === 'rejected' ? styles.tierRejected_text : styles.tierLow_text]}>
              {item.status === 'pending_review' ? 'Needs Approval' : item.status === 'published' ? 'Published' : 'Rejected'}
            </Text>
          </View>
        </View>

        {createdLabel ? (
          <View style={styles.dateStrip}>
            <View style={styles.dateStripMain}>
              <MaterialIcons name="calendar-today" size={12.5} color={teacherColors.inkSecondary} />
              <Text style={styles.dateStripText}>Created {createdLabel}</Text>
            </View>
            {relativeAge ? (
              <View
                style={[
                  styles.agePill,
                  relativeAge.isRecent
                    ? styles.agePillNew
                    : relativeAge.isToday
                      ? styles.agePillToday
                      : styles.agePillOlder,
                ]}
              >
                <Text
                  style={[
                    styles.agePillText,
                    relativeAge.isRecent
                      ? styles.agePillTextNew
                      : relativeAge.isToday
                        ? styles.agePillTextToday
                        : styles.agePillTextOlder,
                  ]}
                >
                  {relativeAge.isRecent ? `NEW · ${relativeAge.label}` : relativeAge.isToday ? `Today · ${relativeAge.label}` : relativeAge.label}
                </Text>
              </View>
            ) : null}
            {reviewedLabel ? (
              <Text style={styles.approvedDateNote}>Approved {reviewedLabel}</Text>
            ) : null}
          </View>
        ) : null}

        <View style={styles.contentBox}>
          <Text style={styles.questName}>{item.title}</Text>
          <Text style={styles.metaLine}>
            Skill: {item.skill_name || 'Curriculum'}
            {revCount > 0 ? ` · ${revCount} AI revision${revCount === 1 ? '' : 's'}` : ''}
            {meta?.cloned_from_title ? ` · Draft copy of "${meta.cloned_from_title}"` : ''}
          </Text>
          {meta?.last_change_summary ? (
            <View style={styles.summaryBanner}>
              <MaterialIcons name="chat" size={14} color={teacherColors.aiViolet} />
              <Text style={styles.summaryBannerText}>Last AI adjustment: {meta.last_change_summary}</Text>
            </View>
          ) : null}
          <View style={[styles.problemCard, { maxHeight: 168, overflow: 'hidden' }]}>
            <TeacherMarkdownPreview content={snippet + ((item.content?.text?.length || 0) > 320 ? '\n\n*…tap Review & AI Co-Pilot to read full lesson*' : '')} />
          </View>
        </View>

        <View style={styles.actions}>
          {item.status !== 'published' && (
            <Pressable style={styles.copilotBtn} onPress={() => closeReviewThen(() => openLessonStudio(item))}>
              <MaterialIcons name="auto-awesome" size={15} color={teacherColors.aiViolet} />
              <Text style={styles.copilotBtnText}>Review & AI Co-Pilot</Text>
            </Pressable>
          )}
          <View style={{ flex: 1 }} />
          {item.class_id && (
            <Pressable
              style={styles.openClassBtn}
              onPress={() => closeReviewThen(() => router.push({ pathname: classRoute, params: { classId: item.class_id, initialTab: 'curriculum' } } as any))}
            >
              <Text style={styles.openClassBtnText}>Open Class</Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  };

  const handleGenerateRemedialPackage = async (plan: RemedialPlanReview) => {
    if (remedialBusy) return;
    const isQuizFailure = plan.origin === 'quiz_failure';
    setRemedialBusy(true);
    setErrorText('');
    setNotice(
      isQuizFailure
        ? 'Generating 5-item remedial quiz and review explanation…'
        : 'Generating 3-part remedial package (mini-lesson + guided practice + fresh quiz)…',
    );
    try {
      await api.post(`/remediations/${plan.id}/generate-drafts/`, undefined, { timeout: AI_REQUEST_TIMEOUT_MS });
      setNotice(
        isQuizFailure
          ? '5-item remedial draft ready. Review the explanation and questions below, then approve & release.'
          : '3-part remedial package drafted. Review the recap, guided practice, and fresh quiz below, then approve & release.',
      );
      await loadQueue(true);
    } catch (error: any) {
      setNotice('');
      setErrorText(formatTeacherError(error, 'Could not generate remedial drafts.'));
    } finally {
      setRemedialBusy(false);
    }
  };

  const handleRejectAndRegenerateRemedial = async (
    plan: RemedialPlanReview,
    targetPurpose?: 'practice' | 'followup',
  ) => {
    if (remedialBusy) return;
    const isQuizFailure = plan.origin === 'quiz_failure';
    const purposes: ('practice' | 'followup')[] = targetPurpose
      ? [targetPurpose]
      : isQuizFailure
        ? ['followup']
        : ['practice', 'followup'];
    const queueIdsToReject = purposes
      .map((p) => ({ purpose: p, draft: plan.drafts?.[p], status: plan.draft_status?.[p] }))
      .filter((row) => row.draft?.queue_id && (row.status === 'pending' || row.status === 'in_review'))
      .map((row) => row.draft!.queue_id);
    if (!queueIdsToReject.length) return;
    setRemedialBusy(true);
    setErrorText('');
    const label = targetPurpose === 'practice' ? 'guided practice' : targetPurpose === 'followup' ? 'remedial quiz' : 'remedial drafts';
    setNotice(`Discarding ${label} and generating a fresh replacement…`);
    try {
      for (const qid of queueIdsToReject) {
        await api.post(`/teacher/review-queue/${qid}/reject/`);
      }
      await api.post(`/remediations/${plan.id}/generate-drafts/`, undefined, { timeout: AI_REQUEST_TIMEOUT_MS });
      setNotice(
        isQuizFailure
          ? 'Rejected old draft and generated a fresh 5-item remedial for your review.'
          : `Rejected old ${label} and generated a fresh replacement for your review.`,
      );
      await loadQueue(true);
    } catch (error: any) {
      setNotice('');
      setErrorText(formatTeacherError(error, `Could not reject and regenerate ${label}.`));
      await loadQueue(true);
    } finally {
      setRemedialBusy(false);
    }
  };

  const handleApproveAndReleaseRemedial = async (plan: RemedialPlanReview) => {
    if (remedialBusy) return;
    setRemedialBusy(true);
    setErrorText('');
    setNotice('Approving & releasing remedial to student…');
    const isQuizFailure = plan.origin === 'quiz_failure';
    const purposes: ('practice' | 'followup')[] = isQuizFailure ? ['followup'] : ['practice', 'followup'];
    try {
      for (const purpose of purposes) {
        const draft = plan.drafts?.[purpose];
        const st = plan.draft_status?.[purpose];
        if (draft?.queue_id && (st === 'pending' || st === 'in_review')) {
          await api.post(`/teacher/review-queue/${draft.queue_id}/approve/`, undefined, { timeout: 60000 });
        }
      }
      if (!isQuizFailure) {
        await api.post(`/remediations/${plan.id}/release/`);
      }
      setReviewSelection(null);
      setNotice(`Remedial approved and released to ${formatStudentLrn(plan.student_lrn, plan.student_name, plan.student_username)}.`);
      await loadQueue(true);
    } catch (error: any) {
      setNotice('');
      setErrorText(formatTeacherError(error, 'Could not approve and release remedial.'));
      await loadQueue(true);
    } finally {
      setRemedialBusy(false);
    }
  };

  const renderRemedialDetail = (plan: RemedialPlanReview) => {
    const studentTag = formatStudentLrn(plan.student_lrn, plan.student_name, plan.student_username);
    const isReleased = Boolean(plan.released_at);
    const isQuizFailure = plan.origin === 'quiz_failure';
    const pracDraft = plan.drafts?.practice;
    const follDraft = plan.drafts?.followup;
    const pracStatus = plan.draft_status?.practice;
    const follStatus = plan.draft_status?.followup;
    const needsDrafts = isQuizFailure
      ? !follDraft || follStatus === 'rejected'
      : !pracDraft || pracStatus === 'rejected' || !follDraft || follStatus === 'rejected';
    const canApproveAndRelease = isQuizFailure
      ? !isReleased && Boolean(follDraft) && follStatus !== 'rejected'
      : !isReleased &&
        Boolean(pracDraft) &&
        Boolean(follDraft) &&
        pracStatus !== 'rejected' &&
        follStatus !== 'rejected';
    const weakKcs = (plan.weak_kcs || []).filter((kc) => kc.needs_support).slice(0, 3);
    const purposesToRender: ('practice' | 'followup')[] = isQuizFailure ? ['followup'] : ['practice', 'followup'];

    return (
      <View style={styles.card}>
        <View style={[styles.cardAccentBar, { backgroundColor: isReleased ? teacherColors.success : teacherColors.danger }]} />

        {/* Explicit Student LRN + Remedial Required Alert Banner */}
        <View style={isReleased ? styles.remedialApprovedBanner : styles.remedialRequiredBanner}>
          <MaterialIcons
            name={isReleased ? 'check-circle' : 'warning-amber'}
            size={20}
            color={isReleased ? teacherColors.success : '#B91C1C'}
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.remedialBannerEyebrow, { color: isReleased ? teacherColors.success : '#991B1B' }]}>
              {isReleased
                ? 'REMEDIAL RELEASED TO STUDENT'
                : isQuizFailure
                  ? '5-ITEM QUIZ REMEDIAL · AWAITING TEACHER APPROVAL'
                  : 'REMEDIAL REQUIRED · AWAITING TEACHER APPROVAL'}
            </Text>
            <Text style={[styles.remedialBannerMain, { color: isReleased ? '#14532D' : '#7F1D1D' }]}>
              {studentTag} {isReleased ? 'has been assigned this remedial.' : 'is awaiting teacher approval.'}
            </Text>
            <Text style={[styles.remedialBannerSub, { color: isReleased ? '#166534' : '#991B1B' }]}>
              {isQuizFailure && plan.parent_quiz_name
                ? `${plan.parent_quiz_name}${plan.score_correct != null && plan.score_total != null ? ` · Scored ${plan.score_correct}/${plan.score_total} (${Math.round(plan.score_percent ?? 0)}%)` : ''}`
                : plan.remedial_reason_label || 'Remedial required'}
              {plan.class_name ? ` · ${plan.class_name}` : ''}
              {plan.grade_level ? ` (Grade ${plan.grade_level})` : ''}
            </Text>
          </View>
        </View>

        <View style={styles.contentBox}>
          <Text style={styles.questName}>{plan.skill_name}</Text>
          <Text style={styles.metaLine}>
            {plan.mastery_band_label ? `Current Band: ${plan.mastery_band_label}` : 'Targeted Remediation'}
            {isQuizFailure && plan.parent_quiz_name ? ` · Parent Quiz: ${plan.parent_quiz_name}` : ''}
          </Text>

          {weakKcs.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {weakKcs.map((kc) => (
                <View key={kc.code} style={styles.weakKcChip}>
                  <Text style={styles.weakKcChipText}>Weak skill: {kc.name}</Text>
                </View>
              ))}
            </View>
          )}

          {!isReleased && needsDrafts && (
            <Pressable
              accessibilityRole="button"
              disabled={remedialBusy}
              onPress={() => void handleGenerateRemedialPackage(plan)}
              style={[styles.generateRemedialBtn, remedialBusy && { opacity: 0.6 }]}
            >
              {remedialBusy ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <MaterialIcons
                  name={plan.state === 'generation_failed' ? 'refresh' : 'auto-awesome'}
                  size={18}
                  color="#FFF"
                />
              )}
              <Text style={styles.generateRemedialBtnText}>
                {remedialBusy
                  ? 'Generating Remedial…'
                  : plan.state === 'generation_failed'
                    ? 'Retry Generation'
                    : 'Generate Remedial'}
              </Text>
            </Pressable>
          )}

          {/* Part 1: Targeted Mini-Lesson */}
          {plan.explanation ? (
            <View style={styles.remedialPartBox}>
              <Text style={styles.remedialPartLabel}>
                {isQuizFailure ? '1. REVIEW EXPLANATION (SHOWN BEFORE QUESTION 1)' : '1. TARGETED MINI-LESSON RECAP'}
              </Text>
              <TeacherMarkdownPreview content={plan.explanation} />
            </View>
          ) : null}

          {/* Parts 2 & 3 (or single-stage 5-item remedial for quiz_failure) */}
          {purposesToRender.map((purpose, partIdx) => {
            const draft = plan.drafts?.[purpose];
            const st = plan.draft_status?.[purpose];
            const probs = draft ? extractProblems(draft.payload) : [];
            const foundQueueItem = draft?.queue_id ? queue.find((q) => q.id === draft.queue_id) : undefined;
            const editableQueueItem: LessonReview | undefined = draft?.queue_id
              ? {
                  ...(foundQueueItem || {
                    id: draft.queue_id,
                    skill: plan.skill_id,
                    skill_name: plan.skill_name,
                    tier: 'low_confidence',
                    created_at: plan.created_at || new Date().toISOString(),
                    status: (st === 'in_review' ? 'in_review' : 'pending') as LessonReview['status'],
                  }),
                  template: {
                    id: foundQueueItem?.template?.id || draft.queue_id,
                    target_class: plan.class_id || null,
                    published_quest: draft.published_quest_id,
                    remediation: plan.id,
                    purpose,
                    generation_metadata: draft.generation_metadata || foundQueueItem?.template?.generation_metadata,
                    content_payload: {
                      ...(draft.payload || foundQueueItem?.template?.content_payload || {}),
                      explanation:
                        draft.payload?.explanation ||
                        foundQueueItem?.template?.content_payload?.explanation ||
                        plan.explanation ||
                        '',
                    },
                  },
                }
              : undefined;
            return (
              <View key={purpose} style={styles.remedialPartBox}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                  <Text style={styles.remedialPartLabel}>
                    {isQuizFailure
                      ? '2. 5-ITEM REMEDIAL QUIZ (COUNTS FOR BKT)'
                      : partIdx === 0
                        ? '2. GUIDED PRACTICE (NO BKT PENALTY)'
                        : '3. FRESH REMEDIAL QUIZ (COUNTS FOR BKT)'}
                  </Text>
                  <Text style={styles.remedialPartStatus}>
                    {st ? st.replace(/_/g, ' ').toUpperCase() : 'NOT DRAFTED'}
                  </Text>
                </View>
                {draft ? (
                  <>
                    <Text style={{ fontSize: 13.5, fontWeight: '800', color: teacherColors.ink, marginBottom: 6 }}>
                      {draft.payload.quest_name || (purpose === 'practice' ? 'Guided Practice' : 'Remedial Quiz')} · {probs.length} {probs.length === 1 ? 'problem' : 'problems'}
                    </Text>
                    {probs.map((prob, idx) => (
                      <View key={idx} style={[styles.problemCard, { marginBottom: 8 }]}>
                        <Text style={styles.problemIndexLabel}>PROBLEM {idx + 1}</Text>
                        <Text style={styles.problemText}>{prob.problem_text}</Text>
                        {(prob.steps || []).map((step, sIdx) => (
                          <View key={sIdx} style={{ marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text style={{ fontSize: 12, color: teacherColors.inkSecondary, flex: 1 }}>
                              {prob.steps && prob.steps.length > 1 ? `Step ${sIdx + 1}: ` : ''}{step.instruction || 'Answer'}
                            </Text>
                            <AnswerChip step={step} />
                          </View>
                        ))}
                      </View>
                    ))}
                    {!isReleased && (st === 'pending' || st === 'in_review') && editableQueueItem ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
                        <Pressable
                          disabled={remedialBusy}
                          style={[styles.copilotBtn, remedialBusy && { opacity: 0.5 }]}
                          onPress={() => closeReviewThen(() => openQuizStudio(editableQueueItem))}
                        >
                          <MaterialIcons name="edit" size={14} color={teacherColors.aiViolet} />
                          <Text style={styles.copilotBtnText}>
                            {isQuizFailure ? 'Edit Quiz' : purpose === 'practice' ? 'Edit Practice' : 'Edit Quiz'}
                          </Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </>
                ) : (
                  <Text style={styles.metaLine}>
                    {plan.state === 'generation_failed'
                      ? 'Previous AI generation failed. Tap “Retry Generation” above to generate fresh questions.'
                      : 'Tap “Generate Remedial” above to draft the explanation and questions automatically.'}
                  </Text>
                )}
              </View>
            );
          })}
        </View>

        <View style={styles.actions}>
          <Pressable
            disabled={remedialBusy}
            style={styles.openClassBtn}
            onPress={() =>
              closeReviewThen(() =>
                router.push({
                  pathname: remediationRoute,
                  params: { classId: plan.class_id, studentId: plan.student_id },
                } as any),
              )
            }
          >
            <Text style={styles.openClassBtnText}>View Details</Text>
          </Pressable>
          <View style={{ flex: 1 }} />
          {!isReleased && ((pracStatus === 'pending' || pracStatus === 'in_review') || (follStatus === 'pending' || follStatus === 'in_review')) ? (
            <Pressable
              accessibilityRole="button"
              disabled={remedialBusy}
              style={[styles.rejectBtn, remedialBusy && { opacity: 0.6 }]}
              onPress={() => void handleRejectAndRegenerateRemedial(plan)}
            >
              <Text style={styles.rejectBtnText}>Regenerate</Text>
            </Pressable>
          ) : null}
          {canApproveAndRelease ? (
            <Pressable
              disabled={remedialBusy}
              style={[styles.approveBtn, remedialBusy && { opacity: 0.6 }]}
              onPress={() => void handleApproveAndReleaseRemedial(plan)}
            >
              {remedialBusy ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <Text style={styles.approveBtnText}>Approve & Release</Text>
              )}
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  };

  const sortedRemedials = useMemo(() => {
    const dir = sortOrder === 'newest' ? -1 : 1;
    const q = searchQuery.trim().toLowerCase();
    return [...remedialPlans]
      .filter((a) => {
        if (!q) return true;
        return (
          (a.student_name || '').toLowerCase().includes(q) ||
          (a.student_lrn || '').toLowerCase().includes(q) ||
          (a.student_username || '').toLowerCase().includes(q) ||
          (a.skill_name || '').toLowerCase().includes(q) ||
          (a.parent_quiz_name || '').toLowerCase().includes(q) ||
          (a.class_name || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ta = parseIsoDate(a.created_at || undefined)?.getTime() ?? 0;
        const tb = parseIsoDate(b.created_at || undefined)?.getTime() ?? 0;
        return (ta - tb) * dir;
      });
  }, [remedialPlans, sortOrder, searchQuery]);

  const groupedRemedials = useMemo(() => {
    type StudentRemedialGroup = {
      studentKey: string;
      studentTag: string;
      className: string;
      plans: RemedialPlanReview[];
      pendingCount: number;
      releasedCount: number;
    };
    const map = new Map<string, StudentRemedialGroup>();
    for (const plan of sortedRemedials) {
      const studentKey =
        plan.student_id ||
        `${(plan.student_name || '').trim().toLowerCase()}|${(plan.student_lrn || '').trim().toLowerCase()}`;
      let group = map.get(studentKey);
      if (!group) {
        group = {
          studentKey,
          studentTag: formatStudentLrn(plan.student_lrn, plan.student_name, plan.student_username),
          className: plan.class_name || '',
          plans: [],
          pendingCount: 0,
          releasedCount: 0,
        };
        map.set(studentKey, group);
      } else if (!group.className && plan.class_name) {
        group.className = plan.class_name;
      }
      group.plans.push(plan);
      if (plan.released_at) group.releasedCount += 1;
      else group.pendingCount += 1;
    }
    return [...map.values()];
  }, [sortedRemedials]);

  const sortedQueue = useMemo(() => {
    const dir = sortOrder === 'newest' ? -1 : 1;
    const q = searchQuery.trim().toLowerCase();
    return [...queue]
      .filter((item) => !item.template?.remediation)
      .filter((item) => {
        if (!q) return true;
        const name = item.template?.content_payload?.quest_name || '';
        return (
          name.toLowerCase().includes(q) ||
          (item.skill_name || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ta = parseIsoDate(a.created_at || a.template?.created_at)?.getTime() ?? 0;
        const tb = parseIsoDate(b.created_at || b.template?.created_at)?.getTime() ?? 0;
        return (ta - tb) * dir;
      });
  }, [queue, sortOrder, searchQuery]);

  const sortedLessonItems = useMemo(() => {
    const dir = sortOrder === 'newest' ? -1 : 1;
    const q = searchQuery.trim().toLowerCase();
    return [...lessonItems]
      .filter((item) => {
        if (!q) return true;
        return (
          (item.title || '').toLowerCase().includes(q) ||
          (item.skill_name || '').toLowerCase().includes(q) ||
          (item.module_title || '').toLowerCase().includes(q) ||
          (item.class_name || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ta = parseIsoDate(a.created_at)?.getTime() ?? 0;
        const tb = parseIsoDate(b.created_at)?.getTime() ?? 0;
        return (ta - tb) * dir;
      });
  }, [lessonItems, sortOrder, searchQuery]);

  const displayedCount =
    contentKind === 'remedials'
      ? sortedRemedials.length
      : contentKind === 'quizzes'
        ? sortedQueue.length
        : sortedLessonItems.length;
  const selectedRemedial = reviewSelection?.kind === 'remedials' ? remedialPlans.find(item => item.id === reviewSelection.id) : undefined;
  const selectedQuiz = reviewSelection?.kind === 'quizzes' ? queue.find(item => item.id === reviewSelection.id) : undefined;
  const selectedLesson = reviewSelection?.kind === 'lessons' ? lessonItems.find(item => item.id === reviewSelection.id) : undefined;
  const reviewTitle = selectedRemedial
    ? `${formatStudentLrn(selectedRemedial.student_lrn, selectedRemedial.student_name, selectedRemedial.student_username)}`
    : selectedQuiz?.template?.content_payload?.quest_name || selectedQuiz?.skill_name || selectedLesson?.title || 'Review';
  const closeReview = () => { if (!reviewingId && !remedialBusy) setReviewSelection(null); };

  const renderReviewRow = (id: string, title: string, subtitle: string, kind: 'quizzes' | 'lessons') => (
    <Pressable accessibilityRole="button" accessibilityLabel={`Review ${title}`} onPress={() => { setQuizProblemIndex(0); setReviewSelection({ kind, id }); }} style={({ pressed }) => [styles.reviewSummaryRow, pressed && { opacity: 0.7 }]}>
      <View style={styles.reviewSummaryIcon}><MaterialIcons name={kind === 'quizzes' ? 'auto-awesome' : 'menu-book'} size={20} color={teacherColors.primary} /></View>
      <View style={{ flex: 1 }}><Text numberOfLines={2} style={styles.reviewSummaryTitle}>{title}</Text><Text numberOfLines={1} style={styles.reviewSummarySubtitle}>{subtitle}</Text></View>
      <MaterialIcons name="chevron-right" size={22} color={teacherColors.inkMuted} />
    </Pressable>
  );
  const quizHistory = editingItem?.template?.generation_metadata?.revision_history || [];
  const lessonHistory = activeLesson?.generation_metadata?.revision_history || [];

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Review</Text>
        </View>
        <Pressable
          onPress={() => void loadQueue(true)}
          style={styles.refreshBtn}
          accessibilityRole="button"
          accessibilityLabel="Refresh review queue"
        >
          <MaterialIcons name="refresh" size={20} color={teacherColors.primary} />
        </Pressable>
      </View>

      {notice ? (
        <View style={styles.inlineNoticeBanner}>
          <MaterialIcons name="check-circle" size={16} color={teacherColors.success} />
          <Text style={styles.inlineNoticeText}>{notice}</Text>
        </View>
      ) : null}
      {errorText ? (
        <View style={styles.inlineErrorBanner}>
          <MaterialIcons name="error-outline" size={16} color={teacherColors.danger} />
          <Text accessibilityRole="alert" style={styles.inlineErrorText}>{errorText}</Text>
        </View>
      ) : null}

      {/* Clean Studio Segmented Content Switcher: Remedials vs Quizzes vs Lessons */}
      <View style={styles.kindSwitcherWrap}>
        <View style={styles.kindSwitcherTrack}>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: contentKind === 'remedials' }}
            onPress={() => { userPickedTabRef.current = true; setContentKind('remedials'); }}
            style={[styles.kindTab, contentKind === 'remedials' && styles.kindTabActive]}
          >
            <MaterialIcons name="healing" size={15} color={contentKind === 'remedials' ? '#B91C1C' : teacherColors.inkMuted} />
            <Text style={[styles.kindTabText, contentKind === 'remedials' && { color: '#B91C1C' }]}>
              Remedials
            </Text>
            {pendingCounts.remedials > 0 && (
              <View style={[styles.kindBadge, { backgroundColor: '#DC2626' }]}>
                <Text style={styles.kindBadgeText}>{pendingCounts.remedials}</Text>
              </View>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: contentKind === 'quizzes' }}
            onPress={() => { userPickedTabRef.current = true; setContentKind('quizzes'); }}
            style={[styles.kindTab, contentKind === 'quizzes' && styles.kindTabActive]}
          >
            <MaterialIcons name="assignment" size={15} color={contentKind === 'quizzes' ? teacherColors.primary : teacherColors.inkMuted} />
            <Text style={[styles.kindTabText, contentKind === 'quizzes' && styles.kindTabTextActive]}>
              Homework
            </Text>
            {pendingCounts.quizzes > 0 && (
              <View style={[styles.kindBadge, contentKind === 'quizzes' && styles.kindBadgeActive]}>
                <Text style={styles.kindBadgeText}>{pendingCounts.quizzes}</Text>
              </View>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: contentKind === 'lessons' }}
            onPress={() => { userPickedTabRef.current = true; setContentKind('lessons'); }}
            style={[styles.kindTab, contentKind === 'lessons' && styles.kindTabActive]}
          >
            <MaterialIcons name="auto-stories" size={15} color={contentKind === 'lessons' ? teacherColors.primary : teacherColors.inkMuted} />
            <Text style={[styles.kindTabText, contentKind === 'lessons' && styles.kindTabTextActive]}>
              Lessons
            </Text>
            {pendingCounts.lessons > 0 && (
              <View style={[styles.kindBadge, contentKind === 'lessons' && styles.kindBadgeActive]}>
                <Text style={styles.kindBadgeText}>{pendingCounts.lessons}</Text>
              </View>
            )}
          </Pressable>
        </View>
      </View>

      {contentKind !== 'remedials' && pendingCounts.remedials > 0 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => { userPickedTabRef.current = true; setContentKind('remedials'); setStatusFilter('pending'); }}
          style={styles.remedialAlertStrip}
        >
          <MaterialIcons name="warning-amber" size={18} color="#B91C1C" />
          <Text style={styles.remedialAlertStripText}>
            {pendingCounts.remedials} {pendingCounts.remedials === 1 ? 'remedial is' : 'remedials are'} awaiting teacher approval — Tap to review
          </Text>
          <MaterialIcons name="chevron-right" size={18} color="#B91C1C" />
        </Pressable>
      )}

      {/* Clean Status Filter Strip */}
      <View style={styles.statusFilterRow}>
        {(['pending', 'approved', 'rejected'] as const).map((value) => {
          const active = statusFilter === value;
          return (
            <Pressable
              key={value}
              disabled={!!reviewingId}
              onPress={() => setStatusFilter(value)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.statusChip, active && styles.statusChipActive]}
            >
              <Text style={[styles.statusChipText, active && styles.statusChipTextActive]}>
                {value === 'approved' && contentKind === 'remedials' ? 'Released' : value[0].toUpperCase() + value.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Clean Search Input */}
      <View style={styles.reviewSearchWrap}>
        <View style={styles.reviewSearchBox}>
          <MaterialIcons name="search" size={17} color={teacherColors.inkMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={
              contentKind === 'remedials'
                ? 'Search student, LRN, or topic...'
                : contentKind === 'quizzes'
                  ? 'Search homework or topic...'
                  : 'Search lesson, topic, or class...'
            }
            placeholderTextColor={teacherColors.inkMuted}
            style={styles.reviewSearchInput}
            returnKeyType="search"
          />
          {searchQuery.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setSearchQuery('')}
              style={{ padding: 2 }}
            >
              <MaterialIcons name="close" size={16} color={teacherColors.inkMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Count & Newest/Oldest Sort Bar */}
      <View style={styles.sortMetaRow}>
        <Text style={styles.sortMetaCount}>
          {contentKind === 'remedials'
            ? `${groupedRemedials.length} ${groupedRemedials.length === 1 ? 'student' : 'students'} · ${displayedCount} ${displayedCount === 1 ? 'remedial' : 'remedials'}`
            : `${displayedCount} ${
                contentKind === 'quizzes'
                  ? displayedCount === 1
                    ? 'homework draft'
                    : 'homework drafts'
                  : displayedCount === 1
                    ? 'lesson draft'
                    : 'lesson drafts'
              }`}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Sort by date, currently ${sortOrder === 'newest' ? 'newest first' : 'oldest first'}`}
          onPress={() => setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
          style={styles.sortToggleBtn}
        >
          <MaterialIcons name="swap-vert" size={15} color={teacherColors.primary} />
          <Text style={styles.sortToggleText}>
            {sortOrder === 'newest' ? 'Newest first' : 'Oldest first'}
          </Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={teacherColors.primary} style={styles.loader} />
      ) : contentKind === 'remedials' ? (
        <FlatList
          data={groupedRemedials}
          keyExtractor={(group) => group.studentKey}
          renderItem={({ item: group }) => {
            const allReleased = group.pendingCount === 0 && group.releasedCount > 0;
            const isExpanded = Boolean(expandedRemedialStudents[group.studentKey]);
            const visiblePlans = isExpanded ? group.plans : group.plans.slice(0, 3);
            const hiddenCount = group.plans.length - visiblePlans.length;

            return (
              <View
                style={[
                  styles.remedialStudentCard,
                  allReleased && styles.remedialStudentCardReleased,
                ]}
              >
                {/* Student Header */}
                <View style={styles.remedialStudentHeader}>
                  <View
                    style={[
                      styles.remedialRowIcon,
                      allReleased && { backgroundColor: teacherColors.successSoft },
                    ]}
                  >
                    <MaterialIcons
                      name={allReleased ? 'check-circle' : 'person'}
                      size={20}
                      color={allReleased ? teacherColors.success : '#B91C1C'}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.remedialRowHeadline} numberOfLines={1}>
                      {group.studentTag}
                    </Text>
                    <Text style={styles.reviewSummarySubtitle} numberOfLines={1}>
                      {group.className ? `${group.className} · ` : ''}
                      {allReleased
                        ? `${group.releasedCount} ${group.releasedCount === 1 ? 'remedial' : 'remedials'} released`
                        : `${group.pendingCount} awaiting approval${group.releasedCount > 0 ? ` · ${group.releasedCount} released` : ''}`}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.remedialStatusBadge,
                      allReleased && styles.remedialStatusBadgeDone,
                    ]}
                  >
                    <Text
                      style={[
                        styles.remedialStatusBadgeText,
                        allReleased && { color: teacherColors.success },
                      ]}
                    >
                      {group.plans.length} {group.plans.length === 1 ? 'TOPIC' : 'TOPICS'}
                    </Text>
                  </View>
                </View>

                {/* Combined Topic Rows inside One Student Card */}
                <View style={styles.remedialStudentTopics}>
                  {visiblePlans.map((item, idx) => {
                    const isReleased = Boolean(item.released_at);
                    const isQuizFailure = item.origin === 'quiz_failure';
                    const hasReadyDraft = isQuizFailure
                      ? Boolean(item.drafts?.followup && item.draft_status?.followup !== 'rejected')
                      : Boolean(
                          item.drafts?.practice &&
                            item.drafts?.followup &&
                            item.draft_status?.practice !== 'rejected' &&
                            item.draft_status?.followup !== 'rejected',
                        );
                    const draftSummaryText = isReleased
                      ? 'Released to student'
                      : hasReadyDraft
                        ? isQuizFailure
                          ? '5-item draft ready'
                          : 'Draft ready to approve'
                        : item.state === 'generation_failed'
                          ? 'Generation failed — tap to retry'
                          : 'Needs AI draft';
                    return (
                      <Pressable
                        key={item.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Review ${item.skill_name} remedial for ${group.studentTag}`}
                        onPress={() => setReviewSelection({ kind: 'remedials', id: item.id })}
                        style={({ pressed }) => [
                          styles.remedialTopicSubRow,
                          idx > 0 && styles.remedialTopicSubRowBorder,
                          pressed && { opacity: 0.72 },
                        ]}
                      >
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <Text style={styles.remedialTopicTitle} numberOfLines={1}>
                            {item.skill_name}
                          </Text>
                          <Text style={styles.remedialRowReason} numberOfLines={1}>
                            {isQuizFailure && item.parent_quiz_name
                              ? `${item.parent_quiz_name}${item.score_correct != null && item.score_total != null ? ` · ${item.score_correct}/${item.score_total} (${Math.round(item.score_percent ?? 0)}%)` : ''}`
                              : item.remedial_reason_label || 'Remedial required'}
                          </Text>
                          <Text
                            style={[
                              styles.remedialTopicStatusLine,
                              { color: isReleased ? teacherColors.success : hasReadyDraft ? teacherColors.warning : '#B91C1C' },
                            ]}
                            numberOfLines={1}
                          >
                            {draftSummaryText}
                          </Text>
                        </View>
                        <MaterialIcons
                          name="chevron-right"
                          size={20}
                          color={isReleased ? teacherColors.inkMuted : '#B91C1C'}
                        />
                      </Pressable>
                    );
                  })}
                </View>

                {group.plans.length > 3 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      setExpandedRemedialStudents((prev) => ({
                        ...prev,
                        [group.studentKey]: !prev[group.studentKey],
                      }))
                    }
                    style={styles.remedialExpandBtn}
                  >
                    <Text style={styles.remedialExpandText}>
                      {isExpanded
                        ? 'Show fewer topics'
                        : `Show ${hiddenCount} more ${hiddenCount === 1 ? 'topic' : 'topics'}`}
                    </Text>
                    <MaterialIcons
                      name={isExpanded ? 'expand-less' : 'expand-more'}
                      size={16}
                      color={teacherColors.primary}
                    />
                  </Pressable>
                ) : null}
              </View>
            );
          }}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIconCircle}>
                <MaterialIcons name="done-all" size={32} color={teacherColors.primary} />
              </View>
              <Text style={styles.emptyTitle}>All clear</Text>
              <Text style={styles.emptyText}>
                {statusFilter === 'pending'
                  ? 'No students are awaiting remedial approval right now.'
                  : `No ${statusFilter === 'approved' ? 'released' : 'rejected'} remedials right now.`}
              </Text>
            </View>
          }
        />
      ) : contentKind === 'quizzes' ? (
        <FlatList
          data={sortedQueue}
          keyExtractor={(i) => i.id}
          renderItem={({ item }) => {
            const questionCount = extractProblems(item.template?.content_payload).length;
            const meta = item.template?.generation_metadata;
            const isFollowup = Boolean(meta?.mastery_followup);
            const title = isFollowup
              ? `${formatStudentLrn(item.student_info?.student_lrn, item.student_info?.student_name || meta?.student_name, item.student_info?.student_username)} — Additional mastery questions`
              : (item.template?.content_payload?.quest_name || item.skill_name || 'Quiz draft');
            const subtitle = isFollowup
              ? `${item.skill_name || 'Topic'} · ${questionCount} fresh ${questionCount === 1 ? 'question' : 'questions'} (not a remedial)`
              : `Quiz · ${questionCount} ${questionCount === 1 ? 'question' : 'questions'}`;
            return renderReviewRow(item.id, title, subtitle, 'quizzes');
          }}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIconCircle}>
                <MaterialIcons name="done-all" size={32} color={teacherColors.primary} />
              </View>
              <Text style={styles.emptyTitle}>All clear</Text>
              <Text style={styles.emptyText}>No {statusFilter} AI quiz drafts right now.</Text>
            </View>
          }
        />
      ) : (
        <FlatList
          data={sortedLessonItems}
          keyExtractor={(i) => i.id}
          renderItem={({ item }) => renderReviewRow(item.id, item.title || 'Lesson draft', item.class_name || item.module_title || 'Lesson', 'lessons')}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIconCircle}>
                <MaterialIcons name="done-all" size={32} color={teacherColors.primary} />
              </View>
              <Text style={styles.emptyTitle}>All clear</Text>
              <Text style={styles.emptyText}>No {statusFilter} AI module lessons right now.</Text>
            </View>
          }
        />
      )}

      {/* ===== QUIZ CO-PILOT & MULTI-PROBLEM EDIT MODAL ===== */}
      <Modal
        transparent
        animationType="fade"
        visible={!!(selectedRemedial || selectedQuiz || selectedLesson) && !editingItem && !activeLesson && !visualPreview}
        onRequestClose={() => closeReviewThen()}
        onDismiss={flushPendingReviewAction}
      >
        <View style={styles.reviewPopupBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close review" onPress={closeReview} />
          <View accessibilityViewIsModal style={[styles.reviewPopup, { marginTop: reviewInsets.top + 16, paddingBottom: Math.max(reviewInsets.bottom, 12) }]}>
            <View style={styles.reviewPopupHandle} />
            <View style={styles.reviewPopupHeader}>
              <Text numberOfLines={2} style={styles.reviewPopupTitle}>{reviewTitle}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close review" disabled={!!reviewingId || remedialBusy} onPress={closeReview} style={styles.refreshBtn}><MaterialIcons name="close" size={22} color={teacherColors.primary} /></Pressable>
            </View>
            {errorText ? <Text accessibilityRole="alert" style={[styles.inlineErrorText, { paddingHorizontal: 16, paddingBottom: 8 }]}>{errorText}</Text> : null}
            {selectedQuiz && (() => {
              const count = extractProblems(selectedQuiz.template?.content_payload).length;
              const current = Math.min(quizProblemIndex, Math.max(0, count - 1));
              const move = (index: number) => { setQuizProblemIndex(index); reviewScrollRef.current?.scrollTo({ y: 0, animated: false }); };
              return count > 0 ? <View style={styles.questionNavigation}>
                <Pressable accessibilityRole="button" accessibilityLabel="Previous question" disabled={current === 0} onPress={() => move(current - 1)} style={[styles.refreshBtn, current === 0 && { opacity: 0.35 }]}><MaterialIcons name="chevron-left" size={26} color={teacherColors.primary} /></Pressable>
                <Text accessibilityLiveRegion="polite" style={styles.reviewSummaryTitle}>Question {current + 1} of {count}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Next question" disabled={current === count - 1} onPress={() => move(current + 1)} style={[styles.refreshBtn, current === count - 1 && { opacity: 0.35 }]}><MaterialIcons name="chevron-right" size={26} color={teacherColors.primary} /></Pressable>
              </View> : null;
            })()}
            <ScrollView ref={reviewScrollRef} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 12 }}>
              {selectedRemedial
                ? renderRemedialDetail(selectedRemedial)
                : selectedQuiz
                  ? renderQuizItem({ item: selectedQuiz })
                  : selectedLesson
                    ? renderModuleLessonItem({ item: selectedLesson })
                    : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
      <ChoiceSheetHostModal animationType="slide" transparent visible={!!editingItem} onRequestClose={() => setEditingItem(null)}>
        <SheetBackdrop style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Edit quiz</Text>
                <Text style={styles.sheetSubtitle}>Draft</Text>
              </View>
              <Pressable onPress={() => setEditingItem(null)} style={{ padding: 4 }}>
                <MaterialIcons name="close" size={25} color="#66717F" />
              </Pressable>
            </View>

            {quizModalNotice ? (
              <View style={styles.noticeBox}>
                <MaterialIcons name="check-circle" size={16} color="#1A7A43" />
                <Text style={styles.noticeBoxText}>{quizModalNotice}</Text>
              </View>
            ) : null}
            {quizModalError ? (
              <View style={styles.errorBox}>
                <MaterialIcons name="error-outline" size={16} color="#A12B33" />
                <Text style={styles.errorBoxText}>{quizModalError}</Text>
              </View>
            ) : null}

            {!!editState?.problems.length && <View style={styles.questionNavigation}>
              <Pressable accessibilityRole="button" accessibilityLabel="Previous question" disabled={editorQuestion <= 0} onPress={() => { setEditorQuestion(value => Math.max(0, value - 1)); editorScrollRef.current?.scrollTo({ y: 0, animated: false }); }} style={[styles.refreshBtn, editorQuestion <= 0 && { opacity: 0.35 }]}><MaterialIcons name="chevron-left" size={26} color={teacherColors.primary} /></Pressable>
              <Text style={styles.reviewSummaryTitle}>Question {Math.min(editorQuestion + 1, editState.problems.length)} of {editState.problems.length}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Next question" disabled={editorQuestion >= editState.problems.length - 1} onPress={() => { setEditorQuestion(value => value + 1); editorScrollRef.current?.scrollTo({ y: 0, animated: false }); }} style={[styles.refreshBtn, editorQuestion >= editState.problems.length - 1 && { opacity: 0.35 }]}><MaterialIcons name="chevron-right" size={26} color={teacherColors.primary} /></Pressable>
            </View>}
            <ScrollView ref={editorScrollRef} style={styles.formScroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

              {/* Conversational AI Co-Pilot Box */}
              {!editingItem?.template?.generation_metadata?.tiered_pool && <View style={styles.copilotPanel}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <MaterialIcons name="auto-awesome" size={18} color="#5B21B6" />
                    <Text style={styles.copilotPanelTitle}>Adjust with AI</Text>
                  </View>
                  {quizHistory.length > 0 && (
                    <Pressable disabled={refiningQuiz} onPress={handleUndoQuizRevision} style={styles.undoBtn}>
                      <MaterialIcons name="undo" size={14} color="#5B21B6" />
                      <Text style={styles.undoBtnText}>Undo ({quizHistory.length})</Text>
                    </Pressable>
                  )}
                </View>

                {quizHistory.length > 0 && (
                  <View style={{ marginBottom: 8, gap: 4 }}>
                    {quizHistory.slice(-2).map((turn, tIdx) => (
                      <View key={tIdx} style={styles.historyBubble}>
                        <Text style={styles.historyPrompt}>You: “{turn.instruction}”</Text>
                        {turn.change_summary ? <Text style={styles.historyReply}>AI: {turn.change_summary}</Text> : null}
                      </View>
                    ))}
                  </View>
                )}

                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {QUIZ_QUICK_CHIPS.map((chip) => (
                      <Pressable
                        key={chip}
                        disabled={refiningQuiz}
                        onPress={() => handleRefineQuizWithAI(chip)}
                        style={styles.quickChip}
                      >
                        <Text style={styles.quickChipText}>{chip}</Text>
                      </Pressable>
                    ))}
                    {!editingItem?.template?.remediation && (
                      <Pressable
                        disabled={refiningQuiz}
                        onPress={() => handleRefineQuizWithAI('Add 1 more distinct problem testing this competency')}
                        style={styles.quickChip}
                      >
                        <Text style={styles.quickChipText}>+ Add 1 more AI question</Text>
                      </Pressable>
                    )}
                  </View>
                </ScrollView>

                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                  <TextInput
                    style={[styles.textInput, { flex: 1, minHeight: 46, backgroundColor: '#FFF' }]}
                    value={quizPrompt}
                    onChangeText={setQuizPrompt}
                    placeholder="Describe your changes..."
                    placeholderTextColor="#9AA4B2"
                    multiline
                  />
                  <Pressable
                    disabled={editingItem?.template?.generation_metadata?.tiered_pool || !quizPrompt.trim() || refiningQuiz}
                    onPress={() => handleRefineQuizWithAI()}
                    style={[styles.askAiBtn, (!quizPrompt.trim() || refiningQuiz) && { opacity: 0.5 }]}
                  >
                    {refiningQuiz ? <ActivityIndicator color="#FFF" size="small" /> : <MaterialIcons name="send" size={18} color="#FFF" />}
                  </Pressable>
                </View>
              </View>}

              {!!editingItem?.template?.content_payload?.concept_refresher && <View><Text style={styles.inputLabel}>CONCEPT REFRESHER (EDIT IN TARGETED PRACTICE)</Text><Text>{editingItem.template.content_payload.concept_refresher}</Text></View>}
              {/* Manual Fine-Tuning */}
              <Text style={styles.inputLabel}>Title</Text>
              <TextInput
                style={styles.textInput}
                value={editState?.quest_name || ''}
                onChangeText={(t) => editState && setEditState({ ...editState, quest_name: t })}
                placeholder="e.g. Percentage Increase & Decrease Check"
                placeholderTextColor="#9AA4B2"
              />

              {Boolean(editingItem?.template?.remediation) && (
                <View style={{ marginTop: 10 }}>
                  <Text style={styles.inputLabel}>Review Explanation / Mini-Lesson (shown before Question 1)</Text>
                  <TextInput
                    style={[styles.textInput, { minHeight: 88, backgroundColor: '#FFF' }]}
                    multiline
                    textAlignVertical="top"
                    value={editState?.explanation || ''}
                    onChangeText={(t) => editState && setEditState({ ...editState, explanation: t })}
                    placeholder="Optional short concept recap for the student..."
                    placeholderTextColor="#9AA4B2"
                  />
                </View>
              )}

              <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAdvancedEditor }} onPress={() => setShowAdvancedEditor(value => !value)} style={styles.editorDisclosure}><Text style={styles.reviewSummaryTitle}>Advanced settings</Text><MaterialIcons name={showAdvancedEditor ? 'expand-less' : 'expand-more'} size={22} color={teacherColors.primary} /></Pressable>
              {showAdvancedEditor && editingItem?.template?.generation_metadata?.tiered_pool && (
                <View style={{ backgroundColor: '#F8FAFC', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#E2E8F0', marginTop: 12, gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: teacherColors.ink }}>
                      Adaptive tiered pool · {editingItem.template.generation_metadata.micro_skills?.length || 0} active micro-skills
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setShowPoolCatalogue((v) => !v)}
                      style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: '#EEF6F1', borderWidth: 1, borderColor: '#BBF7D0' }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#166534' }}>
                        {showPoolCatalogue ? 'Hide catalogue' : 'Show catalogue'}
                      </Text>
                    </Pressable>
                  </View>
                  {showPoolCatalogue && (
                    <Text style={{ fontSize: 12, color: teacherColors.inkSecondary, lineHeight: 18 }}>
                      Active micro-skills: {editingItem.template.generation_metadata.micro_skills?.map((m) => `${m.code}: ${m.name}`).join('; ')}
                    </Text>
                  )}
                  {(editingItem.template.content_payload.warnings?.length || 0) > 0 && (
                    <View style={{ gap: 2, marginTop: 2 }}>
                      {editingItem.template.content_payload.warnings?.map((w, i) => (
                        <Text key={i} style={{ fontSize: 12, color: '#B45309', fontWeight: '700' }}>
                          Problem {w.problem}: {w.code.replaceAll('_', ' ')}
                        </Text>
                      ))}
                    </View>
                  )}
                </View>
              )}

              {editState?.problems.map((prob, pIdx) => pIdx === Math.min(editorQuestion, editState.problems.length - 1) ? (
                <View key={pIdx} style={styles.problemEditorBox}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Text style={styles.problemEditorHeading}>PROBLEM {pIdx + 1}</Text>
                    {editState.problems.length > 1 && !editingItem?.template?.remediation && (
                      <Pressable onPress={() => removeProblem(pIdx)} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                        <MaterialIcons name="delete-outline" size={16} color="#B3261E" />
                        <Text style={{ color: '#B3261E', fontSize: 12, fontWeight: '800' }}>Remove</Text>
                      </Pressable>
                    )}
                  </View>

                  <TextInput
                    style={[styles.textInput, { minHeight: 80, backgroundColor: '#FFF' }]}
                    multiline
                    textAlignVertical="top"
                    value={prob.problem_text}
                    onChangeText={(t) => updateProblemText(pIdx, t)}
                    placeholder="Write the full math question..."
                    placeholderTextColor="#9AA4B2"
                  />

                  {showAdvancedEditor && editingItem?.template?.generation_metadata?.tiered_pool && (
                    <View style={{ gap: 8, padding: 10, backgroundColor: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', marginTop: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: teacherColors.ink }}>
                          Adaptive pool: {prob.difficulty_tier || 'unset'} • family {prob.family_id || 'unset'}
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 4 }}>
                          {(['easy', 'medium', 'hard'] as const).map((tierVal) => {
                            const activeTier = (prob.difficulty_tier || '').toLowerCase() === tierVal;
                            return (
                              <Pressable
                                key={tierVal}
                                onPress={() =>
                                  setEditState((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          problems: prev.problems.map((p, i) =>
                                            i === pIdx ? { ...p, difficulty_tier: tierVal } : p,
                                          ),
                                        }
                                      : prev,
                                  )
                                }
                                style={{
                                  paddingHorizontal: 8,
                                  paddingVertical: 4,
                                  borderRadius: 999,
                                  backgroundColor: activeTier ? teacherColors.primary : '#FFF',
                                  borderWidth: 1,
                                  borderColor: activeTier ? teacherColors.primary : '#CBD5E1',
                                }}
                              >
                                <Text style={{ fontSize: 11, fontWeight: '800', color: activeTier ? '#FFF' : teacherColors.inkSecondary }}>
                                  {tierVal.toUpperCase()}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.smallLabel}>Tier</Text>
                          <TextInput
                            accessibilityLabel="Problem tier"
                            style={[styles.textInput, { backgroundColor: '#FFF', paddingVertical: 8 }]}
                            value={prob.difficulty_tier || ''}
                            onChangeText={(v) =>
                              setEditState((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      problems: prev.problems.map((p, i) =>
                                        i === pIdx ? { ...p, difficulty_tier: v } : p,
                                      ),
                                    }
                                  : prev,
                              )
                            }
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.smallLabel}>Family ID</Text>
                          <TextInput
                            accessibilityLabel="Problem family ID"
                            style={[styles.textInput, { backgroundColor: '#FFF', paddingVertical: 8 }]}
                            value={prob.family_id || ''}
                            onChangeText={(v) =>
                              setEditState((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      problems: prev.problems.map((p, i) =>
                                        i === pIdx ? { ...p, family_id: v } : p,
                                      ),
                                    }
                                  : prev,
                              )
                            }
                          />
                        </View>
                      </View>
                      {editingItem.template.content_payload.warnings
                        ?.filter((w) => w.problem === pIdx + 1)
                        .map((w, i) => (
                          <Text key={i} style={{ fontSize: 12, color: '#B45309', fontWeight: '700' }}>
                            Problem {w.problem}: {w.code.replaceAll('_', ' ')}
                          </Text>
                        ))}
                    </View>
                  )}
                  {showAdvancedEditor && (prob.visual_widget_config||editingItem?.template?.generation_metadata?.tiered_pool)&&<View style={{gap:8}}><Text>Public visual configuration (JSON). Keep private answers in the step answer fields.</Text><TextInput accessibilityLabel="Visual widget configuration JSON" multiline value={prob.visual_config_json||''} onChangeText={v=>setEditState(prev=>prev?{...prev,problems:prev.problems.map((p,i)=>i===pIdx?{...p,visual_config_json:v}:p)}:prev)} style={styles.textInput}/><Pressable onPress={()=>{try{const config=JSON.parse(prob.visual_config_json||'{}');if(!validWidget(config))throw Error('Invalid visual configuration');setVisualPreview({config,key:`edit:${editingItem?.id}:${pIdx}`});}catch{setQuizModalError('Fix the visual configuration JSON before previewing.');}}}><Text>Preview edited visual</Text></Pressable></View>}
                  {prob.steps.map((step, sIdx) => {
                    const activeMicroSkills = editingItem?.template?.generation_metadata?.micro_skills || [];
                    const codeTrimmed = (step.micro_skill_code || '').trim();
                    const matchedMicroSkill = activeMicroSkills.find((m) => m.code === codeTrimmed);
                    const isTagMissing = Boolean(editingItem?.template?.generation_metadata?.tiered_pool) && !codeTrimmed;
                    const isTagInvalid =
                      Boolean(editingItem?.template?.generation_metadata?.tiered_pool) &&
                      Boolean(codeTrimmed) &&
                      activeMicroSkills.length > 0 &&
                      !matchedMicroSkill;
                    return (
                    <View key={sIdx} style={styles.stepFormCard}>
                      <View style={styles.stepFormHeader}>
                        <View style={styles.stepBadge}>
                          <Text style={styles.stepBadgeText}>{sIdx + 1}</Text>
                        </View>
                        <Text style={[styles.stepFormTitle, { flex: 1 }]}>Step {sIdx + 1}</Text>
                        {prob.steps.length > 1 && (
                          <Pressable onPress={() => removeStep(pIdx, sIdx)}>
                            <MaterialIcons name="close" size={18} color="#B3261E" />
                          </Pressable>
                        )}
                      </View>

                      {(showAdvancedEditor || isTagMissing || isTagInvalid) && editingItem?.template?.generation_metadata?.tiered_pool && (
                        <View
                          style={{
                            gap: 8,
                            padding: 10,
                            borderRadius: 10,
                            marginBottom: 10,
                            backgroundColor: isTagMissing || isTagInvalid ? '#FEF2F2' : '#F8FAFC',
                            borderWidth: 1,
                            borderColor: isTagMissing || isTagInvalid ? '#FECACA' : '#E2E8F0',
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 11, fontWeight: '800', color: teacherColors.inkSecondary }}>
                                {step.presentation === 'direct' ? 'Independent direct step' : 'Scaffold step'} · Tier {(prob.difficulty_tier || 'unset').toUpperCase()}
                              </Text>
                              <Text
                                style={{
                                  fontSize: 13,
                                  fontWeight: '800',
                                  color: isTagMissing || isTagInvalid ? '#B91C1C' : teacherColors.ink,
                                  marginTop: 2,
                                }}
                              >
                                {isTagMissing
                                  ? 'Missing micro-skill tag — choose an active tag'
                                  : isTagInvalid
                                    ? `Invalid micro-skill tag (${codeTrimmed}) — choose an active tag`
                                    : matchedMicroSkill
                                      ? `${matchedMicroSkill.code} · ${matchedMicroSkill.name}`
                                      : codeTrimmed}
                              </Text>
                            </View>
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => setMicroSkillPickerTarget({ pIdx, sIdx })}
                              style={{
                                paddingHorizontal: 12,
                                paddingVertical: 7,
                                borderRadius: 999,
                                backgroundColor: isTagMissing || isTagInvalid ? '#B91C1C' : teacherColors.primary,
                              }}
                            >
                              <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFF' }}>
                                {codeTrimmed ? 'Change tag' : 'Choose micro-skill'}
                              </Text>
                            </Pressable>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <TextInput
                              accessibilityLabel="Step micro-skill code"
                              style={[styles.textInput, { flex: 1, backgroundColor: '#FFF', paddingVertical: 6 }]}
                              value={step.micro_skill_code || ''}
                              placeholder="Micro-skill code"
                              onChangeText={(v) => updateStepField(pIdx, sIdx, (prev) => ({ ...prev, micro_skill_code: v }))}
                            />
                            <Pressable
                              onPress={() =>
                                updateStepField(pIdx, sIdx, (prev) => ({
                                  ...prev,
                                  presentation: prev.presentation === 'direct' ? 'scaffold' : 'direct',
                                }))
                              }
                              style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#CBD5E1' }}
                            >
                              <Text style={{ fontSize: 11, fontWeight: '800', color: teacherColors.ink }}>Switch direct / scaffold</Text>
                            </Pressable>
                          </View>
                        </View>
                      )}
                      {step.step_type==='widget'&&<TextInput accessibilityLabel="Private answer grader kind" value={step.answer_spec?.kind||''} onChangeText={v=>updateStepField(pIdx,sIdx,prev=>({...prev,answer_spec:{...prev.answer_spec,expected:prev.answer_spec?.expected??'',kind:v}}))}/>}
                      {step.step_type!=='widget'&&prob.visual_config_json&&<Pressable onPress={()=>{try{const c=JSON.parse(prob.visual_config_json||'{}');if(!validWidget(c))throw Error();updateStepField(pIdx,sIdx,prev=>({...prev,step_type:'widget',answer_plain:'',answer_spec:{kind:c.response_kind||'expression',expected:''}}));}catch{setQuizModalError('Validate the visual configuration first.');}}}><Text>Use visual widget (enter its private expected answer)</Text></Pressable>}
                      {/* Answer Type Toggle */}
                      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                        {(['text_input', 'multiple_choice'] as const).map((st) => {
                          const active = step.step_type === st;
                          return (
                            <Pressable
                              key={st}
                              disabled={false}
                              onPress={() =>
                                updateStepField(pIdx, sIdx, (prev) => {
                                  const nextOpts =
                                    st === 'multiple_choice'
                                      ? [
                                          prev.options[0] || (prev.step_type==='widget'?'':prev.answer_plain) || '',
                                          prev.options[1] || '',
                                          prev.options[2] || '',
                                          prev.options[3] || '',
                                        ]
                                      : prev.options;
                                  return {
                                    ...prev,
                                    step_type: st,
                                    options: nextOpts,
                                    answer_spec:undefined,answer_plain:prev.step_type==='widget'?'':st === 'multiple_choice' ? (nextOpts.includes(prev.answer_plain) ? prev.answer_plain : nextOpts[0]) : prev.answer_plain,
                                  };
                                })
                              }
                              style={[styles.modeToggleBtn, active && styles.modeToggleBtnActive]}
                            >
                              <Text style={[styles.modeToggleText, active && styles.modeToggleTextActive]}>
                                {st === 'multiple_choice' ? 'Multiple Choice' : 'Text / Math Input'}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      <Text style={styles.smallLabel}>Step Instruction</Text>
                      <TextInput
                        style={[styles.textInput, { backgroundColor: '#FFF' }]}
                        value={step.instruction}
                        onChangeText={(t) => updateStepField(pIdx, sIdx, (prev) => ({ ...prev, instruction: t }))}
                        placeholder="e.g. Select the simplified fraction"
                        placeholderTextColor="#9AA4B2"
                      />

                      {step.step_type === 'multiple_choice' ? (
                        <View style={{ marginTop: 10 }}>
                          <Text style={styles.smallLabel}>Choices (tap radio button to mark correct answer)</Text>
                          {[0, 1, 2, 3].map((oIdx) => {
                            const val = step.options[oIdx] || '';
                            const isSelected = Boolean(val.trim()) && step.answer_plain.trim() === val.trim();
                            return (
                              <View key={oIdx} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                                <Pressable
                                  onPress={() => {
                                    if (val.trim()) {
                                      updateStepField(pIdx, sIdx, (prev) => ({ ...prev, answer_plain: val.trim() }));
                                    }
                                  }}
                                >
                                  <MaterialIcons
                                    name={isSelected ? 'radio-button-checked' : 'radio-button-unchecked'}
                                    size={22}
                                    color={isSelected ? '#1A7A43' : '#94A3B8'}
                                  />
                                </Pressable>
                                <TextInput
                                  style={[styles.textInput, { flex: 1, paddingVertical: 10, backgroundColor: '#FFF', borderColor: isSelected ? '#1A7A43' : '#DDE4ED' }]}
                                  value={val}
                                  onChangeText={(t) =>
                                    updateStepField(pIdx, sIdx, (prev) => {
                                      const nextOpts = [...prev.options];
                                      const wasCorrect = prev.answer_plain === prev.options[oIdx];
                                      nextOpts[oIdx] = t;
                                      return {
                                        ...prev,
                                        options: nextOpts,
                                        answer_plain: wasCorrect ? t : prev.answer_plain,
                                      };
                                    })
                                  }
                                  placeholder={`Choice ${String.fromCharCode(65 + oIdx)}`}
                                  placeholderTextColor="#9AA4B2"
                                />
                              </View>
                            );
                          })}
                        </View>
                      ) : (
                        <View style={{ marginTop: 10 }}>
                          <Text style={styles.smallLabel}>{step.step_type==='widget'?'Private expected answer (JSON for structured visual graders; expression text for math input)':'Expected Answer (plain text, e.g. 25 or (y - b)/m)'}</Text>
                          <TextInput
                            style={[styles.textInput, { backgroundColor: '#FFF' }]}
                            value={step.answer_plain}
                            onChangeText={(t) => updateStepField(pIdx, sIdx, (prev) => ({ ...prev, answer_plain: t }))}
                            placeholder={step.step_type==='widget'?'Example: {"degrees": 45}':'Exact answer'}
                            placeholderTextColor="#9AA4B2"
                          />
                        </View>
                      )}

                      {/* Pre-baked Student Hints */}
                      <Text style={[styles.smallLabel, { marginTop: 10 }]}>Hint</Text>
                      <TextInput
                        style={[styles.textInput, { backgroundColor: '#FFF', paddingVertical: 10 }]}
                        value={step.hints[0] || ''}
                        onChangeText={(t) =>
                          updateStepField(pIdx, sIdx, (prev) => ({ ...prev, hints: [t, prev.hints[1] || ''] }))
                        }
                        placeholder="Guide without giving the answer"
                        placeholderTextColor="#9AA4B2"
                      />
                    </View>
                    );
                  })}

                  <Pressable onPress={() => addStep(pIdx)} style={styles.secondaryAddBtn}>
                    <MaterialIcons name="add" size={16} color="#874723" />
                    <Text style={styles.secondaryAddText}>Add scaffolded step</Text>
                  </Pressable>
                </View>
              ) : null)}

              {!editingItem?.template?.remediation && (
                <Pressable onPress={addProblem} style={[styles.secondaryAddBtn, { justifyContent: 'center', paddingVertical: 12, marginTop: 12 }]}>
                  <MaterialIcons name="add-circle-outline" size={18} color="#874723" />
                  <Text style={styles.secondaryAddText}>Add Another Problem ({editState?.problems.length || 0}/{editingItem?.template?.generation_metadata?.tiered_pool?15:20})</Text>
                </Pressable>
              )}

              <View style={{ height: 24 }} />
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <Pressable
                onPress={() => saveEdit(false)}
                disabled={saving || refiningQuiz}
                style={[styles.confirmButton, { flex: 1, backgroundColor: '#F7EDDD', marginTop: 0 }, (saving || refiningQuiz) && { opacity: 0.55 }]}
              >
                <Text style={[styles.confirmButtonText, { color: '#874723', fontSize: 13 }]}>Save Draft</Text>
              </Pressable>
              <Pressable
                onPress={() => saveEdit(true)}
                disabled={saving || refiningQuiz}
                style={[styles.confirmButton, { flex: 1.4, backgroundColor: '#2A8550', marginTop: 0 }, (saving || refiningQuiz) && { opacity: 0.55 }]}
              >
                {saving ? <ActivityIndicator color="#FFF" /> : <Text style={[styles.confirmButtonText, { fontSize: 13 }]}>Approve & Publish</Text>}
              </Pressable>
            </View>
          </View>
        </SheetBackdrop>
        <MobileChoiceSheet
          visible={Boolean(microSkillPickerTarget)}
          title="Choose Active Micro-Skill Tag"
          subtitle={
            microSkillPickerTarget
              ? `Problem ${microSkillPickerTarget.pIdx + 1}, Step ${microSkillPickerTarget.sIdx + 1}`
              : 'Select a micro-skill from the active topic catalogue'
          }
          selectedId={
            microSkillPickerTarget
              ? editState?.problems[microSkillPickerTarget.pIdx]?.steps[microSkillPickerTarget.sIdx]?.micro_skill_code || ''
              : ''
          }
          options={(editingItem?.template?.generation_metadata?.micro_skills || []).map(
            (m): ChoiceOption => ({
              id: m.code,
              name: `${m.code} — ${m.name}`,
              subtitle: m.description,
            }),
          )}
          onSelect={(code) => {
            if (microSkillPickerTarget) {
              updateStepField(microSkillPickerTarget.pIdx, microSkillPickerTarget.sIdx, (prev) => ({
                ...prev,
                micro_skill_code: code,
              }));
            }
            setMicroSkillPickerTarget(null);
          }}
          onCancel={() => setMicroSkillPickerTarget(null)}
          searchPlaceholder="Search micro-skill code or description..."
          emptyMessage="No active micro-skills match your search."
        />
      </ChoiceSheetHostModal>

      {/* ===== MODULE LESSON AI CO-PILOT STUDIO MODAL ===== */}
      {activeLesson ? (
        <Modal animationType="slide" transparent visible onRequestClose={() => setActiveLesson(null)}>
        <SheetBackdrop style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>AI Lesson Co-Pilot Studio</Text>
                <Text style={styles.sheetSubtitle}>
                  Pending Teacher Approval · {activeLesson?.class_name ? `${activeLesson.class_name} · ` : ''}{activeLesson?.module_title || 'Module'}
                  {formatCreatedAt(activeLesson?.created_at) ? ` · Created ${formatCreatedAt(activeLesson?.created_at)}` : ''}
                </Text>
              </View>
              <Pressable onPress={() => setActiveLesson(null)} style={{ padding: 4 }}>
                <MaterialIcons name="close" size={25} color="#66717F" />
              </Pressable>
            </View>

            {lessonModalNotice ? (
              <View style={styles.noticeBox}>
                <MaterialIcons name="check-circle" size={16} color="#1A7A43" />
                <Text style={styles.noticeBoxText}>{lessonModalNotice}</Text>
              </View>
            ) : null}
            {lessonModalError ? (
              <View style={styles.errorBox}>
                <MaterialIcons name="error-outline" size={16} color="#A12B33" />
                <Text style={styles.errorBoxText}>{lessonModalError}</Text>
              </View>
            ) : null}

            <ScrollView style={styles.formScroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* Conversational AI Co-Pilot Panel */}
              <View style={styles.copilotPanel}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <MaterialIcons name="auto-awesome" size={18} color="#5B21B6" />
                    <Text style={styles.copilotPanelTitle}>Talk to SINAG AI to Adjust Lesson</Text>
                  </View>
                  {lessonHistory.length > 0 && (
                    <Pressable disabled={refiningLesson} onPress={handleUndoModuleLesson} style={styles.undoBtn}>
                      <MaterialIcons name="undo" size={14} color="#5B21B6" />
                      <Text style={styles.undoBtnText}>Undo ({lessonHistory.length})</Text>
                    </Pressable>
                  )}
                </View>

                {lessonHistory.length > 0 && (
                  <View style={{ marginBottom: 8, gap: 4 }}>
                    {lessonHistory.slice(-2).map((turn, tIdx) => (
                      <View key={tIdx} style={styles.historyBubble}>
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
                        disabled={refiningLesson}
                        onPress={() => handleRefineModuleLesson(chip)}
                        style={styles.quickChip}
                      >
                        <Text style={styles.quickChipText}>{chip}</Text>
                      </Pressable>
                    ))}
                  </View>
                </ScrollView>

                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                  <TextInput
                    style={[styles.textInput, { flex: 1, minHeight: 46, backgroundColor: '#FFF' }]}
                    value={lessonPrompt}
                    onChangeText={setLessonPrompt}
                    placeholder="Ask AI to adjust anything (e.g. Add a sari-sari store discount example)..."
                    placeholderTextColor="#9AA4B2"
                    multiline
                  />
                  <Pressable
                    disabled={!lessonPrompt.trim() || refiningLesson}
                    onPress={() => handleRefineModuleLesson()}
                    style={[styles.askAiBtn, (!lessonPrompt.trim() || refiningLesson) && { opacity: 0.5 }]}
                  >
                    {refiningLesson ? <ActivityIndicator color="#FFF" size="small" /> : <MaterialIcons name="send" size={18} color="#FFF" />}
                  </Pressable>
                </View>
              </View>

              <Text style={styles.inputLabel}>LESSON TITLE</Text>
              <TextInput
                style={styles.textInput}
                value={lessonTitle}
                onChangeText={setLessonTitle}
                placeholder="Lesson Title"
                placeholderTextColor="#9AA4B2"
              />

              {/* Student Preview vs Markdown Edit Toggle */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, marginBottom: 8 }}>
                <Text style={[styles.inputLabel, { marginTop: 0, marginBottom: 0 }]}>LESSON CONTENT</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pressable
                    onPress={() => setLessonViewMode('preview')}
                    style={[styles.modeToggleBtn, lessonViewMode === 'preview' && styles.modeToggleBtnActive]}
                  >
                    <Text style={[styles.modeToggleText, lessonViewMode === 'preview' && styles.modeToggleTextActive]}>Student Preview</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setLessonViewMode('edit')}
                    style={[styles.modeToggleBtn, lessonViewMode === 'edit' && styles.modeToggleBtnActive]}
                  >
                    <Text style={[styles.modeToggleText, lessonViewMode === 'edit' && styles.modeToggleTextActive]}>Edit Markdown</Text>
                  </Pressable>
                </View>
              </View>

              {lessonViewMode === 'preview' ? (
                <View style={styles.markdownPreviewCard}>
                  <TeacherMarkdownPreview content={lessonMarkdown} />
                </View>
              ) : (
                <TextInput
                  style={[styles.textInput, { minHeight: 280 }]}
                  multiline
                  textAlignVertical="top"
                  value={lessonMarkdown}
                  onChangeText={setLessonMarkdown}
                  placeholder="Write or refine lesson Markdown..."
                  placeholderTextColor="#9AA4B2"
                />
              )}

              <View style={{ height: 20 }} />
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <Pressable
                disabled={actingLesson || refiningLesson}
                onPress={handleRejectModuleLesson}
                style={[styles.confirmButton, { flex: 0.8, backgroundColor: '#FDECEB', marginTop: 0 }]}
              >
                <Text style={[styles.confirmButtonText, { color: teacherColors.danger, fontSize: 12 }]}>Reject</Text>
              </Pressable>
              <Pressable
                disabled={actingLesson || refiningLesson}
                onPress={handleSaveModuleLessonDraft}
                style={[styles.confirmButton, { flex: 1, backgroundColor: teacherColors.primarySoft, borderWidth: 1, borderColor: teacherColors.primaryBorder, marginTop: 0 }]}
              >
                <Text style={[styles.confirmButtonText, { color: teacherColors.primary, fontSize: 12 }]}>Save Draft</Text>
              </Pressable>
              <Pressable
                disabled={actingLesson || refiningLesson}
                onPress={handleApproveModuleLesson}
                style={[styles.confirmButton, { flex: 1.5, backgroundColor: teacherColors.success, marginTop: 0 }]}
              >
                {actingLesson ? <ActivityIndicator color="#FFF" /> : <Text style={[styles.confirmButtonText, { fontSize: 12 }]}>Approve & Publish</Text>}
              </Pressable>
            </View>
          </View>
        </SheetBackdrop>
      </Modal>
      ) : null}
      {visualPreview ? (
      <Modal visible transparent animationType="slide" onRequestClose={() => setVisualPreview(null)}>
        <SheetBackdrop><View style={{backgroundColor: teacherColors.canvas, padding: 16, borderRadius: 20}}>
          <Text style={styles.questName}>Visual activity preview</Text>
          <Text style={styles.metaLine}>Try the keypad. Preview input does not submit or change the answer key.</Text>
          <MathEngineView visible config={visualPreview.config} stepKey={visualPreview.key} onChange={() => {}} />
          <Pressable accessibilityRole="button" onPress={() => setVisualPreview(null)} style={styles.confirmButton}><Text style={styles.confirmButtonText}>Close preview</Text></Pressable>
        </View></SheetBackdrop>
      </Modal>
      ) : null}

      <TeacherBottomNav
        activeTab="review"
        pendingReviewCount={pendingCounts.remedials + pendingCounts.quizzes + pendingCounts.lessons}
        host={host}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  editorDisclosure: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, marginVertical: 8, borderBottomWidth: 1, borderBottomColor: teacherColors.borderSubtle },
  questionNavigation: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12 },
  reviewSummaryRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 76, backgroundColor: teacherColors.surface, borderWidth: 1, borderColor: teacherColors.border, borderRadius: 14, marginBottom: 10 },
  reviewSummaryIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: teacherColors.primarySoft },
  reviewSummaryTitle: { color: teacherColors.ink, fontSize: 15, fontWeight: '700' },
  reviewSummarySubtitle: { color: teacherColors.inkMuted, fontSize: 12, marginTop: 4 },
  reviewPopupBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(32,18,26,0.45)' },
  reviewPopup: { maxHeight: '90%', backgroundColor: teacherColors.canvas, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  reviewPopupHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: teacherColors.border, alignSelf: 'center', marginTop: 10 },
  reviewPopupHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  reviewPopupTitle: { flex: 1, fontSize: 20, fontWeight: '800', color: teacherColors.ink },
  remedialAlertStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  remedialAlertStripText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '800',
    color: '#991B1B',
  },
  remedialStudentCard: {
    backgroundColor: '#FFFBFB',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#FECACA',
    padding: 13,
    gap: 10,
    ...teacherCardShadow,
  },
  remedialStudentCardReleased: {
    backgroundColor: teacherColors.surface,
    borderColor: teacherColors.border,
  },
  remedialStudentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  remedialStudentTopics: {
    backgroundColor: teacherColors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
    overflow: 'hidden',
  },
  remedialTopicSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  remedialTopicSubRowBorder: {
    borderTopWidth: 1,
    borderTopColor: teacherColors.border,
  },
  remedialTopicTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  remedialTopicStatusLine: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  remedialExpandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: 2,
  },
  remedialExpandText: {
    fontSize: 12,
    fontWeight: '800',
    color: teacherColors.primary,
  },
  remedialReviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: '#FFFBFB',
    borderWidth: 1.5,
    borderColor: '#FECACA',
    borderRadius: 16,
    marginBottom: 10,
  },
  remedialReviewRowReleased: {
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  remedialRowIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  remedialStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#FEE2E2',
  },
  remedialStatusBadgeDone: {
    backgroundColor: teacherColors.successSoft,
  },
  remedialStatusBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#B91C1C',
    letterSpacing: 0.4,
  },
  remedialRowHeadline: {
    fontSize: 14.5,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  remedialRowReason: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#991B1B',
  },
  remedialRequiredBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    margin: 12,
    marginBottom: 4,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  remedialApprovedBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    margin: 12,
    marginBottom: 4,
    borderRadius: 12,
    backgroundColor: teacherColors.successSoft,
    borderWidth: 1,
    borderColor: teacherColors.successBorder,
  },
  remedialBannerEyebrow: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  remedialBannerMain: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
  },
  remedialBannerSub: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  weakKcChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  weakKcChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  generateRemedialBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: teacherColors.aiViolet,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  generateRemedialBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  remedialPartBox: {
    backgroundColor: teacherColors.canvas,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
    padding: 12,
    marginBottom: 10,
  },
  remedialPartLabel: {
    fontSize: 10.5,
    fontWeight: '900',
    color: teacherColors.primary,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  remedialPartStatus: {
    fontSize: 10,
    fontWeight: '800',
    color: teacherColors.inkMuted,
  },
  studentAlertBannerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  studentAlertBannerInfoText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: teacherColors.ink,
    lineHeight: 17,
  },
  screen: { flex: 1, backgroundColor: teacherColors.canvas },
  topBar: {
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: teacherColors.canvas,
    borderBottomWidth: 0,
    borderBottomColor: teacherColors.border,
  },
  headerAiBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: teacherColors.aiVioletSoft,
    borderWidth: 1,
    borderColor: teacherColors.aiVioletBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 1,
    borderColor: teacherColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerEyebrow: { fontSize: 10, fontWeight: '800', color: teacherColors.aiViolet, letterSpacing: 0.9 },
  headerTitle: { fontSize: 24, fontWeight: '800', color: teacherColors.ink },
  inlineNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 18,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: teacherColors.successSoft,
    borderWidth: 1,
    borderColor: teacherColors.successBorder,
  },
  inlineNoticeText: { flex: 1, color: teacherColors.success, fontWeight: '700', fontSize: 12.5 },
  inlineErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 18,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: teacherColors.dangerSoft,
    borderWidth: 1,
    borderColor: teacherColors.dangerBorder,
  },
  inlineErrorText: { flex: 1, color: teacherColors.danger, fontWeight: '700', fontSize: 12.5 },
  loader: { flex: 1 },
  list: { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 36 },

  kindSwitcherWrap: { paddingHorizontal: 14, paddingTop: 10 },
  kindSwitcherTrack: {
    flexDirection: 'row',
    backgroundColor: 'transparent',
    borderRadius: 0,
    padding: 0,
    borderBottomWidth: 1,
    borderColor: teacherColors.border,
    gap: 4,
  },
  kindTab: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  kindTabActive: {
    borderBottomWidth: 2,
    borderBottomColor: teacherColors.primary,
  },
  kindTabText: { color: teacherColors.inkMuted, fontSize: 12.5, fontWeight: '700' },
  kindTabTextActive: { color: teacherColors.primary, fontWeight: '800' },
  kindBadge: {
    minWidth: 19,
    height: 19,
    borderRadius: 9.5,
    paddingHorizontal: 5,
    backgroundColor: teacherColors.inkMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kindBadgeActive: {
    backgroundColor: teacherColors.action,
  },
  kindBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  statusFilterRow: {
    flexDirection: 'row',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 6,
    gap: 8,
  },
  reviewSearchWrap: {
    paddingHorizontal: 18,
    paddingBottom: 8,
  },
  reviewSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 11,
    paddingHorizontal: 11,
    minHeight: 38,
  },
  reviewSearchInput: {
    flex: 1,
    fontSize: 13,
    color: teacherColors.ink,
    paddingVertical: 6,
  },
  sortMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 8,
    gap: 8,
  },
  sortMetaCount: {
    fontSize: 12,
    fontWeight: '700',
    color: teacherColors.inkMuted,
  },
  sortToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  sortToggleText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: teacherColors.primary,
  },
  statusChip: {
    flex: 1,
    minHeight: 36,
    borderRadius: 999,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusChipActive: {
    backgroundColor: teacherColors.primary,
    borderColor: teacherColors.primary,
  },
  statusChipText: {
    color: teacherColors.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  statusChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },

  // Clean Studio Card
  card: {
    backgroundColor: teacherColors.surface,
    borderRadius: 14,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: teacherColors.border,
    ...teacherCardShadow,
  },
  cardAccentBar: { height: 3.5, width: '100%' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 13, paddingBottom: 10, gap: 8, flexWrap: 'wrap' },
  skillBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: teacherColors.primarySoft, borderWidth: 1, borderColor: teacherColors.primaryBorder, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, flexShrink: 1 },
  skillBadgeText: { color: teacherColors.primary, fontSize: 11.5, fontWeight: '800', flexShrink: 1 },
  lessonSkillBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: teacherColors.aiVioletSoft, borderWidth: 1, borderColor: teacherColors.aiVioletBorder, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, flexShrink: 1 },
  lessonSkillBadgeText: { color: teacherColors.aiViolet, fontSize: 11.5, fontWeight: '800', flexShrink: 1 },
  countPill: { backgroundColor: teacherColors.aiVioletSoft, paddingHorizontal: 9, paddingVertical: 3.5, borderRadius: 999, borderWidth: 1, borderColor: teacherColors.aiVioletBorder },
  countPillText: { color: teacherColors.aiViolet, fontSize: 11, fontWeight: '800' },
  tierPill: { paddingHorizontal: 9, paddingVertical: 3.5, borderRadius: 999 },
  tierHigh: { backgroundColor: teacherColors.successSoft },
  tierLow: { backgroundColor: teacherColors.warningSoft },
  tierRejected: { backgroundColor: teacherColors.dangerSoft },
  tierText: { fontSize: 11, fontWeight: '800' },
  tierHigh_text: { color: teacherColors.success },
  tierLow_text: { color: teacherColors.warning },
  tierRejected_text: { color: teacherColors.danger },
  contentBox: { paddingHorizontal: 14, paddingBottom: 12 },
  questName: { fontSize: 16, fontWeight: '800', color: teacherColors.ink, marginBottom: 4 },
  dateStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.borderSubtle,
  },
  dateStripMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dateStripText: {
    fontSize: 12,
    fontWeight: '800',
    color: teacherColors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  agePill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  agePillNew: {
    backgroundColor: teacherColors.successSoft,
    borderColor: teacherColors.successBorder,
  },
  agePillToday: {
    backgroundColor: teacherColors.aiVioletSoft,
    borderColor: teacherColors.aiVioletBorder,
  },
  agePillOlder: {
    backgroundColor: teacherColors.surface,
    borderColor: teacherColors.border,
  },
  agePillText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  agePillTextNew: { color: teacherColors.success },
  agePillTextToday: { color: teacherColors.aiViolet },
  agePillTextOlder: { color: teacherColors.inkMuted },
  approvedDateNote: {
    fontSize: 11,
    fontWeight: '700',
    color: teacherColors.success,
    fontVariant: ['tabular-nums'],
  },
  metaLine: { fontSize: 12, color: teacherColors.inkMuted, marginBottom: 8, lineHeight: 17 },
  moduleLinkBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: teacherColors.primarySoft, borderWidth: 1, borderColor: teacherColors.primaryBorder, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, marginBottom: 8, alignSelf: 'flex-start' },
  visualPreviewChip: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9, backgroundColor: teacherColors.primarySoft, borderWidth: 1, borderColor: teacherColors.primaryBorder, marginBottom: 8 },
  moduleLinkText: { color: teacherColors.primary, fontSize: 11.5, fontWeight: '800' },
  summaryBanner: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, backgroundColor: teacherColors.aiVioletSoft, borderRadius: 10, padding: 9, marginBottom: 10, borderWidth: 1, borderColor: teacherColors.aiVioletBorder },
  summaryBannerText: { flex: 1, color: teacherColors.aiViolet, fontSize: 12, lineHeight: 17, fontWeight: '600' },
  problemCard: { backgroundColor: teacherColors.surface, borderRadius: 0, paddingVertical: 12, marginTop: 8, borderTopWidth: 1, borderColor: teacherColors.borderSubtle },
  problemIndexLabel: { fontSize: 10.5, fontWeight: '800', color: teacherColors.primary, letterSpacing: 0.8, marginBottom: 6 },
  problemText: { fontSize: 14, color: teacherColors.ink, lineHeight: 21, marginBottom: 10, fontWeight: '600' },
  noContent: { padding: 16, color: teacherColors.inkSubtle, fontSize: 13 },
  expandProblemsBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: 11,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
  },
  expandProblemsBtnText: {
    color: teacherColors.primary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  refresherBox: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 11,
    borderRadius: 12,
    backgroundColor: teacherColors.goldSoft,
    borderWidth: 1,
    borderColor: teacherColors.goldBorder,
  },
  refresherLabel: {
    color: teacherColors.accentGoldText,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 3,
  },
  refresherText: {
    color: teacherColors.ink,
    fontSize: 12.5,
    lineHeight: 18,
  },

  // Steps display
  stepsArea: { backgroundColor: teacherColors.surface, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: teacherColors.border },
  stepsLabel: { fontSize: 10, fontWeight: '800', color: teacherColors.inkMuted, letterSpacing: 0.9, marginBottom: 10 },
  stepRow: { flexDirection: 'row', marginBottom: 12, gap: 10 },
  stepBadge: { width: 24, height: 24, borderRadius: 12, backgroundColor: teacherColors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  stepBadgeText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
  stepTypeTag: { fontSize: 9.5, fontWeight: '800', color: teacherColors.inkSecondary, backgroundColor: teacherColors.surfaceSubtle, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, letterSpacing: 0.4 },
  stepInstruction: { fontSize: 14, lineHeight: 21, color: teacherColors.ink, marginBottom: 8 },
  mcOptionPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9, backgroundColor: teacherColors.surfaceWarm, borderWidth: 1, borderColor: teacherColors.border },
  mcOptionPillCorrect: { backgroundColor: teacherColors.successSoft, borderColor: teacherColors.successBorder },
  mcOptionText: { fontSize: 13, color: teacherColors.ink },
  mcOptionTextCorrect: { color: teacherColors.success, fontWeight: '800' },
  answerChip: { backgroundColor: teacherColors.primarySoft, borderRadius: 9, paddingHorizontal: 11, paddingVertical: 6, borderWidth: 1, borderColor: teacherColors.primaryBorder, alignSelf: 'flex-start' },
  answerChipText: { fontSize: 13.5, fontWeight: '800', color: teacherColors.primary },
  hintsPreview: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  hintsPreviewText: { flex: 1, fontSize: 12.5, lineHeight: 19, color: teacherColors.inkSecondary },

  // Actions
  actions: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: teacherColors.borderSubtle, gap: 8, flexWrap: 'wrap' },
  copilotBtn: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: teacherColors.aiVioletSoft, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 11, borderWidth: 1, borderColor: teacherColors.aiVioletBorder },
  copilotBtnText: { color: teacherColors.aiViolet, fontWeight: '800', fontSize: 12 },
  editBtn: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: teacherColors.warningSoft, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 11 },
  editBtnText: { color: teacherColors.warning, fontWeight: '800', fontSize: 12.5 },
  rejectBtn: { minHeight: 38, justifyContent: 'center', backgroundColor: teacherColors.dangerSoft, borderWidth: 1, borderColor: teacherColors.dangerBorder, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 11 },
  rejectBtnText: { color: teacherColors.danger, fontWeight: '800', fontSize: 12.5 },
  approveBtn: { minHeight: 38, justifyContent: 'center', backgroundColor: teacherColors.success, paddingHorizontal: 15, paddingVertical: 8, borderRadius: 11 },
  approveBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12.5 },
  openClassBtn: { minHeight: 38, justifyContent: 'center', backgroundColor: teacherColors.primarySoft, borderWidth: 1, borderColor: teacherColors.primaryBorder, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 11 },
  openClassBtnText: { color: teacherColors.primary, fontWeight: '800', fontSize: 12.5 },

  empty: { alignItems: 'center', justifyContent: 'center', marginTop: 64, paddingHorizontal: 24, gap: 8 },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: teacherColors.ink },
  emptyText: { fontSize: 13.5, color: teacherColors.inkSecondary, textAlign: 'center' },

  // Studio Modal
  overlay: { flex: 1, backgroundColor: 'rgba(61, 34, 48, 0.52)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: teacherColors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, height: '94%', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 12 },
  sheetTitle: { color: teacherColors.ink, fontSize: 19, fontWeight: '900' },
  sheetSubtitle: { color: teacherColors.warning, fontSize: 11.5, fontWeight: '700', marginTop: 3 },
  formScroll: { flex: 1 },

  noticeBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: teacherColors.successSoft, borderWidth: 1, borderColor: teacherColors.successBorder, borderRadius: 12, padding: 10, marginBottom: 10 },
  noticeBoxText: { flex: 1, color: teacherColors.success, fontSize: 12, fontWeight: '700' },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: teacherColors.dangerSoft, borderWidth: 1, borderColor: teacherColors.dangerBorder, borderRadius: 12, padding: 10, marginBottom: 10 },
  errorBoxText: { flex: 1, color: teacherColors.danger, fontSize: 12, fontWeight: '700' },

  copilotPanel: { backgroundColor: teacherColors.aiVioletSoft, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: teacherColors.aiVioletBorder, marginBottom: 6 },
  copilotPanelTitle: { fontSize: 13, fontWeight: '800', color: teacherColors.aiViolet },
  undoBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: teacherColors.surface, borderWidth: 1, borderColor: teacherColors.aiVioletBorder, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  undoBtnText: { color: teacherColors.aiViolet, fontSize: 11, fontWeight: '800' },
  historyBubble: { backgroundColor: teacherColors.surface, borderRadius: 10, padding: 8, borderWidth: 1, borderColor: teacherColors.aiVioletBorder },
  historyPrompt: { fontSize: 11, fontWeight: '700', color: teacherColors.ink },
  historyReply: { fontSize: 11, color: teacherColors.aiViolet, marginTop: 2 },
  quickChip: { backgroundColor: teacherColors.surface, borderWidth: 1, borderColor: teacherColors.aiVioletBorder, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 16 },
  quickChipText: { color: teacherColors.aiViolet, fontSize: 11, fontWeight: '700' },
  askAiBtn: { width: 46, height: 46, borderRadius: 13, backgroundColor: teacherColors.aiViolet, alignItems: 'center', justifyContent: 'center' },

  inputLabel: { color: teacherColors.inkMuted, fontSize: 11, fontWeight: '800', marginTop: 14, marginBottom: 6, letterSpacing: 0.7 },
  smallLabel: { color: teacherColors.inkMuted, fontSize: 11, fontWeight: '800', marginBottom: 5 },
  textInput: { backgroundColor: teacherColors.surfaceWarm, borderRadius: 12, padding: 12, fontSize: 14, color: teacherColors.ink, borderWidth: 1, borderColor: teacherColors.border },

  problemEditorBox: { backgroundColor: teacherColors.surfaceWarm, borderRadius: 16, padding: 14, marginTop: 14, borderWidth: 1, borderColor: teacherColors.border },
  problemEditorHeading: { fontSize: 12, fontWeight: '800', color: teacherColors.primary, letterSpacing: 0.7 },
  stepFormCard: { backgroundColor: teacherColors.surface, borderRadius: 14, padding: 12, marginTop: 10, borderWidth: 1, borderColor: teacherColors.border },
  stepFormHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  stepFormTitle: { fontSize: 14, fontWeight: '800', color: teacherColors.ink },

  modeToggleBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: teacherColors.surfaceSubtle, borderWidth: 1, borderColor: teacherColors.border },
  modeToggleBtnActive: { backgroundColor: teacherColors.primary, borderColor: teacherColors.primary },
  modeToggleText: { fontSize: 11, fontWeight: '800', color: teacherColors.inkMuted },
  modeToggleTextActive: { color: '#FFFFFF' },

  secondaryAddBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: teacherColors.primarySoft, alignSelf: 'flex-start' },
  secondaryAddText: { color: teacherColors.primary, fontSize: 12, fontWeight: '800' },

  markdownPreviewCard: { backgroundColor: teacherColors.surfaceWarm, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: teacherColors.border, minHeight: 220 },

  confirmButton: { height: 48, borderRadius: 14, backgroundColor: teacherColors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  confirmButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5, letterSpacing: 0.3 },
});

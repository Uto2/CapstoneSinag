import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { SvgXml } from 'react-native-svg';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MobileScreen, SheetBackdrop } from './mobileUI';
import MicroSkillDraftEditor, { blankMicroSkillDraft } from './MicroSkillDraftEditor';
import { AI_REQUEST_TIMEOUT_MS } from './teacherApi';
import TeacherMarkdownPreview, { formatTeacherError } from './TeacherMarkdownPreview';
import { StudioBadge, teacherCardShadow, teacherColors } from './teacherTheme';

export type RecordedAccuracy = { correct: number; denominator: number; value: number | null };
export type RemediationAssignment = {
  id: string;
  quest_id: string;
  name: string;
  mode: string;
  available: boolean;
  detail: string | null;
};
export type RemediationDraft = {
  queue_id: string;
  payload: Record<string, any>;
  generation_metadata: Record<string, any>;
  published_quest_id: string | null;
};
export type RemediationPlan = {
  origin?: string;
  parent_quiz_name?: string;
  score_correct?: number | null;
  score_total?: number | null;
  score_percent?: number | null;
  micro_skill_name?: string | null;
  requested_by_student?: boolean;
  remedial_reason_label?: string;
  remedial_trigger?: string;
  created_at?: string | null;
  id: string;
  source_attempt_id: string;
  student_id: string;
  student_lrn?: string;
  student_username?: string;
  student_name: string;
  class_id: string;
  class_name?: string;
  skill_id: string;
  skill_name: string;
  explanation: string;
  state: string;
  released_at: string | null;
  generation_metadata: Record<string, any>;
  practice: RemediationAssignment | null;
  followup: RemediationAssignment | null;
  practice_attempt_id: string | null;
  followup_attempt_id: string | null;
  baseline_independent: RecordedAccuracy;
  followup_independent: RecordedAccuracy;
  comparison_status: string;
  independent_accuracy_change: number | null;
  draft_status: Record<'practice' | 'followup', string | null>;
  drafts?: Record<'practice' | 'followup', RemediationDraft | null>;
};

type Candidate = {
  attempt_id: string;
  skill_id: string;
  skill_name: string;
  student_id?: string;
  student_lrn?: string;
  student_username?: string;
  student_name: string;
  class_id?: string;
  class_name?: string;
  completed_at?: string | null;
  independent_accuracy?: RecordedAccuracy;
};

type TabKey = 'all' | 'review' | 'candidates' | 'released' | 'completed';
type SortKey = 'newest' | 'lowest_score' | 'name';

type StudentEntry =
  | {
      kind: 'candidate';
      key: string;
      status: 'candidates';
      skillName: string;
      score: number;
      createdAt: number;
      candidate: Candidate;
    }
  | {
      kind: 'plan';
      key: string;
      status: 'review' | 'released' | 'completed';
      skillName: string;
      score: number;
      createdAt: number;
      plan: RemediationPlan;
    };

type StudentGroup = {
  studentKey: string;
  studentId?: string;
  studentName: string;
  studentLrn: string;
  studentUsername: string;
  className: string;
  entries: StudentEntry[];
  counts: { review: number; candidates: number; released: number; completed: number };
  lowestScore: number;
  latestAt: number;
};

const PAGE_SIZE = 20;
const INITIAL_TOPICS_PER_STUDENT = 3;
const STATUS_PRIORITY: Record<StudentEntry['status'], number> = {
  review: 0,
  candidates: 1,
  released: 2,
  completed: 3,
};

function isCompletedPlan(plan: RemediationPlan): boolean {
  return Boolean(
    plan.released_at &&
      (plan.state === 'followup_complete' ||
        plan.state === 'resolved' ||
        plan.comparison_status === 'recorded' ||
        plan.comparison_status === 'insufficient_independent_evidence'),
  );
}

function recordedAccuracy(score?: RecordedAccuracy | null): string {
  if (!score || score.value === null || score.denominator === 0) {
    return 'No score yet';
  }
  return `${score.correct}/${score.denominator} (${Math.round(score.value * 100)}%)`;
}

function shortPercent(score?: RecordedAccuracy | null, fallbackPct?: number | null): string | null {
  if (score && score.value !== null && score.denominator > 0) {
    return `${Math.round(score.value * 100)}%`;
  }
  if (typeof fallbackPct === 'number' && Number.isFinite(fallbackPct)) {
    return `${Math.round(fallbackPct)}%`;
  }
  return null;
}

function numericScore(score?: RecordedAccuracy | null, fallbackPct?: number | null): number {
  if (score && score.value !== null && score.denominator > 0) return score.value;
  if (typeof fallbackPct === 'number' && Number.isFinite(fallbackPct)) return fallbackPct / 100;
  return 2; // push unknown scores to end when sorting lowest-first
}

function outcomeText(plan: RemediationPlan): string {
  if (plan.comparison_status === 'insufficient_independent_evidence') {
    return 'Score comparison unavailable (student used hints or did not finish independently).';
  }
  if (plan.comparison_status !== 'recorded' || plan.independent_accuracy_change === null) {
    return 'Waiting for the student to finish the remedial.';
  }
  const points = plan.independent_accuracy_change * 100;
  return `${points > 0 ? '+' : ''}${points.toFixed(1)}% score change after remedial.`;
}

function parseTime(iso?: string | null): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

const newQuestion = {
  quest_name: '',
  problem_text: '',
  steps: [
    { instruction: 'Enter your answer.', answer_plain: '', step_type: 'text_input', options: [] },
  ],
  diagram_type: 'none',
};

type Props = {
  api: {
    get: (url: string, config?: any) => Promise<{ data: any }>;
    post: (url: string, data?: any, config?: any) => Promise<{ data: any }>;
    patch: (url: string, data?: any, config?: any) => Promise<{ data: any }>;
  };
  readGet?: <T = any>(url: string, options?: any) => Promise<{ data: T }>;
  readsCache?: { peek: <T = any>(url: string, options?: any) => { data: T } | undefined };
  viewerId?: string;
};

export default function TeacherRemediationScreen({ api, readGet, readsCache, viewerId }: Props) {
  const { classId, studentId: routeStudentId } = useLocalSearchParams<{
    classId?: string;
    studentId?: string;
  }>();
  const router = useRouter();
  const owner = useRef({ id: viewerId, epoch: 0 });
  if (owner.current.id !== viewerId) {
    owner.current = { id: viewerId, epoch: owner.current.epoch + 1 };
  }

  const [filterStudentId, setFilterStudentId] = useState<string | undefined>(routeStudentId);
  useEffect(() => {
    setFilterStudentId(routeStudentId);
  }, [routeStudentId]);

  const queryParams = useMemo(() => {
    const params: Record<string, string> = {};
    if (classId) params.class_id = classId;
    if (filterStudentId) params.student_id = filterStudentId;
    return params;
  }, [classId, filterStudentId]);

  const [plans, setPlans] = useState<RemediationPlan[]>(() => {
    const cached = readsCache?.peek<RemediationPlan[]>('/remediations/', { params: queryParams })?.data;
    return Array.isArray(cached) ? cached : [];
  });
  const [candidates, setCandidates] = useState<Candidate[]>(() => {
    const cached = readsCache?.peek<Candidate[]>('/remediations/candidates/', { params: queryParams })?.data;
    return Array.isArray(cached) ? cached : [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    const cachedPlans = readsCache?.peek('/remediations/', { params: queryParams });
    const cachedCands = readsCache?.peek('/remediations/candidates/', { params: queryParams });
    return !(cachedPlans && cachedCands);
  });
  const [refreshing, setRefreshing] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Organization state
  const [activeTab, setActiveTab] = useState<TabKey>('all');
  const [search, setSearch] = useState('');
  const [selectedSkill, setSelectedSkill] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [expandedStudents, setExpandedStudents] = useState<Record<string, boolean>>({});

  // Detail & editor modals
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [editor, setEditor] = useState<{
    planId: string;
    microSkill?: boolean;
    purpose: 'practice' | 'followup';
    queueId?: string;
    payload: Record<string, any>;
  } | null>(null);

  const load = useCallback(
    async (opts?: { force?: boolean; pull?: boolean; silent?: boolean }) => {
      const userId = owner.current;
      const force = Boolean(opts?.force);
      const cachedPlans = !force
        ? readsCache?.peek<RemediationPlan[]>('/remediations/', { params: queryParams })?.data
        : undefined;
      const cachedCands = !force
        ? readsCache?.peek<Candidate[]>('/remediations/candidates/', { params: queryParams })?.data
        : undefined;
      const hasCached = Array.isArray(cachedPlans) && Array.isArray(cachedCands);
      if (hasCached) {
        setPlans(cachedPlans);
        setCandidates(cachedCands);
      }
      if (opts?.pull) {
        setRefreshing(true);
      } else if (!hasCached && !opts?.silent) {
        setLoading(true);
      }
      if (!opts?.silent) setError('');
      try {
        const fetchGet = <T,>(url: string) =>
          readGet
            ? readGet<T>(url, { params: queryParams, force })
            : api.get(url, { params: queryParams });
        const [p, c] = await Promise.all([
          fetchGet<RemediationPlan[]>('/remediations/'),
          fetchGet<Candidate[]>('/remediations/candidates/'),
        ]);
        if (owner.current !== userId) return;
        const nextPlans = Array.isArray(p.data) ? p.data : [];
        const nextCands = Array.isArray(c.data) ? c.data : [];
        setPlans(nextPlans);
        setCandidates(nextCands);
      } catch (e: any) {
        if (owner.current === userId && !opts?.silent) {
          setError(formatTeacherError(e, 'Could not load remediation plans. Connect and refresh.'));
        }
      } finally {
        if (owner.current === userId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [api, queryParams, readGet, readsCache],
  );

  useEffect(() => {
    setSelectedSkill('ALL');
    setVisibleCount(PAGE_SIZE);
    setEditor(null);
    setSelectedPlanId(null);
    setMessage('');
    void load();
  }, [load]);

  useEffect(
    () => () => {
      owner.current = { id: undefined, epoch: owner.current.epoch + 1 };
    },
    [],
  );

  useEffect(() => {
    setSelectedSkill('ALL');
    setVisibleCount(PAGE_SIZE);
  }, [activeTab]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, selectedSkill, sortBy]);

  const upsertPlan = useCallback((updated: RemediationPlan) => {
    setPlans((prev) => {
      const idx = prev.findIndex((item) => item.id === updated.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = updated;
        return next;
      }
      return [updated, ...prev];
    });
  }, []);

  const runAction = async (
    key: string,
    work: () => Promise<unknown>,
    successMsg: string,
    opts?: { skipReload?: boolean },
  ) => {
    const userId = owner.current;
    setBusyKey(key);
    setError('');
    setMessage('');
    try {
      await work();
      if (owner.current !== userId) return;
      setMessage(successMsg);
      if (!opts?.skipReload) {
        void load({ force: true, silent: true });
      }
    } catch (e: any) {
      if (owner.current === userId) {
        setError(formatTeacherError(e, 'Could not complete remediation action. Please try again.'));
        void load({ force: true, silent: true });
      }
    } finally {
      if (owner.current === userId) setBusyKey(null);
    }
  };

  // Bucket plans by lifecycle tab
  const reviewPlans = useMemo(() => plans.filter((p) => !p.released_at), [plans]);
  const releasedPlans = useMemo(
    () => plans.filter((p) => Boolean(p.released_at) && !isCompletedPlan(p)),
    [plans],
  );
  const completedPlans = useMemo(() => plans.filter((p) => isCompletedPlan(p)), [plans]);

  // All entries normalized into one unified stream for grouping by student
  const allEntries = useMemo<StudentEntry[]>(() => {
    const out: StudentEntry[] = [];
    for (const p of plans) {
      const status: 'review' | 'released' | 'completed' = !p.released_at
        ? 'review'
        : isCompletedPlan(p)
          ? 'completed'
          : 'released';
      out.push({
        kind: 'plan',
        key: `plan:${p.id}`,
        status,
        skillName: p.skill_name || 'General',
        score: numericScore(p.baseline_independent, p.score_percent),
        createdAt: parseTime(p.created_at),
        plan: p,
      });
    }
    for (const c of candidates) {
      out.push({
        kind: 'candidate',
        key: `cand:${c.attempt_id}:${c.skill_id}`,
        status: 'candidates',
        skillName: c.skill_name || 'General',
        score: numericScore(c.independent_accuracy),
        createdAt: parseTime(c.completed_at),
        candidate: c,
      });
    }
    return out;
  }, [candidates, plans]);

  const totalUniqueStudents = useMemo(() => {
    const keys = new Set<string>();
    for (const e of allEntries) {
      const k =
        e.kind === 'plan'
          ? e.plan.student_id || e.plan.student_name.toLowerCase()
          : e.candidate.student_id || e.candidate.student_name.toLowerCase();
      keys.add(k);
    }
    return keys.size;
  }, [allEntries]);

  const filteredStudentName = useMemo(() => {
    if (!filterStudentId) return '';
    return (
      plans.find((p) => p.student_id === filterStudentId)?.student_name ||
      candidates.find((c) => c.student_id === filterStudentId)?.student_name ||
      'Selected student'
    );
  }, [candidates, filterStudentId, plans]);

  // Topic filter chips for the currently active tab
  const topicOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of allEntries) {
      if (activeTab !== 'all' && entry.status !== activeTab) continue;
      counts.set(entry.skillName, (counts.get(entry.skillName) || 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
  }, [activeTab, allEntries]);

  // Group filtered entries by student into ONE card per student
  const studentGroups = useMemo<StudentGroup[]>(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, StudentGroup>();

    for (const entry of allEntries) {
      if (activeTab !== 'all' && entry.status !== activeTab) continue;
      if (selectedSkill !== 'ALL' && entry.skillName !== selectedSkill) continue;

      const sId = entry.kind === 'plan' ? entry.plan.student_id : entry.candidate.student_id;
      const sName = entry.kind === 'plan' ? entry.plan.student_name : entry.candidate.student_name;
      const sLrn = (entry.kind === 'plan' ? entry.plan.student_lrn : entry.candidate.student_lrn) || '';
      const sUser =
        (entry.kind === 'plan' ? entry.plan.student_username : entry.candidate.student_username) || '';
      const clsName = (entry.kind === 'plan' ? entry.plan.class_name : entry.candidate.class_name) || '';
      const microName = entry.kind === 'plan' ? entry.plan.micro_skill_name || '' : '';
      const quizName = entry.kind === 'plan' ? entry.plan.parent_quiz_name || '' : '';

      if (q) {
        const matches =
          sName.toLowerCase().includes(q) ||
          sLrn.toLowerCase().includes(q) ||
          sUser.toLowerCase().includes(q) ||
          entry.skillName.toLowerCase().includes(q) ||
          microName.toLowerCase().includes(q) ||
          clsName.toLowerCase().includes(q) ||
          quizName.toLowerCase().includes(q);
        if (!matches) continue;
      }

      const studentKey = sId || `${sName.trim().toLowerCase()}|${sLrn.trim().toLowerCase()}`;
      let group = map.get(studentKey);
      if (!group) {
        group = {
          studentKey,
          studentId: sId,
          studentName: sName,
          studentLrn: sLrn,
          studentUsername: sUser,
          className: clsName,
          entries: [],
          counts: { review: 0, candidates: 0, released: 0, completed: 0 },
          lowestScore: 2,
          latestAt: 0,
        };
        map.set(studentKey, group);
      } else {
        if (!group.studentLrn && sLrn) group.studentLrn = sLrn;
        if (!group.className && clsName) group.className = clsName;
      }

      group.entries.push(entry);
      group.counts[entry.status] += 1;
      if (entry.score < group.lowestScore) group.lowestScore = entry.score;
      if (entry.createdAt > group.latestAt) group.latestAt = entry.createdAt;
    }

    const groups = [...map.values()];
    for (const group of groups) {
      group.entries.sort(
        (a, b) =>
          STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status] ||
          a.score - b.score ||
          b.createdAt - a.createdAt ||
          a.skillName.localeCompare(b.skillName),
      );
    }

    return groups.sort((a, b) => {
      if (sortBy === 'name') return a.studentName.localeCompare(b.studentName);
      if (sortBy === 'lowest_score') {
        return a.lowestScore - b.lowestScore || a.studentName.localeCompare(b.studentName);
      }
      // Newest first, prioritizing students with actionable items
      const aUrgent = a.counts.review + a.counts.candidates > 0 ? 0 : 1;
      const bUrgent = b.counts.review + b.counts.candidates > 0 ? 0 : 1;
      return aUrgent - bUrgent || b.latestAt - a.latestAt || a.studentName.localeCompare(b.studentName);
    });
  }, [activeTab, allEntries, search, selectedSkill, sortBy]);

  const totalMatchingItems = useMemo(
    () => studentGroups.reduce((sum, g) => sum + g.entries.length, 0),
    [studentGroups],
  );

  const visibleGroups = useMemo(
    () => studentGroups.slice(0, visibleCount),
    [studentGroups, visibleCount],
  );

  const selectedPlan = useMemo(
    () => (selectedPlanId ? plans.find((p) => p.id === selectedPlanId) ?? null : null),
    [plans, selectedPlanId],
  );

  // Action handlers
  const handleGenerateFromCandidate = (c: Candidate) => {
    const key = `cand:${c.attempt_id}:${c.skill_id}`;
    void runAction(
      key,
      async () => {
        const created = await api.post('/remediations/', {
          attempt_id: c.attempt_id,
          skill_id: c.skill_id,
        });
        const createdPlan: RemediationPlan | undefined = created?.data;
        if (!createdPlan?.id) return;
        setCandidates((prev) =>
          prev.filter((item) => !(item.attempt_id === c.attempt_id && item.skill_id === c.skill_id)),
        );
        upsertPlan(createdPlan);
        try {
          const drafted = await api.post(
            `/remediations/${createdPlan.id}/generate-drafts/`,
            undefined,
            { timeout: AI_REQUEST_TIMEOUT_MS },
          );
          if (drafted?.data?.id) {
            upsertPlan(drafted.data);
          }
        } catch (err) {
          setSelectedPlanId(createdPlan.id);
          throw err;
        }
        setSelectedPlanId(createdPlan.id);
      },
      `Remedial draft generated for ${c.student_name}. Review and tap Approve & Release.`,
    );
  };

  const handleGenerateDrafts = (plan: RemediationPlan) => {
    void runAction(
      `gen:${plan.id}`,
      async () => {
        const res = await api.post(`/remediations/${plan.id}/generate-drafts/`, undefined, {
          timeout: AI_REQUEST_TIMEOUT_MS,
        });
        if (res?.data?.id) upsertPlan(res.data);
      },
      plan.origin === 'struggle_event'
        ? 'Draft request accepted. Pull down to refresh in a moment.'
        : 'Remedial draft ready! Review it and tap Approve & Release.',
    );
  };

  const handleRegeneratePlan = (plan: RemediationPlan) => {
    const isQuizFailure = plan.origin === 'quiz_failure';
    const purposes: ('practice' | 'followup')[] = isQuizFailure ? ['followup'] : ['practice', 'followup'];
    void runAction(
      `regen:${plan.id}`,
      async () => {
        for (const purpose of purposes) {
          const d = plan.drafts?.[purpose];
          const st = plan.draft_status[purpose];
          if (d?.queue_id && (st === 'pending' || st === 'in_review')) {
            await api.post(`/teacher/review-queue/${d.queue_id}/reject/`);
          }
        }
        const res = await api.post(`/remediations/${plan.id}/generate-drafts/`, undefined, {
          timeout: AI_REQUEST_TIMEOUT_MS,
        });
        if (res?.data?.id) upsertPlan(res.data);
      },
      `Generated a fresh remedial draft for ${plan.student_name}.`,
    );
  };

  const handleApproveAndRelease = (plan: RemediationPlan) => {
    const isQuizFailure = plan.origin === 'quiz_failure';
    const purposes: ('practice' | 'followup')[] = isQuizFailure ? ['followup'] : ['practice', 'followup'];
    const optimisticReleasedAt = new Date().toISOString();
    void runAction(
      `approve:${plan.id}`,
      async () => {
        // Optimistic update so the UI feels instant
        upsertPlan({ ...plan, released_at: optimisticReleasedAt });
        setSelectedPlanId((cur) => (cur === plan.id ? null : cur));
        for (const purpose of purposes) {
          const d = plan.drafts?.[purpose];
          const st = plan.draft_status[purpose];
          if (d?.queue_id && (st === 'pending' || st === 'in_review')) {
            await api.post(`/teacher/review-queue/${d.queue_id}/approve/`, undefined, {
              timeout: 60000,
            });
          }
        }
        if (!isQuizFailure) {
          const res = await api.post(`/remediations/${plan.id}/release/`);
          if (res?.data?.id) upsertPlan(res.data);
        }
      },
      `Remedial approved and released to ${plan.student_name}.`,
    );
  };

  const tabs: { key: TabKey; label: string; count: number; icon: keyof typeof MaterialIcons.glyphMap }[] = [
    { key: 'all', label: 'All Students', count: totalUniqueStudents, icon: 'groups' },
    { key: 'review', label: 'Needs Review', count: reviewPlans.length, icon: 'rate-review' },
    { key: 'candidates', label: 'Needs Remedial', count: candidates.length, icon: 'warning-amber' },
    { key: 'released', label: 'In Progress', count: releasedPlans.length, icon: 'send' },
    { key: 'completed', label: 'Completed', count: completedPlans.length, icon: 'check-circle' },
  ];

  const renderStudentGroupCard = ({ item: group }: { item: StudentGroup }) => {
    const isExpanded = Boolean(expandedStudents[group.studentKey]);
    const shownEntries = isExpanded
      ? group.entries
      : group.entries.slice(0, INITIAL_TOPICS_PER_STUDENT);
    const hiddenCount = group.entries.length - shownEntries.length;

    const hasActionable = group.counts.review + group.counts.candidates > 0;
    const allCompleted =
      group.counts.completed === group.entries.length && group.entries.length > 0;

    return (
      <View style={styles.rowCard}>
        {/* Student Header */}
        <View style={styles.rowTop}>
          <View
            style={[
              styles.rowAvatar,
              {
                backgroundColor: allCompleted
                  ? teacherColors.successSoft
                  : hasActionable
                    ? teacherColors.warningSoft
                    : teacherColors.primarySoft,
              },
            ]}
          >
            <MaterialIcons
              name={allCompleted ? 'check-circle' : hasActionable ? 'person' : 'school'}
              size={18}
              color={
                allCompleted
                  ? teacherColors.success
                  : hasActionable
                    ? teacherColors.warning
                    : teacherColors.primary
              }
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {group.studentName}
            </Text>
            <Text style={styles.rowSub} numberOfLines={1}>
              {[
                group.studentLrn ? `LRN ${group.studentLrn}` : '',
                group.className,
              ]
                .filter(Boolean)
                .join(' · ') || 'Enrolled student'}
            </Text>
          </View>
          <View style={styles.studentCountPill}>
            <Text style={styles.studentCountPillText}>
              {group.entries.length} {group.entries.length === 1 ? 'topic' : 'topics'}
            </Text>
          </View>
        </View>

        {/* Student Status Summary Chips (only when student has multiple remedials) */}
        {group.entries.length > 1 ? (
          <View style={styles.rowMetrics}>
            {group.counts.review > 0 ? (
              <View style={[styles.metricChip, { backgroundColor: teacherColors.warningSoft }]}>
                <Text style={[styles.metricChipText, { color: teacherColors.warning }]}>
                  {group.counts.review} to review
                </Text>
              </View>
            ) : null}
            {group.counts.candidates > 0 ? (
              <View style={[styles.metricChip, { backgroundColor: teacherColors.dangerSoft }]}>
                <Text style={[styles.metricChipText, { color: teacherColors.danger }]}>
                  {group.counts.candidates} needing remedial
                </Text>
              </View>
            ) : null}
            {group.counts.released > 0 ? (
              <View style={[styles.metricChip, { backgroundColor: teacherColors.primarySoft }]}>
                <Text style={[styles.metricChipText, { color: teacherColors.primary }]}>
                  {group.counts.released} in progress
                </Text>
              </View>
            ) : null}
            {group.counts.completed > 0 ? (
              <View style={[styles.metricChip, { backgroundColor: teacherColors.successSoft }]}>
                <Text style={[styles.metricChipText, { color: teacherColors.success }]}>
                  {group.counts.completed} completed
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Combined Remedial Topics List inside this Student Card */}
        <View style={styles.studentTopicsList}>
          {shownEntries.map((entry, idx) => {
            if (entry.kind === 'candidate') {
              const c = entry.candidate;
              const isBusy = busyKey === entry.key;
              const scorePct = shortPercent(c.independent_accuracy);
              return (
                <View
                  key={entry.key}
                  style={[styles.topicInnerRow, idx > 0 && styles.topicInnerRowBorder]}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={styles.topicInnerTitle} numberOfLines={1}>
                      {c.skill_name}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={[styles.topicStatusTag, { color: teacherColors.danger }]}>
                        Needs Remedial
                      </Text>
                      {scorePct ? (
                        <Text style={styles.topicMetaText}>· Score {scorePct}</Text>
                      ) : null}
                    </View>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    disabled={Boolean(busyKey)}
                    onPress={() => handleGenerateFromCandidate(c)}
                    style={[styles.compactAiBtn, Boolean(busyKey) && !isBusy && { opacity: 0.5 }]}
                  >
                    {isBusy ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <MaterialIcons name="auto-awesome" size={14} color="#FFF" />
                    )}
                    <Text style={styles.compactAiBtnText}>
                      {isBusy ? 'Drafting…' : 'Generate'}
                    </Text>
                  </Pressable>
                </View>
              );
            }

            const plan = entry.plan;
            const isQuizFailure = plan.origin === 'quiz_failure';
            const pracDraft = plan.drafts?.practice;
            const followDraft = plan.drafts?.followup;
            const pracStatus = plan.draft_status?.practice;
            const followStatus = plan.draft_status?.followup;
            const isReleased = Boolean(plan.released_at);
            const isCompleted = entry.status === 'completed';
            const needsDrafts = isQuizFailure
              ? !followDraft || followStatus === 'rejected'
              : !pracDraft || pracStatus === 'rejected' || !followDraft || followStatus === 'rejected';
            const canApprove = isQuizFailure
              ? !isReleased && Boolean(followDraft) && followStatus !== 'rejected'
              : !isReleased &&
                Boolean(pracDraft) &&
                Boolean(followDraft) &&
                pracStatus !== 'rejected' &&
                followStatus !== 'rejected';

            const beforePct = shortPercent(plan.baseline_independent, plan.score_percent);
            const afterPct = shortPercent(plan.followup_independent);
            const deltaPts =
              plan.comparison_status === 'recorded' && plan.independent_accuracy_change !== null
                ? Math.round(plan.independent_accuracy_change * 100)
                : null;
            const approving = busyKey === `approve:${plan.id}`;
            const generating = busyKey === `gen:${plan.id}`;

            const statusLabel = isCompleted
              ? 'Completed'
              : isReleased
                ? 'In Progress'
                : plan.state === 'generation_failed'
                  ? 'Retry Needed'
                  : needsDrafts
                    ? 'No Draft'
                    : 'Ready to Review';
            const statusColor = isCompleted
              ? teacherColors.success
              : isReleased
                ? teacherColors.primary
                : plan.state === 'generation_failed'
                  ? teacherColors.danger
                  : teacherColors.warning;

            return (
              <Pressable
                key={entry.key}
                accessibilityRole="button"
                onPress={() => setSelectedPlanId(plan.id)}
                style={({ pressed }) => [
                  styles.topicInnerRow,
                  idx > 0 && styles.topicInnerRowBorder,
                  pressed && { opacity: 0.78 },
                ]}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={styles.topicInnerTitle} numberOfLines={1}>
                    {plan.micro_skill_name || plan.skill_name}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={[styles.topicStatusTag, { color: statusColor }]}>
                      {statusLabel}
                    </Text>
                    {beforePct ? (
                      <Text style={styles.topicMetaText}>
                        · {afterPct ? `${beforePct} → ${afterPct}` : `Before ${beforePct}`}
                        {deltaPts !== null ? ` (${deltaPts > 0 ? `+${deltaPts}%` : `${deltaPts}%`})` : ''}
                      </Text>
                    ) : isQuizFailure && plan.parent_quiz_name ? (
                      <Text style={styles.topicMetaText} numberOfLines={1}>
                        · {plan.parent_quiz_name}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.topicInnerActions}>
                  {!isReleased && needsDrafts ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={Boolean(busyKey)}
                      onPress={(e) => {
                        e.stopPropagation?.();
                        handleGenerateDrafts(plan);
                      }}
                      style={[styles.compactAiBtn, Boolean(busyKey) && !generating && { opacity: 0.5 }]}
                    >
                      {generating ? (
                        <ActivityIndicator size="small" color="#FFF" />
                      ) : (
                        <MaterialIcons
                          name={plan.state === 'generation_failed' ? 'refresh' : 'auto-awesome'}
                          size={14}
                          color="#FFF"
                        />
                      )}
                      <Text style={styles.compactAiBtnText}>
                        {generating ? 'Drafting…' : plan.state === 'generation_failed' ? 'Retry' : 'Generate'}
                      </Text>
                    </Pressable>
                  ) : !isReleased && canApprove ? (
                    <>
                      <Pressable
                        accessibilityRole="button"
                        onPress={(e) => {
                          e.stopPropagation?.();
                          setSelectedPlanId(plan.id);
                        }}
                        style={styles.compactOutlineBtn}
                      >
                        <Text style={styles.compactOutlineBtnText}>Review</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        disabled={Boolean(busyKey)}
                        onPress={(e) => {
                          e.stopPropagation?.();
                          handleApproveAndRelease(plan);
                        }}
                        style={[styles.compactApproveBtn, Boolean(busyKey) && !approving && { opacity: 0.5 }]}
                      >
                        {approving ? (
                          <ActivityIndicator size="small" color="#FFF" />
                        ) : (
                          <MaterialIcons name="check" size={14} color="#FFF" />
                        )}
                        <Text style={styles.compactApproveBtnText}>Approve</Text>
                      </Pressable>
                    </>
                  ) : (
                    <View style={styles.compactOutlineBtn}>
                      <Text style={styles.compactOutlineBtnText}>Details</Text>
                      <MaterialIcons name="chevron-right" size={15} color={teacherColors.primary} />
                    </View>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>

        {group.entries.length > INITIAL_TOPICS_PER_STUDENT ? (
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              setExpandedStudents((prev) => ({
                ...prev,
                [group.studentKey]: !prev[group.studentKey],
              }))
            }
            style={styles.expandTopicsBtn}
          >
            <Text style={styles.expandTopicsText}>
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
  };

  const renderPlanDetailModal = () => {
    if (!selectedPlan) return null;
    const plan = selectedPlan;
    const isQuizFailure = plan.origin === 'quiz_failure';
    const pracDraft = plan.drafts?.practice;
    const followDraft = plan.drafts?.followup;
    const pracStatus = plan.draft_status?.practice;
    const followStatus = plan.draft_status?.followup;
    const isReleased = Boolean(plan.released_at);
    const purposesToRender: ('practice' | 'followup')[] = isQuizFailure
      ? ['followup']
      : ['practice', 'followup'];
    const needsDrafts = isQuizFailure
      ? !followDraft || followStatus === 'rejected'
      : !pracDraft || pracStatus === 'rejected' || !followDraft || followStatus === 'rejected';
    const hasPendingDrafts = isQuizFailure
      ? followStatus === 'pending' || followStatus === 'in_review'
      : (pracStatus === 'pending' || pracStatus === 'in_review') ||
        (followStatus === 'pending' || followStatus === 'in_review');
    const canApproveAndRelease = isQuizFailure
      ? !isReleased && Boolean(followDraft) && followStatus !== 'rejected'
      : !isReleased &&
        Boolean(pracDraft) &&
        Boolean(followDraft) &&
        pracStatus !== 'rejected' &&
        followStatus !== 'rejected';
    const planBusy =
      busyKey === `gen:${plan.id}` ||
      busyKey === `regen:${plan.id}` ||
      busyKey === `approve:${plan.id}`;

    return (
      <Modal
        visible={Boolean(selectedPlan) && !editor}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedPlanId(null)}
      >
        <SheetBackdrop style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: '92%' }]}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={2}>
                  {plan.student_name}
                  {plan.student_lrn ? ` · LRN ${plan.student_lrn}` : ''}
                </Text>
                <Text style={styles.planMetaSub} numberOfLines={2}>
                  {plan.micro_skill_name || plan.skill_name}
                  {isQuizFailure && plan.parent_quiz_name ? ` · ${plan.parent_quiz_name}` : ''}
                </Text>
              </View>
              <StudioBadge
                label={isCompletedPlan(plan) ? 'COMPLETED' : isReleased ? 'RELEASED' : 'NEEDS REVIEW'}
                tone={isCompletedPlan(plan) ? 'success' : isReleased ? 'primary' : 'warning'}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close plan details"
                onPress={() => setSelectedPlanId(null)}
                style={{ padding: 4 }}
              >
                <MaterialIcons name="close" size={22} color={teacherColors.inkSecondary} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: 12, paddingBottom: 12 }}
            >
              {plan.remedial_reason_label ? (
                <View style={styles.reasonBanner}>
                  <MaterialIcons name="warning-amber" size={16} color="#B91C1C" />
                  <Text style={styles.reasonBannerText}>{plan.remedial_reason_label}</Text>
                </View>
              ) : null}

              {/* Pipeline */}
              <View style={styles.pipelineStrip}>
                {!isQuizFailure && (
                  <>
                    <View
                      style={[
                        styles.pipelineStep,
                        pracStatus === 'approved' && styles.pipelineStepDone,
                      ]}
                    >
                      <MaterialIcons
                        name={pracStatus === 'approved' ? 'check-circle' : 'radio-button-unchecked'}
                        size={15}
                        color={pracStatus === 'approved' ? teacherColors.success : teacherColors.inkMuted}
                      />
                      <Text style={styles.pipelineStepText}>1. Practice</Text>
                    </View>
                    <MaterialIcons name="chevron-right" size={16} color={teacherColors.inkMuted} />
                  </>
                )}
                <View
                  style={[
                    styles.pipelineStep,
                    followStatus === 'approved' && styles.pipelineStepDone,
                  ]}
                >
                  <MaterialIcons
                    name={followStatus === 'approved' ? 'check-circle' : 'radio-button-unchecked'}
                    size={15}
                    color={followStatus === 'approved' ? teacherColors.success : teacherColors.inkMuted}
                  />
                  <Text style={styles.pipelineStepText}>
                    {isQuizFailure ? '1. 5-Item Quiz' : '2. Follow-Up'}
                  </Text>
                </View>
                <MaterialIcons name="chevron-right" size={16} color={teacherColors.inkMuted} />
                <View style={[styles.pipelineStep, isReleased && styles.pipelineStepDone]}>
                  <MaterialIcons
                    name={isReleased ? 'check-circle' : 'radio-button-unchecked'}
                    size={15}
                    color={isReleased ? teacherColors.success : teacherColors.inkMuted}
                  />
                  <Text style={styles.pipelineStepText}>
                    {isQuizFailure ? '2. Released' : '3. Released'}
                  </Text>
                </View>
              </View>

              {/* Before vs After Accuracy */}
              <View style={styles.accuracyGrid}>
                <View style={styles.accuracyCell}>
                  <Text style={styles.accuracyLabel}>Before remedial</Text>
                  <Text style={styles.accuracyValue}>
                    {recordedAccuracy(plan.baseline_independent)}
                  </Text>
                </View>
                <View style={styles.accuracyCell}>
                  <Text style={styles.accuracyLabel}>After remedial</Text>
                  <Text style={styles.accuracyValue}>
                    {recordedAccuracy(plan.followup_independent)}
                  </Text>
                </View>
              </View>

              <View style={styles.outcomeBox}>
                <MaterialIcons name="analytics" size={16} color={teacherColors.primary} />
                <Text style={styles.outcomeText}>{outcomeText(plan)}</Text>
              </View>

              {plan.explanation ? (
                <View style={styles.explanationBox}>
                  <Text style={styles.explanationLabel}>
                    {isQuizFailure ? 'REVIEW EXPLANATION (SHOWN BEFORE QUESTION 1)' : 'TARGETED REMEDIAL MINI-LESSON'}
                  </Text>
                  <TeacherMarkdownPreview content={plan.explanation} />
                </View>
              ) : null}

              {/* Draft sections */}
              {!isReleased &&
                purposesToRender.map((purpose) => {
                  const draft = plan.drafts?.[purpose];
                  const status = plan.draft_status[purpose];
                  const statusTone =
                    status === 'approved'
                      ? 'success'
                      : status === 'pending' || status === 'in_review'
                        ? 'warning'
                        : status === 'rejected'
                          ? 'danger'
                          : 'neutral';

                  return (
                    <View key={purpose} style={styles.draftCard}>
                      <View style={styles.draftHeaderRow}>
                        <Text style={styles.draftTitle}>
                          {isQuizFailure
                            ? '5-Item Remedial Quiz'
                            : purpose === 'followup'
                              ? 'Follow-Up Quiz'
                              : 'Guided Practice'}
                        </Text>
                        <StudioBadge
                          label={(status || 'not drafted').replace(/_/g, ' ').toUpperCase()}
                          tone={statusTone}
                        />
                      </View>

                      {draft ? (
                        <>
                          <Text style={styles.draftQuestName}>{draft.payload.quest_name}</Text>
                          {!!draft.payload.concept_refresher && (
                            <Text style={styles.copy}>{draft.payload.concept_refresher}</Text>
                          )}
                          {(draft.payload.problems || [draft.payload]).map(
                            (problem: any, problemIndex: number) => (
                              <View key={problemIndex} style={{ gap: 8 }}>
                                <Text style={styles.fieldLabel}>Problem {problemIndex + 1}</Text>
                                <View style={styles.problemBox}>
                                  <Text style={styles.problemText}>{problem.problem_text}</Text>
                                </View>

                                {problem.diagram_type === 'svg' && (
                                  <View
                                    accessibilityLabel={problem.diagram_alt_text}
                                    style={styles.svgWrap}
                                  >
                                    <SvgXml xml={problem.diagram_data} width="100%" height="100%" />
                                    <Text style={styles.copy}>{problem.diagram_alt_text}</Text>
                                  </View>
                                )}

                                <View style={styles.stepsList}>
                                  {(problem.steps || []).map((step: any, i: number) => (
                                    <View key={i} style={styles.stepRow}>
                                      <View style={styles.stepNumBadge}>
                                        <Text style={styles.stepNumText}>{i + 1}</Text>
                                      </View>
                                      <View style={{ flex: 1 }}>
                                        <Text style={styles.stepInstruction}>
                                          {step.instruction || 'Enter your answer.'}
                                        </Text>
                                        <Text style={styles.stepExpected}>
                                          Expected:{' '}
                                          {step.answer_plain || step.expected_display || step.regex}
                                          {step.options?.length
                                            ? ` · Choices: ${step.options.join(', ')}`
                                            : ''}
                                        </Text>
                                      </View>
                                    </View>
                                  ))}
                                </View>
                              </View>
                            ),
                          )}

                          {(status === 'pending' || status === 'in_review') && (
                            <View style={styles.draftActionRow}>
                              <Pressable
                                accessibilityRole="button"
                                disabled={planBusy}
                                onPress={() =>
                                  setEditor({
                                    planId: plan.id,
                                    microSkill: plan.origin === 'struggle_event',
                                    purpose,
                                    queueId: draft.queue_id,
                                    payload: {
                                      ...JSON.parse(JSON.stringify(draft.payload)),
                                      explanation:
                                        draft.payload?.explanation || plan.explanation || '',
                                    },
                                  })
                                }
                                style={[styles.editOutlineBtn, planBusy && { opacity: 0.5 }]}
                              >
                                <MaterialIcons name="edit" size={16} color={teacherColors.primary} />
                                <Text style={styles.editOutlineBtnText}>
                                  {isQuizFailure
                                    ? 'Edit'
                                    : purpose === 'practice'
                                      ? 'Edit Practice'
                                      : 'Edit Quiz'}
                                </Text>
                              </Pressable>
                            </View>
                          )}
                        </>
                      ) : null}

                      {(!draft || status === 'rejected') && (
                        <Pressable
                          accessibilityRole="button"
                          disabled={planBusy}
                          onPress={() =>
                            setEditor({
                              planId: plan.id,
                              microSkill: plan.origin === 'struggle_event',
                              purpose,
                              payload: JSON.parse(
                                JSON.stringify(
                                  plan.origin === 'struggle_event'
                                    ? draft?.payload || blankMicroSkillDraft(purpose)
                                    : newQuestion,
                                ),
                              ),
                            })
                          }
                          style={[styles.secondaryBtn, planBusy && { opacity: 0.5 }]}
                        >
                          <MaterialIcons name="edit-note" size={18} color={teacherColors.primary} />
                          <Text style={styles.secondaryBtnText}>Write manually</Text>
                        </Pressable>
                      )}
                    </View>
                  );
                })}
            </ScrollView>

            {/* Sticky Modal Footer Actions */}
            {!isReleased ? (
              <View style={styles.modalFooter}>
                {needsDrafts ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={planBusy}
                    onPress={() => handleGenerateDrafts(plan)}
                    style={[styles.aiBtn, { flex: 1 }, planBusy && { opacity: 0.5 }]}
                  >
                    {busyKey === `gen:${plan.id}` ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <MaterialIcons
                        name={plan.state === 'generation_failed' ? 'refresh' : 'auto-awesome'}
                        size={18}
                        color="#FFF"
                      />
                    )}
                    <Text style={styles.aiBtnText}>
                      {busyKey === `gen:${plan.id}`
                        ? 'Generating…'
                        : plan.state === 'generation_failed'
                          ? 'Retry Generation'
                          : 'Generate Remedial'}
                    </Text>
                  </Pressable>
                ) : (
                  <>
                    {hasPendingDrafts && (
                      <Pressable
                        accessibilityRole="button"
                        disabled={planBusy}
                        onPress={() => handleRegeneratePlan(plan)}
                        style={[styles.rejectOutlineBtn, planBusy && { opacity: 0.5 }]}
                      >
                        {busyKey === `regen:${plan.id}` ? (
                          <ActivityIndicator size="small" color={teacherColors.danger} />
                        ) : (
                          <MaterialIcons name="refresh" size={16} color={teacherColors.danger} />
                        )}
                        <Text style={styles.rejectOutlineBtnText}>Regenerate</Text>
                      </Pressable>
                    )}
                    {canApproveAndRelease && (
                      <Pressable
                        accessibilityRole="button"
                        disabled={planBusy}
                        onPress={() => handleApproveAndRelease(plan)}
                        style={[styles.approveBtn, { flex: 1 }, planBusy && { opacity: 0.5 }]}
                      >
                        {busyKey === `approve:${plan.id}` ? (
                          <ActivityIndicator size="small" color="#FFF" />
                        ) : (
                          <MaterialIcons name="check" size={18} color="#FFF" />
                        )}
                        <Text style={styles.approveBtnText}>Approve & Release</Text>
                      </Pressable>
                    )}
                  </>
                )}
              </View>
            ) : null}
          </View>
        </SheetBackdrop>
      </Modal>
    );
  };

  const listHeader = (
    <View style={{ gap: 10, paddingBottom: 6 }}>
      {/* Single-student filter pill if navigated from View Details */}
      {filterStudentId ? (
        <View style={styles.studentFilterPill}>
          <MaterialIcons name="person" size={16} color={teacherColors.primary} />
          <Text style={styles.studentFilterText} numberOfLines={1}>
            Filtered to {filteredStudentName}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setFilterStudentId(undefined)}
            style={styles.studentFilterClearBtn}
          >
            <Text style={styles.studentFilterClearText}>Show all students</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Alerts */}
      {error ? (
        <View style={styles.errorBanner}>
          <MaterialIcons name="error-outline" size={18} color={teacherColors.danger} />
          <Text accessibilityRole="alert" style={styles.errorText}>
            {error}
          </Text>
        </View>
      ) : null}

      {message ? (
        <View style={styles.successBanner}>
          <MaterialIcons name="check-circle" size={18} color={teacherColors.success} />
          <Text style={styles.successText}>{message}</Text>
        </View>
      ) : null}

      {/* 4 Organized Status Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabsRow}
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                setActiveTab(tab.key);
              }}
              style={[styles.tabPill, active && styles.tabPillActive]}
            >
              <MaterialIcons
                name={tab.icon}
                size={15}
                color={active ? '#FFF' : teacherColors.inkSecondary}
              />
              <Text style={[styles.tabPillText, active && styles.tabPillTextActive]}>
                {tab.label}
              </Text>
              <View style={[styles.tabCountBadge, active && styles.tabCountBadgeActive]}>
                <Text style={[styles.tabCountText, active && styles.tabCountTextActive]}>
                  {tab.count}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Search + Sort Bar */}
      <View style={styles.searchBarRow}>
        <View style={styles.searchBox}>
          <MaterialIcons name="search" size={18} color={teacherColors.inkMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search student, LRN, or topic..."
            placeholderTextColor={teacherColors.inkMuted}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {search.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setSearch('')}
              style={{ padding: 2 }}
            >
              <MaterialIcons name="close" size={16} color={teacherColors.inkMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Sort & Topic Filter Row */}
      <View style={styles.filterMetaRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {(
            [
              { key: 'newest', label: 'Newest' },
              { key: 'lowest_score', label: 'Lowest Score' },
              { key: 'name', label: 'A–Z' },
            ] as { key: SortKey; label: string }[]
          ).map((opt) => {
            const active = sortBy === opt.key;
            return (
              <Pressable
                key={opt.key}
                accessibilityRole="button"
                onPress={() => setSortBy(opt.key)}
                style={[styles.sortChip, active && styles.sortChipActive]}
              >
                <Text style={[styles.sortChipText, active && styles.sortChipTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}

          {topicOptions.length > 1 ? (
            <>
              <View style={styles.chipDivider} />
              <Pressable
                accessibilityRole="button"
                onPress={() => setSelectedSkill('ALL')}
                style={[styles.topicChip, selectedSkill === 'ALL' && styles.topicChipActive]}
              >
                <Text
                  style={[
                    styles.topicChipText,
                    selectedSkill === 'ALL' && styles.topicChipTextActive,
                  ]}
                >
                  All Topics
                </Text>
              </Pressable>
              {topicOptions.map((topic) => {
                const active = selectedSkill === topic.name;
                return (
                  <Pressable
                    key={topic.name}
                    accessibilityRole="button"
                    onPress={() => setSelectedSkill(active ? 'ALL' : topic.name)}
                    style={[styles.topicChip, active && styles.topicChipActive]}
                  >
                    <Text
                      style={[styles.topicChipText, active && styles.topicChipTextActive]}
                      numberOfLines={1}
                    >
                      {topic.name} ({topic.count})
                    </Text>
                  </Pressable>
                );
              })}
            </>
          ) : null}
        </ScrollView>
      </View>

      {/* Result Count Bar */}
      {!loading && studentGroups.length > 0 ? (
        <Text style={styles.countLine}>
          Showing {Math.min(visibleGroups.length, studentGroups.length)} of {studentGroups.length}{' '}
          {studentGroups.length === 1 ? 'student' : 'students'} · {totalMatchingItems}{' '}
          {totalMatchingItems === 1 ? 'remedial' : 'remedials'}
        </Text>
      ) : null}
    </View>
  );

  const emptyComponent = loading ? (
    <View style={styles.loaderBox}>
      <ActivityIndicator color={teacherColors.primary} size="large" />
      <Text style={styles.copy}>Loading remediation plans…</Text>
    </View>
  ) : (
    <View style={styles.emptyCard}>
      <View style={styles.emptyIconCircle}>
        <MaterialIcons name="fact-check" size={30} color={teacherColors.success} />
      </View>
      <Text style={styles.emptyTitle}>
        {search.trim() || selectedSkill !== 'ALL'
          ? 'No matching students found'
          : activeTab === 'all'
            ? 'No students need remediation right now'
            : activeTab === 'review'
              ? 'All caught up on reviews'
              : activeTab === 'candidates'
                ? 'No students waiting for a remedial'
                : activeTab === 'released'
                  ? 'No remedials in progress'
                  : 'No completed remedials yet'}
      </Text>
      <Text style={styles.copy}>
        {search.trim() || selectedSkill !== 'ALL'
          ? 'Try clearing your search or topic filter.'
          : 'Students who struggle on quizzes or assessments will appear here automatically.'}
      </Text>
      {search.trim() || selectedSkill !== 'ALL' ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setSearch('');
            setSelectedSkill('ALL');
          }}
          style={[styles.secondaryBtn, { marginTop: 6, paddingHorizontal: 18 }]}
        >
          <Text style={styles.secondaryBtnText}>Clear filters</Text>
        </Pressable>
      ) : null}
    </View>
  );

  const listFooter =
    studentGroups.length > visibleGroups.length ? (
      <Pressable
        accessibilityRole="button"
        onPress={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
        style={styles.loadMoreBtn}
      >
        <Text style={styles.loadMoreText}>
          Show more students ({visibleGroups.length} of {studentGroups.length})
        </Text>
        <MaterialIcons name="expand-more" size={18} color={teacherColors.primary} />
      </Pressable>
    ) : (
      <View style={{ height: 24 }} />
    );

  return (
    <MobileScreen style={styles.screen}>
      {/* Clean Top Bar */}
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to class"
          onPress={() => router.back()}
          style={styles.backBtn}
        >
          <MaterialIcons name="arrow-back" size={21} color={teacherColors.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.heading} numberOfLines={1}>
            Remediation Plans
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            Grouped by student · review and release targeted practice
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh remediation plans"
          disabled={refreshing}
          onPress={() => void load({ force: true, pull: true })}
          style={[styles.refreshBtn, refreshing && { opacity: 0.5 }]}
        >
          {refreshing ? (
            <ActivityIndicator size="small" color={teacherColors.primary} />
          ) : (
            <MaterialIcons name="refresh" size={20} color={teacherColors.primary} />
          )}
        </Pressable>
      </View>

      <FlatList
        data={visibleGroups}
        keyExtractor={(group) => group.studentKey}
        renderItem={renderStudentGroupCard}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={emptyComponent}
        ListFooterComponent={listFooter}
        contentContainerStyle={styles.body}
        initialNumToRender={15}
        maxToRenderPerBatch={15}
        windowSize={7}
        removeClippedSubviews
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load({ force: true, pull: true })}
            tintColor={teacherColors.primary}
            colors={[teacherColors.primary]}
          />
        }
      />

      {/* Plan Detail Sheet Modal */}
      {renderPlanDetailModal()}

      {/* Draft Content Editor Modal */}
      <Modal
        visible={!!editor}
        transparent
        animationType="fade"
        onRequestClose={() => setEditor(null)}
      >
        <SheetBackdrop style={styles.modalBackdrop}>
          {editor && (
            <View style={[styles.modalCard, { maxHeight: '90%' }]}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <StudioBadge
                    label={`EDIT ${editor.purpose.toUpperCase()} DRAFT`}
                    tone="primary"
                  />
                  <Text style={[styles.title, { marginTop: 6 }]}>
                    Review and edit draft content
                  </Text>
                </View>
                <Pressable onPress={() => setEditor(null)}>
                  <MaterialIcons name="close" size={22} color={teacherColors.inkSecondary} />
                </Pressable>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 12, paddingBottom: 16 }}
              >
                <Text style={styles.copy}>
                  Keep the same skill. Follow-up must use a new problem. Write the exact expected answers in plain text.
                </Text>

                <View>
                  <Text style={styles.fieldLabel}>Title</Text>
                  <TextInput
                    accessibilityLabel="Draft title"
                    value={editor.payload.quest_name}
                    onChangeText={(quest_name) =>
                      setEditor({ ...editor, payload: { ...editor.payload, quest_name } })
                    }
                    placeholder="e.g. Polygon Angle Practice"
                    placeholderTextColor={teacherColors.inkMuted}
                    style={styles.input}
                  />
                </View>

                {!editor.microSkill && (
                  <View>
                    <Text style={styles.fieldLabel}>Review Explanation / Mini-Lesson (optional)</Text>
                    <TextInput
                      accessibilityLabel="Review explanation"
                      multiline
                      value={editor.payload.explanation || ''}
                      onChangeText={(explanation) =>
                        setEditor({ ...editor, payload: { ...editor.payload, explanation } })
                      }
                      placeholder="Short recap shown to the student before Question 1..."
                      placeholderTextColor={teacherColors.inkMuted}
                      style={[styles.input, { minHeight: 76 }]}
                    />
                  </View>
                )}

                {editor.microSkill ? (
                  <MicroSkillDraftEditor
                    payload={editor.payload}
                    onChange={(payload) => setEditor({ ...editor, payload })}
                  />
                ) : Array.isArray(editor.payload.problems) && editor.payload.problems.length > 1 ? (
                  <>
                    {editor.payload.problems.map((prob: any, pIdx: number) => {
                      const updateProblem = (updater: (cur: any) => any) => {
                        const nextProblems = editor.payload.problems.map((p: any, idx: number) =>
                          idx === pIdx ? updater(p) : p,
                        );
                        setEditor({
                          ...editor,
                          payload: {
                            ...editor.payload,
                            problems: nextProblems,
                            problem_text: nextProblems[0]?.problem_text ?? editor.payload.problem_text,
                            steps: nextProblems[0]?.steps ?? editor.payload.steps,
                          },
                        });
                      };
                      return (
                        <View key={pIdx} style={[styles.editorStepCard, { gap: 10 }]}>
                          <Text style={styles.fieldLabel}>Problem {pIdx + 1}</Text>
                          <TextInput
                            accessibilityLabel={`Problem ${pIdx + 1} text`}
                            multiline
                            value={prob.problem_text || ''}
                            onChangeText={(problem_text) =>
                              updateProblem((cur) => ({ ...cur, problem_text }))
                            }
                            style={[styles.input, { minHeight: 76 }]}
                          />
                          {(prob.steps || []).map((step: any, sIdx: number) => (
                            <View
                              key={sIdx}
                              style={{
                                gap: 6,
                                paddingTop: 6,
                                borderTopWidth: 1,
                                borderTopColor: teacherColors.border,
                              }}
                            >
                              <Text style={styles.copy}>Step {sIdx + 1} instruction</Text>
                              <TextInput
                                accessibilityLabel={`Problem ${pIdx + 1} Step ${sIdx + 1} instruction`}
                                value={step.instruction || ''}
                                onChangeText={(instruction) =>
                                  updateProblem((cur) => ({
                                    ...cur,
                                    steps: (cur.steps || []).map((row: any, i: number) =>
                                      i === sIdx ? { ...row, instruction } : row,
                                    ),
                                  }))
                                }
                                style={styles.input}
                              />
                              <Text style={styles.copy}>Expected answer</Text>
                              <TextInput
                                accessibilityLabel={`Problem ${pIdx + 1} Step ${sIdx + 1} answer`}
                                value={step.answer_plain || step.expected_display || ''}
                                onChangeText={(answer_plain) =>
                                  updateProblem((cur) => ({
                                    ...cur,
                                    steps: (cur.steps || []).map((row: any, i: number) =>
                                      i === sIdx
                                        ? {
                                            ...row,
                                            answer_plain,
                                            answer_latex: '',
                                            expected_display: answer_plain,
                                          }
                                        : row,
                                    ),
                                  }))
                                }
                                style={styles.input}
                              />
                              {step.step_type === 'multiple_choice' && (
                                <>
                                  <Text style={styles.copy}>Choices (one per line)</Text>
                                  <TextInput
                                    accessibilityLabel={`Problem ${pIdx + 1} Step ${sIdx + 1} choices`}
                                    multiline
                                    value={(step.options || []).join('\n')}
                                    onChangeText={(text) =>
                                      updateProblem((cur) => ({
                                        ...cur,
                                        steps: (cur.steps || []).map((row: any, i: number) =>
                                          i === sIdx
                                            ? { ...row, options: text.split('\n').filter(Boolean) }
                                            : row,
                                        ),
                                      }))
                                    }
                                    style={[styles.input, { minHeight: 76 }]}
                                  />
                                </>
                              )}
                            </View>
                          ))}
                        </View>
                      );
                    })}
                  </>
                ) : (
                  <>
                    <View>
                      <Text style={styles.fieldLabel}>Problem</Text>
                      <TextInput
                        accessibilityLabel="Draft problem"
                        multiline
                        value={editor.payload.problem_text}
                        onChangeText={(problem_text) =>
                          setEditor({ ...editor, payload: { ...editor.payload, problem_text } })
                        }
                        placeholder="Enter the full math problem statement..."
                        placeholderTextColor={teacherColors.inkMuted}
                        style={[styles.input, { minHeight: 92 }]}
                      />
                    </View>

                    {(editor.payload.steps || []).map((step: any, index: number) => (
                      <View key={index} style={styles.editorStepCard}>
                        <View style={styles.editorStepHeader}>
                          <Text style={styles.fieldLabel}>Step {index + 1}</Text>
                          <View style={{ flexDirection: 'row', gap: 6 }}>
                            {(['text_input', 'multiple_choice'] as const).map((st) => {
                              const active = (step.step_type || 'text_input') === st;
                              return (
                                <Pressable
                                  key={st}
                                  onPress={() =>
                                    setEditor({
                                      ...editor,
                                      payload: {
                                        ...editor.payload,
                                        steps: editor.payload.steps.map((row: any, i: number) =>
                                          i === index ? { ...row, step_type: st } : row,
                                        ),
                                      },
                                    })
                                  }
                                  style={[styles.stepTypeChip, active && styles.stepTypeChipActive]}
                                >
                                  <Text
                                    style={[styles.stepTypeChipText, active && { color: '#FFF' }]}
                                  >
                                    {st === 'multiple_choice' ? 'Multiple Choice' : 'Text Input'}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>

                        <Text style={styles.copy}>Step {index + 1} instruction</Text>
                        <TextInput
                          accessibilityLabel={`Step ${index + 1} instruction`}
                          value={step.instruction || ''}
                          onChangeText={(instruction) =>
                            setEditor({
                              ...editor,
                              payload: {
                                ...editor.payload,
                                steps: editor.payload.steps.map((row: any, i: number) =>
                                  i === index ? { ...row, instruction } : row,
                                ),
                              },
                            })
                          }
                          style={styles.input}
                        />

                        <Text style={styles.copy}>Expected answer</Text>
                        <TextInput
                          accessibilityLabel={`Step ${index + 1} answer`}
                          value={step.answer_plain || step.expected_display || ''}
                          onChangeText={(answer_plain) =>
                            setEditor({
                              ...editor,
                              payload: {
                                ...editor.payload,
                                steps: editor.payload.steps.map((row: any, i: number) =>
                                  i === index
                                    ? {
                                        ...row,
                                        answer_plain,
                                        answer_latex: '',
                                        expected_display: answer_plain,
                                      }
                                    : row,
                                ),
                              },
                            })
                          }
                          style={styles.input}
                        />

                        {step.step_type === 'multiple_choice' && (
                          <>
                            <Text style={styles.copy}>Choices (one per line)</Text>
                            <TextInput
                              accessibilityLabel={`Step ${index + 1} choices`}
                              multiline
                              value={(step.options || []).join('\n')}
                              onChangeText={(text) =>
                                setEditor({
                                  ...editor,
                                  payload: {
                                    ...editor.payload,
                                    steps: editor.payload.steps.map((row: any, i: number) =>
                                      i === index
                                        ? { ...row, options: text.split('\n').filter(Boolean) }
                                        : row,
                                    ),
                                  },
                                })
                              }
                              style={[styles.input, { minHeight: 80 }]}
                            />
                          </>
                        )}
                      </View>
                    ))}

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          setEditor({
                            ...editor,
                            payload: {
                              ...editor.payload,
                              steps: [
                                ...editor.payload.steps,
                                {
                                  instruction: '',
                                  answer_plain: '',
                                  step_type: 'text_input',
                                  options: [],
                                },
                              ],
                            },
                          })
                        }
                        style={[styles.secondaryBtn, { flex: 1 }]}
                      >
                        <Text style={styles.secondaryBtnText}>Add answer step</Text>
                      </Pressable>

                      {editor.payload.steps.length > 1 && (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() =>
                            setEditor({
                              ...editor,
                              payload: {
                                ...editor.payload,
                                steps: editor.payload.steps.slice(0, -1),
                              },
                            })
                          }
                          style={[styles.rejectOutlineBtn, { flex: 1 }]}
                        >
                          <Text style={styles.rejectOutlineBtnText}>Remove last answer step</Text>
                        </Pressable>
                      )}
                    </View>
                  </>
                )}

                <Pressable
                  accessibilityRole="button"
                  disabled={Boolean(busyKey)}
                  onPress={() => {
                    const currentEditor = editor;
                    void runAction(
                      `save:${currentEditor.planId}`,
                      async () => {
                        const payload = currentEditor.payload;
                        if (currentEditor.queueId) {
                          await api.patch(
                            `/teacher/review-queue/${currentEditor.queueId}/update-content/`,
                            { content_payload: payload },
                          );
                        } else {
                          const res = await api.post(
                            `/remediations/${currentEditor.planId}/submit-drafts/`,
                            { [currentEditor.purpose]: payload },
                          );
                          if (res?.data?.id) upsertPlan(res.data);
                        }
                        setEditor(null);
                      },
                      'Draft saved. Tap Approve & Release when ready.',
                    );
                  }}
                  style={[styles.primaryBtn, Boolean(busyKey) && { opacity: 0.5 }]}
                >
                  {busyKey === `save:${editor.planId}` ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <MaterialIcons name="save" size={18} color="#FFF" />
                  )}
                  <Text style={styles.primaryBtnText}>Save changes</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setEditor(null)}
                  style={styles.secondaryBtn}
                >
                  <Text style={styles.secondaryBtnText}>Cancel</Text>
                </Pressable>
              </ScrollView>
            </View>
          )}
        </SheetBackdrop>
      </Modal>
    </MobileScreen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: teacherColors.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: teacherColors.surface,
    borderBottomWidth: 1,
    borderBottomColor: teacherColors.border,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: teacherColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontSize: 18,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  headerSub: {
    fontSize: 12,
    color: teacherColors.inkSecondary,
    marginTop: 1,
  },
  body: {
    padding: 14,
    gap: 10,
    paddingBottom: 32,
  },
  studentFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  studentFilterText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: teacherColors.primary,
  },
  studentFilterClearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: teacherColors.surface,
  },
  studentFilterClearText: {
    fontSize: 12,
    fontWeight: '800',
    color: teacherColors.primary,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: teacherColors.dangerSoft,
    borderRadius: 12,
    padding: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: teacherColors.danger,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: teacherColors.successSoft,
    borderRadius: 12,
    padding: 12,
  },
  successText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: teacherColors.success,
  },
  tabsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  tabPillActive: {
    backgroundColor: teacherColors.primary,
    borderColor: teacherColors.primary,
  },
  tabPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: teacherColors.inkSecondary,
  },
  tabPillTextActive: {
    color: '#FFF',
  },
  tabCountBadge: {
    minWidth: 20,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: teacherColors.surfaceMuted,
    alignItems: 'center',
  },
  tabCountBadgeActive: {
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  tabCountText: {
    fontSize: 11,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  tabCountTextActive: {
    color: '#FFF',
  },
  searchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: teacherColors.ink,
    paddingVertical: 8,
  },
  filterMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chipsRow: {
    gap: 6,
    alignItems: 'center',
    paddingVertical: 2,
  },
  sortChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  sortChipActive: {
    backgroundColor: teacherColors.ink,
    borderColor: teacherColors.ink,
  },
  sortChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: teacherColors.inkSecondary,
  },
  sortChipTextActive: {
    color: '#FFF',
  },
  chipDivider: {
    width: 1,
    height: 18,
    backgroundColor: teacherColors.border,
    marginHorizontal: 4,
  },
  topicChip: {
    maxWidth: 200,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  topicChipActive: {
    backgroundColor: teacherColors.primarySoft,
    borderColor: teacherColors.primaryBorder,
  },
  topicChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: teacherColors.inkSecondary,
  },
  topicChipTextActive: {
    color: teacherColors.primary,
  },
  countLine: {
    fontSize: 12,
    fontWeight: '600',
    color: teacherColors.inkMuted,
    paddingHorizontal: 2,
  },
  rowCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: teacherColors.border,
    padding: 13,
    gap: 10,
    ...teacherCardShadow,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowAvatar: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  rowSub: {
    fontSize: 12.5,
    color: teacherColors.inkSecondary,
    marginTop: 2,
  },
  scorePillDanger: {
    backgroundColor: teacherColors.dangerSoft,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  scorePillDangerText: {
    fontSize: 12,
    fontWeight: '800',
    color: teacherColors.danger,
  },
  rowMetrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  metricChip: {
    backgroundColor: teacherColors.surfaceMuted,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  metricChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: teacherColors.inkSecondary,
  },
  rowHint: {
    flex: 1,
    fontSize: 12,
    color: teacherColors.inkMuted,
  },
  studentCountPill: {
    backgroundColor: teacherColors.surfaceMuted,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  studentCountPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: teacherColors.inkSecondary,
  },
  studentTopicsList: {
    backgroundColor: teacherColors.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
    overflow: 'hidden',
  },
  topicInnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  topicInnerRowBorder: {
    borderTopWidth: 1,
    borderTopColor: teacherColors.border,
  },
  topicInnerTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  topicStatusTag: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  topicMetaText: {
    fontSize: 11.5,
    color: teacherColors.inkSecondary,
    fontWeight: '600',
  },
  topicInnerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  expandTopicsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: 4,
  },
  expandTopicsText: {
    fontSize: 12,
    fontWeight: '800',
    color: teacherColors.primary,
  },
  rowFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: teacherColors.border,
  },
  compactOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: teacherColors.primarySoft,
  },
  compactOutlineBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: teacherColors.primary,
  },
  compactAiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: teacherColors.aiViolet,
  },
  compactAiBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFF',
  },
  compactApproveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: teacherColors.success,
  },
  compactApproveBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFF',
  },
  loadMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 4,
  },
  loadMoreText: {
    fontSize: 13,
    fontWeight: '800',
    color: teacherColors.primary,
  },
  loaderBox: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 12,
  },
  emptyCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: teacherColors.border,
    padding: 28,
    alignItems: 'center',
    gap: 10,
    ...teacherCardShadow,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: teacherColors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: teacherColors.ink,
    textAlign: 'center',
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  copy: {
    fontSize: 13,
    lineHeight: 19,
    color: teacherColors.inkSecondary,
  },
  planMetaSub: {
    fontSize: 12.5,
    color: teacherColors.inkSecondary,
    marginTop: 2,
  },
  reasonBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  reasonBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#991B1B',
  },
  pipelineStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: teacherColors.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pipelineStep: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pipelineStepDone: {},
  pipelineStepText: {
    fontSize: 12,
    fontWeight: '700',
    color: teacherColors.inkSecondary,
  },
  accuracyGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  accuracyCell: {
    flex: 1,
    backgroundColor: teacherColors.surfaceMuted,
    borderRadius: 12,
    padding: 11,
    gap: 3,
  },
  accuracyLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: teacherColors.inkMuted,
    textTransform: 'uppercase',
  },
  accuracyValue: {
    fontSize: 14,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  outcomeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: teacherColors.primarySoft,
    borderRadius: 12,
    padding: 11,
  },
  outcomeText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: teacherColors.primary,
  },
  explanationBox: {
    backgroundColor: teacherColors.surfaceMuted,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  explanationLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: teacherColors.inkMuted,
    letterSpacing: 0.4,
  },
  draftCard: {
    backgroundColor: teacherColors.surfaceMuted,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: teacherColors.border,
    padding: 12,
    gap: 10,
  },
  draftHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  draftTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  draftQuestName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: teacherColors.primary,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: teacherColors.inkSecondary,
    marginBottom: 4,
  },
  problemBox: {
    backgroundColor: teacherColors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: teacherColors.border,
    padding: 10,
  },
  problemText: {
    fontSize: 13.5,
    lineHeight: 20,
    color: teacherColors.ink,
    fontWeight: '600',
  },
  svgWrap: {
    height: 150,
    backgroundColor: teacherColors.surface,
    borderRadius: 10,
    padding: 8,
  },
  stepsList: {
    gap: 6,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: teacherColors.surface,
    borderRadius: 10,
    padding: 9,
  },
  stepNumBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: teacherColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: {
    fontSize: 11,
    fontWeight: '800',
    color: teacherColors.primary,
  },
  stepInstruction: {
    fontSize: 12.5,
    fontWeight: '700',
    color: teacherColors.ink,
  },
  stepExpected: {
    fontSize: 12,
    color: teacherColors.success,
    fontWeight: '700',
    marginTop: 2,
  },
  draftActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    padding: 12,
  },
  modalCard: {
    backgroundColor: teacherColors.surface,
    borderRadius: 20,
    padding: 16,
    gap: 12,
    ...teacherCardShadow,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: teacherColors.border,
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: teacherColors.border,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: teacherColors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  primaryBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFF',
  },
  aiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: teacherColors.aiViolet,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  aiBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFF',
  },
  approveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: teacherColors.success,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  approveBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFF',
  },
  editOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    backgroundColor: teacherColors.primarySoft,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  editOutlineBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: teacherColors.primary,
  },
  rejectOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: teacherColors.danger,
    backgroundColor: teacherColors.dangerSoft,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  rejectOutlineBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: teacherColors.danger,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: teacherColors.border,
    backgroundColor: teacherColors.surface,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: teacherColors.ink,
  },
  input: {
    backgroundColor: teacherColors.surfaceMuted,
    borderWidth: 1,
    borderColor: teacherColors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    color: teacherColors.ink,
  },
  editorStepCard: {
    backgroundColor: teacherColors.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: teacherColors.border,
    padding: 12,
    gap: 8,
  },
  editorStepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepTypeChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: teacherColors.border,
    backgroundColor: teacherColors.surface,
  },
  stepTypeChipActive: {
    backgroundColor: teacherColors.primary,
    borderColor: teacherColors.primary,
  },
  stepTypeChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: teacherColors.inkSecondary,
  },
});

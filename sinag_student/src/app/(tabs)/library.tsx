import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import StudentScreen from '../../components/StudentScreen';
import { ModulePdfPopupModal } from '../../components/PdfMaterialReader';
import api, { readGet } from '../../lib/api';
import { studentReads } from '../../lib/serverReads';
import { useJourneyReady } from '../../../../sinag_shared/journeyMetrics';
import { useReadRefresh } from '../../../../sinag_shared/useReadRefresh';
import {
  LibraryModule,
  LibraryQuizItem,
  LibraryQuizTermSummary,
  LibraryQuizTopic,
  LibraryTermSummary,
  ModuleReadingProgress,
  StudentModuleLibraryResponse,
  StudentQuizzesLibraryResponse,
  getLocalReadingProgress,
  syncReadingProgress,
} from '../../lib/pdfLibrary';
import { topicTitle } from '../../lib/topicTitle';

const DEFAULT_TERMS: LibraryTermSummary[] = [
  { term_number: 1, label: 'First Term', module_count: 0, is_locked: false },
  { term_number: 2, label: 'Second Term', module_count: 0, is_locked: false },
  { term_number: 3, label: 'Third Term', module_count: 0, is_locked: false },
];

const DEFAULT_QUIZ_TERMS: LibraryQuizTermSummary[] = [
  { term_number: 1, label: 'First Term', quiz_count: 0, is_locked: false },
  { term_number: 2, label: 'Second Term', quiz_count: 0, is_locked: false },
  { term_number: 3, label: 'Third Term', quiz_count: 0, is_locked: false },
];

type LibraryHomework = {
  id: string;
  name: string;
  skill_name: string;
  skill_display_name?: string;
  skill_term_number?: number;
  skill_week_label?: string;
  problem_count?: number;
  is_teacher_quiz?: boolean;
  is_module_quiz?: boolean;
  assignment_id: string | null;
  completion_item_id: string | null;
  due_date: string | null;
  availability?: { available: boolean; detail?: string | null };
  progress: { status: 'pending' | 'overdue' | 'completed' }[];
};

type ClassLessonItem = {
  id: string;
  title: string;
  type: string;
  order: number;
  quest_id?: string | null;
  is_completed?: boolean;
  is_locked?: boolean;
};

type ClassLessonModule = {
  id: string;
  title: string;
  skill_id?: string;
  skill_name: string;
  term_number?: number;
  order: number;
  is_locked: boolean;
  lock_reason?: string | null;
  availability?: { available: boolean; detail?: string | null; next_action?: string | null };
  items?: ClassLessonItem[];
  locked_items?: ClassLessonItem[];
};

type ClassSkillMeta = {
  id: string;
  name: string;
  display_name?: string;
  deped_code?: string;
  term_number?: number;
};

type ModuleLessonRowEntry = {
  item: ClassLessonItem;
  moduleId: string;
  moduleTitle: string;
  skillName: string;
  termNumber: number;
  locked: boolean;
  lockDetail: string;
};

type CustomFolderCardData = {
  module: ClassLessonModule;
  lessons: ModuleLessonRowEntry[];
};

function normTopicKey(value?: string | null): string {
  return (value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function isStarterGuideNote(item: ClassLessonItem): boolean {
  return item.type === 'note' && /^(DepEd )?Lesson Guide(?:\s*\(\d+\/\d+\))?:/i.test((item.title || '').trim());
}

function formatLessonRowTitle(item: ClassLessonItem): string {
  const raw = (item.title || '').trim();
  if (!isStarterGuideNote(item)) return raw;
  const cleaned = raw
    .replace(/^(DepEd )?Lesson Guide(?:\s*\(\d+\/\d+\))?:\s*/i, '')
    .replace(/^(?:Term|Trimester)\s+\d+\s+(?:Pilot\s+)?Module\s+\d+[A-Za-z]?\s*:\s*/i, '')
    .trim();
  return cleaned ? `Lesson Guide: ${cleaned}` : raw;
}

function extractModuleLessons(mod: ClassLessonModule): ModuleLessonRowEntry[] {
  const rawItems = mod.is_locked ? (mod.locked_items ?? mod.items ?? []) : (mod.items ?? []);
  const lockDetail =
    mod.availability?.detail ||
    'Complete the previous topic on your Skill Tree to unlock this lesson.';
  return rawItems
    .filter((item) => item.type === 'ai_lesson' || item.type === 'note')
    .sort((a, b) => a.order - b.order)
    .map((item) => ({
      item,
      moduleId: mod.id,
      moduleTitle: mod.title,
      skillName: mod.skill_name || 'Mathematics',
      termNumber: Number(mod.term_number || 1),
      locked: typeof item.is_locked === 'boolean' ? item.is_locked : Boolean(mod.is_locked),
      lockDetail,
    }));
}

function ModuleLessonRows({
  lessons,
  onOpenLesson,
}: {
  lessons: ModuleLessonRowEntry[];
  onOpenLesson: (itemId: string) => void;
}) {
  if (lessons.length === 0) return null;
  return (
    <View style={styles.folderLessonsList}>
      {lessons.map((entry) => (
        <TouchableOpacity
          key={entry.item.id}
          accessibilityRole="button"
          accessibilityState={{ disabled: entry.locked }}
          disabled={entry.locked}
          activeOpacity={0.85}
          onPress={() => {
            if (!entry.locked) onOpenLesson(entry.item.id);
          }}
          style={[
            styles.folderLessonRow,
            entry.item.is_completed && !entry.locked && styles.folderLessonRowDone,
            entry.locked && styles.folderLessonRowLocked,
          ]}
        >
          <View
            style={[
              styles.folderLessonIcon,
              entry.locked
                ? { backgroundColor: '#EDE9E2' }
                : entry.item.is_completed
                  ? { backgroundColor: '#DCFCE7' }
                  : { backgroundColor: '#F3E8FF' },
            ]}
          >
            <MaterialIcons
              name={
                entry.locked
                  ? 'lock'
                  : entry.item.is_completed
                    ? 'check-circle'
                    : entry.item.type === 'ai_lesson'
                      ? 'auto-awesome'
                      : 'description'
              }
              size={18}
              color={entry.locked ? '#78716C' : entry.item.is_completed ? '#15803D' : '#6D28D9'}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text
              style={[styles.folderLessonTitle, entry.locked && { color: '#625B55' }]}
              numberOfLines={2}
            >
              {formatLessonRowTitle(entry.item)}
            </Text>
            <Text
              style={[
                styles.folderLessonMeta,
                entry.item.is_completed && !entry.locked && { color: '#15803D' },
                entry.locked && { color: '#9A3412' },
              ]}
              numberOfLines={2}
            >
              {entry.locked
                ? entry.lockDetail
                : entry.item.is_completed
                  ? 'Completed · Tap to review'
                  : entry.item.type === 'ai_lesson'
                    ? 'AI Lesson · Tap to read'
                    : isStarterGuideNote(entry.item)
                      ? 'Lesson Guide · Tap to read'
                      : 'Lesson Note · Tap to read'}
            </Text>
          </View>
          <Feather
            name={entry.locked ? 'lock' : 'chevron-right'}
            size={16}
            color={entry.locked ? '#8A817A' : '#6D28D9'}
          />
        </TouchableOpacity>
      ))}
    </View>
  );
}

function LibraryModuleCard({
  module,
  folderLessons = [],
  onOpen,
  onOpenLesson,
}: {
  module: LibraryModule;
  folderLessons?: ModuleLessonRowEntry[];
  onOpen: () => void;
  onOpenLesson: (itemId: string) => void;
}) {
  const isLocked = Boolean(module.is_locked);
  const lockDetail =
    module.availability?.detail ||
    'Complete the previous topic on your Skill Tree to unlock this module.';
  const isPdfReady = Boolean(module.pdf?.available);
  const isReview = module.placement_status === 'needs_review';
  const progress = module.reading_progress;
  const isRead = Boolean(progress?.is_read);
  const canResume = Boolean(!isLocked && !isRead && progress?.has_started && (progress?.last_page || 1) > 1);
  const effectiveLessons = isLocked
    ? folderLessons.map((entry) => ({
        ...entry,
        locked: true,
        lockDetail: entry.lockDetail || lockDetail,
      }))
    : folderLessons;

  return (
    <View style={[styles.card, isRead && !isLocked && styles.cardRead, isLocked && styles.cardLocked]}>
      {/* Top row: Week badge + Lock / Reading status */}
      <View style={styles.cardTopRow}>
        <View style={[styles.weekPill, isReview && styles.weekPillReview, isLocked && styles.weekPillLocked]}>
          <Feather
            name={isLocked ? 'lock' : isReview ? 'alert-triangle' : 'calendar'}
            size={12}
            color={isLocked ? '#78716C' : isReview ? '#B45309' : '#7A304A'}
          />
          <Text
            style={[
              styles.weekPillText,
              isReview && styles.weekPillTextReview,
              isLocked && styles.weekPillTextLocked,
            ]}
          >
            {module.week_label}
          </Text>
        </View>

        {isLocked ? (
          <View style={styles.lockedStatusPill}>
            <Feather name="lock" size={12} color="#78716C" />
            <Text style={styles.lockedStatusText}>Locked</Text>
          </View>
        ) : isRead ? (
          <View style={styles.readStatusPill}>
            <Feather name="check-circle" size={12} color="#15803D" />
            <Text style={styles.readStatusText}>Read</Text>
          </View>
        ) : canResume ? (
          <View style={styles.resumePill}>
            <Feather name="bookmark" size={12} color="#7A304A" />
            <Text style={styles.resumePillText}>Resume · p. {progress.last_page}</Text>
          </View>
        ) : null}
      </View>

      {/* Lesson title */}
      <Text style={[styles.cardTitle, isLocked && styles.cardTitleLocked]}>{module.title}</Text>

      {/* Lock notice when locked by teacher or topic progression */}
      {isLocked ? (
        <View style={styles.lockNotice}>
          <Feather name="lock" size={13} color="#9A3412" />
          <Text style={styles.lockNoticeText}>{lockDetail}</Text>
        </View>
      ) : null}

      {/* Unified Supplementary Learning Material & PDF availability */}
      <View style={[styles.materialBlock, isLocked && styles.materialBlockLocked]}>
        <View style={styles.pdfStatusRow}>
          <MaterialIcons
            name={isLocked ? 'lock' : isPdfReady ? 'picture-as-pdf' : 'schedule'}
            size={15}
            color={isLocked ? '#78716C' : isPdfReady ? '#15803D' : '#8A675C'}
          />
          <Text
            style={[
              styles.pdfStatusText,
              isLocked
                ? styles.pdfStatusLocked
                : isPdfReady
                  ? styles.pdfStatusAvailable
                  : styles.pdfStatusMissing,
            ]}
          >
            {isPdfReady ? 'PDF' : 'PDF not yet available.'}
          </Text>
          {isPdfReady && module.pdf.page_count > 0 ? (
            <Text style={styles.pdfPagesMeta}>· {module.pdf.page_count} pages</Text>
          ) : null}
        </View>
      </View>

      {/* Explicit placement review banner for unmatched curriculum entries */}
      {isReview && module.placement_review_note ? (
        <View style={styles.reviewNotice}>
          <Feather name="info" size={13} color="#B45309" />
          <Text style={styles.reviewNoticeText}>{module.placement_review_note}</Text>
        </View>
      ) : null}

      {/* Teacher-published AI lessons & lesson guides inside this exact module folder */}
      <ModuleLessonRows lessons={effectiveLessons} onOpenLesson={onOpenLesson} />

      {/* Primary Open Module action */}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={isLocked ? `Locked module: ${module.title}` : `Open Module: ${module.title}`}
        accessibilityState={{ disabled: isLocked }}
        disabled={isLocked}
        activeOpacity={0.85}
        onPress={onOpen}
        style={[
          styles.openBtn,
          !isPdfReady && !isLocked && styles.openBtnSecondary,
          isLocked && styles.openBtnLocked,
        ]}
      >
        <Feather
          name={isLocked ? 'lock' : isPdfReady ? 'book-open' : 'file-text'}
          size={15}
          color={isLocked ? '#78716C' : isPdfReady ? '#FFFFFF' : '#7A304A'}
        />
        <Text
          style={[
            styles.openBtnText,
            !isPdfReady && !isLocked && styles.openBtnTextSecondary,
            isLocked && styles.openBtnTextLocked,
          ]}
        >
          {isLocked ? 'Locked' : canResume ? 'Resume' : 'Open PDF'}
        </Text>
        {!isLocked ? (
          <Feather
            name="chevron-right"
            size={16}
            color={isPdfReady ? '#FFFFFF' : '#7A304A'}
          />
        ) : null}
      </TouchableOpacity>
    </View>
  );
}

function CustomModuleFolderCard({
  folder,
  onOpenLesson,
}: {
  folder: CustomFolderCardData;
  onOpenLesson: (itemId: string) => void;
}) {
  const isLocked = Boolean(folder.module.is_locked);
  const lockDetail =
    folder.module.availability?.detail ||
    'Complete the previous topic on your Skill Tree to unlock this module.';
  const effectiveLessons = isLocked
    ? folder.lessons.map((entry) => ({
        ...entry,
        locked: true,
        lockDetail: entry.lockDetail || lockDetail,
      }))
    : folder.lessons;

  return (
    <View style={[styles.card, isLocked && styles.cardLocked]}>
      <View style={styles.cardTopRow}>
        <View style={[styles.weekPill, isLocked && styles.weekPillLocked]}>
          <MaterialIcons
            name={isLocked ? 'lock' : 'folder'}
            size={13}
            color={isLocked ? '#78716C' : '#7A304A'}
          />
          <Text style={[styles.weekPillText, isLocked && styles.weekPillTextLocked]} numberOfLines={1}>
            {folder.module.skill_name || 'Class Module'}
          </Text>
        </View>
        {isLocked ? (
          <View style={styles.lockedStatusPill}>
            <Feather name="lock" size={12} color="#78716C" />
            <Text style={styles.lockedStatusText}>Locked</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.cardTitle, isLocked && styles.cardTitleLocked]}>{folder.module.title}</Text>
      {isLocked ? (
        <View style={styles.lockNotice}>
          <Feather name="lock" size={13} color="#9A3412" />
          <Text style={styles.lockNoticeText}>{lockDetail}</Text>
        </View>
      ) : null}
      <ModuleLessonRows lessons={effectiveLessons} onOpenLesson={onOpenLesson} />
    </View>
  );
}

function TopicQuizzesCard({
  topic,
  retryingId,
  onStartQuiz,
  onViewResults,
  onRetryRemedial,
}: {
  topic: LibraryQuizTopic;
  retryingId: string | null;
  onStartQuiz: (
    questId: string,
    opts: { skillId: string; assignmentId?: string; completionItemId?: string },
  ) => void;
  onViewResults: (
    questId: string,
    attemptId: string,
    opts: { skillId: string; assignmentId?: string; completionItemId?: string },
  ) => void;
  onRetryRemedial: (remedialId: string) => void;
}) {
  const [openMiniLessons, setOpenMiniLessons] = useState<Record<string, boolean>>({});
  const isLocked = Boolean(topic.is_locked);
  const lockDetail =
    topic.availability?.detail ||
    'Complete the previous topic on your Skill Tree to unlock these quizzes.';
  const titleText = topicTitle(topic.display_name || topic.topic_name);
  const completedCount = topic.quizzes.filter((q) => q.status === 'completed').length;

  const toggleMiniLesson = (remedialId: string) => {
    setOpenMiniLessons((prev) => ({ ...prev, [remedialId]: !prev[remedialId] }));
  };

  return (
    <View style={[styles.card, isLocked && styles.cardLocked]}>
      {/* Top row: Week pill + Locked or completion badge */}
      <View style={styles.cardTopRow}>
        <View style={[styles.weekPill, isLocked && styles.weekPillLocked]}>
          <Feather
            name={isLocked ? 'lock' : 'calendar'}
            size={12}
            color={isLocked ? '#78716C' : '#7A304A'}
          />
          <Text style={[styles.weekPillText, isLocked && styles.weekPillTextLocked]}>
            {topic.week_label || topic.term_label}
          </Text>
        </View>

        {isLocked ? (
          <View style={styles.lockedStatusPill}>
            <Feather name="lock" size={12} color="#78716C" />
            <Text style={styles.lockedStatusText}>Locked</Text>
          </View>
        ) : completedCount === topic.quizzes.length && topic.quizzes.length > 0 ? (
          <View style={styles.readStatusPill}>
            <Feather name="check-circle" size={12} color="#15803D" />
            <Text style={styles.readStatusText}>
              {completedCount}/{topic.quizzes.length} Done
            </Text>
          </View>
        ) : (
          <View style={styles.resumePill}>
            <MaterialIcons name="quiz" size={12} color="#7A304A" />
            <Text style={styles.resumePillText}>
              {topic.quizzes.length} {topic.quizzes.length === 1 ? 'Quiz' : 'Quizzes'}
            </Text>
          </View>
        )}
      </View>

      {/* Topic Name on top (same hierarchy as Module Library) */}
      <Text style={[styles.cardTitle, isLocked && styles.cardTitleLocked]}>{titleText}</Text>

      {/* Lock notice when locked by teacher or topic progression */}
      {isLocked ? (
        <View style={styles.lockNotice}>
          <Feather name="lock" size={13} color="#9A3412" />
          <Text style={styles.lockNoticeText}>{lockDetail}</Text>
        </View>
      ) : null}

      {/* Quizzes listed below Topic Name */}
      <View style={styles.quizList}>
        {topic.quizzes.map((quiz: LibraryQuizItem) => {
          const isTeacher = quiz.kind === 'teacher_quiz';
          const rem = quiz.remedial;
          const remExplanation = (rem?.explanation || '').trim();
          const remMiniOpen = Boolean(rem && openMiniLessons[rem.id]);
          const remIsActionable = Boolean(
            rem &&
              ['ready', 'in_progress', 'optional', 'recommended_practice'].includes(rem.status) &&
              rem.quest_id &&
              rem.assignment_id,
          );

          return (
            <View key={`${quiz.kind}:${quiz.assignment_id || quiz.id}`} style={styles.quizGroupWrap}>
              <View
                style={[
                  styles.quizRowCard,
                  quiz.status === 'completed' && !isLocked && styles.quizRowCardDone,
                  isLocked && styles.quizRowCardLocked,
                ]}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <View style={styles.quizBadgesRow}>
                    <View
                      style={[
                        styles.quizKindPill,
                        isTeacher ? styles.quizKindTeacher : styles.quizKindModule,
                        isLocked && styles.quizKindLocked,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quizKindText,
                          isTeacher ? styles.quizKindTeacherText : styles.quizKindModuleText,
                          isLocked && styles.quizKindLockedText,
                        ]}
                      >
                        {isTeacher ? 'TEACHER QUIZ' : 'MODULE QUIZ'}
                      </Text>
                    </View>
                    {quiz.withdrawn ? (
                      <View style={styles.quizKindLocked}>
                        <Text style={styles.quizKindLockedText}>Withdrawn</Text>
                      </View>
                    ) : null}
                  </View>

                  <Text
                    style={[styles.quizRowTitle, isLocked && { color: '#625B55' }]}
                    numberOfLines={2}
                  >
                    {quiz.name}
                  </Text>

                  <Text style={styles.quizRowMeta}>
                    {quiz.problem_count} {quiz.problem_count === 1 ? 'item' : 'items'}
                    {isTeacher && quiz.passing_score_percent != null
                      ? ` · Pass: ${quiz.passing_score_percent}%`
                      : ''}
                  </Text>

                  {quiz.status === 'completed' ? (
                    <View
                      style={[
                        styles.quizResultPill,
                        quiz.passed === false
                          ? styles.quizResultFail
                          : styles.quizResultPass,
                      ]}
                    >
                      <Text
                        style={[
                          styles.quizResultText,
                          quiz.passed === false
                            ? styles.quizResultFailText
                            : styles.quizResultPassText,
                        ]}
                      >
                        Completed · {quiz.score_correct ?? 0}/{quiz.score_total ?? quiz.problem_count}
                        {quiz.passed === true
                          ? ' · Passed'
                          : quiz.passed === false
                            ? ' · Failed'
                            : ''}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* Right action button: Locked | Start Quiz | Resume Quiz | View Results */}
                {isLocked ? (
                  <View style={styles.quizActionLocked}>
                    <Feather name="lock" size={13} color="#78716C" />
                    <Text style={styles.quizActionLockedText}>Locked</Text>
                  </View>
                ) : quiz.status === 'completed' && quiz.attempt_id ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() =>
                      onViewResults(quiz.quest_id, quiz.attempt_id!, {
                        skillId: topic.skill_id,
                        ...(isTeacher && quiz.assignment_id
                          ? { assignmentId: quiz.assignment_id }
                          : { completionItemId: quiz.id }),
                      })
                    }
                    style={styles.quizActionSecondary}
                  >
                    <Text style={styles.quizActionSecondaryText}>View Results</Text>
                  </TouchableOpacity>
                ) : !quiz.withdrawn ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() =>
                      onStartQuiz(quiz.quest_id, {
                        skillId: topic.skill_id,
                        ...(isTeacher && quiz.assignment_id
                          ? { assignmentId: quiz.assignment_id }
                          : { completionItemId: quiz.id }),
                      })
                    }
                    style={[
                      styles.quizActionPrimary,
                      quiz.status === 'in_progress' && styles.quizActionResume,
                    ]}
                  >
                    <Text style={styles.quizActionPrimaryText}>
                      {quiz.status === 'in_progress' ? 'Resume Quiz' : 'Start Quiz'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {/* Nested Per-Quiz Remedial Card directly below the failed Teacher Quiz */}
              {rem ? (
                <View style={styles.nestedRemedialWrap}>
                  <View style={styles.nestedRemedialCard}>
                    <View style={styles.nestedRemedialTop}>
                      <MaterialIcons name="auto-fix-high" size={16} color="#6B21A8" />
                      <Text style={styles.nestedRemedialHeading}>Remedial Quiz</Text>
                    </View>

                    {rem.status === 'preparing' || rem.status === 'awaiting_teacher' ? (
                      <View style={styles.nestedRemedialRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                          <MaterialIcons name="hourglass-empty" size={15} color="#6B21A8" />
                          <Text style={styles.nestedRemedialStatus}>
                            Waiting for teacher approval
                          </Text>
                        </View>
                      </View>
                    ) : rem.status === 'generation_failed' ? (
                      <View style={styles.nestedRemedialRow}>
                        <Text style={[styles.nestedRemedialStatus, { color: '#B91C1C' }]}>
                          Could not prepare remedial
                        </Text>
                        {rem.can_retry ? (
                          <TouchableOpacity
                            style={styles.quizActionSecondary}
                            disabled={retryingId === rem.id}
                            onPress={() => onRetryRemedial(rem.id)}
                          >
                            <Text style={styles.quizActionSecondaryText}>
                              {retryingId === rem.id ? 'Retrying…' : 'Retry'}
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    ) : rem.status === 'completed' ? (
                      <View style={styles.nestedRemedialRow}>
                        <Text style={[styles.nestedRemedialStatus, { color: '#15803D' }]}>
                          Remedial Completed · {rem.score_correct ?? 0}/{rem.score_total ?? rem.item_count}
                        </Text>
                        {rem.quest_id && rem.attempt_id ? (
                          <TouchableOpacity
                            style={styles.quizActionSecondary}
                            onPress={() =>
                              onViewResults(rem.quest_id!, rem.attempt_id!, {
                                skillId: topic.skill_id,
                                ...(rem.assignment_id ? { assignmentId: rem.assignment_id } : {}),
                              })
                            }
                          >
                            <Text style={styles.quizActionSecondaryText}>View Results</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    ) : (
                      <>
                        {/* Collapsed-by-default Targeted Mini-Lesson dropdown */}
                        {remExplanation.length > 0 ? (
                          <View style={styles.miniLessonDropdown}>
                            <TouchableOpacity
                              accessibilityRole="button"
                              accessibilityState={{ expanded: remMiniOpen }}
                              activeOpacity={0.8}
                              onPress={() => toggleMiniLesson(rem.id)}
                              style={styles.miniLessonHeader}
                            >
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                                <MaterialIcons name="menu-book" size={15} color="#6B21A8" />
                                <Text style={styles.miniLessonTitle}>TARGETED MINI-LESSON</Text>
                              </View>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                                <Text style={styles.miniLessonToggle}>
                                  {remMiniOpen ? 'Hide' : 'Open'}
                                </Text>
                                <MaterialIcons
                                  name={remMiniOpen ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
                                  size={18}
                                  color="#6B21A8"
                                />
                              </View>
                            </TouchableOpacity>
                            {remMiniOpen ? (
                              <Text style={styles.miniLessonBody}>{remExplanation}</Text>
                            ) : null}
                          </View>
                        ) : null}

                        <View style={styles.nestedRemedialRow}>
                          <Text style={styles.nestedRemedialStatus}>
                            {rem.item_count} items ·{' '}
                            {rem.status === 'in_progress'
                              ? 'In progress'
                              : rem.status === 'optional'
                                ? 'Optional review'
                                : 'Ready'}
                          </Text>
                          {remIsActionable && !isLocked ? (
                            <TouchableOpacity
                              style={styles.remedialActionBtn}
                              onPress={() =>
                                onStartQuiz(rem.quest_id!, {
                                  skillId: topic.skill_id,
                                  assignmentId: rem.assignment_id!,
                                })
                              }
                            >
                              <Text style={styles.remedialActionBtnText}>
                                {rem.status === 'in_progress' ? 'Resume Remedial' : 'Start Remedial'}
                              </Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      </>
                    )}
                  </View>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

export default function LibraryScreen() {
  const router = useRouter();
  const { term, tab } = useLocalSearchParams<{ term?: string; tab?: string }>();

  const [selectedTerm, setSelectedTerm] = useState<number>(() =>
    ['1', '2', '3'].includes(term ?? '') ? Number(term) : 1,
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [section, setSection] = useState<'materials' | 'homework' | 'quizzes'>(
    () => (tab === 'homework' ? 'homework' : tab === 'quizzes' ? 'quizzes' : 'materials'),
  );
  const [quizFilter, setQuizFilter] = useState<'all' | 'teacher' | 'module'>('all');
  const [homework, setHomework] = useState<LibraryHomework[]>(() => {
    const cached = studentReads.peek<{ modules?: LibraryHomework[]; teacher_quizzes?: LibraryHomework[] }>('/classes/my-modules/?summary=1')?.data;
    return (cached?.modules ?? []).filter(
      (m) => !m.is_teacher_quiz && !m.is_module_quiz && !(m.completion_item_id && !m.due_date),
    );
  });
  const [quizzesLibrary, setQuizzesLibrary] = useState<StudentQuizzesLibraryResponse | null>(
    () => studentReads.peek<StudentQuizzesLibraryResponse>('/library/quizzes/')?.data ?? null,
  );
  const [quizzesLoading, setQuizzesLoading] = useState(
    () => !studentReads.peek<StudentQuizzesLibraryResponse>('/library/quizzes/'),
  );
  const [quizzesError, setQuizzesError] = useState('');
  const [retryingRemedialId, setRetryingRemedialId] = useState<string | null>(null);
  const [classModules, setClassModules] = useState<ClassLessonModule[]>(
    () => studentReads.peek<{ modules?: ClassLessonModule[]; skills?: ClassSkillMeta[] }>('/classes/my-lesson-modules/')?.data?.modules ?? [],
  );
  const [classSkills, setClassSkills] = useState<ClassSkillMeta[]>(
    () => studentReads.peek<{ modules?: ClassLessonModule[]; skills?: ClassSkillMeta[] }>('/classes/my-lesson-modules/')?.data?.skills ?? [],
  );

  useEffect(() => {
    if (['1', '2', '3'].includes(term ?? '')) {
      setSelectedTerm(Number(term));
    }
  }, [term]);

  useEffect(() => {
    if (tab === 'homework') setSection('homework');
    else if (tab === 'quizzes') setSection('quizzes');
  }, [tab]);

  const [library, setLibrary] = useState<StudentModuleLibraryResponse | null>(
    () => studentReads.peek<StudentModuleLibraryResponse>('/library/modules/')?.data ?? null,
  );
  const [loading, setLoading] = useState(() => !studentReads.peek('/library/modules/'));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const requestSequence = useRef(0);
  const load = useCallback(async (refresh = false) => {
    const sequence = ++requestSequence.current;
    const current = () => sequence === requestSequence.current;
    const cached = studentReads.peek<StudentModuleLibraryResponse>('/library/modules/');
    if (cached) setLibrary(cached.data);
    const cachedQuizzes = studentReads.peek<StudentQuizzesLibraryResponse>('/library/quizzes/');
    if (cachedQuizzes) setQuizzesLibrary(cachedQuizzes.data);
    const cachedClassData = studentReads.peek<{ modules?: ClassLessonModule[]; skills?: ClassSkillMeta[] }>('/classes/my-lesson-modules/')?.data;
    if (cachedClassData?.modules) setClassModules(cachedClassData.modules);
    if (cachedClassData?.skills) setClassSkills(cachedClassData.skills);
    refresh ? setRefreshing(true) : setLoading(!cached && !cachedQuizzes);
    if (!cachedQuizzes) setQuizzesLoading(true);
    setError('');
    setQuizzesError('');
    const opts = { force: refresh };

    const libraryPromise = readGet<StudentModuleLibraryResponse>('/library/modules/', opts)
      .then((res) => {
        if (!current()) return;
        setLibrary(res.data);
        setLoading(false);
      })
      .catch((e: any) => {
        if (!current()) return;
        setError(e?.response?.data?.error || 'Unable to load your Module Library.');
        if (!cached || [401, 403, 404].includes(e?.response?.status)) {
          setLibrary(null);
        }
        setLoading(false);
      });

    const quizzesPromise = readGet<StudentQuizzesLibraryResponse>('/library/quizzes/', opts)
      .then((res) => {
        if (!current()) return;
        setQuizzesLibrary(res.data);
        setQuizzesError('');
        setQuizzesLoading(false);
      })
      .catch((e: any) => {
        if (!current()) return;
        const msg =
          e?.response?.data?.error ||
          e?.response?.data?.detail ||
          (e?.code === 'ECONNABORTED'
            ? 'Loading quizzes timed out. Tap Try Again to retry.'
            : 'Unable to load quizzes right now. Tap Try Again to retry.');
        setQuizzesError(msg);
        setQuizzesLoading(false);
      });

    const classModsPromise = readGet<{ modules?: ClassLessonModule[]; skills?: ClassSkillMeta[] }>(
      '/classes/my-lesson-modules/',
      opts,
    )
      .then((res) => {
        if (!current()) return;
        setClassModules(res.data?.modules ?? []);
        setClassSkills(res.data?.skills ?? []);
      })
      .catch(() => undefined);

    const homeworkPromise = readGet<{ modules: LibraryHomework[]; teacher_quizzes?: LibraryHomework[] }>(
      '/classes/my-modules/?summary=1',
      opts,
    )
      .then((res) => {
        if (!current()) return;
        const allModules = res.data?.modules ?? [];
        setHomework(
          allModules.filter(
            (m) => !m.is_teacher_quiz && !m.is_module_quiz && !(m.completion_item_id && !m.due_date),
          ),
        );
      })
      .catch(() => undefined);

    try {
      await Promise.allSettled([libraryPromise, quizzesPromise, classModsPromise, homeworkPromise]);
    } finally {
      if (current()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useReadRefresh(
    useCallback(() => {
      void load();
      return () => {
        requestSequence.current += 1;
      };
    }, [load]),
  );

  const [activeModule, setActiveModule] = useState<LibraryModule | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [savingRead, setSavingRead] = useState(false);
  const detailSequence = useRef(0);

  const patchModuleProgress = useCallback(
    (packageId: string, nextProgress: ModuleReadingProgress) => {
      setActiveModule((prev) =>
        prev && prev.package_id === packageId
          ? { ...prev, reading_progress: nextProgress }
          : prev,
      );
      setLibrary((prev) => {
        if (!prev) return prev;
        const nextModules = prev.modules.map((m) =>
          m.package_id === packageId ? { ...m, reading_progress: nextProgress } : m,
        );
        return {
          ...prev,
          modules: nextModules,
          read_modules: nextModules.filter((m) => m.reading_progress?.is_read).length,
        };
      });
    },
    [],
  );

  const handleOpenModule = useCallback(async (mod: LibraryModule) => {
    if (mod.is_locked) return;
    const seq = ++detailSequence.current;
    setActiveModule(mod);
    setLoadingDetail(true);
    try {
      const { data } = await readGet<LibraryModule>(
        `/library/modules/${encodeURIComponent(mod.package_id)}/`,
        { force: true },
      );
      if (seq !== detailSequence.current) return;
      const local = await getLocalReadingProgress(data.package_id);
      if (seq !== detailSequence.current) return;
      const mergedProgress: ModuleReadingProgress = {
        ...data.reading_progress,
        last_page:
          local?.last_page && !data.reading_progress.has_started
            ? local.last_page
            : data.reading_progress.last_page,
        is_read: data.reading_progress.is_read || Boolean(local?.is_read),
      };
      setActiveModule({ ...data, reading_progress: mergedProgress });
    } catch (e: any) {
      if (seq === detailSequence.current && e?.response?.status === 403) {
        setActiveModule(null);
        setError(e?.response?.data?.detail || 'This module is currently locked.');
      }
    } finally {
      if (seq === detailSequence.current) {
        setLoadingDetail(false);
      }
    }
  }, []);

  const handleClosePopup = useCallback(() => {
    detailSequence.current += 1;
    setActiveModule(null);
    setLoadingDetail(false);
  }, []);

  const handlePdfOpened = useCallback(
    (startPage: number) => {
      if (!activeModule) return;
      const pkgId = activeModule.package_id;
      const totalPages = activeModule.pdf?.page_count || undefined;
      void syncReadingProgress(api, pkgId, {
        last_page: startPage,
        total_pages: totalPages,
      }).then((updated) => {
        if (updated) patchModuleProgress(pkgId, updated);
      });
    },
    [activeModule, patchModuleProgress],
  );

  const handleToggleRead = useCallback(async () => {
    if (!activeModule || savingRead) return;
    const pkgId = activeModule.package_id;
    const nextIsRead = !Boolean(activeModule.reading_progress?.is_read);
    const currentPage =
      activeModule.reading_progress?.last_page || activeModule.pdf?.start_page || 1;
    setSavingRead(true);
    try {
      const updated = await syncReadingProgress(api, pkgId, {
        last_page: currentPage,
        total_pages: activeModule.pdf?.page_count || undefined,
        is_read: nextIsRead,
      });
      if (updated) {
        patchModuleProgress(pkgId, updated);
      } else {
        patchModuleProgress(pkgId, {
          last_page: currentPage,
          max_page_reached: Math.max(
            activeModule.reading_progress?.max_page_reached || currentPage,
            currentPage,
          ),
          total_pages: activeModule.pdf?.page_count || activeModule.reading_progress?.total_pages || 0,
          is_read: nextIsRead,
          read_completed_at: nextIsRead ? new Date().toISOString() : null,
          last_opened_at: new Date().toISOString(),
          has_started: true,
        });
      }
    } finally {
      setSavingRead(false);
    }
  }, [activeModule, savingRead, patchModuleProgress]);

  const terms = library?.terms?.length ? library.terms : DEFAULT_TERMS;

  // Attach each teacher-published AI lesson / note directly inside the exact module card
  // where it was created (matching by module UUID, DepEd code, or topic name — never a separate list).
  const learningFeed = useMemo(() => {
    const termInventory = (library?.modules ?? []).filter((m) => m.sinag_term === selectedTerm);
    const allClassModById = new Map(classModules.map((m) => [m.id, m]));
    const skillById = new Map(classSkills.map((s) => [s.id, s]));
    const matchedClassModIds = new Set<string>();

    const lessonsByPkg = new Map<string, ModuleLessonRowEntry[]>();
    const appendLessons = (pkgId: string, rows: ModuleLessonRowEntry[]) => {
      if (rows.length === 0) return;
      const existing = lessonsByPkg.get(pkgId) ?? [];
      const seenIds = new Set(existing.map((r) => r.item.id));
      for (const row of rows) {
        if (!seenIds.has(row.item.id)) {
          existing.push(row);
          seenIds.add(row.item.id);
        }
      }
      lessonsByPkg.set(pkgId, existing);
    };

    // 1. Exact module UUID match across all class modules (handles exact folder regardless of term mismatch)
    for (const inv of termInventory) {
      if (inv.module_id && allClassModById.has(inv.module_id)) {
        const cm = allClassModById.get(inv.module_id)!;
        matchedClassModIds.add(cm.id);
        appendLessons(inv.package_id, extractModuleLessons(cm));
      }
    }

    // Build lookup indexes of inventory cards by DepEd code and normalized topic/title
    const invByDepedCode = new Map<string, LibraryModule[]>();
    const invByTopicKey = new Map<string, LibraryModule[]>();
    for (const inv of termInventory) {
      const code = (inv.deped_code || '').trim().toUpperCase();
      if (code) {
        const list = invByDepedCode.get(code) ?? [];
        list.push(inv);
        invByDepedCode.set(code, list);
      }
      for (const rawKey of [inv.topic, inv.title]) {
        const key = normTopicKey(rawKey);
        if (!key) continue;
        const list = invByTopicKey.get(key) ?? [];
        if (!list.includes(inv)) list.push(inv);
        invByTopicKey.set(key, list);
      }
    }

    // 2. Attach any additional/unlinked class modules belonging to an existing curriculum topic
    // directly into that topic's module card (e.g. Polynomial Operations Weeks 2-5).
    const standaloneCustomFolders: CustomFolderCardData[] = [];
    for (const cm of classModules) {
      if (matchedClassModIds.has(cm.id)) continue;
      const skill = cm.skill_id ? skillById.get(cm.skill_id) : undefined;
      const depedCode = (skill?.deped_code || '').trim().toUpperCase();
      const candidateKeys = [
        normTopicKey(cm.skill_name),
        normTopicKey(skill?.display_name),
        normTopicKey(skill?.name),
        normTopicKey(cm.title),
      ].filter(Boolean);

      let targetInv: LibraryModule | undefined;
      if (depedCode && invByDepedCode.has(depedCode)) {
        const candidates = invByDepedCode.get(depedCode)!;
        targetInv =
          candidates.find((inv) => normTopicKey(inv.title) === normTopicKey(cm.title)) ??
          candidates[0];
      }
      if (!targetInv) {
        for (const key of candidateKeys) {
          const candidates = invByTopicKey.get(key);
          if (candidates && candidates.length > 0) {
            targetInv = candidates[0];
            break;
          }
        }
      }

      if (targetInv) {
        matchedClassModIds.add(cm.id);
        appendLessons(targetInv.package_id, extractModuleLessons(cm));
      } else if (Number(cm.term_number || skill?.term_number || 1) === selectedTerm) {
        // Brand-new custom topic not present in the DepEd inventory for this term
        const lessons = extractModuleLessons(cm);
        if (lessons.length > 0) {
          standaloneCustomFolders.push({ module: cm, lessons });
        }
      }
    }

    type FeedEntry =
      | { kind: 'inventory'; module: LibraryModule; lessons: ModuleLessonRowEntry[] }
      | { kind: 'custom_folder'; folder: CustomFolderCardData };

    const combined: FeedEntry[] = termInventory.map((inv) => ({
      kind: 'inventory',
      module: inv,
      lessons: lessonsByPkg.get(inv.package_id) ?? [],
    }));
    for (const folder of standaloneCustomFolders) {
      combined.push({ kind: 'custom_folder', folder });
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return combined;
    return combined.filter((entry) => {
      if (entry.kind === 'inventory') {
        const mod = entry.module;
        return (
          mod.title.toLowerCase().includes(q) ||
          mod.topic.toLowerCase().includes(q) ||
          mod.week_label.toLowerCase().includes(q) ||
          (mod.attribution?.original_title || '').toLowerCase().includes(q) ||
          entry.lessons.some((l) => l.item.title.toLowerCase().includes(q))
        );
      }
      const { module: cm, lessons } = entry.folder;
      return (
        cm.title.toLowerCase().includes(q) ||
        (cm.skill_name || '').toLowerCase().includes(q) ||
        lessons.some((l) => l.item.title.toLowerCase().includes(q))
      );
    });
  }, [library?.modules, classModules, classSkills, selectedTerm, searchQuery]);

  const visibleHomework = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return homework.filter((item) => !q || `${item.name} ${item.skill_display_name || item.skill_name}`.toLowerCase().includes(q));
  }, [homework, searchQuery]);

  const quizTerms = quizzesLibrary?.terms?.length ? quizzesLibrary.terms : DEFAULT_QUIZ_TERMS;

  const {
    visibleQuizTopics,
    termTeacherQuizCount,
    termModuleQuizCount,
  } = useMemo(() => {
    const termTopics = (quizzesLibrary?.topics ?? []).filter((t) => t.term_number === selectedTerm);
    let teacherCount = 0;
    let moduleCount = 0;
    for (const t of termTopics) {
      for (const qz of t.quizzes) {
        if (qz.kind === 'teacher_quiz') teacherCount += 1;
        else moduleCount += 1;
      }
    }

    const q = searchQuery.trim().toLowerCase();
    const filteredTopics = termTopics
      .map((topic) => {
        const byKind =
          quizFilter === 'teacher'
            ? topic.quizzes.filter((qz) => qz.kind === 'teacher_quiz')
            : quizFilter === 'module'
              ? topic.quizzes.filter((qz) => qz.kind !== 'teacher_quiz')
              : [
                  ...topic.quizzes.filter((qz) => qz.kind === 'teacher_quiz'),
                  ...topic.quizzes.filter((qz) => qz.kind !== 'teacher_quiz'),
                ];
        if (byKind.length === 0) return null;
        if (!q) return { ...topic, quizzes: byKind };
        const topicMatch =
          topic.display_name.toLowerCase().includes(q) ||
          topic.topic_name.toLowerCase().includes(q) ||
          (topic.week_label || '').toLowerCase().includes(q);
        if (topicMatch) return { ...topic, quizzes: byKind };
        const matchingQuizzes = byKind.filter((quiz) =>
          quiz.name.toLowerCase().includes(q),
        );
        return matchingQuizzes.length > 0 ? { ...topic, quizzes: matchingQuizzes } : null;
      })
      .filter((t): t is LibraryQuizTopic => Boolean(t));

    return {
      visibleQuizTopics: filteredTopics,
      termTeacherQuizCount: teacherCount,
      termModuleQuizCount: moduleCount,
    };
  }, [quizzesLibrary?.topics, selectedTerm, searchQuery, quizFilter]);

  const hasPendingRemedials = useMemo(() => {
    if (!quizzesLibrary?.topics) return false;
    return quizzesLibrary.topics.some((topic) =>
      topic.quizzes.some(
        (q) =>
          q.remedial &&
          (q.remedial.status === 'preparing' || q.remedial.status === 'awaiting_teacher'),
      ),
    );
  }, [quizzesLibrary?.topics]);

  useEffect(() => {
    if (section !== 'quizzes' || !hasPendingRemedials) return;
    const timer = setInterval(() => {
      void readGet<StudentQuizzesLibraryResponse>('/library/quizzes/', { force: true })
        .then((res) => setQuizzesLibrary(res.data))
        .catch(() => undefined);
    }, 15000);
    return () => clearInterval(timer);
  }, [section, hasPendingRemedials]);

  const handleRetryRemedial = useCallback(async (remedialId: string) => {
    setRetryingRemedialId(remedialId);
    try {
      await api.post(`/remediations/${remedialId}/retry-generation/`);
      const res = await readGet<StudentQuizzesLibraryResponse>('/library/quizzes/', { force: true });
      setQuizzesLibrary(res.data);
    } catch {
      // Non-fatal: user can retry again
    } finally {
      setRetryingRemedialId(null);
    }
  }, []);

  const handleStartQuiz = useCallback(
    (
      questId: string,
      opts: { skillId: string; assignmentId?: string; completionItemId?: string },
    ) => {
      router.push({
        pathname: '/quest/quiz',
        params: {
          questId,
          skillId: opts.skillId,
          ...(opts.assignmentId ? { assignmentId: opts.assignmentId } : {}),
          ...(opts.completionItemId ? { completionItemId: opts.completionItemId } : {}),
        },
      } as any);
    },
    [router],
  );

  const handleViewQuizResults = useCallback(
    (
      questId: string,
      attemptId: string,
      opts: { skillId: string; assignmentId?: string; completionItemId?: string },
    ) => {
      router.push({
        pathname: '/quest/victory',
        params: {
          questId,
          attemptId,
          skillId: opts.skillId,
          ...(opts.assignmentId ? { assignmentId: opts.assignmentId } : {}),
          ...(opts.completionItemId ? { completionItemId: opts.completionItemId } : {}),
        },
      } as any);
    },
    [router],
  );

  const totalModules = library?.total_modules ?? 0;
  const readModules = library?.read_modules ?? 0;
  const activeTermObj = terms.find((t) => t.term_number === selectedTerm);

  useJourneyReady('student.library', !loading && !!library && !error);

  return (
    <StudentScreen style={styles.screen} edges={['top', 'left', 'right']}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>Library</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {library
              ? `Grade ${library.grade_level} · ${library.subject} · ${library.class_name}`
              : 'Unified Supplementary Learning Materials'}
          </Text>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Offline learning and saved PDFs"
            onPress={() => router.push('/offline' as any)}
            style={styles.headerBtn}
          >
            <Feather name="download-cloud" size={14} color="#7A304A" />
            <Text style={styles.headerBtnText}>Offline</Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Explore math tools, not graded"
            onPress={() => router.push('/math-tools' as any)}
            style={styles.headerBtn}
          >
            <MaterialIcons name="architecture" size={16} color="#7A304A" />
            <Text style={styles.headerBtnText}>Math studio</Text>
          </TouchableOpacity>

          {library && section === 'materials' ? (
            <View style={styles.readBadge}>
              <Text style={styles.readBadgeNum}>
                {readModules}/{totalModules}
              </Text>
              <Text style={styles.readBadgeLabel}>READ</Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.sectionTabs}>
        <TouchableOpacity
          accessibilityRole="tab"
          accessibilityState={{ selected: section === 'materials' }}
          onPress={() => setSection('materials')}
          style={[styles.sectionTab, section === 'materials' && styles.sectionTabActive]}
        >
          <Feather name="book-open" size={14} color={section === 'materials' ? '#FFFFFF' : '#7A304A'} />
          <Text numberOfLines={1} style={[styles.sectionTabText, section === 'materials' && styles.sectionTabTextActive]}>Learning</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="tab"
          accessibilityState={{ selected: section === 'homework' }}
          onPress={() => setSection('homework')}
          style={[styles.sectionTab, section === 'homework' && styles.sectionTabActive]}
        >
          <Feather name="clipboard" size={14} color={section === 'homework' ? '#FFFFFF' : '#7A304A'} />
          <Text numberOfLines={1} style={[styles.sectionTabText, section === 'homework' && styles.sectionTabTextActive]}>Homework</Text>
          {homework.length > 0 ? (
            <View style={styles.sectionCount}><Text style={styles.sectionCountText}>{homework.length}</Text></View>
          ) : null}
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="tab"
          accessibilityState={{ selected: section === 'quizzes' }}
          onPress={() => {
            setSection('quizzes');
            void load(true);
          }}
          style={[styles.sectionTab, section === 'quizzes' && styles.sectionTabActive]}
        >
          <MaterialIcons name="quiz" size={15} color={section === 'quizzes' ? '#FFFFFF' : '#7A304A'} />
          <Text numberOfLines={1} style={[styles.sectionTabText, section === 'quizzes' && styles.sectionTabTextActive]}>Quizzes</Text>
          {(quizzesLibrary?.total_quizzes ?? 0) > 0 ? (
            <View style={styles.sectionCount}><Text style={styles.sectionCountText}>{quizzesLibrary!.total_quizzes}</Text></View>
          ) : null}
        </TouchableOpacity>
      </View>

      {/* First Term | Second Term | Third Term Tabs (Learning & Quizzes) */}
      {section === 'materials' || section === 'quizzes' ? <View style={styles.termTabsRow}>
        {(section === 'quizzes' ? quizTerms : terms).map((t) => {
          const active = selectedTerm === t.term_number;
          const count =
            section === 'quizzes'
              ? (t as LibraryQuizTermSummary).quiz_count
              : (t as LibraryTermSummary).module_count;
          const noun =
            section === 'quizzes'
              ? count === 1
                ? 'quiz'
                : 'quizzes'
              : count === 1
                ? 'lesson'
                : 'lessons';
          return (
            <TouchableOpacity
              key={t.term_number}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setSelectedTerm(t.term_number)}
              style={[styles.termTab, active && styles.termTabActive]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                {t.is_locked ? (
                  <Feather name="lock" size={11} color={active ? '#FCE7F3' : '#8A675C'} />
                ) : null}
                <Text
                  style={[styles.termTabLabel, active && styles.termTabLabelActive]}
                  numberOfLines={1}
                >
                  {t.label}
                </Text>
              </View>
              <Text style={[styles.termTabCount, active && styles.termTabCountActive]}>
                {`${count} ${noun}`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View> : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#7A304A" />
          <Text style={styles.loadingText}>Loading your Module Library…</Text>
        </View>
      ) : error && !library ? (
        <View style={styles.center}>
          <MaterialIcons name="menu-book" size={60} color="#EFCB76" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => load(true)}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
          showsVerticalScrollIndicator={false}
        >
          {error ? (
            <Text accessibilityRole="alert" style={styles.inlineError}>
              {error} Showing previously loaded content.
            </Text>
          ) : null}

          {/* Search Bar */}
          <View style={styles.searchBar}>
            <Feather name="search" size={16} color="#8A675C" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={
                section === 'materials'
                  ? 'Search lessons...'
                  : section === 'quizzes'
                    ? 'Search topics or quizzes...'
                    : 'Search homework...'
              }
              placeholderTextColor="#9A8478"
              style={styles.searchInput}
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => setSearchQuery('')}
              >
                <MaterialIcons name="cancel" size={18} color="#8A675C" />
              </TouchableOpacity>
            ) : null}
          </View>

          {section === 'quizzes' && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F3E8FF', borderWidth: 1, borderColor: '#DDD6FE', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 10 }}>
                <MaterialIcons name="quiz" size={15} color="#6D28D9" />
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '700', color: '#5B21B6' }}>
                  All answered quizzes & remedials contribute to Topic Mastery
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                {([
                  { id: 'all', label: `All (${termTeacherQuizCount + termModuleQuizCount})` },
                  { id: 'teacher', label: `Teacher Quizzes (${termTeacherQuizCount})` },
                  { id: 'module', label: `Module Quizzes (${termModuleQuizCount})` },
                ] as const).map((pill) => {
                  const active = quizFilter === pill.id;
                  return (
                    <TouchableOpacity
                      key={pill.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => setQuizFilter(pill.id)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: active ? '#7A304A' : '#E7D5C4',
                        backgroundColor: active ? '#7A304A' : '#FFFFFF',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '800',
                          color: active ? '#FFFFFF' : '#6A3F32',
                        }}
                      >
                        {pill.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          {section === 'quizzes' && quizzesLoading && !quizzesLibrary ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="small" color="#7A304A" />
              <Text style={styles.emptyTitle}>Loading quizzes…</Text>
            </View>
          ) : section === 'quizzes' && quizzesError && visibleQuizTopics.length === 0 ? (
            <View style={styles.emptyBox}>
              <MaterialIcons name="error-outline" size={40} color="#B91C1C" />
              <Text style={styles.emptyTitle}>Could not load quizzes</Text>
              <Text style={styles.emptySub}>{quizzesError}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                style={[styles.retryBtn, { marginTop: 10 }]}
                onPress={() => void load(true)}
              >
                <Text style={styles.retryText}>Try Again</Text>
              </TouchableOpacity>
            </View>
          ) : (section === 'materials'
            ? learningFeed.length
            : section === 'quizzes'
              ? visibleQuizTopics.length
              : visibleHomework.length) === 0 ? (
            <View style={styles.emptyBox}>
              <MaterialIcons
                name={section === 'materials' ? 'menu-book' : section === 'quizzes' ? 'quiz' : 'assignment'}
                size={44}
                color="#E9BC58"
              />
              <Text style={styles.emptyTitle}>
                {searchQuery.trim()
                  ? `No matching ${section === 'materials' ? 'lessons' : section === 'quizzes' ? 'quizzes' : 'homework'}`
                  : section === 'materials'
                    ? 'No learning materials in this term'
                    : section === 'quizzes'
                      ? 'No quizzes in this term'
                      : 'No homework yet'}
              </Text>
              <Text style={styles.emptySub}>
                {searchQuery.trim()
                  ? 'Try a different keyword or clear your search.'
                  : section === 'materials'
                    ? 'Switch to another term tab above to browse your grade’s learning materials.'
                    : section === 'quizzes'
                      ? 'Switch to another term tab above or wait for your teacher to publish quizzes.'
                      : 'Your teacher’s assigned homework quests will appear here.'}
              </Text>
              {section === 'quizzes' && !searchQuery.trim() && (quizzesLibrary?.total_quizzes ?? 0) > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, justifyContent: 'center' }}>
                  {quizTerms
                    .filter((t) => t.quiz_count > 0 && t.term_number !== selectedTerm)
                    .map((t) => (
                      <TouchableOpacity
                        key={t.term_number}
                        accessibilityRole="button"
                        onPress={() => setSelectedTerm(t.term_number)}
                        style={styles.retryBtn}
                      >
                        <Text style={styles.retryText}>
                          Open {t.label} ({t.quiz_count})
                        </Text>
                      </TouchableOpacity>
                    ))}
                </View>
              ) : null}
            </View>
          ) : (
            <View style={styles.cardsWrap}>
              {section === 'materials' ? learningFeed.map((entry) =>
                entry.kind === 'inventory' ? (
                  <LibraryModuleCard
                    key={entry.module.package_id}
                    module={entry.module}
                    folderLessons={entry.lessons}
                    onOpen={() => void handleOpenModule(entry.module)}
                    onOpenLesson={(itemId) =>
                      router.push({ pathname: '/quest/lesson', params: { itemId } } as any)
                    }
                  />
                ) : (
                  <CustomModuleFolderCard
                    key={entry.folder.module.id}
                    folder={entry.folder}
                    onOpenLesson={(itemId) =>
                      router.push({ pathname: '/quest/lesson', params: { itemId } } as any)
                    }
                  />
                ),
              ) : section === 'quizzes' ? visibleQuizTopics.map((topic) => (
                <TopicQuizzesCard
                  key={topic.skill_id}
                  topic={topic}
                  retryingId={retryingRemedialId}
                  onStartQuiz={handleStartQuiz}
                  onViewResults={handleViewQuizResults}
                  onRetryRemedial={(remId) => void handleRetryRemedial(remId)}
                />
              )) : visibleHomework.map((item) => {
                const completed = item.progress?.some((entry) => entry.status === 'completed');
                const overdue = !completed && item.progress?.some((entry) => entry.status === 'overdue');
                const available = item.availability?.available !== false;
                const topicLine = [
                  item.skill_term_number ? `Term ${item.skill_term_number}` : null,
                  item.skill_display_name || item.skill_name || 'Mathematics',
                  item.problem_count ? `${item.problem_count} ${item.problem_count === 1 ? 'Q' : 'Qs'}` : null,
                ].filter(Boolean).join(' · ');
                return (
                  <TouchableOpacity
                    key={item.assignment_id || item.completion_item_id || item.id}
                    accessibilityRole="button"
                    disabled={!available}
                    onPress={() => router.push({
                      pathname: '/quest/quiz',
                      params: {
                        questId: item.id,
                        assignmentId: item.assignment_id || undefined,
                        completionItemId: item.completion_item_id || undefined,
                      },
                    } as any)}
                    style={[styles.pollCard, completed && styles.pollCardAnswered, !available && styles.disabledCard]}
                  >
                    <View style={styles.pollIcon}>
                      <Feather name={completed ? 'check' : 'clipboard'} size={18} color="#7A304A" />
                    </View>
                    <View style={styles.pollCardCopy}>
                      <Text style={styles.pollModule} numberOfLines={1}>{topicLine}</Text>
                      <Text style={styles.pollTitle} numberOfLines={2}>{item.name}</Text>
                      <Text style={[styles.pollStatus, completed && styles.pollStatusAnswered]}>
                        {completed ? 'Completed' : !available ? (item.availability?.detail || 'Not available yet') : overdue ? 'Overdue' : item.due_date ? `Due ${new Date(item.due_date).toLocaleDateString()}` : 'Ready to start'}
                      </Text>
                    </View>
                    <Feather name="chevron-right" size={20} color="#7A304A" />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}

      <ModulePdfPopupModal
        visible={Boolean(activeModule)}
        module={activeModule}
        loadingDetail={loadingDetail}
        isRead={Boolean(activeModule?.reading_progress?.is_read)}
        savingRead={savingRead}
        onToggleRead={() => void handleToggleRead()}
        onClose={handleClosePopup}
        onPdfOpened={handlePdfOpened}
      />
    </StudentScreen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF4DD' },
  header: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: 'rgba(255, 250, 235, 0.96)',
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    borderRadius: 20,
    marginHorizontal: 14,
    marginTop: 10,
    marginBottom: 8,
    shadowColor: '#8C4A27',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 3,
  },
  headerCopy: { width: '100%', minWidth: 0 },
  headerTitle: { fontSize: 22, fontWeight: '900', color: '#3D2230', letterSpacing: -0.4 },
  headerSub: { fontSize: 12.5, color: '#6E5A4F', marginTop: 2, fontWeight: '600' },
  headerRight: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFE9CF',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E9BC58',
    minHeight: 36,
  },
  headerBtnText: { color: '#7A304A', fontSize: 12, fontWeight: '800' },
  readBadge: {
    marginLeft: 'auto',
    backgroundColor: '#F8E2E5',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 5,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DDA7B5',
  },
  readBadgeNum: { fontSize: 14, fontWeight: '900', color: '#7A304A' },
  readBadgeLabel: { fontSize: 9, fontWeight: '800', color: '#7A304A' },

  sectionTabs: {
    flexDirection: 'row', gap: 8, marginHorizontal: 14, marginBottom: 8,
  },
  sectionTab: {
    flex: 1, minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 7, borderRadius: 14, borderWidth: 1.5, borderColor: '#E9BC58', backgroundColor: '#FFFDF8',
  },
  sectionTabActive: { backgroundColor: '#7A304A', borderColor: '#7A304A' },
  sectionTabText: { fontSize: 11.5, fontWeight: '900', color: '#7A304A' },
  sectionTabTextActive: { color: '#FFFFFF' },
  sectionCount: {
    minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8E2E5',
  },
  sectionCountText: { fontSize: 10, fontWeight: '900', color: '#7A304A' },

  termTabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 8,
    padding: 5,
    backgroundColor: '#F5E8D0',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E9BC58',
  },
  termTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 12,
  },
  termTabActive: {
    backgroundColor: '#7A304A',
    shadowColor: '#541D31',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  termTabLabel: { fontSize: 12.5, fontWeight: '800', color: '#542E43' },
  termTabLabelActive: { color: '#FFFFFF' },
  termTabCount: { fontSize: 10.5, fontWeight: '600', color: '#8A675C', marginTop: 2 },
  termTabCountActive: { color: '#FCE7F3' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  loadingText: { fontSize: 13.5, fontWeight: '700', color: '#785A46' },
  errorText: { fontSize: 14, fontWeight: '700', color: '#542E43', textAlign: 'center' },
  inlineError: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#B45309',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  retryBtn: {
    marginTop: 6,
    backgroundColor: '#7A304A',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },

  list: { flex: 1 },
  listContent: { paddingHorizontal: 14, paddingBottom: 32, paddingTop: 4 },

  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#3D2230',
  },

  termSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  termSummaryTitle: { fontSize: 15, fontWeight: '900', color: '#3D2230' },
  termSummaryMeta: { fontSize: 11.5, fontWeight: '700', color: '#8A675C' },

  cardsWrap: { gap: 12 },
  pollCard: {
    minHeight: 104, flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#FFFDF8', borderRadius: 18, borderWidth: 1.5,
    borderColor: '#E9BC58', padding: 15,
  },
  pollCardAnswered: { borderColor: '#86EFAC', backgroundColor: '#F7FEF9' },
  disabledCard: { opacity: 0.58 },
  pollIcon: {
    width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#F8E2E5',
  },
  pollCardCopy: { flex: 1, minWidth: 0, gap: 3 },
  pollModule: { fontSize: 10.5, fontWeight: '800', color: '#8A675C', textTransform: 'uppercase' },
  pollTitle: { fontSize: 15, lineHeight: 20, fontWeight: '900', color: '#3D2230' },
  pollStatus: { fontSize: 11.5, fontWeight: '700', color: '#B45309' },
  pollStatusAnswered: { color: '#15803D' },
  card: {
    backgroundColor: '#FFFDF8',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    padding: 16,
    gap: 10,
    shadowColor: '#8C4A27',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 2,
  },
  cardRead: {
    borderColor: '#86EFAC',
    backgroundColor: '#F7FEF9',
  },
  cardLocked: {
    borderColor: '#E2DAD0',
    backgroundColor: '#FAF7F2',
    opacity: 0.92,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  weekPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFE9CF',
    borderWidth: 1,
    borderColor: '#E9BC58',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  weekPillReview: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  weekPillLocked: {
    backgroundColor: '#EDE9E2',
    borderColor: '#D6CEC4',
  },
  weekPillText: { fontSize: 11.5, fontWeight: '800', color: '#7A304A' },
  weekPillTextReview: { color: '#B45309' },
  weekPillTextLocked: { color: '#625B55' },

  lockedStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EDE9E2',
    borderWidth: 1,
    borderColor: '#D6CEC4',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  lockedStatusText: { fontSize: 11, fontWeight: '800', color: '#625B55' },

  readStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  readStatusText: { fontSize: 11, fontWeight: '800', color: '#15803D' },

  resumePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8E2E5',
    borderWidth: 1,
    borderColor: '#DDA7B5',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  resumePillText: { fontSize: 11, fontWeight: '800', color: '#7A304A' },

  cardTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#3D2230',
    lineHeight: 22,
  },
  cardTitleLocked: {
    color: '#625B55',
  },
  lockNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  lockNoticeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#9A3412',
    lineHeight: 16,
  },

  materialBlock: {
    backgroundColor: '#FFF8EA',
    borderWidth: 1,
    borderColor: '#F1DFBA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 4,
  },
  materialBlockLocked: {
    backgroundColor: '#F4F0EA',
    borderColor: '#E2DAD0',
  },
  materialLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#542E43',
  },
  pdfStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  pdfStatusText: { fontSize: 12.5, fontWeight: '700' },
  pdfStatusAvailable: { color: '#15803D' },
  pdfStatusMissing: { color: '#8A675C' },
  pdfStatusLocked: { color: '#78716C' },
  pdfPagesMeta: { fontSize: 12, fontWeight: '600', color: '#785A46' },

  attributionText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#785A46',
  },

  reviewNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  reviewNoticeText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#92400E',
    lineHeight: 16,
  },

  openBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#7A304A',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    marginTop: 2,
  },
  openBtnSecondary: {
    backgroundColor: '#FFE9CF',
    borderWidth: 1,
    borderColor: '#E9BC58',
  },
  openBtnLocked: {
    backgroundColor: '#EDE9E2',
    borderWidth: 1,
    borderColor: '#D6CEC4',
  },
  openBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  openBtnTextSecondary: { color: '#7A304A' },
  openBtnTextLocked: { color: '#625B55' },

  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: 24,
    backgroundColor: '#FFFDF8',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '900', color: '#3D2230' },
  emptySub: { fontSize: 13, fontWeight: '600', color: '#785A46', textAlign: 'center' },
  modalBackdrop: {
    flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(43, 31, 36, 0.48)',
  },
  pollSheet: {
    backgroundColor: '#FFFDF8', borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingHorizontal: 20, paddingTop: 10, paddingBottom: 30, gap: 16,
    borderWidth: 1.5, borderColor: '#E9BC58', maxHeight: '82%',
  },
  sheetHandle: { width: 52, height: 5, borderRadius: 3, backgroundColor: '#D8CCBC', alignSelf: 'center' },
  pollSheetHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  pollSheetTitleWrap: { flex: 1, gap: 3 },
  pollSheetEyebrow: { fontSize: 10.5, fontWeight: '900', letterSpacing: 1, color: '#8A675C' },
  pollSheetTitle: { fontSize: 22, lineHeight: 27, fontWeight: '900', color: '#3D2230' },
  closeButton: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFE9CF' },
  pollQuestion: { fontSize: 17, lineHeight: 24, fontWeight: '800', color: '#542E43' },
  pollOptions: { gap: 9 },
  pollOption: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 11,
    paddingHorizontal: 14, paddingVertical: 11, borderRadius: 14,
    borderWidth: 1.5, borderColor: '#E5D8C8', backgroundColor: '#FFFFFF',
  },
  pollOptionSelected: { borderColor: '#7A304A', backgroundColor: '#FCEEF2' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#B89C8D', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: '#7A304A' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#7A304A' },
  pollOptionText: { flex: 1, fontSize: 14, fontWeight: '700', color: '#542E43' },
  pollOptionTextSelected: { color: '#7A304A' },
  pollModalError: { fontSize: 12.5, fontWeight: '700', color: '#B91C1C' },
  submitPollButton: { minHeight: 52, borderRadius: 14, backgroundColor: '#7A304A', alignItems: 'center', justifyContent: 'center' },
  submitPollButtonDisabled: { opacity: 0.45 },
  submitPollText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
  submittedNotice: {
    minHeight: 52, borderRadius: 14, backgroundColor: '#DCFCE7', borderWidth: 1, borderColor: '#86EFAC',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  submittedNoticeText: { fontSize: 13, fontWeight: '800', color: '#15803D' },
  folderLessonsList: {
    gap: 8,
    paddingTop: 2,
  },
  folderLessonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FAF5FF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D8B4FE',
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  folderLessonRowDone: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  folderLessonRowLocked: {
    backgroundColor: '#F6F3EE',
    borderColor: '#E2DAD0',
    opacity: 0.78,
  },
  folderLessonIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderLessonTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#3D2230',
    lineHeight: 18,
  },
  folderLessonMeta: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B21A8',
    lineHeight: 15,
  },
  quizList: {
    gap: 10,
    paddingTop: 2,
  },
  quizGroupWrap: {
    gap: 6,
  },
  quizRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFDF8',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#EAD7B7',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  quizRowCardDone: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  quizRowCardLocked: {
    backgroundColor: '#F6F3EE',
    borderColor: '#E2DAD0',
    opacity: 0.82,
  },
  quizBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  quizKindPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  quizKindTeacher: {
    backgroundColor: '#F3E8FF',
  },
  quizKindModule: {
    backgroundColor: '#FFE9CF',
  },
  quizKindLocked: {
    backgroundColor: '#E7E2DA',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  quizKindText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  quizKindTeacherText: {
    color: '#6B21A8',
  },
  quizKindModuleText: {
    color: '#7A304A',
  },
  quizKindLockedText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#78716C',
  },
  quizRowTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#3D2230',
    lineHeight: 19,
  },
  quizRowMeta: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#785A46',
  },
  quizResultPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginTop: 2,
  },
  quizResultPass: {
    backgroundColor: '#DCFCE7',
  },
  quizResultFail: {
    backgroundColor: '#FEE2E2',
  },
  quizResultText: {
    fontSize: 11,
    fontWeight: '800',
  },
  quizResultPassText: {
    color: '#15803D',
  },
  quizResultFailText: {
    color: '#B91C1C',
  },
  quizActionPrimary: {
    backgroundColor: '#7A304A',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 11,
  },
  quizActionResume: {
    backgroundColor: '#B45309',
  },
  quizActionPrimaryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  quizActionSecondary: {
    backgroundColor: '#FFE9CF',
    borderWidth: 1,
    borderColor: '#E9BC58',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  quizActionSecondaryText: {
    color: '#7A304A',
    fontSize: 11.5,
    fontWeight: '800',
  },
  quizActionLocked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECE7DF',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  quizActionLockedText: {
    color: '#78716C',
    fontSize: 11.5,
    fontWeight: '800',
  },
  nestedRemedialWrap: {
    paddingLeft: 14,
  },
  nestedRemedialCard: {
    backgroundColor: '#FAF5FF',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#DDD6FE',
    borderLeftWidth: 4,
    borderLeftColor: '#7E22CE',
    padding: 11,
    gap: 8,
  },
  nestedRemedialTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nestedRemedialHeading: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#581C87',
  },
  nestedRemedialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  nestedRemedialStatus: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6B21A8',
    flexShrink: 1,
  },
  remedialActionBtn: {
    backgroundColor: '#7E22CE',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  remedialActionBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  miniLessonDropdown: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E9D5FF',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  miniLessonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  miniLessonTitle: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.5,
    color: '#6B21A8',
  },
  miniLessonToggle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#7E22CE',
  },
  miniLessonBody: {
    marginTop: 7,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#3B0764',
  },
});

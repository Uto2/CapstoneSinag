import React from 'react';
import { Text, TouchableOpacity, View, ScrollView, ActivityIndicator } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import StudentScreen from '../../components/StudentScreen';
import { useAttemptReport } from '../../lib/useAttemptReport';
import { formatAccuracy } from '../../lib/attemptReport';

const probability = (value: number | null) => value === null ? 'Not assessed' : `${(value * 100).toFixed(1)}%`;
const xp = (value: number | null) => value === null ? 'Unavailable' : `${value} XP`;

export default function AnalyticsScreen() {
  const router = useRouter();
  const { questId, attemptId, returnToQuiz } = useLocalSearchParams<{ questId?: string; attemptId?: string; returnToQuiz?: string }>();
  const { report, error, queueError, loading, queued, reload } = useAttemptReport(questId, attemptId);
  return (
    <StudentScreen className="flex-1 bg-light-card/95">
      <View className="flex-row items-center justify-between px-5 py-4 border-b border-light-border">
        <TouchableOpacity accessibilityLabel="Go back" onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)' as any)}>
          <MaterialIcons name="arrow-back" size={26} color="#7A304A" />
        </TouchableOpacity>
        <Text className="text-xl font-black text-light-heading">Attempt Results</Text>
        <TouchableOpacity accessibilityLabel="Refresh results" onPress={() => void reload()}>
          <MaterialIcons name="refresh" size={26} color="#7A304A" />
        </TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48 }}>
        {loading && !report && <ActivityIndicator color="#7A304A" size="large" />}
        {!questId || !attemptId ? <Text className="text-light-muted">Open a saved run from its quest to view its results.</Text> : null}
        {error ? <View className="p-4 mb-4 rounded-2xl bg-light-soft border border-light-border">
          <Text className="text-light-heading font-bold">{report ? 'Showing last confirmed results' : 'Results unavailable'}</Text>
          <Text className="text-light-muted mt-2">{error}</Text>
          <TouchableOpacity onPress={() => void reload()} className="mt-3"><Text className="text-light-primary font-bold">Retry</Text></TouchableOpacity>
        </View> : null}
        {(queued.pending.length > 0 || queued.needsAttention.length > 0 || queueError) && <View className="p-5 mb-4 rounded-2xl bg-light-soft border border-light-border">
          <Text className="text-light-heading font-bold">Saved on this device</Text>
          <Text className="text-light-muted mt-2">{queued.pending.length} pending server validation · {queued.needsAttention.length} need attention</Text>
          <Text className="text-light-muted mt-2">These answers are excluded from confirmed accuracy, mastery and XP. Pending results refresh after synchronization.</Text>
          {queued.needsAttention.length > 0 && <Text className="text-light-muted mt-2">The server rejected or could not identify these saved submissions. Return to the activity or ask your teacher; they have been retained for this account.</Text>}
          {queueError ? <Text className="text-light-muted mt-2">{queueError}</Text> : null}
        </View>}
        {report && <>
          <View className="bg-light-card rounded-2xl p-6 mb-4 border border-light-border">
            <Text className="text-2xl font-black text-light-heading">{report.quest_name}</Text>
            <Text className="text-light-primary font-bold mt-2">{report.mode === 'practice' ? 'Practice' : 'Assessment'} · {report.state === 'finalized' ? 'Submitted' : report.state.replace(/_/g, ' ')}</Text>
            <Text className="text-light-muted mt-2">Started {new Date(report.started_at).toLocaleString()} · Run {report.attempt_id.slice(0, 8)}</Text>
            <Text className="text-light-muted mt-2">{report.graded_steps} of {report.required_steps} steps graded · {report.ungraded_steps} without a confirmed grade</Text>
            {report.unverified_responses > 0 && <Text className="text-light-muted mt-2">{report.unverified_responses} older or unverified responses are excluded. Their grade or rewards cannot be confirmed.</Text>}
            <Text className="text-light-muted mt-2">Data through {new Date(report.data_through_at).toLocaleString()}</Text>
          </View>
          <View className="bg-light-card rounded-2xl p-6 mb-4 border border-light-border">
            <Text className="text-xl font-bold text-light-heading">Confirmed performance</Text>
            <Text className="text-light-heading font-bold mt-4">First response accuracy: {formatAccuracy(report.first_response_accuracy)}</Text>
            <Text className="text-light-heading font-bold mt-3">Independent accuracy: {formatAccuracy(report.independent_accuracy)}</Text>
            <Text className="text-light-muted mt-3">Assisted first responses: {formatAccuracy(report.assisted_response_accuracy)}</Text>
            <Text className="text-light-muted mt-3">Only graded first responses form the accuracy denominator. Unanswered or pending steps are excluded. Independent accuracy uses new, unassisted assessment evidence.</Text>
            {report.confirmed_responses === 0 && <Text className="text-light-muted mt-3">No confirmed responses yet. An empty report has no accuracy score.</Text>}
          </View>
          <View className="bg-light-card rounded-2xl p-6 mb-4 border border-light-border">
            <Text className="text-xl font-bold text-light-heading">Recorded rewards</Text>
            <Text className="text-2xl font-black text-light-primary mt-3">{xp(report.rewards.earned_xp)} earned in this run</Text>
            <Text className="text-light-muted mt-3">Steps: {xp(report.rewards.step_xp)} · Module: {xp(report.rewards.module_xp)}</Text>
            <Text className="text-light-muted mt-2">Hint costs: {xp(report.rewards.hint_cost)} · Balance change: {xp(report.rewards.net_balance_change)}</Text>
            <Text className="text-light-muted mt-3">Rewards are checked against recorded transactions. Previously rewarded steps and modules give no new XP.</Text>
            {report.rewards.status !== 'confirmed' && <Text className="text-light-muted mt-3">Some reward records cannot be verified. Unavailable values are not treated as zero.</Text>}
            {report.rewards.new_badges.map(badge => <View key={badge.award_id} className="bg-light-soft p-4 rounded-2xl mt-3">
              <Text className="text-light-heading font-bold">Badge earned in this run: {badge.name}</Text>
              <Text className="text-light-muted mt-1">{new Date(badge.awarded_at).toLocaleString()}</Text>
            </View>)}
            {report.rewards.badge_attribution_status === 'legacy_unavailable' && <Text className="text-light-muted mt-3">Badge attribution was not recorded for this older module completion.</Text>}
          </View>
          {report.skills.map(skill => <View key={skill.skill_id} className="bg-light-card rounded-2xl p-6 mb-4 border border-light-border">
            <Text className="text-xl font-bold text-light-heading">{skill.skill_name}</Text>
            <Text className="text-light-primary font-bold mt-2">{skill.needs_practice ? 'Needs practice' : skill.mastery_status === 'mastered' ? 'Recorded mastery threshold reached' : 'Evidence summary'}</Text>
            <Text className="text-light-muted mt-3">First responses: {formatAccuracy(skill.first_response_accuracy)}</Text>
            <Text className="text-light-muted mt-2">Recorded mastery estimate: {probability(skill.mastery_before)} → {probability(skill.mastery_after)}</Text>
            <Text className="text-light-muted mt-2">{skill.eligible_observations} independent observations · {skill.mastery_change === null ? 'Mastery change unavailable' : `${(skill.mastery_change * 100).toFixed(1)} percentage points from this run`}</Text>
            {Object.entries(skill.excluded_observations).map(([reason, count]) => <Text key={reason} className="text-light-muted mt-1">{count} excluded from mastery updates: {reason.replace(/_/g, ' ')}</Text>)}
            <Text className="text-light-muted mt-3">Mastery requires {report.mastery_threshold * 100}%. Completion and accuracy are separate. Incorrect answers identify a skill to practice, not a specific misconception.</Text>
            {skill.interleaved_evidence && <Text className="text-light-muted mt-2">Other activity evidence occurred between these observations. The change above sums only this run's updates.</Text>}
            {skill.needs_practice && report.state === 'finalized' && report.mode === 'assessment' && <TouchableOpacity className="bg-light-track rounded-full p-4 mt-4" onPress={() => router.push({ pathname: '/quest/remedial-sandbox', params: { attemptId, skillId: skill.skill_id } } as any)}><Text className="text-light-heading text-center font-bold">Open targeted review and practice plan</Text></TouchableOpacity>}
            {skill.next_action?.kind === 'practice' ? <TouchableOpacity className="bg-light-primary rounded-full p-4 mt-4" onPress={() => router.push({ pathname: '/quest/splash', params: {
              questId: skill.next_action!.quest_id, assignmentId: skill.next_action!.assignment_id, completionItemId: skill.next_action!.completion_item_id,
            } } as any)}><Text className="text-white text-center font-bold">{skill.next_action.label}</Text></TouchableOpacity>
              : skill.next_action ? <Text className="text-light-heading font-bold mt-3">{skill.next_action.label}</Text> : null}
          </View>)}
          <View className="bg-light-card rounded-2xl p-6 mb-4 border border-light-border">
            <Text className="text-lg font-bold text-light-heading">About these results</Text>
            <Text className="text-light-muted mt-3">This report covers only your selected run, from its start to its last recorded event. Later activity does not replace its saved mastery observations.</Text>
            {report.definition_notes.map(note => <Text key={note} className="text-light-muted mt-3">{note}</Text>)}
          </View>
          {report.review_available && <TouchableOpacity className="bg-light-primary rounded-full p-4 mb-3" onPress={() => router.push({ pathname: '/quest/review', params: { questId, attemptId } } as any)}><Text className="text-white text-center font-bold">Review submitted answers</Text></TouchableOpacity>}
          {!report.review_available && report.state !== 'cancelled' && <TouchableOpacity className="bg-light-primary rounded-full p-4 mb-3" onPress={() => {
            if (returnToQuiz === '1' && router.canGoBack()) router.back();
            else router.replace({ pathname: '/quest/splash', params: { questId, completionItemId: report.completion_item_id, assignmentId: report.assignment_id } } as any);
          }}><Text className="text-white text-center font-bold">Return to activity</Text></TouchableOpacity>}
          {report.module_id && <TouchableOpacity className="bg-light-track rounded-full p-4 mb-3" onPress={() => router.replace({ pathname: '/curriculum/module/[moduleId]', params: { moduleId: report.module_id } } as any)}><Text className="text-light-heading text-center font-bold">Return to module</Text></TouchableOpacity>}
        </>}
        <TouchableOpacity onPress={() => router.replace('/(tabs)' as any)} className="bg-light-track rounded-full p-4"><Text className="text-light-heading text-center font-bold">Return to Home</Text></TouchableOpacity>
      </ScrollView>
    </StudentScreen>
  );
}

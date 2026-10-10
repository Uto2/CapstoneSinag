import { LightArt } from '../../../../sinag_shared/mobileUI';
import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import StudentScreen from '../../components/StudentScreen';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';

import { useAttemptReport } from '../../lib/useAttemptReport';

export default function VictoryScreen() {
  const router = useRouter();
  const { questId, completionItemId, attemptId, failedTopics } = useLocalSearchParams<{ questId: string; completionItemId?: string; attemptId?: string; failedTopics?: string }>();
  const { report, error, queueError, queued, loading } = useAttemptReport(questId, attemptId);
  const questConfirmed = report?.state === 'finalized';
  


  const moduleCompleted = report?.rewards.module_complete === true;
  const moduleReward = report?.rewards.module_xp ?? null;
  const skill = report?.skills[0];
  const stats = {
    skill_name: skill?.skill_name ?? 'Skill Mastery',
    mastery_percentage: skill?.mastery_after == null ? null : Math.round(skill.mastery_after * 100),
    xp_earned: report?.rewards.step_xp ?? null,
    badge_name: report?.rewards.new_badges[0]?.name ?? null,
  };

  return (
    <StudentScreen className="flex-1 bg-light-card/95 relative">
      
      {/* Background decorations */}
      <View pointerEvents="none" className="absolute top-[-10%] left-[-10%] w-64 h-64 bg-light-soft rounded-full opacity-20 blur-3xl z-0" />
      <View pointerEvents="none" className="absolute bottom-[-10%] right-[-10%] w-72 h-72 bg-secondary rounded-full opacity-10 blur-3xl z-0" />

      <ScrollView className="flex-1 px-5 pt-8 z-10" contentContainerStyle={{ paddingBottom: 40 }}>
        
        {/* Header */}
        <View className="items-center mb-10">
          {questConfirmed && <LightArt kind="seal" size={100} />}
          <Text className="text-2xl font-bold text-light-primary uppercase tracking-tighter mb-2 text-center">
            {questConfirmed ? 'Quest Submitted' : loading ? 'Checking results' : 'Submission not confirmed'}
          </Text>
          <Text className="text-lg text-light-muted text-center">
            {questConfirmed ? 'Your submitted steps have been recorded. Skill mastery is estimated separately.' : loading ? 'Loading the recorded result for this run.' : 'Return to the activity to check your submission.'}
          </Text>
        </View>

        {(error || queueError || queued.pending.length > 0 || queued.needsAttention.length > 0) && <View className="bg-light-soft p-4 rounded-xl border border-light-border mb-6">
          {error ? <Text className="text-light-muted">{report ? 'Showing last confirmed results. ' : ''}{error}</Text> : null}
          {queueError ? <Text className="text-light-muted">{queueError}</Text> : null}
          {queued.pending.length > 0 && <Text className="text-light-muted">{queued.pending.length} saved answers await validation. No pending grade or XP is included.</Text>}
          {queued.needsAttention.length > 0 && <Text className="text-light-muted">{queued.needsAttention.length} saved submissions need attention. Open the report for details.</Text>}
        </View>}

        {moduleCompleted && (
          <View className="bg-success-container p-4 rounded-xl border border-success/30 mb-6 flex-row items-center justify-center">
             <MaterialIcons name="emoji-events" size={24} color="#15803d" />
             <Text className="text-on-success-container font-bold ml-2">Module completed{moduleReward === null ? ' · reward unavailable' : moduleReward > 0 ? ` · +${moduleReward} XP in this run` : ' · no new module XP in this run'}</Text>
          </View>
        )}

        {/* Badge Unlocked Card */}
        {stats.badge_name && <View className="bg-light-card p-8 rounded-2xl items-center border border-light-border shadow-sm shadow-light-primary mb-6 overflow-hidden relative">
          <View className="absolute top-0 w-full h-1 bg-light-primary opacity-50" />
          <Text className="text-light-primary font-bold tracking-widest uppercase mb-6 text-xs">New Badge Unlocked</Text>
          
          <View className="w-32 h-32 rounded-full bg-light-soft items-center justify-center border-4 border-white shadow-xl mb-4">
            <FontAwesome5 name="square-root-alt" size={48} color="#7A304A" />
          </View>
          
          <Text className="text-2xl font-black text-light-heading text-center">{stats.badge_name}</Text>
        </View>}

        {/* Stats Flex Row */}
        <View className="flex-row gap-4 mb-6">
          {/* XP Card */}
          <View className="flex-1 bg-light-card p-5 rounded-2xl border border-light-border items-center justify-center shadow-sm">
            <MaterialIcons name="local-fire-department" size={32} color="#f96800" className="mb-2" />
            <Text className="text-light-muted text-xs font-bold uppercase tracking-widest mb-3">Experience</Text>
            <View className="bg-light-soft px-4 py-2 rounded-full border border-tertiary-container">
              <Text className="text-light-heading font-bold text-sm">{stats.xp_earned === null ? loading ? 'Checking recorded XP…' : 'XP for this run could not be verified' : `+${stats.xp_earned} quest XP earned`}</Text>
            </View>
          </View>
        </View>

        {/* Mastery Progress Card */}
        <View className="w-full bg-light-card p-6 rounded-2xl border border-light-border shadow-sm mb-8">
          <View className="flex-row justify-between items-end mb-4">
            <View>
              <Text className="text-light-muted text-xs font-bold uppercase tracking-widest mb-1">Skill Mastery</Text>
              <Text className="text-lg font-black text-light-heading">{stats.skill_name}</Text>
            </View>
            <Text className="text-2xl font-bold text-light-primary">{stats.mastery_percentage === null ? '--' : `${stats.mastery_percentage}%`}</Text>
          </View>
          <View className="w-full h-4 bg-light-track rounded-full overflow-hidden">
            <View style={{ width: `${stats.mastery_percentage ?? 0}%` }} className="h-full bg-light-primary rounded-full shadow-sm shadow-light-primary" />
          </View>
          <Text className="text-light-muted mt-3">{stats.mastery_percentage === null ? loading ? 'Checking recorded mastery…' : 'No mastery estimate was recorded in this run.' : 'Recorded estimate for this run. Mastery requires 95%. Completion and XP are recorded separately; practice, hints and repeated steps do not add mastery evidence.'}</Text>
        </View>


      {/* Action Footer */}
      <View className="w-full px-5 py-3 bg-light-card/95 border-t border-light-border">
        {questConfirmed && attemptId && <TouchableOpacity className="w-full py-3 mb-3 rounded-full bg-light-track items-center" onPress={() => router.push({ pathname: '/quest/review', params: { questId, attemptId } } as any)}><Text className="text-light-heading font-bold">Review submitted answers</Text></TouchableOpacity>}
        
        {attemptId && questConfirmed && report?.mode === 'assessment' && report.skills.some(skill => skill.needs_practice) && (
          <TouchableOpacity 
            className="w-full bg-amber-500 py-3 rounded-xl flex-row justify-center items-center shadow-sm shadow-amber-500/30 mb-3"
            onPress={() => router.push({ pathname: '/quest/remedial-sandbox', params: { attemptId } } as any)}
          >
            <Text className="text-white font-bold text-base mr-2">AI Targeted Review</Text>
            <MaterialIcons name="auto-awesome" size={24} color="#ffffff" />
          </TouchableOpacity>
        )}

        <TouchableOpacity 
          className="w-full bg-light-primary py-3 rounded-xl flex-row justify-center items-center shadow-sm shadow-light-primary/30"
          onPress={() => router.replace({ pathname: '/quest/analytics', params: { questId, attemptId } } as any)}
        >
          <Text className="text-white font-bold text-base mr-2">View Analytics</Text>
          <MaterialIcons name="insights" size={24} color="#ffffff" />
        </TouchableOpacity>
        
        <TouchableOpacity 
          className="w-full py-4 mt-2 rounded-full flex-row justify-center items-center bg-light-track"
          onPress={() => {
            if (report?.module_id) {
              router.replace({ pathname: '/curriculum/module/[moduleId]', params: { moduleId: report.module_id } } as any);
            } else {
              router.replace('/(tabs)' as any);
            }
          }}
        >
          <Text className="text-light-heading font-bold text-sm uppercase tracking-widest">
            {report?.module_id ? 'Return to Module' : 'Return to Dashboard'}
          </Text>
        </TouchableOpacity>
      </View>
      </ScrollView>
    </StudentScreen>
  );
}

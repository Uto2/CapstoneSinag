import React, { useCallback, useState } from 'react';
import { Text, View, Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { topicTitle } from '../lib/topicTitle';
import { readGet } from '../lib/api';
import { useReadRefresh } from '../../../sinag_shared/useReadRefresh';

type Action = { skill_id: string; skill_name: string; reason: string; module_id: string | null; action: string };
const labels: Record<string, string> = {
  continue_assessment: 'Continue your activity', take_fresh_assessment: 'Check your progress',
  continue_module: 'Continue learning',
  practice_skill: 'Practice this skill',
};

/** Independent from curriculum loading; server destinations are rechecked on entry. */
export default function RecommendationCard({ skillId, onPrimary }: {
  skillId?: string; onPrimary?: (id: string | null) => void;
} = {}) {
  const router = useRouter();
  const [primary, setPrimary] = useState<Action | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  useReadRefresh(useCallback(() => {
    let live = true;
    setState('loading');
    setPrimary(null);
    onPrimary?.(null);
    void readGet<{ primary: Action | null; skills?: Action[] }>('/classes/my-recommendations/', { force: retry > 0 })
      .then(({ data }) => { if (live) {
        setPrimary(skillId ? data.skills?.find(row => row.skill_id === skillId) ?? null : data.primary);
        onPrimary?.(data.primary?.skill_id ?? null); setState('ready');
      } })
      .catch(() => { if (live) { setPrimary(null); setState('error'); } });
    return () => { live = false; };
  }, [retry, skillId, onPrimary]));
  return <View style={styles.card}>
    <Text style={styles.eyebrow}>RECOMMENDED NEXT</Text>
    {state === 'loading' ? <Text style={styles.detail}>Checking your next activity…</Text>
      : state === 'error' ? <>
        <Text style={styles.detail}>Recommendations are unavailable. You can still use your curriculum.</Text>
        <Pressable accessibilityRole="button" onPress={() => setRetry(value => value + 1)} style={styles.button}>
          <Text style={styles.action}>Try again</Text>
        </Pressable>
      </> : primary ? <>
        <Text style={styles.title}>{topicTitle(primary.skill_name)}</Text>
        <Text style={styles.detail}>{primary.action === 'blocked' ? primary.reason : 'Answer questions and build topic mastery.'}</Text>
        {primary.action !== 'blocked' && <Pressable accessibilityRole="button" style={styles.button}
          onPress={() => router.push({ pathname: '/quest/topic' as any, params: { skillId: primary.skill_id } })}>
          <Text style={styles.action}>{primary.action === 'continue_assessment' ? 'Continue' : 'Open topic'}</Text>
        </Pressable>}
      </> : <Text style={styles.detail}>No next activity is available right now. Check your skill path or ask your teacher.</Text>}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFF9E9', borderColor: '#EADDBD', borderWidth: 1, borderRadius: 16, padding: 16, marginVertical: 12 },
  eyebrow: { color: '#836438', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  title: { color: '#703448', fontSize: 17, fontWeight: '700', marginTop: 6 },
  detail: { color: '#695C52', fontSize: 13, lineHeight: 19, marginTop: 6 },
  button: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 14,
    borderRadius: 10, backgroundColor: '#F1E4C7', marginTop: 10 },
  action: { color: '#703448', fontSize: 13, fontWeight: '700' },
});

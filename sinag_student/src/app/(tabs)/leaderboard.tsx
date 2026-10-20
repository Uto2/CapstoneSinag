import React, { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import RankingsBoard, { RankEntry, RankScope as Scope } from '../../components/rankings/RankingsBoard';

type LeaderboardResponse = { class_name: string; school_name: string | null; rankings: RankEntry[] };

export default function LeaderboardScreen() {
  const { user } = useAuth();
  const owner = user?.user_id;
  const requestId = useRef(0);
  const cache = useRef<{ owner: string | undefined; scopes: Partial<Record<Scope, LeaderboardResponse>> }>({ owner, scopes: {} });
  if (cache.current.owner !== owner) { cache.current = { owner, scopes: {} }; requestId.current += 1; }
  const [scope, setScope] = useState<Scope>('class');
  const [focused, setFocused] = useState(false);
  const [snapshot, setSnapshot] = useState<{ owner: string | undefined; scope: Scope; value: LeaderboardResponse } | null>(null);
  const data = snapshot && snapshot.owner === owner && snapshot.scope === scope ? snapshot.value : null;
  const [loading, setLoading] = useState(true); const [refreshing, setRefreshing] = useState(false); const [error, setError] = useState('');
  const load = useCallback(async (next: Scope, refresh = false) => {
    const id = ++requestId.current;
    const cached = cache.current.scopes[next];
    setSnapshot(cached ? { owner, scope: next, value: cached } : null);
    setLoading(!cached); setRefreshing(refresh); setError('');
    try {
      const response = await api.get<LeaderboardResponse>('/classes/my-leaderboard/', { params: { scope: next } });
      if (id === requestId.current && cache.current.owner === owner) {
        cache.current.scopes[next] = response.data;
        setSnapshot({ owner, scope: next, value: response.data });
      }
    }
    catch (requestError: any) { if (id !== requestId.current) return; delete cache.current.scopes[next]; setSnapshot(null); setError(requestError.response?.data?.error || 'Could not load the leaderboard.'); }
    finally { if (id === requestId.current) { setLoading(false); setRefreshing(false); } }
  }, [owner]);
  useFocusEffect(useCallback(() => { setFocused(true); void load(scope); return () => { setFocused(false); requestId.current += 1; }; }, [load, scope]));
  const select = (next: Scope) => {
    if (next === scope) return;
    requestId.current += 1;
    const cached = cache.current.scopes[next];
    setSnapshot(cached ? { owner, scope: next, value: cached } : null);
    setLoading(!cached); setError(''); setScope(next);
  };
  const { height } = useWindowDimensions();
  const compact = height < 560;
  const board = <RankingsBoard scope={scope} select={select} rankings={data?.rankings ?? []}
    title={scope === 'class' ? data?.class_name : data?.school_name}
    loading={loading} refreshing={refreshing} error={error}
    refresh={() => { void load(scope, true); }} retry={() => { void load(scope); }} />;

  return <View style={styles.background}>
    {focused && <StatusBar style="light" />}
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.toolbar} />
      {compact ? <ScrollView style={styles.scroll} contentContainerStyle={styles.compactContent} nestedScrollEnabled><View style={styles.compactBoard}>{board}</View></ScrollView> : board}
    </SafeAreaView>
  </View>;
}

const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: '#28182E' },
  screen: { flex: 1, width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: 10, paddingBottom: 10 },
  toolbar: { minHeight: 48, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 12 },
  scroll: { flex: 1 }, compactContent: { paddingBottom: 8 }, compactBoard: { height: 560 },
});

import { colors } from '../../../../sinag_shared/ui/tokens';
import React, { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { readGet } from '../../lib/api';
import { studentReads } from '../../lib/serverReads';
import { useAuth } from '../../context/AuthContext';
import { useReadRefresh } from '../../../../sinag_shared/useReadRefresh';
import RankingsBoard, { RankEntry, RankScope as Scope } from '../../components/rankings/RankingsBoard';

type LeaderboardResponse = {
  class_name: string;
  school_name: string | null;
  grade_level: number;
  rankings: RankEntry[];
};

export default function LeaderboardScreen() {
  const { user } = useAuth();
  const [scope, setScope] = useState<Scope>('class');
  const [data, setData] = useState<LeaderboardResponse | null>(
    () =>
      studentReads.peek<LeaderboardResponse>('/classes/my-leaderboard/', {
        params: { scope: 'class' },
      })?.data ?? null,
  );
  const [loading, setLoading] = useState<boolean>(
    () =>
      !studentReads.peek<LeaderboardResponse>('/classes/my-leaderboard/', {
        params: { scope: 'class' },
      }),
  );
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const sequence = useRef(0);

  const load = useCallback(async (next: Scope, refresh = false) => {
    const request = ++sequence.current;
    const cached = studentReads.peek<LeaderboardResponse>('/classes/my-leaderboard/', {
      params: { scope: next },
    });
    if (cached) setData(cached.data);
    refresh ? setRefreshing(true) : setLoading(!cached);
    setError('');

    try {
      const response = await readGet<LeaderboardResponse>('/classes/my-leaderboard/', {
        params: { scope: next },
        force: refresh,
      });
      if (request === sequence.current) setData(response.data);
    } catch (requestError: any) {
      if (request === sequence.current) {
        setData(null);
        setError(requestError.response?.data?.error || 'Could not load the leaderboard.');
      }
    } finally {
      if (request === sequence.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useReadRefresh(
    useCallback(() => {
      void load(scope);
      return () => {
        sequence.current += 1;
      };
    }, [load, scope]),
  );

  useFocusEffect(
    useCallback(() => {
      void load(scope);
    }, [load, scope]),
  );

  const select = (next: Scope) => {
    if (next !== scope) {
      setData(null);
      setScope(next);
      void load(next);
    }
  };

  const { height } = useWindowDimensions();
  const compact = height < 560;

  const board = (
    <RankingsBoard
      scope={scope}
      select={select}
      rankings={data?.rankings ?? []}
      gradeLevel={data?.grade_level}
      title={scope === 'class' ? data?.class_name : data?.school_name}
      loading={loading}
      refreshing={refreshing}
      error={error}
      refresh={() => {
        void load(scope, true);
      }}
      retry={() => {
        void load(scope);
      }}
    />
  );

  return (
    <View style={styles.background}>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        <View style={styles.toolbar} />
        {compact ? (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.compactContent}
            nestedScrollEnabled
          >
            <View style={styles.compactBoard}>{board}</View>
          </ScrollView>
        ) : (
          board
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: colors.canvas },
  screen: {
    flex: 1,
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
  toolbar: { minHeight: 48, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 12 },
  scroll: { flex: 1 },
  compactContent: { paddingBottom: 8 },
  compactBoard: { height: 560 },
});

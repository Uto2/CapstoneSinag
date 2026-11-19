import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import api from '../../lib/api';
import MarkdownRenderer from '../../components/MarkdownRenderer';
import { latexToReadable } from '../../lib/latexToReadable';
import { loadLesson } from '../../lib/offlineLearning';
import OfflineDownloadButton from '../../components/OfflineDownloadButton';
import { matchesSession, sessionScope } from '../../lib/sessionScope';
import { apiErrorMessage } from '../../lib/availability';
import {
  AppHeader,
  Card,
  ChunkyButton,
  Screen,
  StatusBanner,
  colors,
  radius,
  shadows,
  space,
  typography,
} from '../../../../sinag_shared/ui';

type LessonItem = {
  id: string;
  title: string;
  type: string;
  content: { text?: string };
  is_completed: boolean;
};

export default function LessonScreen() {
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  const router = useRouter();

  const [item, setItem] = useState<LessonItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [markingComplete, setMarkingComplete] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState('');

  const scrollViewRef = useRef<ScrollViewInstance>(null);
  const scrollKey = `@sinag:${sessionScope().owner}:lesson_scroll:${itemId}`;

  const processMathInMarkdown = (text: string) => {
    let result = text;
    result = result.replace(/\\\((.*?)\\\)/g, (match) => latexToReadable(match));
    result = result.replace(/\$(.*?)\$/g, (match) => latexToReadable(match));
    result = result.replace(/\\\[(.*?)\\\]/gs, (match) => latexToReadable(match));
    return result;
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const scope = sessionScope();
    try {
      const { data, offline: downloaded } = await loadLesson(api, itemId);
      if (!scope.owner || !matchesSession(scope.owner, scope.epoch)) return;
      setOffline(downloaded);

      if (data.content?.text) {
        data.content.text = processMathInMarkdown(data.content.text);
      }
      setItem(data);
    } catch (e: any) {
      if (!scope.owner || !matchesSession(scope.owner, scope.epoch)) return;
      setItem(null);
      setError(apiErrorMessage(e, e.message || 'Could not load lesson content.'));
    } finally {
      if (!scope.owner || !matchesSession(scope.owner, scope.epoch)) return;
      setLoading(false);

      setTimeout(async () => {
        try {
          const savedScroll = await AsyncStorage.getItem(scrollKey);
          if (savedScroll && scrollViewRef.current && matchesSession(scope.owner!, scope.epoch)) {
            scrollViewRef.current.scrollTo({ y: parseFloat(savedScroll), animated: false });
          }
        } catch {}
      }, 500);
    }
  }, [itemId, scrollKey]);

  useFocusEffect(
    useCallback(() => {
      if (itemId) load();
    }, [itemId, load]),
  );

  const handleMarkComplete = async () => {
    if (!item) return;
    setMarkingComplete(true);
    try {
      await api.post(`/items/${item.id}/complete/`);
      router.back();
    } catch {
      setError('Completion was not saved. Please check connection and retry.');
    } finally {
      setMarkingComplete(false);
    }
  };

  const handleScrollEnd = async (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y;
    try {
      if (sessionScope().owner) await AsyncStorage.setItem(scrollKey, y.toString());
    } catch {}
  };

  if (loading) {
    return (
      <Screen>
        <AppHeader title="Lesson" onBack={() => router.back()} />
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.loadingText}>Loading lesson content...</Text>
        </View>
      </Screen>
    );
  }

  if (!item) {
    return (
      <Screen>
        <AppHeader title="Lesson" onBack={() => router.back()} />
        <View style={styles.centerBox}>
          <Feather name="alert-circle" size={44} color={colors.gold} />
          <Text style={styles.errorText}>{error || 'Lesson unavailable.'}</Text>
          <ChunkyButton
            title="Retry"
            variant="brand"
            size="md"
            onPress={load}
            style={{ marginTop: space.sm }}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scrollable={false}>
      {/* App Header */}
      <AppHeader
        title={item.title}
        subtitle={item.type === 'ai_lesson' ? 'AI Generated Lesson' : 'Lecture Notes'}
        onBack={() => router.back()}
      />

      <ScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        onMomentumScrollEnd={handleScrollEnd}
        onScrollEndDrag={handleScrollEnd}
        scrollEventThrottle={16}
      >
        {offline && (
          <StatusBanner
            type="info"
            title="Downloaded lesson"
            message="Read offline. Completion will sync once connected."
          />
        )}

        {Boolean(error) && (
          <StatusBanner
            type="error"
            title={error}
            onDismiss={() => setError('')}
          />
        )}

        <View style={styles.topActionsRow}>
          <OfflineDownloadButton itemId={itemId} />
          {item.type === 'ai_lesson' && (
            <View style={styles.aiBadge}>
              <MaterialIcons name="auto-awesome" size={15} color={colors.brand} />
              <Text style={styles.aiBadgeText}>AI LESSON</Text>
            </View>
          )}
        </View>

        {/* Lesson Markdown Card */}
        <Card style={styles.markdownCard}>
          <MarkdownRenderer content={item.content?.text || 'No content provided.'} />
        </Card>
      </ScrollView>

      {/* Sticky Bottom Footer CTA */}
      <View style={styles.footerContainer}>
        <ChunkyButton
          title={
            offline
              ? 'Connect to Record Completion'
              : item.is_completed
              ? 'Completed — Return to Module'
              : "I've Finished Reading"
          }
          variant={item.is_completed ? 'surface' : 'primary'}
          size="lg"
          icon={item.is_completed ? 'check-circle' : 'check'}
          fullWidth
          disabled={markingComplete || offline}
          loading={markingComplete}
          onPress={item.is_completed ? () => router.back() : handleMarkComplete}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerBox: {
    paddingVertical: space.huge,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  loadingText: {
    ...typography.bodySm,
    color: colors.muted,
  },
  errorText: {
    ...typography.label,
    color: colors.ink,
    textAlign: 'center',
  },
  scrollContent: {
    paddingHorizontal: 2,
    paddingVertical: space.xs,
    paddingBottom: space.huge + 20,
    gap: space.sm,
  },
  topActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.xs,
  },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.brandSoft,
    paddingHorizontal: space.sm,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: '#FBCFE8',
  },
  aiBadgeText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.brand,
  },
  markdownCard: {
    backgroundColor: colors.surface,
    padding: space.md,
  },
  footerContainer: {
    backgroundColor: colors.surface,
    borderTopWidth: 1.5,
    borderTopColor: colors.line,
    padding: space.md,
    ...shadows.md,
  },
});

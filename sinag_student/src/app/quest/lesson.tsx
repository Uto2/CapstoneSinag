import { learningStyles, AppAlert as Alert } from '../../../../sinag_shared/mobileUI';
import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import StudentScreen from '../../components/StudentScreen';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import api from '../../lib/api';
import MarkdownRenderer from '../../components/MarkdownRenderer';
import { latexToReadable } from '../../lib/latexToReadable';
import { loadLesson } from '../../lib/offlineLearning';
import OfflineDownloadButton from '../../components/OfflineDownloadButton';
import { sessionScope, matchesSession } from '../../lib/sessionScope';
import { apiErrorMessage } from '../../lib/availability';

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
  const [offline, setOffline] = useState(false), [error, setError] = useState('');
  const scrollViewRef = React.useRef<ScrollView>(null);
  const scrollKey = `@sinag:${sessionScope().owner}:lesson_scroll:${itemId}`;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const scope = sessionScope();
    try {
      const { data, offline: downloaded } = await loadLesson(api, itemId);
      if (!scope.owner || !matchesSession(scope.owner, scope.epoch)) return;
      setOffline(downloaded);
      // Optional: if the markdown has latex formulas, we could run it through latexToReadable
      // But typically latex in Markdown is better rendered with a math plugin.
      // For now, we'll preprocess with our text-based converter as a fallback.
      if (data.content?.text) {
        data.content.text = processMathInMarkdown(data.content.text);
      }
      setItem(data);
    } catch (e: any) {
      if (!scope.owner || !matchesSession(scope.owner, scope.epoch)) return;
      setItem(null); setError(apiErrorMessage(e, e.message || 'Could not load lesson content.'));
    } finally {
      if (!scope.owner || !matchesSession(scope.owner, scope.epoch)) return;
      setLoading(false);
      // Restore scroll position after a short delay to ensure content is measured
      setTimeout(async () => {
        try {
          const savedScroll = await AsyncStorage.getItem(scrollKey);
          if (savedScroll && scrollViewRef.current && matchesSession(scope.owner!, scope.epoch)) {
            scrollViewRef.current.scrollTo({ y: parseFloat(savedScroll), animated: false });
          }
        } catch (err) {}
      }, 500);
    }
  }, [itemId]);

  useFocusEffect(useCallback(() => { if (itemId) load(); }, [itemId, load]));

  // Simple regex to replace \( ... \) or $ ... $ with readable unicode math
  const processMathInMarkdown = (text: string) => {
    let result = text;
    // Replace inline latex \( ... \)
    result = result.replace(/\\\((.*?)\\\)/g, (match, p1) => latexToReadable(match));
    // Replace inline latex $ ... $
    result = result.replace(/\$(.*?)\$/g, (match, p1) => latexToReadable(match));
    // Block math \[ ... \]
    result = result.replace(/\\\[(.*?)\\\]/gs, (match, p1) => latexToReadable(match));
    return result;
  };

  const handleMarkComplete = async () => {
    if (!item) return;
    setMarkingComplete(true);
    try {
      const { data } = await api.post(`/items/${item.id}/complete/`);
      if (data.module_complete) {
        Alert.alert('Module complete', `Your participation is recorded. ${data.xp_awarded ?? 0} XP awarded.`);
      }
      router.back(); // Return to curriculum after reading
    } catch {
      setError('Reading completion was not recorded. Connect and retry.');
    } finally {
      setMarkingComplete(false);
    }
  };

  const handleScrollEnd = async (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y;
    try {
      if (sessionScope().owner) await AsyncStorage.setItem(scrollKey, y.toString());
    } catch (error) {
      console.log('Failed to save scroll position', error);
    }
  };

  if (loading) {
    return (
      <StudentScreen style={styles.screen}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#7A304A" />
          <Text style={{ marginTop: 12, color: '#8A675C' }}>Loading content…</Text>
        </View>
      </StudentScreen>
    );
  }

  if (!item) return <StudentScreen style={styles.screen}><View style={styles.center}><Text>{error || 'Lesson unavailable.'}</Text><TouchableOpacity onPress={load}><Text>Retry</Text></TouchableOpacity><TouchableOpacity onPress={() => router.push('/offline' as any)}><Text>Offline learning</Text></TouchableOpacity></View></StudentScreen>;

  return (
    <StudentScreen style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
          <MaterialIcons name="close" size={24} color="#542E43" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{item.title}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView 
        ref={scrollViewRef}
        style={styles.content} 
        contentContainerStyle={styles.contentContainer}
        onMomentumScrollEnd={handleScrollEnd}
        onScrollEndDrag={handleScrollEnd}
        scrollEventThrottle={16}
      >
        {offline && <Text className="text-light-heading mb-3">Downloaded lesson. Links and completion recording require a connection.</Text>}
        {!!error && <Text accessibilityRole="alert" className="text-light-heading mb-3">{error}</Text>}
        <OfflineDownloadButton itemId={itemId} />
        {item.type === 'ai_lesson' && (
          <View style={styles.aiBadge}>
            <MaterialIcons name="auto-awesome" size={16} color="#9A4260" />
            <Text style={styles.aiBadgeText}>AI GENERATED LESSON</Text>
          </View>
        )}
        
        <MarkdownRenderer content={item.content?.text || 'No content provided.'} />
      </ScrollView>

      {/* Action Footer */}
      <View style={styles.footer}>
        <TouchableOpacity 
          style={[styles.doneBtn, item.is_completed && { backgroundColor: '#16a34a' }]}
          onPress={handleMarkComplete}
          disabled={markingComplete || offline}
        >
          {markingComplete ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <MaterialIcons name={item.is_completed ? "check-circle" : "check"} size={24} color="#fff" />
              <Text style={styles.doneBtnText}>{offline ? 'Connect to record reading completion' : item.is_completed ? "Completed — Close" : "I've finished reading"}</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </StudentScreen>
  );
}

const styles = learningStyles({
  screen: { flex: 1, backgroundColor: 'rgba(255, 252, 241, 0.94)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12,
    borderWidth: 1, borderColor: '#E9BC58', borderRadius: 26, marginHorizontal: 14, marginTop: 10,
    backgroundColor: 'rgba(255, 250, 231, 0.94)',
  },
  closeBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFE9CF', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800', color: '#542E43', marginHorizontal: 12 },
  
  content: { flex: 1, backgroundColor: 'rgba(255, 252, 241, 0.96)', borderRadius: 22, margin: 16 },
  contentContainer: { padding: 20, paddingBottom: 24 },
  
  aiBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#F8E2E5', paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 8, alignSelf: 'flex-start', marginBottom: 16,
  },
  aiBadgeText: { color: '#7A304A', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  
  footer: {
    width: '100%',
    padding: 16, backgroundColor: 'rgba(255, 252, 241, 0.94)',
    borderTopWidth: 1, borderTopColor: '#FFE9CF',
  },
  doneBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#7A304A', borderRadius: 14, paddingVertical: 12,
  },
  doneBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});

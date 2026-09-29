import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import api from '../../lib/api';
import MarkdownRenderer from '../../components/MarkdownRenderer';
import { latexToReadable } from '../../lib/latexToReadable';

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
  const scrollViewRef = React.useRef<ScrollView>(null);
  const scrollKey = `@lesson_scroll_${itemId}`;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get<LessonItem>(`/items/${itemId}/`);
      // Optional: if the markdown has latex formulas, we could run it through latexToReadable
      // But typically latex in Markdown is better rendered with a math plugin.
      // For now, we'll preprocess with our text-based converter as a fallback.
      if (data.content?.text) {
        data.content.text = processMathInMarkdown(data.content.text);
      }
      setItem(data);
    } catch (e: any) {
      Alert.alert('Error', 'Could not load lesson content.');
      router.back();
    } finally {
      setLoading(false);
      // Restore scroll position after a short delay to ensure content is measured
      setTimeout(async () => {
        try {
          const savedScroll = await AsyncStorage.getItem(scrollKey);
          if (savedScroll && scrollViewRef.current) {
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
        Alert.alert('🎉 Module Complete!', `You've finished this module and earned 50 XP!`);
      }
      router.back(); // Return to curriculum after reading
    } catch {
      Alert.alert('Error', 'Failed to mark as complete.');
    } finally {
      setMarkingComplete(false);
    }
  };

  const handleScrollEnd = async (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y;
    try {
      await AsyncStorage.setItem(scrollKey, y.toString());
    } catch (error) {
      console.log('Failed to save scroll position', error);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#0061a5" />
          <Text style={{ marginTop: 12, color: '#64748b' }}>Loading content…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!item) return null;

  return (
    <SafeAreaView style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
          <MaterialIcons name="close" size={24} color="#0f172a" />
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
        {item.type === 'ai_lesson' && (
          <View style={styles.aiBadge}>
            <MaterialIcons name="auto-awesome" size={16} color="#7c3aed" />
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
          disabled={markingComplete}
        >
          {markingComplete ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <MaterialIcons name={item.is_completed ? "check-circle" : "check"} size={24} color="#fff" />
              <Text style={styles.doneBtnText}>{item.is_completed ? "Completed — Close" : "Mark as Complete"}</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
    backgroundColor: '#fff',
  },
  closeBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800', color: '#0f172a', marginHorizontal: 12 },
  
  content: { flex: 1 },
  contentContainer: { padding: 20, paddingBottom: 100 },
  
  aiBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#ede9fe', paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 8, alignSelf: 'flex-start', marginBottom: 16,
  },
  aiBadgeText: { color: '#6d28d9', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  
  footer: {
    position: 'absolute', bottom: 0, width: '100%',
    padding: 16, backgroundColor: '#fff',
    borderTopWidth: 1, borderTopColor: '#f1f5f9',
  },
  doneBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#0061a5', borderRadius: 999, paddingVertical: 16,
  },
  doneBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});

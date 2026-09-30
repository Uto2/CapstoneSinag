import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, Modal, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import Markdown from 'react-native-markdown-display';
import api from '../lib/api';
import { latexToReadable } from '../lib/latexToReadable';

type Props = {
  visible: boolean;
  onClose: () => void;
  struggleTopic: string;
};

export default function AIRemedialModal({ visible, onClose, struggleTopic }: Props) {
  const [lesson, setLesson] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible && struggleTopic) {
      generateLesson();
    }
  }, [visible, struggleTopic]);

  const generateLesson = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.post('/rag/generate-lesson/', {
        topic: struggleTopic,
        struggle: "Student repeatedly answered incorrectly. Show them a step-by-step breakdown."
      });
      setLesson(response.data.lesson);
    } catch (err: any) {
      setError(err.response?.data?.error || "Failed to generate AI lesson. Make sure your teacher uploaded the curriculum!");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={true}>
      <View style={styles.overlay}>
        <SafeAreaView className="flex-1 w-full max-w-3xl self-center" edges={['top', 'bottom']}>
          
          <View className="flex-1 bg-surface-bright rounded-t-3xl overflow-hidden mt-10 shadow-2xl">
            {/* Header */}
            <View className="flex-row items-center justify-between px-6 py-4 border-b border-surface-container-highest bg-primary">
              <View className="flex-row items-center gap-2 flex-1">
                <MaterialIcons name="auto-awesome" size={24} color="white" />
                <Text className="text-xl font-black text-white flex-1 truncate tracking-tighter">
                  SINAG AI Tutor
                </Text>
              </View>
              <TouchableOpacity onPress={onClose} className="p-2 -mr-2 bg-white/20 rounded-full">
                <MaterialIcons name="close" size={24} color="white" />
              </TouchableOpacity>
            </View>

            <ScrollView className="flex-1 px-5 pt-6 bg-surface-container-lowest">
              {isLoading ? (
                <View className="flex-1 justify-center items-center py-20">
                  <ActivityIndicator size="large" color="#0061a5" />
                  <Text className="text-on-surface-variant font-bold mt-4 text-center">
                    Analyzing your mistakes and generating a custom lesson from the MATATAG curriculum...
                  </Text>
                </View>
              ) : error ? (
                <View className="bg-error-container p-6 rounded-2xl border border-error/30 items-center">
                  <MaterialIcons name="error-outline" size={48} color="#ba1a1a" />
                  <Text className="text-error font-bold text-center mt-4 text-lg">{error}</Text>
                  <TouchableOpacity onPress={generateLesson} className="mt-4 bg-error px-6 py-2 rounded-full">
                    <Text className="text-white font-bold tracking-widest uppercase text-sm">Retry</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View className="pb-10">
                  <Text className="text-sm font-bold text-primary tracking-widest uppercase mb-4 text-center">
                    Custom Lesson: {struggleTopic}
                  </Text>
                  <Markdown style={markdownStyles}>
                    {latexToReadable(lesson || "")}
                  </Markdown>
                </View>
              )}
            </ScrollView>

            {/* Bottom Actions */}
            <View className="p-5 bg-white border-t border-surface-container-highest">
              <TouchableOpacity 
                className="w-full bg-primary py-4 rounded-full flex-row items-center justify-center shadow-lg shadow-primary/30"
                onPress={onClose}
              >
                <Text className="text-white font-bold text-lg uppercase tracking-widest mr-2">Got it! Back to Quest</Text>
                <MaterialIcons name="check-circle" size={20} color="white" />
              </TouchableOpacity>
            </View>

          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
  }
});

const markdownStyles = StyleSheet.create({
  body: {
    fontSize: 16,
    lineHeight: 24,
    color: '#1a1c1e',
  },
  heading1: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0061a5',
    marginTop: 16,
    marginBottom: 8,
  },
  heading2: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0061a5',
    marginTop: 16,
    marginBottom: 8,
  },
  heading3: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1a1c1e',
    marginTop: 12,
    marginBottom: 8,
  },
  paragraph: {
    marginBottom: 16,
  },
  strong: {
    fontWeight: 'bold',
    color: '#0061a5',
  },
  list_item: {
    marginBottom: 8,
  },
  code_inline: {
    backgroundColor: '#fdfcff',
    padding: 4,
    borderRadius: 4,
    fontFamily: 'monospace',
    color: '#ba1a1a',
  }
});

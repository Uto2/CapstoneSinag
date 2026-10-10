import React from 'react';
import { View, Text, TouchableOpacity, Modal, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

type Props = {
  visible: boolean;
  onClose: () => void;
  onProceed: () => void;
  problemText: string;
  struggleTopic: string;
};

export default function ErrorAnalysisModal({ visible, onClose, onProceed, problemText, struggleTopic }: Props) {
  const router = useRouter();

  return (
    <Modal visible={visible} animationType="none" transparent={true} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <SafeAreaView className="flex-1 w-full max-w-3xl self-center" edges={['top', 'bottom']}>

          <View className="flex-1 bg-light-card rounded-t-3xl overflow-hidden mt-10">
            {/* Header */}
            <View className="flex-row items-center justify-between px-6 py-4 border-b border-light-border bg-light-card/90">
              <TouchableOpacity onPress={onClose} className="p-2 -ml-2">
                <MaterialIcons name="close" size={28} color="#707884" />
              </TouchableOpacity>
              <Text className="text-xl font-black text-error flex-1 text-center truncate pr-4 tracking-tighter">
                Error Analysis
              </Text>
            </View>

            <ScrollView className="flex-1 px-5 pt-6" contentContainerStyle={{ paddingBottom: 24 }}>

              <View className="bg-light-card rounded-2xl p-6 border border-light-border shadow-sm mb-6">
                <View className="flex-row items-center gap-2 mb-4">
                  <MaterialIcons name="troubleshoot" size={24} color="#7A304A" />
                  <Text className="text-xl font-bold text-light-primary tracking-tighter">Let's break this down</Text>
                </View>
                <Text className="text-base text-light-muted mb-6 leading-6">
                  Review your recorded responses for '{struggleTopic}' and use them to identify what to practise next.
                </Text>

                {/* AI Review Prompt */}
                <View className="bg-light-soft/20 rounded-xl p-4 border border-light-primary/20 shadow-sm relative overflow-hidden">
                  <View className="absolute top-0 left-0 bottom-0 w-1 bg-light-primary" />
                  <View className="flex-row items-center gap-1.5 mb-2 ml-2">
                    <MaterialIcons name="lightbulb" size={16} color="#7A304A" />
                    <Text className="font-bold text-light-primary uppercase tracking-widest text-xs">AI Insight</Text>
                  </View>
                  <Text className="text-sm text-light-muted font-serif italic ml-2 mt-2">
                    Request an AI explanation for {struggleTopic}. Explanations support practice; they do not confirm skill mastery.
                  </Text>
                </View>
              </View>

            </ScrollView>

            {/* Bottom Actions */}
            <View className="p-5 bg-white border-t border-light-border">
              <TouchableOpacity
                className="w-full bg-light-primary py-3 rounded-xl flex-row items-center justify-center shadow-lg shadow-light-primary/30"
                onPress={onProceed}
              >
                <Text className="text-white font-bold text-base mr-2">Enter Sandbox</Text>
                <MaterialIcons name="arrow-forward" size={20} color="white" />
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
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  }
});

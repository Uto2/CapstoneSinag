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
    <Modal visible={visible} animationType="slide" transparent={true}>
      <View style={styles.overlay}>
        <SafeAreaView className="flex-1 w-full max-w-3xl self-center" edges={['top']}>
          
          <View className="flex-1 bg-surface-bright rounded-t-3xl overflow-hidden mt-10">
            {/* Header */}
            <View className="flex-row items-center justify-between px-6 py-4 border-b border-surface-container-highest bg-surface/90">
              <TouchableOpacity onPress={onClose} className="p-2 -ml-2">
                <MaterialIcons name="close" size={28} color="#707884" />
              </TouchableOpacity>
              <Text className="text-xl font-black text-error flex-1 text-center truncate pr-4 tracking-tighter">
                Error Analysis
              </Text>
            </View>

            <ScrollView className="flex-1 px-5 pt-6" contentContainerStyle={{ paddingBottom: 100 }}>
              
              <View className="bg-surface-container-lowest rounded-2xl p-6 border border-surface-variant shadow-sm mb-6">
                <View className="flex-row items-center gap-2 mb-4">
                  <MaterialIcons name="troubleshoot" size={24} color="#0061a5" />
                  <Text className="text-xl font-bold text-primary tracking-tighter">Let's break this down</Text>
                </View>
                <Text className="text-base text-on-surface-variant mb-6 leading-6">
                  In your last attempt, you struggled with '{struggleTopic}'. Let's compare your approach with the optimal path and review this topic.
                </Text>

                {/* AI Review Prompt */}
                <View className="bg-primary-container/20 rounded-xl p-4 border border-primary/20 shadow-sm relative overflow-hidden">
                  <View className="absolute top-0 left-0 bottom-0 w-1 bg-primary" />
                  <View className="flex-row items-center gap-1.5 mb-2 ml-2">
                    <MaterialIcons name="lightbulb" size={16} color="#0061a5" />
                    <Text className="font-bold text-primary uppercase tracking-widest text-xs">AI Insight</Text>
                  </View>
                  <Text className="text-sm text-on-surface-variant font-serif italic ml-2 mt-2">
                    The SINAG AI Tutor has prepared a custom step-by-step remedial lesson to help you master {struggleTopic}. 
                  </Text>
                </View>
              </View>

            </ScrollView>

            {/* Bottom Actions */}
            <View className="p-5 bg-white border-t border-surface-container-highest">
              <TouchableOpacity 
                className="w-full bg-primary py-4 rounded-full flex-row items-center justify-center shadow-lg shadow-primary/30"
                onPress={onProceed}
              >
                <Text className="text-white font-bold text-lg uppercase tracking-widest mr-2">Enter Sandbox</Text>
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

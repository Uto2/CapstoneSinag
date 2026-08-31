import React from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

export default function LibraryScreen() {
  const router = useRouter();

  return (
    <SafeAreaView className="flex-1 bg-surface-bright">
      
      {/* Header */}
      <View className="px-5 pt-8 pb-4">
        <Text className="text-3xl font-black text-on-surface mb-2 tracking-tighter">Module Library</Text>
        <Text className="text-base text-on-surface-variant">Select a grade to continue your learning journey.</Text>
      </View>

      <ScrollView className="flex-1 px-5" contentContainerStyle={{ paddingBottom: 100 }}>
        
        {/* Locked Grade 7 */}
        <View className="bg-surface-variant/30 rounded-2xl p-6 mb-4 flex-row items-center border border-outline-variant/30 opacity-70">
          <View className="flex-1">
            <Text className="text-lg font-bold text-on-surface-variant mb-1">Grade 7</Text>
            <Text className="text-on-surface-variant">Fundamentals of Mathematics</Text>
          </View>
          <View className="w-14 h-14 bg-surface-container rounded-full items-center justify-center">
            <MaterialIcons name="lock" size={28} color="#707884" />
          </View>
        </View>

        {/* Active Grade 8 */}
        <View className="bg-white rounded-3xl p-6 mb-4 shadow-xl shadow-primary/10 border border-primary-container/30">
          
          <View className="flex-row justify-between items-start mb-6">
            <View>
              <View className="bg-tertiary-container/30 px-3 py-1 rounded-full flex-row items-center self-start mb-2">
                <MaterialIcons name="star" size={14} color="#f96800" />
                <Text className="text-tertiary font-bold text-xs ml-1 uppercase tracking-widest">Current Quest</Text>
              </View>
              <Text className="text-xl font-black text-primary mb-1">Grade 8</Text>
              <Text className="text-on-surface-variant">Intermediate Algebra & Geometry</Text>
            </View>
            <View className="w-14 h-14 bg-primary-container rounded-full items-center justify-center shadow-inner">
              <MaterialIcons name="play-arrow" size={32} color="#0061a5" />
            </View>
          </View>

          {/* Topics List */}
          <View className="gap-3">
            
            {/* Topic 1 */}
            <TouchableOpacity 
              className="flex-row items-center p-4 bg-surface-container-lowest rounded-xl border border-surface-variant"
              onPress={() => router.push('/skill-tree')}
            >
              <View className="w-12 h-12 bg-primary-fixed rounded-xl items-center justify-center mr-4">
                <MaterialIcons name="calculate" size={24} color="#0061a5" />
              </View>
              <View className="flex-1">
                <Text className="font-bold text-on-surface mb-2">Algebraic Expressions</Text>
                <View className="w-full h-2 bg-surface-variant rounded-full overflow-hidden">
                  <View className="h-full bg-primary w-[100%]" />
                </View>
              </View>
              <View className="w-8 h-8 rounded-full bg-green-100 items-center justify-center ml-2">
                <MaterialIcons name="check" size={16} color="#4caf50" />
              </View>
            </TouchableOpacity>

            {/* Topic 2 */}
            <TouchableOpacity 
              className="flex-row items-center p-4 bg-white rounded-xl border-2 border-primary-container shadow-sm shadow-primary/20"
              onPress={() => router.push('/skill-tree')}
            >
              <View className="w-12 h-12 bg-primary-fixed rounded-xl items-center justify-center mr-4">
                <FontAwesome5 name="project-diagram" size={20} color="#0061a5" />
              </View>
              <View className="flex-1">
                <Text className="font-bold text-primary mb-2">Systems of Equations</Text>
                <View className="w-full h-2 bg-surface-variant rounded-full overflow-hidden">
                  <View className="h-full bg-primary w-[80%]" />
                </View>
              </View>
            </TouchableOpacity>

            {/* Topic 3 */}
            <View className="flex-row items-center p-4 bg-surface-container-lowest rounded-xl border border-surface-variant opacity-60">
              <View className="w-12 h-12 bg-surface-container-high rounded-xl items-center justify-center mr-4">
                <MaterialIcons name="lock" size={24} color="#707884" />
              </View>
              <View className="flex-1">
                <Text className="font-bold text-on-surface-variant mb-2">Polynomials</Text>
                <View className="w-full h-2 bg-surface-variant rounded-full overflow-hidden">
                  <View className="h-full bg-surface-variant w-[0%]" />
                </View>
              </View>
            </View>

          </View>
        </View>

        {/* Locked Grade 9 */}
        <View className="bg-surface-variant/30 rounded-2xl p-6 mb-4 flex-row items-center border border-outline-variant/30 opacity-70">
          <View className="flex-1">
            <Text className="text-lg font-bold text-on-surface-variant mb-1">Grade 9</Text>
            <Text className="text-on-surface-variant">Advanced Algebra & Trigonometry</Text>
          </View>
          <View className="w-14 h-14 bg-surface-container rounded-full items-center justify-center">
            <MaterialIcons name="lock" size={28} color="#707884" />
          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

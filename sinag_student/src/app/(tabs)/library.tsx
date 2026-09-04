import React, { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import api from '../../lib/api';

type Module = {
  id: string;
  name: string;
  skill_name: string;
  due_date: string | null;
  problems: { id: string }[];
};

type ModuleLibrary = {
  class_id: string;
  class_name: string;
  grade_level: number;
  modules: Module[];
};

export default function LibraryScreen() {
  const router = useRouter();
  const [library, setLibrary] = useState<ModuleLibrary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadModules = useCallback(async (refresh = false) => {
    refresh ? setRefreshing(true) : setLoading(true);
    setError('');
    try {
      const response = await api.get<ModuleLibrary>('/classes/my-modules/');
      setLibrary(response.data);
    } catch (requestError: any) {
      setLibrary(null);
      setError(requestError.response?.data?.error || 'Unable to load your modules.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    loadModules();
  }, [loadModules]));

  return (
    <SafeAreaView className="flex-1 bg-surface-bright">
      <View className="px-5 pt-8 pb-4">
        <Text className="text-3xl font-black text-on-surface mb-2 tracking-tighter">Module Library</Text>
        <Text className="text-base text-on-surface-variant">
          {library ? `Grade ${library.grade_level} modules for ${library.class_name}` : 'Modules assigned to your class.'}
        </Text>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#0061a5" />
          <Text className="text-on-surface-variant mt-3">Loading your grade modules...</Text>
        </View>
      ) : error ? (
        <View className="flex-1 items-center justify-center px-8">
          <MaterialIcons name="menu-book" size={64} color="#9ca3af" />
          <Text className="text-lg font-bold text-on-surface text-center mt-4">{error}</Text>
          <TouchableOpacity onPress={() => loadModules()} className="mt-5 bg-primary px-6 py-3 rounded-full">
            <Text className="text-white font-bold">Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          className="flex-1 px-5"
          contentContainerStyle={{ paddingBottom: 100 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadModules(true)} />}
        >
          <View className="bg-primary rounded-3xl p-6 mb-5 flex-row items-center">
            <View className="flex-1">
              <Text className="text-white/80 text-xs font-bold uppercase tracking-widest">Your current grade</Text>
              <Text className="text-white text-3xl font-black mt-1">Grade {library?.grade_level}</Text>
              <Text className="text-white/80 mt-1">{library?.class_name}</Text>
            </View>
            <View className="w-16 h-16 rounded-full bg-white/20 items-center justify-center">
              <MaterialIcons name="school" size={34} color="#ffffff" />
            </View>
          </View>

          {library?.modules.length === 0 ? (
            <View className="bg-white rounded-3xl p-8 items-center border border-surface-variant">
              <MaterialIcons name="hourglass-empty" size={48} color="#707884" />
              <Text className="text-lg font-bold text-on-surface mt-4">No modules yet</Text>
              <Text className="text-on-surface-variant text-center mt-2">
                Your teacher has not published any Grade {library.grade_level} modules yet.
              </Text>
            </View>
          ) : (
            <View className="gap-4">
              {library?.modules.map((module, index) => (
                <TouchableOpacity
                  key={module.id}
                  className="bg-white rounded-2xl p-5 flex-row items-center border border-primary-container/30"
                  onPress={() => router.push({ pathname: '/skill-tree', params: { questId: module.id } } as any)}
                >
                  <View className="w-12 h-12 bg-primary-fixed rounded-xl items-center justify-center mr-4">
                    <MaterialIcons name={index === 0 ? 'play-arrow' : 'calculate'} size={26} color="#0061a5" />
                  </View>
                  <View className="flex-1">
                    <Text className="font-black text-on-surface text-base">{module.name}</Text>
                    <Text className="text-on-surface-variant text-sm mt-1">{module.skill_name}</Text>
                    <Text className="text-primary text-xs font-bold mt-2">
                      {module.problems.length} problem{module.problems.length === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={26} color="#707884" />
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

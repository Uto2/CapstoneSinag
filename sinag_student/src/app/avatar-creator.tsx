import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, TextInput, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../context/AuthContext';

const avatars = [
  { id: 'knight', name: 'Knight', icon: 'shield-alt' },
  { id: 'scholar', name: 'Scholar', icon: 'book-open' },
  { id: 'mage', name: 'Mage', icon: 'magic' },
  { id: 'explorer', name: 'Explorer', icon: 'compass' },
];

export default function AvatarCreatorScreen() {
  const router = useRouter();
  const { user } = useAuth();
  
  const [selectedAvatar, setSelectedAvatar] = useState('knight');
  const [heroName, setHeroName] = useState(user?.first_name ? `${user.first_name} ${user.last_name || ''}` : '');

  const handleSave = () => {
    // In a real app, hit an API to save this to the User profile
    router.back();
  };

  return (
    <SafeAreaView className="flex-1 bg-surface-bright">
      
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-4 bg-transparent z-20">
        <TouchableOpacity onPress={() => router.back()} className="p-2 rounded-full bg-surface-container-high border border-surface-variant">
          <MaterialIcons name="close" size={24} color="#0061a5" />
        </TouchableOpacity>
        <Text className="text-xl font-black text-on-surface flex-1 text-center mr-10 uppercase tracking-widest">Avatar Creator</Text>
      </View>

      <ScrollView className="flex-1 px-5 pt-6" contentContainerStyle={{ paddingBottom: 100 }}>
        
        <View className="items-center mb-8">
          <Text className="text-3xl font-black text-primary mb-2 text-center tracking-tighter">Choose Your Class</Text>
          <Text className="text-on-surface-variant text-center px-4">
            Select the avatar that best represents your learning style in the Math Realms.
          </Text>
        </View>

        {/* Avatar Grid */}
        <View className="flex-row flex-wrap justify-between gap-y-6 mb-10">
          {avatars.map((avatar) => {
            const isActive = selectedAvatar === avatar.id;
            return (
              <TouchableOpacity
                key={avatar.id}
                onPress={() => setSelectedAvatar(avatar.id)}
                className={`w-[47%] bg-surface-container-lowest rounded-2xl p-4 items-center justify-center border-2 ${
                  isActive ? 'border-primary shadow-lg shadow-primary/30' : 'border-surface-variant opacity-70'
                }`}
              >
                <View className={`w-20 h-20 rounded-full items-center justify-center mb-3 ${
                  isActive ? 'bg-primary-container' : 'bg-surface-container-high'
                }`}>
                  <FontAwesome5 
                    name={avatar.icon} 
                    size={32} 
                    color={isActive ? '#0061a5' : '#707884'} 
                  />
                </View>
                <Text className={`font-bold uppercase tracking-wider ${isActive ? 'text-primary' : 'text-on-surface-variant'}`}>
                  {avatar.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Hero Name Input */}
        <View className="mb-10">
          <Text className="font-bold text-lg text-on-surface mb-4">Hero Name</Text>
          <View className="relative justify-center">
            <View className="absolute left-4 z-10">
              <MaterialIcons name="edit" size={20} color="#707884" />
            </View>
            <TextInput
              className="w-full bg-surface-variant/30 pl-12 pr-4 py-4 rounded-xl border border-surface-variant font-bold text-lg text-on-surface"
              placeholder="Enter Hero Name..."
              placeholderTextColor="#707884"
              value={heroName}
              onChangeText={setHeroName}
            />
          </View>
        </View>

      </ScrollView>

      {/* Action Footer */}
      <View className="absolute bottom-0 w-full p-5 bg-white border-t border-surface-container-highest z-20 pb-8">
        <TouchableOpacity 
          className="w-full bg-primary py-4 rounded-full flex-row justify-center items-center shadow-lg shadow-primary/30"
          onPress={handleSave}
        >
          <Text className="text-white font-bold text-lg mr-2 uppercase tracking-widest">Begin Adventure</Text>
          <MaterialIcons name="arrow-forward" size={24} color="#ffffff" />
        </TouchableOpacity>
      </View>

    </SafeAreaView>
  );
}

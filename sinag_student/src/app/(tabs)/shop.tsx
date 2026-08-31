import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';

const categories = ['All Items', 'Avatar Cosmetics', 'Profile Banners', 'Power-ups'];

const shopItems = [
  {
    id: 1,
    category: 'Cosmetic',
    name: 'Neon Glasses',
    description: 'Stand out in the leaderboard.',
    price: 50,
    icon: 'glasses',
    color: '#00e5ff',
    bg: '#e0f7fa'
  },
  {
    id: 2,
    category: 'Banner',
    name: 'Cyberpunk City',
    description: 'Epic profile backdrop.',
    price: 100,
    icon: 'image',
    color: '#d500f9',
    bg: '#f3e5f5'
  },
  {
    id: 3,
    category: 'Power-up',
    name: 'Streak Freeze',
    description: 'Protect your login streak for one day.',
    price: 200,
    icon: 'snowflake',
    color: '#0061a5',
    bg: '#e1f5fe'
  },
  {
    id: 4,
    category: 'Cosmetic',
    name: 'Golden Crown',
    description: 'Only for the true math kings and queens.',
    price: 500,
    icon: 'crown',
    color: '#ffc107',
    bg: '#fff8e1'
  }
];

export default function ShopScreen() {
  const { user } = useAuth();
  const [activeCategory, setActiveCategory] = useState('All Items');

  return (
    <SafeAreaView className="flex-1 bg-surface-bright">
      
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-4">
        <View className="flex-row items-center gap-3">
          <View className="w-10 h-10 rounded-full bg-secondary-container items-center justify-center border-2 border-surface">
            <MaterialIcons name="person" size={24} color="#0061a5" />
          </View>
          <Text className="text-2xl font-black tracking-tighter text-primary">SINAG</Text>
        </View>
        <View className="flex-row items-center gap-2 bg-surface-container-high px-3 py-1.5 rounded-full shadow-sm">
          <Text className="font-bold text-lg text-on-surface">150</Text>
          <MaterialIcons name="monetization-on" size={20} color="#f96800" />
        </View>
      </View>

      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
        
        {/* Page Header */}
        <View className="px-5 mb-8 text-center items-center pt-4">
          <Text className="text-3xl font-black text-on-surface mb-2 tracking-tighter">The Reward Shop</Text>
          <Text className="text-base text-on-surface-variant text-center max-w-xs">
            Spend your hard-earned coins on exclusive items to customize your experience!
          </Text>
        </View>

        {/* Categories */}
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          className="mb-8 pl-5"
          contentContainerStyle={{ paddingRight: 40 }}
        >
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat}
              onPress={() => setActiveCategory(cat)}
              className={`mr-3 px-5 py-2 rounded-full border ${
                activeCategory === cat 
                  ? 'bg-primary border-primary shadow-sm' 
                  : 'bg-surface-container border-outline-variant/30'
              }`}
            >
              <Text className={`font-bold text-sm ${
                activeCategory === cat ? 'text-white' : 'text-on-surface-variant'
              }`}>{cat}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Shop Grid */}
        <View className="px-5 flex-row flex-wrap justify-between gap-y-4">
          {shopItems.map((item) => (
            <View key={item.id} className="w-[48%] bg-white rounded-2xl overflow-hidden border border-surface-variant shadow-sm mb-4">
              
              {/* Top Tag */}
              <View className="absolute top-2 left-2 z-10">
                <View className="bg-tertiary-container px-2 py-0.5 rounded-full shadow-sm opacity-90">
                  <Text className="text-[10px] font-bold text-tertiary uppercase tracking-wider">{item.category}</Text>
                </View>
              </View>

              {/* Item Graphic */}
              <View className="aspect-square items-center justify-center p-4 relative" style={{ backgroundColor: item.bg }}>
                <FontAwesome5 name={item.icon} size={48} color={item.color} />
              </View>

              {/* Item Details */}
              <View className="p-3 flex-1 justify-between">
                <View className="mb-3">
                  <Text className="font-bold text-sm text-on-surface mb-1" numberOfLines={1}>{item.name}</Text>
                  <Text className="text-xs text-on-surface-variant" numberOfLines={2}>{item.description}</Text>
                </View>

                <TouchableOpacity className="w-full py-2 bg-surface-container-high rounded-full flex-row items-center justify-center border border-surface-variant">
                  <Text className="font-bold text-primary mr-1.5">{item.price}</Text>
                  <MaterialIcons name="monetization-on" size={16} color="#f96800" />
                </TouchableOpacity>
              </View>

            </View>
          ))}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

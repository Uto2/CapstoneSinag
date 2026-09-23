import React, { useCallback, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Image, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';

const islands = [
  { name: 'Dark World', image: require('../../../assets/images/skill-tree/1darkISLAND.png') },
  { name: 'Crystal Cavern', image: require('../../../assets/images/skill-tree/2upperDarkISLAND.png') },
  { name: 'Enchanted Forest', image: require('../../../assets/images/skill-tree/3natureISLAND.png') },
  { name: 'Mountain Highlands', image: require('../../../assets/images/skill-tree/4mineralISLAND.png') },
  { name: 'Frost Peak', image: require('../../../assets/images/skill-tree/5iceISLAND.png') },
  { name: 'Sky Islands', image: require('../../../assets/images/skill-tree/6skyISLAND.png') },
  { name: 'Celestial Moon Temple', image: require('../../../assets/images/skill-tree/7moonISLAND.png') },
  { name: 'Sun Apex', image: require('../../../assets/images/skill-tree/8sunISLAND.png') },
];

// Sampled from the background so the header follows the illustrated atmosphere.
const atmosphere: number[][] = require('../../../assets/images/skill-tree/journey-palette.json');

function headerAtmosphere(position: number) {
  const t = Math.max(0, Math.min(1, position));
  const index = atmosphere.findIndex((stop, i) => i > 0 && t <= stop[0]);
  const upper = atmosphere[index < 0 ? atmosphere.length - 1 : index];
  const lower = atmosphere[Math.max(0, (index < 0 ? atmosphere.length - 1 : index) - 1)];
  const fraction = (t - lower[0]) / (upper[0] - lower[0]);
  const blend = fraction * fraction * (3 - 2 * fraction);
  const rgb = lower.slice(1).map((value, channel) => Math.round(value + (upper[channel + 1] - value) * blend));
  return { background: `rgb(${rgb.join(',')})`, dark: (rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114) < 145 };
}

export default function SkillTreeScreen() {
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const startedAtBottom = useRef(false);
  const [atmospherePosition, setAtmospherePosition] = useState(1);
  const [isFocused, setIsFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setIsFocused(true);
    return () => setIsFocused(false);
  }, []));
  const headerTheme = headerAtmosphere(atmospherePosition);
  const foreground = headerTheme.dark ? '#F7EEFF' : '#493715';
  const { width } = useWindowDimensions();
  const mapWidth = Math.min(width, 540);
  const islandSize = Math.min(mapWidth * 0.72, 330);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: headerTheme.background }]} edges={['top', 'left', 'right']}>
      {isFocused && <StatusBar style={headerTheme.dark ? 'light' : 'dark'} />}
      <View style={[styles.header, { backgroundColor: headerTheme.background, borderBottomWidth: 0 }]}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={[styles.back, { backgroundColor: headerTheme.dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.45)' }]}>
          <MaterialIcons name="arrow-back" size={24} color={foreground} />
        </TouchableOpacity>
        <View style={styles.heading}>
          <Text style={[styles.title, { color: foreground }]}>SKILL TREE</Text>
          <Text style={[styles.subtitle, { color: foreground, opacity: 0.8 }]}>From darkness to sunlight</Text>
        </View>
        <MaterialIcons name="wb-sunny" size={28} color={headerTheme.dark ? '#F5DC88' : '#926113'} />
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.map}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => {
          const { contentOffset, contentSize } = nativeEvent;
          if (contentSize.height > 0) setAtmospherePosition(contentOffset.y / contentSize.height);
        }}
        onContentSizeChange={() => {
          if (!startedAtBottom.current) {
            scrollRef.current?.scrollToEnd({ animated: false });
            startedAtBottom.current = true;
          }
        }}
      >
        <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false}>
        <Image
          source={require('../../../assets/images/skill-tree/journey-background-fantasy.png')}
          style={{ width: '100%', height: '100%' }}
          // Preserve scenery proportions across the tall map; crop the busy edges.
          resizeMode="cover"
          resizeMethod="scale"
          accessible={false}
        />
        </View>
        <View style={styles.destination}>
          <MaterialIcons name="wb-sunny" size={24} color="#A9670C" />
          <Text style={styles.destinationText}>REACH THE LIGHT</Text>
        </View>

        {[...islands].reverse().map((island, index) => {
          const number = islands.length - index;
          const offset = (index % 2 === 0 ? 1 : -1) * mapWidth * 0.09;
          return (
            <View key={island.name} style={{ width: mapWidth, alignItems: 'center' }}>
              <View style={[styles.island, { transform: [{ translateX: offset }] }]}>
                <Image source={island.image} style={{ width: islandSize, height: islandSize }} resizeMode="contain" accessibilityLabel={island.name} />
                <View style={styles.label}>
                  <View style={styles.number}><Text style={styles.numberText}>{number}</Text></View>
                  <Text style={styles.islandName}>{island.name}</Text>
                </View>
                {number === 1 && (
                  <TouchableOpacity accessibilityRole="button" style={styles.start} onPress={() => router.push('/quest/lesson')}>
                    <Text style={styles.startText}>Start your journey</Text>
                    <MaterialIcons name="arrow-forward" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                )}
              </View>
              {number > 1 && (
                <View style={styles.trail} pointerEvents="none">
                  {[0, 1, 2, 3, 4].map((dot) => (
                    <View key={dot} style={[styles.dot, { transform: [{ translateX: offset * (1 - dot / 2) }] }]} />
                  ))}
                </View>
              )}
            </View>
          );
        })}

        <View style={styles.beginning}>
          <MaterialIcons name="keyboard-double-arrow-up" size={26} color="#F5DC88" />
          <Text style={styles.beginningText}>Your journey begins here</Text>
          <Text style={[styles.subtitle, { color: '#D6CCE9' }]}>Explore the islands above</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF4BF' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, backgroundColor: '#FFF4BF', borderBottomWidth: 1, borderBottomColor: '#EDDCA0' },
  back: { padding: 10, backgroundColor: '#FFFBEA', borderRadius: 24 },
  heading: { flex: 1, alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '900', letterSpacing: 2, color: '#634717' },
  subtitle: { fontSize: 12, color: '#856B35', marginTop: 4 },
  map: { alignItems: 'center', paddingTop: 28, paddingBottom: 120 },
  destination: { alignItems: 'center', gap: 8, marginBottom: 12 },
  destinationText: { fontSize: 12, letterSpacing: 3, fontWeight: '800', color: '#986813' },
  island: { alignItems: 'center' },
  label: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#FFFCED', borderWidth: 1, borderColor: '#E8D28D', borderRadius: 24, paddingVertical: 7, paddingLeft: 7, paddingRight: 16 },
  number: { width: 27, height: 27, borderRadius: 14, backgroundColor: '#F5DC88', alignItems: 'center', justifyContent: 'center' },
  numberText: { fontSize: 13, fontWeight: '900', color: '#735016' },
  islandName: { fontSize: 15, fontWeight: '800', color: '#634717' },
  trail: { height: 104, justifyContent: 'space-evenly', alignItems: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#CDA751' },
  start: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, backgroundColor: '#7350A2', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 24 },
  startText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  beginning: { alignItems: 'center', marginTop: 20 },
  beginningText: { color: '#FFF0BE', fontSize: 14, fontWeight: '700', marginTop: 4 },
});

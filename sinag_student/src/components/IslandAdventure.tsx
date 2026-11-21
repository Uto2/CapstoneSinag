import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Image, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Switch, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialIcons } from '@expo/vector-icons';
import Svg, { Ellipse, Path } from 'react-native-svg';
import { useFocusEffect } from 'expo-router';
import TermStrip, { TermRelease } from './TermStrip';
import { topicTitle } from '../lib/topicTitle';
import { masteryPresentation, MasteryStatus } from '../lib/masteryPresentation';
import { TOPIC_ISLANDS } from '../lib/topicIslands';

type Topic = {
  id: string; name: string; display_name?: string; term_number: number;
  week_label?: string; week_start?: number | null; islandIndex: number;
  stars: number; mastery_p: number | null; mastery_status?: MasteryStatus;
  is_locked: boolean; completedModules: number; totalModules: number;
  modules: { is_locked: boolean; is_complete: boolean; completed_items: number }[];
};

export function adventureAction(topic: Topic): 'LOCKED' | 'REPLAY' | 'CONTINUE' | 'PLAY' {
  if (topic.is_locked || (topic.modules.length > 0 && topic.modules.every(m => m.is_locked))) return 'LOCKED';
  if (topic.totalModules > 0 && topic.completedModules === topic.totalModules) return 'REPLAY';
  if (topic.completedModules > 0 || topic.modules.some(m => m.completed_items > 0)) return 'CONTINUE';
  return 'PLAY';
}

export default function IslandAdventure<T extends Topic>({ topics, grade, terms, selectedTerm, onTerm, onDetails, onPlay, onRefresh, refreshing, error }: {
  topics: T[]; grade?: number; terms?: TermRelease[]; selectedTerm: number | null;
  onTerm: (term: number | null) => void; onDetails: (topic: T) => void; onPlay: (topic: T) => void;
  onRefresh: () => void; refreshing: boolean; error: string;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [motion, setMotion] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const float = useRef(new Animated.Value(0)).current;
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const { height, width } = useWindowDimensions();
  const index = Math.max(0, topics.findIndex(t => t.id === selectedId));
  const topic = topics[index];
  const chapter = topics.filter(t => t.term_number === topic?.term_number);
  const chapterIndex = chapter.findIndex(t => t.id === topic?.id);
  const progressStart = Math.max(0, Math.min(chapterIndex - 2, chapter.length - 5));
  const earnedStars = topics.reduce((sum, t) => sum + t.stars, 0);
  const compact = height < 740;
  const navigate = (delta: number) => {
    const next = topics[index + delta];
    if (next) setSelectedId(next.id);
  };
  const gesture = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) > 45) navigate(g.dx < 0 ? 1 : -1); },
  });

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReducedMotion(value); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    if (!motion || reducedMotion || !focused) { float.setValue(0); return; }
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: 1, duration: 2200, useNativeDriver: true, isInteraction: false }),
      Animated.timing(float, { toValue: 0, duration: 2200, useNativeDriver: true, isInteraction: false }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [float, motion, reducedMotion, focused]);

  return <View style={s.screen}>
    <LinearGradient colors={['#B8DDEB', '#75C9D4', '#A8E0D3', '#FFF0CF']} style={StyleSheet.absoluteFill} />
    <Svg pointerEvents="none" accessible={false} width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
      {[100, 240, 390, 530, 660, 740].map((y, i) => <Path key={y} d={`M -30 ${y} Q 75 ${y-30} 180 ${y} T 430 ${y}`} fill="none" stroke="#F1FFFA" strokeWidth={i % 2 ? 2 : 4} opacity={0.35} />)}
      <Ellipse cx={50} cy={170} rx={45} ry={6} fill="#F4FFEF" opacity={0.3} />
      <Ellipse cx={360} cy={470} rx={60} ry={8} fill="#F4FFEF" opacity={0.3} />
    </Svg>
    <View style={s.topBar}>
      <View style={s.brand}><MaterialIcons name="explore" size={20} color="#793750" /><Text style={s.brandText}>SINAG<Text style={s.grade}> / GRADE {grade ?? '—'}</Text></Text></View>
      <View style={s.starWallet} accessibilityLabel={`${earnedStars} topic stars earned`}><MaterialIcons name="star" size={20} color="#B9790B" /><Text style={s.walletText}>{earnedStars}</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Adventure settings" onPress={() => setSettings(true)} style={s.settings}><MaterialIcons name="settings" size={23} color="#FFF4DB" /></Pressable>
    </View>
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error} Showing saved progress.</Text>}
      {topic ? <>
        <Text style={s.overline}>YOUR LEARNING ADVENTURE</Text>
        <Text style={s.chapter}>CHAPTER {topic.term_number}</Text>
        <View style={s.progressRow} accessibilityLabel={`Topic ${chapterIndex + 1} of ${chapter.length} in this trimester`}>
          {progressStart > 0 && <Text style={s.ellipsis}>···</Text>}
          {chapter.slice(progressStart, progressStart + 5).map((node, i) => <React.Fragment key={node.id}>
            {i > 0 && <View style={s.connector} />}
            <Pressable accessibilityRole="button" accessibilityLabel={`Topic ${progressStart + i + 1}: ${topicTitle(node.display_name || node.name)}`} accessibilityState={{ selected: node.id === topic.id }} onPress={() => setSelectedId(node.id)} style={[s.dot, node.stars === 3 && s.dotComplete, node.id === topic.id && s.dotSelected]}>
              {node.stars === 3 ? <MaterialIcons name="check" size={20} color="#FFF" /> : node.is_locked ? <MaterialIcons name="lock" size={15} color="#79546D" /> : <Text style={s.dotText}>{progressStart + i + 1}</Text>}
            </Pressable>
          </React.Fragment>)}
          {progressStart + 5 < chapter.length && <Text style={s.ellipsis}>···</Text>}
        </View>
        <Text style={s.chapterMeta}>Trimester {topic.term_number} · Island {chapterIndex + 1} of {chapter.length}</Text>
        <View style={[s.islandStage, { height: Math.min(compact ? 240 : 340, width * 0.82) }]} {...gesture.panHandlers}>
          <View pointerEvents="none" style={s.islandShadow} />
          <Animated.View pointerEvents="none" style={[s.sparkle, { left: '17%', top: '15%', opacity: float.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }]}><MaterialIcons name="auto-awesome" size={25} color="#FFF3AC" /></Animated.View>
          <Animated.View pointerEvents="none" style={[s.sparkle, { right: '14%', bottom: '23%', opacity: float.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }) }]}><MaterialIcons name="auto-awesome" size={18} color="#FFF9D7" /></Animated.View>
          <Animated.View style={[s.islandArt, { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -9] }) }] }]}>
            <Image source={TOPIC_ISLANDS[topic.islandIndex % TOPIC_ISLANDS.length]} resizeMode="contain" style={s.image} accessibilityLabel={`Island for ${topicTitle(topic.display_name || topic.name)}`} />
          </Animated.View>
          <Pressable accessibilityRole="button" accessibilityLabel="Previous island" disabled={index === 0} accessibilityState={{ disabled: index === 0 }} onPress={() => navigate(-1)} style={[s.arrow, { left: 0 }, index === 0 && s.disabled]}><MaterialIcons name="chevron-left" size={32} color="#FFF4DB" /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Next island" disabled={index === topics.length - 1} accessibilityState={{ disabled: index === topics.length - 1 }} onPress={() => navigate(1)} style={[s.arrow, { right: 0 }, index === topics.length - 1 && s.disabled]}><MaterialIcons name="chevron-right" size={32} color="#FFF4DB" /></Pressable>
        </View>
        <View style={s.topicCard} accessibilityLiveRegion="polite">
          <Text style={s.week}>{topic.week_label || (topic.week_start ? `Week ${topic.week_start}` : `Topic ${chapterIndex + 1}`)}</Text>
          <Text style={[s.topicTitle, compact && { fontSize: 19 }]}>{topicTitle(topic.display_name || topic.name)}</Text>
          <View style={s.stars} accessibilityLabel={`${topic.stars} of 3 stars`}>
            {[1, 2, 3].map(n => <MaterialIcons key={n} name={topic.stars >= n ? 'star' : 'star-border'} size={n === 2 ? 29 : 24} color={topic.stars >= n ? '#EBA51A' : '#BFA77C'} />)}
          </View>
          <View style={s.metrics}>
            <Text style={s.metric}><MaterialIcons name="menu-book" size={15} /> {topic.completedModules}/{topic.totalModules} lessons</Text>
            <Text style={s.metric}>{masteryPresentation(topic.mastery_p, topic.mastery_status).label} mastery</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => onDetails(topic)} style={s.details}><Text style={s.detailsText}>Lessons & requirements <MaterialIcons name="chevron-right" size={14} /></Text></Pressable>
        </View>
      </> : <View style={s.empty}><MaterialIcons name="explore" size={64} color="#793750" /><Text style={s.topicTitle}>New adventures ahead</Text><Text style={s.chapterMeta}>No topics in this trimester yet. Choose another chapter in settings.</Text></View>}
    </ScrollView>
    <View style={s.footer}>
      <Text style={s.hint}>{topic ? 'Swipe the island or use the arrows to explore' : 'Your next learning adventure starts here'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={topic ? `${adventureAction(topic)}: ${topicTitle(topic.display_name || topic.name)}` : 'No topic available'} accessibilityState={{ disabled: !topic || adventureAction(topic) === 'LOCKED' }} disabled={!topic || adventureAction(topic) === 'LOCKED'} onPress={() => topic && onPlay(topic)} style={({ pressed }) => [s.playBorder, (!topic || adventureAction(topic) === 'LOCKED') && s.playLocked, pressed && { transform: [{ translateY: 3 }] }]}>
        <LinearGradient colors={topic && adventureAction(topic) !== 'LOCKED' ? ['#FFF48A', '#FFD143', '#F7A423'] : ['#E6DCD0', '#C3B4C5']} style={s.playFace}>
          <View style={s.buttonShine} />
          <MaterialIcons name={!topic || adventureAction(topic) === 'LOCKED' ? 'lock' : adventureAction(topic) === 'REPLAY' ? 'replay' : 'play-arrow'} size={30} color="#713345" />
          <Text style={s.playText}>{topic ? adventureAction(topic) : 'PLAY'}</Text>
        </LinearGradient>
      </Pressable>
    </View>
    <Modal visible={settings} transparent animationType="fade" onRequestClose={() => setSettings(false)}>
      <View style={s.modalBackdrop}>
        <Pressable accessibilityLabel="Close settings" onPress={() => setSettings(false)} style={StyleSheet.absoluteFill} />
        <View style={s.modalCard}>
          <View style={s.modalHeader}><Text style={s.topicTitle}>Adventure settings</Text><Pressable accessibilityRole="button" accessibilityLabel="Close settings" onPress={() => setSettings(false)} style={s.close}><MaterialIcons name="close" size={24} color="#65334E" /></Pressable></View>
          <TermStrip terms={terms} selected={selectedTerm} onSelect={term => { setSelectedId(null); onTerm(term); setSettings(false); }} />
          <View style={s.modalHeader}><Text style={s.metric}>Island animations</Text><Switch accessibilityLabel="Island animations" value={motion && !reducedMotion} disabled={reducedMotion} onValueChange={setMotion} trackColor={{ true: '#7A4265' }} /></View>
          {reducedMotion && <Text style={s.hint}>Reduced motion follows your device settings.</Text>}
          <Pressable accessibilityRole="button" disabled={refreshing} onPress={onRefresh} style={s.refresh}><Text style={s.detailsText}>{refreshing ? 'Refreshing…' : 'Refresh learning progress'}</Text></Pressable>
        </View>
      </View>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  brand: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center' },
  brandText: { color: '#66324D', fontWeight: '900', fontSize: 17 }, grade: { fontSize: 10, letterSpacing: 1 },
  starWallet: { flexDirection: 'row', gap: 4, alignItems: 'center', backgroundColor: '#FFF2CF', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, borderWidth: 2, borderColor: '#EBC775' },
  walletText: { color: '#713345', fontWeight: '900', fontSize: 16 },
  settings: { width: 44, height: 44, borderRadius: 16, backgroundColor: '#78466A', borderWidth: 2, borderColor: '#A67B9C', alignItems: 'center', justifyContent: 'center' },
  content: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 18, paddingBottom: 10 },
  overline: { fontSize: 10, fontWeight: '800', letterSpacing: 2, color: '#477C87', marginTop: 4 },
  chapter: { fontSize: 28, fontWeight: '900', color: '#63334E', letterSpacing: 1, textShadowColor: '#FFF8E3', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  progressRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  dot: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: '#9A829C', backgroundColor: '#DADEE9', justifyContent: 'center', alignItems: 'center' },
  dotSelected: { borderColor: '#754166', borderWidth: 3, backgroundColor: '#FFE28A', transform: [{ scale: 1.1 }] },
  dotComplete: { backgroundColor: '#56AC97', borderColor: '#308F80' }, dotText: { color: '#63334E', fontWeight: '900' },
  connector: { width: 16, height: 5, backgroundColor: '#9B8DB1' }, ellipsis: { color: '#78466A', paddingHorizontal: 6 },
  chapterMeta: { fontSize: 11, color: '#3F6A73', marginTop: 7, textAlign: 'center', fontWeight: '600' },
  islandStage: { width: '100%', maxWidth: 520, justifyContent: 'center', alignItems: 'center', marginVertical: 5 },
  islandArt: { width: '86%', height: '100%' }, image: { width: '100%', height: '100%' },
  islandShadow: { position: 'absolute', bottom: '3%', width: '58%', height: 24, borderRadius: 100, backgroundColor: '#387D8C', opacity: 0.16 },
  sparkle: { position: 'absolute' },
  arrow: { position: 'absolute', top: '45%', width: 44, height: 48, backgroundColor: '#86557C', borderWidth: 2, borderColor: '#B998B2', borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 5 },
  disabled: { opacity: 0.3 },
  topicCard: { width: '100%', maxWidth: 480, backgroundColor: '#FFFAEB', borderRadius: 25, borderWidth: 2, borderColor: '#ECC777', paddingHorizontal: 18, paddingTop: 12, paddingBottom: 5, shadowColor: '#427E7F', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.14, shadowRadius: 10, elevation: 3 },
  week: { fontSize: 11, color: '#965D69', fontWeight: '800', textAlign: 'center', letterSpacing: 1 },
  topicTitle: { fontSize: 22, fontWeight: '900', color: '#582D43', textAlign: 'center', marginTop: 4 },
  stars: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginVertical: 5 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, justifyContent: 'center' },
  metric: { color: '#75415A', fontSize: 12, fontWeight: '700' },
  details: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' }, detailsText: { color: '#7C4968', fontSize: 12, fontWeight: '800' },
  footer: { paddingHorizontal: 28, paddingBottom: 14, paddingTop: 5, alignItems: 'center' },
  hint: { color: '#526F75', fontSize: 10, textAlign: 'center', marginBottom: 8 },
  playBorder: { width: '100%', maxWidth: 420, borderRadius: 22, borderWidth: 4, borderBottomWidth: 8, borderColor: '#744D8D', backgroundColor: '#744D8D', shadowColor: '#4B305C', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.28, shadowRadius: 0, elevation: 5 },
  playLocked: { borderColor: '#907F95' },
  playFace: { minHeight: 60, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 2, borderColor: '#FFDF75' },
  playText: { fontSize: 28, color: '#713345', fontWeight: '900', letterSpacing: 1, textShadowColor: '#FFF8C9', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  buttonShine: { position: 'absolute', top: 6, left: 10, height: 6, width: 22, borderRadius: 5, backgroundColor: '#FFF9C5' },
  error: { color: '#7A304A', backgroundColor: '#FFF4DB', padding: 10, borderRadius: 10, fontSize: 12 },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalBackdrop: { flex: 1, backgroundColor: '#2C203A88', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#FFFAEB', borderRadius: 24, padding: 14, borderWidth: 2, borderColor: '#EBC775', maxWidth: 520, width: '100%', alignSelf: 'center' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  close: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  refresh: { alignItems: 'center', padding: 16, backgroundColor: '#F3E5CD', borderRadius: 14, marginTop: 12 },
});

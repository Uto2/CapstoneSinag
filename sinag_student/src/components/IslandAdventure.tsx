import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Image, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Switch, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialIcons } from '@expo/vector-icons';
import Svg, { Ellipse, Path } from 'react-native-svg';
import { useFocusEffect } from 'expo-router';
import { TermRelease } from './TermStrip';
import { topicTitle } from '../lib/topicTitle';
import { masteryPresentation, MasteryStatus } from '../lib/masteryPresentation';
import { TOPIC_ISLANDS, prefetchIslandAssets } from '../lib/topicIslands';

type Topic = {
  id: string; name: string; display_name?: string; term_number: number;
  week_label?: string; week_start?: number | null; islandIndex: number;
  stars: number; mastery_p: number | null; mastery_status?: MasteryStatus;
  is_mastered?: boolean;
  is_locked: boolean; completedModules: number; totalModules: number;
  teacher_quiz_completed?: number;
  teacher_quiz_total?: number;
  teacher_quiz_progress_pct?: number;
  has_assigned_quizzes?: boolean;
  has_in_progress_adaptive?: boolean;
  adaptive_unlocked?: boolean;
  adaptive_lock_reason?: string | null;
  adaptive_lock_detail?: string | null;
  is_skipped?: boolean;
  empty_message?: string;
  availability?: { available?: boolean; code?: string | null; detail?: string | null; next_action?: string | null };
  modules: { is_locked: boolean; is_complete: boolean; completed_items: number }[];
};

export function isAdaptiveUnlocked(topic: Topic): boolean {
  if (topic.is_locked) return false;
  if (typeof topic.adaptive_unlocked === 'boolean') return topic.adaptive_unlocked;
  return (
    (topic.teacher_quiz_total ?? 0) > 0 &&
    (topic.teacher_quiz_completed ?? 0) >= (topic.teacher_quiz_total ?? 0)
  );
}

export function adventureAction(topic: Topic): 'LOCKED' | 'PLAY_QUIZ' | 'SKIPPED' | 'MASTERED' | 'RESUME' | 'PLAY' {
  if (topic.is_locked) return 'LOCKED';
  if (!isAdaptiveUnlocked(topic)) {
    return (topic.teacher_quiz_total ?? 0) > 0 ? 'PLAY_QUIZ' : 'SKIPPED';
  }
  if (topic.is_mastered || topic.stars === 3) return 'MASTERED';
  if (topic.has_in_progress_adaptive) return 'RESUME';
  return 'PLAY';
}

export default function IslandAdventure<T extends Topic>({ topics, grade, xp = 0, terms, selectedTerm, onTerm, onDetails, onPlay, error }: {
  topics: T[]; grade?: number; xp?: number; terms?: TermRelease[]; selectedTerm: number | null;
  onTerm: (term: number | null) => void; onDetails: (topic: T) => void; onPlay: (topic: T) => void;
  error: string;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [motion, setMotion] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const float = useRef(new Animated.Value(0)).current;
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const { height, width } = useWindowDimensions();
  const [viewportHeight, setViewportHeight] = useState(0);
  const [headingHeight, setHeadingHeight] = useState(120);
  const [cardHeight, setCardHeight] = useState(160);
  // Reserve measured text space; scroll only when the minimum island cannot fit.
  const stageHeight = Math.max(100, Math.min(520, width * 1.16,
    (viewportHeight || height * 0.6) - headingHeight - cardHeight - 4));
  const index = Math.max(0, topics.findIndex(t => t.id === selectedId));
  const topic = topics[index];
  const topicAction = topic ? adventureAction(topic) : null;
  const adaptiveGated = Boolean(topic && !topic.is_locked && !isAdaptiveUnlocked(topic));
  const playDisabled = !topic || topicAction === 'LOCKED';
  const topicActionLabel = topicAction === 'PLAY_QUIZ' ? 'PLAY' : topicAction;
  const footerButtonText =
    topicAction === 'PLAY_QUIZ'
      ? 'PLAY'
      : topicAction === 'SKIPPED'
        ? 'SKIPPED'
        : topicActionLabel ?? 'PLAY';
  const chapter = topics.filter(t => t.term_number === topic?.term_number);
  const chapterIndex = chapter.findIndex(t => t.id === topic?.id);
  const progressStart = Math.max(0, Math.min(chapterIndex - 2, chapter.length - 5));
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
    if (!topics.length) return;
    const nearby: number[] = [];
    for (const offset of [0, 1, -1, 2]) {
      const candidate = topics[index + offset];
      if (candidate) nearby.push(candidate.islandIndex);
    }
    void prefetchIslandAssets(nearby);
  }, [topics, index]);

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
      <View style={s.brand}><Image source={require('../../../sinag_shared/assets/sinag-symbol.png')} style={{ width: 64, height: 60 }} resizeMode="contain" accessibilityLabel="SINAG Learning" /><Text style={s.grade}>GRADE {grade ?? '—'}</Text></View>
      <View style={s.starWallet} accessibilityLabel={`${xp} experience points`}><MaterialIcons name="stars" size={20} color="#865022" /><Text style={s.walletText}>{xp.toLocaleString()} XP</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Adventure settings" onPress={() => setSettings(true)} style={s.settings}><MaterialIcons name="settings" size={23} color="#FFF4DB" /></Pressable>
    </View>
    <ScrollView style={s.scroller} onLayout={event => setViewportHeight(event.nativeEvent.layout.height)} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.chapterHeader} onLayout={event => setHeadingHeight(event.nativeEvent.layout.height)}>
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error} Showing saved progress.</Text>}
      {topic ? <>
        <Text style={s.chapter}>TERM {topic.term_number}</Text>
        <View style={s.progressRow} accessibilityLabel={`Island ${chapterIndex + 1} of ${chapter.length} in this term`}>
          {progressStart > 0 && <Text style={s.ellipsis}>···</Text>}
          {chapter.slice(progressStart, progressStart + 5).map((node, i) => <React.Fragment key={node.id}>
            {i > 0 && <View style={s.connector} />}
            <Pressable accessibilityRole="button" accessibilityLabel={`Topic ${progressStart + i + 1}: ${topicTitle(node.display_name || node.name)}`} accessibilityState={{ selected: node.id === topic.id }} onPress={() => setSelectedId(node.id)} style={[s.dot, node.stars === 3 && s.dotComplete, node.id === topic.id && s.dotSelected]}>
              {node.stars === 3 ? <MaterialIcons name="check" size={20} color="#FFF" /> : node.is_locked ? <MaterialIcons name="lock" size={15} color="#79546D" /> : <Text style={s.dotText}>{progressStart + i + 1}</Text>}
            </Pressable>
          </React.Fragment>)}
          {progressStart + 5 < chapter.length && <Text style={s.ellipsis}>···</Text>}
        </View>
        <Text style={s.chapterMeta}>Island {chapterIndex + 1} of {chapter.length}</Text>
      </> : null}
      </View>
      {topic ? <>
        <View style={[s.islandStage, { height: stageHeight }]} {...gesture.panHandlers}>
          <Animated.View pointerEvents="none" style={[s.sparkle, { left: '17%', top: '15%', opacity: float.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }]}><MaterialIcons name="auto-awesome" size={25} color="#FFF3AC" /></Animated.View>
          <Animated.View pointerEvents="none" style={[s.sparkle, { right: '14%', bottom: '23%', opacity: float.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }) }]}><MaterialIcons name="auto-awesome" size={18} color="#FFF9D7" /></Animated.View>
          <Animated.View style={[s.islandArt, { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -9] }) }] }]}>
            <Image source={TOPIC_ISLANDS[topic.islandIndex % TOPIC_ISLANDS.length]} resizeMode="contain" fadeDuration={0} style={s.image} accessibilityLabel={`Island for ${topicTitle(topic.display_name || topic.name)}`} />
          </Animated.View>
          <Pressable accessibilityRole="button" accessibilityLabel="Previous island" disabled={index === 0} accessibilityState={{ disabled: index === 0 }} onPress={() => navigate(-1)} style={[s.arrow, { left: 0 }, index === 0 && s.disabled]}><MaterialIcons name="chevron-left" size={32} color="#FFF4DB" /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Next island" disabled={index === topics.length - 1} accessibilityState={{ disabled: index === topics.length - 1 }} onPress={() => navigate(1)} style={[s.arrow, { right: 0 }, index === topics.length - 1 && s.disabled]}><MaterialIcons name="chevron-right" size={32} color="#FFF4DB" /></Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open details for ${topicTitle(topic.display_name || topic.name)}`}
          onPress={() => onDetails(topic)}
          onLayout={event => setCardHeight(event.nativeEvent.layout.height)}
          style={s.topicCard}
          accessibilityLiveRegion="polite"
        >
          <View style={[s.masteryRing, topic.is_locked && s.lockedRing]} accessibilityLabel={topic.is_locked ? 'Topic locked' : topic.is_skipped && (topic.teacher_quiz_total ?? 0) === 0 ? 'Topic skipped' : `${topic.teacher_quiz_progress_pct ?? 0}% quiz progress`}>
            {topic.is_locked ? (
              <MaterialIcons name="lock" size={24} color="#79546D" />
            ) : topic.is_skipped && (topic.teacher_quiz_total ?? 0) === 0 ? (
              <>
                <Text style={s.masteryValue}>SKIP</Text>
                <Text style={s.masteryLabel}>topic</Text>
              </>
            ) : (
              <>
                <Text style={s.masteryValue}>{(topic.teacher_quiz_total ?? 0) > 0 ? `${topic.teacher_quiz_progress_pct ?? 0}%` : '--'}</Text>
                <Text style={s.masteryLabel}>quizzes</Text>
              </>
            )}
          </View>
          <View style={s.cardHeading}>
            <Text numberOfLines={2} style={[s.topicTitle, s.cardTitle]}>{topicTitle(topic.display_name || topic.name)}</Text>
            {topic.is_locked ? (
              <Text numberOfLines={2} style={s.lockedNote}>
                {topic.availability?.detail || 'Complete all quizzes in the previous topic to unlock.'}
              </Text>
            ) : (topic.teacher_quiz_total ?? 0) > 0 ? (
              <View style={s.quizProgressWrap}>
                <Text style={s.metric}>
                  {topic.teacher_quiz_completed ?? 0} of {topic.teacher_quiz_total} quizzes completed
                </Text>
                <View style={s.quizBarTrack}>
                  <View style={[s.quizBarFill, { width: `${Math.min(100, Math.max(0, topic.teacher_quiz_progress_pct ?? 0))}%` }]} />
                </View>
                {adaptiveGated && (
                  <Text style={s.lockedNote}>
                    Finish all quizzes (100%) to unlock Adaptive Quiz &amp; next island.
                  </Text>
                )}
              </View>
            ) : topic.is_skipped ? (
              <Text style={s.metric}>Skipped in progression · Next island unlocked</Text>
            ) : (
              <Text style={s.metric}>{topic.empty_message || 'No quizzes assigned yet'}</Text>
            )}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="View topic details" onPress={() => onDetails(topic)} style={s.cardArrow}><MaterialIcons name="chevron-right" size={28} color="#FFF4DB" /></Pressable>
        </Pressable>
      </> : <View style={s.empty}><MaterialIcons name="explore" size={64} color="#793750" /><Text style={s.topicTitle}>New adventures ahead</Text><Text style={s.chapterMeta}>No topics in this term yet. Choose another term in settings.</Text></View>}
    </ScrollView>
    <View style={s.footer}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={topic ? `${topicActionLabel}: ${topicTitle(topic.display_name || topic.name)}` : 'No topic available'}
        accessibilityState={{ disabled: playDisabled }}
        disabled={playDisabled}
        onPress={() => {
          if (!topic || playDisabled) return;
          if (topicAction === 'PLAY_QUIZ' || topicAction === 'SKIPPED') {
            onDetails(topic);
            return;
          }
          onPlay(topic);
        }}
        style={({ pressed }) => [s.playBorder, playDisabled && s.playLocked, !playDisabled && topicAction === 'MASTERED' && s.playMastered, pressed && { transform: [{ translateY: 3 }] }]}
      >
        <LinearGradient colors={playDisabled ? ['#E6DCD0', '#C3B4C5'] : topicAction === 'MASTERED' ? ['#BBF7D0', '#4ADE80', '#16A34A'] : topicAction === 'SKIPPED' ? ['#E0F2FE', '#BAE6FD', '#7DD3FC'] : ['#FFF48A', '#FFD143', '#F7A423']} style={[s.playFace, !playDisabled && topicAction === 'MASTERED' && s.playFaceMastered]}>
          <View style={[s.buttonShine, !playDisabled && topicAction === 'MASTERED' && s.buttonShineMastered]} />
          <MaterialIcons name={playDisabled ? 'lock' : topicAction === 'MASTERED' ? 'emoji-events' : topicAction === 'SKIPPED' ? 'skip-next' : 'play-arrow'} size={28} color={!playDisabled && topicAction === 'MASTERED' ? '#064E3B' : '#713345'} />
          <Text style={[s.playText, !playDisabled && topicAction === 'MASTERED' && s.playTextMastered]}>{footerButtonText}</Text>
        </LinearGradient>
      </Pressable>
    </View>
    <Modal visible={settings} transparent animationType="fade" onRequestClose={() => setSettings(false)}>
      <View style={s.modalBackdrop}>
        <Pressable accessibilityLabel="Close settings" onPress={() => setSettings(false)} style={StyleSheet.absoluteFill} />
        <View style={s.modalCard}>
          <View style={s.sheetHandle} />
          <View style={s.modalHeader}><Text style={s.settingsTitle}>Settings</Text><Pressable accessibilityRole="button" accessibilityLabel="Close settings" onPress={() => setSettings(false)} style={s.close}><MaterialIcons name="close" size={20} color="#9A6A62" /></Pressable></View>
          <Text style={s.settingLabel}>Term</Text>
          <View style={s.termSelector}>
            {[null, 1, 2, 3].map(term => {
              const locked = Boolean(term !== null && terms?.find(item => item.term_number === term)?.is_locked);
              const active = selectedTerm === term;
              return <Pressable key={term ?? 'all'} accessibilityRole="button" accessibilityState={{ selected: active, disabled: locked }} disabled={locked} onPress={() => { setSelectedId(null); onTerm(term); }} style={[s.termOption, active && s.termOptionActive, locked && s.termOptionLocked]}><Text style={[s.termOptionText, active && s.termOptionTextActive]}>{term === null ? 'All' : `Term ${term}`}</Text></Pressable>;
            })}
          </View>
          <View style={s.settingRow}><Text style={s.settingText}>Island animations</Text><View style={s.switchSlot}><Switch accessibilityLabel="Island animations" value={motion && !reducedMotion} disabled={reducedMotion} onValueChange={setMotion} trackColor={{ false: '#D8C8C2', true: '#963757' }} thumbColor="#FFF" /></View></View>
          {reducedMotion && <Text style={s.motionNote}>Reduced motion follows your device settings.</Text>}
        </View>
      </View>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  brand: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 6, alignItems: 'center' },
  brandText: { flexShrink: 1, color: '#66324D', fontWeight: '900', fontSize: 16 },
  grade: { flexShrink: 1, color: '#66324D', fontWeight: '900', fontSize: 18, letterSpacing: 0.8 },
  starWallet: { flexDirection: 'row', gap: 4, alignItems: 'center', backgroundColor: '#FFF2CF', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, borderWidth: 2, borderColor: '#EBC775' },
  walletText: { color: '#713345', fontWeight: '900', fontSize: 16 },
  settings: { width: 44, height: 44, borderRadius: 16, backgroundColor: '#78466A', borderWidth: 2, borderColor: '#A67B9C', alignItems: 'center', justifyContent: 'center' },
  scroller: { flex: 1, minHeight: 0 },
  chapterHeader: { width: '100%', alignItems: 'center' },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingBottom: 10 },
  overline: { fontSize: 10, fontWeight: '800', letterSpacing: 2, color: '#477C87', marginTop: 4 },
  chapter: { fontSize: 28, fontWeight: '900', color: '#63334E', letterSpacing: 1, textShadowColor: '#FFF8E3', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  progressRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  dot: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: '#9A829C', backgroundColor: '#DADEE9', justifyContent: 'center', alignItems: 'center' },
  dotSelected: { borderColor: '#754166', borderWidth: 3, backgroundColor: '#FFE28A', transform: [{ scale: 1.1 }] },
  dotComplete: { backgroundColor: '#56AC97', borderColor: '#308F80' }, dotText: { color: '#63334E', fontWeight: '900' },
  connector: { width: 16, height: 5, backgroundColor: '#9B8DB1' }, ellipsis: { color: '#78466A', paddingHorizontal: 6 },
  chapterMeta: { fontSize: 11, color: '#3F6A73', marginTop: 7, textAlign: 'center', fontWeight: '600' },
  islandStage: { width: '100%', maxWidth: 520, justifyContent: 'center', alignItems: 'center' },
  islandArt: { width: '108%', height: '100%' }, image: { width: '100%', height: '100%' },
  sparkle: { position: 'absolute' },
  arrow: { position: 'absolute', top: '45%', width: 44, height: 48, backgroundColor: '#86557C', borderWidth: 2, borderColor: '#B998B2', borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 5 },
  disabled: { opacity: 0.3 },
  topicCard: { width: '100%', maxWidth: 480, minHeight: 104, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFAEB', borderRadius: 22, borderWidth: 2, borderColor: '#ECC777', paddingHorizontal: 14, paddingVertical: 12 },
  masteryRing: { width: 68, height: 68, borderRadius: 34, borderWidth: 5, borderColor: '#873B58', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFDF4' },
  lockedRing: { borderColor: '#B5A8B8', backgroundColor: '#F3EFE6' },
  lockedNote: { color: '#79546D', fontSize: 12, fontWeight: '700', marginTop: 4 },
  quizProgressWrap: { marginTop: 6, gap: 4 },
  quizBarTrack: { height: 7, borderRadius: 4, backgroundColor: '#EFE4CE', overflow: 'hidden' },
  quizBarFill: { height: '100%', borderRadius: 4, backgroundColor: '#873B58' },
  masteryValue: { color: '#713345', fontSize: 17, fontWeight: '900', lineHeight: 18 },
  masteryLabel: { color: '#965D69', fontSize: 8, fontWeight: '800' },
  cardHeading: { flex: 1, minWidth: 0, justifyContent: 'center' },
  cardWeek: { textAlign: 'left', fontSize: 10 },
  cardTitle: { textAlign: 'left', fontSize: 18, lineHeight: 21, marginTop: 1 },
  week: { fontSize: 11, color: '#965D69', fontWeight: '800', textAlign: 'center', letterSpacing: 1 },
  topicTitle: { fontSize: 20, fontWeight: '900', color: '#582D43', textAlign: 'center', marginTop: 4 },
  cardStats: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 4 },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  cardArrow: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#873B58', alignItems: 'center', justifyContent: 'center' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, justifyContent: 'center' },
  metric: { flexShrink: 1, textAlign: 'center', color: '#75415A', fontSize: 13, fontWeight: '700' },
  details: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' }, detailsText: { color: '#7C4968', fontSize: 12, fontWeight: '800' },
  footer: { paddingHorizontal: 28, paddingBottom: 8, paddingTop: 0, alignItems: 'center' },
  hint: { color: '#526F75', fontSize: 10, textAlign: 'center', marginBottom: 8 },
  playBorder: { width: '100%', maxWidth: 420, borderRadius: 22, borderWidth: 4, borderBottomWidth: 8, borderColor: '#744D8D', backgroundColor: '#744D8D', shadowColor: '#4B305C', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.28, shadowRadius: 0, elevation: 5 },
  playLocked: { borderColor: '#907F95' },
  playMastered: { borderColor: '#166534', backgroundColor: '#166534', shadowColor: '#064E3B' },
  playFace: { minHeight: 50, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 2, borderColor: '#FFDF75' },
  playFaceMastered: { borderColor: '#86EFAC' },
  playText: { fontSize: 28, color: '#713345', fontWeight: '900', letterSpacing: 1, textShadowColor: '#FFF8C9', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  playTextMastered: { color: '#064E3B', textShadowColor: '#DCFCE7' },
  buttonShine: { position: 'absolute', top: 6, left: 10, height: 6, width: 22, borderRadius: 5, backgroundColor: '#FFF9C5' },
  buttonShineMastered: { backgroundColor: '#DCFCE7' },
  error: { color: '#7A304A', backgroundColor: '#FFF4DB', padding: 10, borderRadius: 10, fontSize: 12 },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalBackdrop: { flex: 1, backgroundColor: '#302A2A66', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#FFFCF6', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 26, width: '100%', maxWidth: 520, alignSelf: 'center', shadowColor: '#382A30', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.18, shadowRadius: 10, elevation: 12 },
  sheetHandle: { width: 42, height: 4, borderRadius: 2, backgroundColor: '#D7C7B8', alignSelf: 'center', marginBottom: 8 },
  modalHeader: { minHeight: 40, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  settingsTitle: { color: '#3D2230', fontSize: 22, fontWeight: '900' },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  settingLabel: { color: '#72584E', fontSize: 13, fontWeight: '800', marginTop: 0, marginBottom: 8 },
  termSelector: { flexDirection: 'row', padding: 4, borderRadius: 16, backgroundColor: '#F5EBD7', marginBottom: 14 },
  termOption: { flex: 1, minHeight: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  termOptionActive: { backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E5D2BE', shadowColor: '#6B3D4B', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 3, elevation: 2 },
  termOptionLocked: { opacity: 0.38 },
  termOptionText: { color: '#704553', fontSize: 13, fontWeight: '800' },
  termOptionTextActive: { color: '#873B58', fontWeight: '900' },
  settingRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  settingText: { flex: 1, color: '#3D2230', fontSize: 16, lineHeight: 22, fontWeight: '800' },
  switchSlot: { width: 56, height: 44, alignItems: 'center', justifyContent: 'center' },
  motionNote: { color: '#806C62', fontSize: 10, marginBottom: 8 },
});

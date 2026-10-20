import { light } from '../../../../sinag_shared/mobileUI';
import type { TermRelease } from '../../components/TermStrip';
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import curriculum from '../../lib/mathCurriculum.json';
import { subscribeOfflineChanges } from '../../lib/offlineSignals';
import { savedSubmissions } from '../../lib/offlineSync';
import { curriculumWorlds, modulesForTopic } from '../../lib/curriculumWorlds';

type LessonModule = {
  id: string;
  title: string;
  description: string;
  order: number;
  term_number?: number;
  is_locked: boolean;
  availability?: { available: boolean; detail?: string | null; next_action?: string | null };
  lock_reason: string | null;
  total_items: number;
  completed_items: number;
  is_complete: boolean;
  skill_id: string;
  skill_name: string;
  mastery?: { p_l: number | null; is_mastered: boolean; mastery_status: string };
  learning_status?: string;
};
type ModuleLibrary = { terms?: TermRelease[]; class_name: string; grade_level: number; modules: LessonModule[];
  learning_overview?: { recommended_module_id: string | null; action_label: string | null; message: string;
    mastery_threshold: number; mastered_skills: number; total_skills: number;
    skills: { id: string; name: string; p_l: number | null; is_mastered: boolean }[] } };
type HomeAssignment = { id: string; assignment_id?: string; name: string; due_date: string | null;
  completion_item_id?: string | null; progress: { status: string }[];
  availability?: { available: boolean; detail?: string | null } };

const islands = [
  { name: 'Dark World', image: require('../../../assets/images/skill-tree/1darkISLAND.png') },
  { name: 'Enchanted Forest', image: require('../../../assets/images/skill-tree/3natureISLAND.png') },
  { name: 'Sun Apex', image: require('../../../assets/images/skill-tree/8sunISLAND.png') },
];
const atmosphere: number[][] = require('../../../assets/images/skill-tree/journey-palette.json');

function headerAtmosphere(position: number) {
  const t = Math.max(0, Math.min(1, position));
  const index = atmosphere.findIndex((stop, i) => i > 0 && t <= stop[0]);
  const upper = atmosphere[index < 0 ? atmosphere.length - 1 : index];
  const lower = atmosphere[Math.max(0, (index < 0 ? atmosphere.length - 1 : index) - 1)];
  const fraction = upper[0] === lower[0] ? 0 : (t - lower[0]) / (upper[0] - lower[0]);
  const blend = fraction * fraction * (3 - 2 * fraction);
  const rgb = lower.slice(1).map((value, channel) => Math.round(value + (upper[channel + 1] - value) * blend));
  return { background: `rgb(${rgb.join(',')})`, dark: (rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114) < 145 };
}

export default function SkillTreeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [showMap, setShowMap] = useState(false);
  const [showCurriculum, setShowCurriculum] = useState(false);
  const [previewGrade, setPreviewGrade] = useState<number | null>(null);
  const [previewTerm, setPreviewTerm] = useState(1);
  const [profile, setProfile] = useState<{ current_xp: number; level: number } | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const startedAtBottom = useRef(false);
  const [atmospherePosition, setAtmospherePosition] = useState(1);
  const [focused, setFocused] = useState(false);
  const [selectedIsland, setSelectedIsland] = useState<number | null>(null);
  const [expandedTopic, setExpandedTopic] = useState<string | null>(null);
  const [library, setLibrary] = useState<ModuleLibrary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [assignments, setAssignments] = useState<HomeAssignment[]>([]);
  const [assignmentError, setAssignmentError] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const { width } = useWindowDimensions();
  const mapWidth = Math.min(width, 540);
  const islandSize = Math.min(mapWidth * 0.72, 330);
  const theme = headerAtmosphere(atmospherePosition);
  const foreground = theme.dark ? '#F7EEFF' : '#493715';

  const load = useCallback(async () => {
    setError('');
    try {
      const { data } = await api.get<ModuleLibrary>('/classes/my-lesson-modules/');
      setLibrary(data);
    } catch (requestError: any) {
      setLibrary(null);
      setError(requestError.response?.data?.error || 'Unable to load your curriculum path.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    let active = true;
    setAssignments([]);
    setAssignmentError(false);
    api.get<{ modules: HomeAssignment[] }>('/classes/my-modules/').then(({ data }) => {
      if (active) setAssignments(data.modules);
    }).catch(() => { if (active) setAssignmentError(true); });
    const readSaved = () => { void savedSubmissions().then(result => {
      if (active) setSavedCount(result.entries.length);
    }).catch(() => { if (active) setSavedCount(0); }); };
    readSaved();
    const unsubscribe = subscribeOfflineChanges(change => {
      if (change.owner === user?.user_id) readSaved();
    });
    return () => { active = false; unsubscribe(); };
  }, [user?.user_id, refreshing]));

  useFocusEffect(useCallback(() => {
    setFocused(true);
    void load();
    let active = true;
    setProfile(null);
    api.get<{ current_xp: number; level: number }>('/auth/profile/').then(({ data }) => { if (active) setProfile(data); }).catch(() => {});
    return () => { active = false; setFocused(false); };
  }, [load]));

  useFocusEffect(useCallback(() => subscribeOfflineChanges(change => {
    if (change.kind === 'sync' && change.owner === user?.user_id) void load();
  }), [load, user?.user_id]));

  const journeyGrade = library?.grade_level ?? previewGrade ?? 7;
  const worlds = curriculumWorlds(journeyGrade);
  const selectedWorld = selectedIsland === null ? null : worlds[selectedIsland];
  const overview = library?.learning_overview;
  const nextModule = overview ? library?.modules.find(module => module.id === overview.recommended_module_id && !module.is_locked && module.availability?.available !== false)
    : (library?.modules ?? []).slice().sort((a, b) => a.order - b.order).find(module => !module.is_locked && module.availability?.available !== false && !module.is_complete && module.total_items > 0);
  const heroStage = nextModule?.term_number && nextModule.term_number >= 1 && nextModule.term_number <= 3 ? nextModule.term_number - 1 : 0;
  const curriculumGrade = previewGrade ?? library?.grade_level ?? 7;
  const objectives = curriculum.filter(item => item.grade === curriculumGrade && item.term === previewTerm);
  const refresh = () => { setRefreshing(true); void load(); };
  const openModule = (module: LessonModule) => {
    if (module.is_locked) return;
    setSelectedIsland(null);
    router.push({ pathname: '/curriculum/module/[moduleId]', params: { moduleId: module.id } } as any);
  };

  if (!showMap) return <SafeAreaView style={styles.homeScreen} edges={['top', 'left', 'right']}>
    {focused && <StatusBar style="light" />}
    <Image source={require('../../../assets/images/skill-tree/journey-background-fantasy.png')} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} />
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(22,17,43,0.55)' }]} />
    <ScrollView contentContainerStyle={styles.homeContent} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <View style={styles.homeTop}>
        <TouchableOpacity style={styles.homeAvatar} onPress={() => router.push('/(tabs)/profile')} accessibilityRole="button" accessibilityLabel="Open profile"><MaterialIcons name="person" size={30} color="#FFF0C7" /></TouchableOpacity>
        <View style={{ flex: 1 }}><Text style={styles.homeName} numberOfLines={1}>{user?.first_name || 'Explorer'}</Text><Text style={styles.homeLevel}>LEVEL {profile?.level ?? '—'}</Text></View>
        <View style={styles.xpPill}><MaterialIcons name="stars" size={25} color="#D79B27" /><Text style={styles.xpValue}>{profile ? profile.current_xp.toLocaleString() : '—'} EXP</Text></View>
      </View>
      {savedCount > 0 && <View style={styles.learningCard}><Text style={styles.learningHeading}>{savedCount} saved submission(s)</Text><Text style={styles.learningDetail}>Mastery and unlocks update after the server accepts your answers. Connect to sync; check Library for saved answers needing attention.</Text><TouchableOpacity onPress={() => router.push('/(tabs)/library')} accessibilityRole="button"><Text style={styles.mapButtonText}>Open Library →</Text></TouchableOpacity></View>}
      <View style={styles.homeHero}>
        <Text style={styles.homeEyebrow}>{library ? `GRADE ${library.grade_level} · MATHEMATICS` : 'YOUR MATH ADVENTURE'}</Text>
        <Text style={styles.homeTitle}>{islands[heroStage].name}</Text>
        <TouchableOpacity style={styles.heroIsland} onPress={() => { startedAtBottom.current = false; setShowMap(true); }} accessibilityRole="button" accessibilityLabel="Explore curriculum worlds"><Image source={islands[heroStage].image} style={styles.heroImage} resizeMode="contain" /><Text style={styles.islandBadge}>{curriculumWorlds(journeyGrade)[heroStage]?.title || 'Explore your curriculum'}</Text></TouchableOpacity>
        <Text style={styles.nextTitle}>{loading ? 'Loading your adventure…' : error ? 'Unable to load lessons' : nextModule?.title || (overview && overview.total_skills > 0 && overview.mastered_skills === overview.total_skills ? 'Assigned skills mastered!' : 'Your next learning step')}</Text>
        <Text style={styles.nextDetail}>{nextModule ? `${nextModule.completed_items}/${nextModule.total_items} activities complete` : ''}{overview ? `\n${overview.message}` : 'Explore your skill tree to see your learning journey.'}</Text>
        <TouchableOpacity style={[styles.playButton, (!nextModule || loading || !!error) && { opacity: 0.5 }]} disabled={!nextModule || loading || !!error} onPress={() => nextModule && openModule(nextModule)} accessibilityRole="button" accessibilityLabel={overview?.action_label || 'Continue Learning'} accessibilityState={{ disabled: !nextModule || loading || !!error }}><MaterialIcons name="play-arrow" size={28} color="#FFFFFF" /><Text style={[styles.playText, { fontSize: 17, flexShrink: 1 }]}>{overview?.action_label || 'Continue Learning'}</Text></TouchableOpacity>
        {!!error && <TouchableOpacity onPress={() => { setLoading(true); void load(); }} accessibilityRole="button"><Text style={styles.mapButtonText}>Retry loading lessons</Text></TouchableOpacity>}
        <View style={styles.homeActions}>
          <TouchableOpacity style={styles.homeAction} onPress={() => { startedAtBottom.current = false; setShowMap(true); }} accessibilityRole="button"><MaterialIcons name="account-tree" size={24} color="#FFF0C7" /><Text style={styles.mapButtonText}>Skill tree</Text></TouchableOpacity>
          <TouchableOpacity style={styles.homeAction} onPress={() => setShowCurriculum(true)} accessibilityRole="button"><MaterialIcons name="menu-book" size={24} color="#FFF0C7" /><Text style={styles.mapButtonText}>What you'll learn</Text></TouchableOpacity>
        </View>
      </View>
      {!!overview && <View style={styles.learningCard}>
        <Text style={styles.learningHeading}>Your skills · {overview.mastered_skills}/{overview.total_skills} mastered</Text>
        <Text style={styles.learningDetail}>Mastery target: {Math.round(overview.mastery_threshold * 100)}% · Separate from activity completion</Text>
        {overview.skills.map(skill => <View key={skill.id} style={styles.learningRow}>
          <Text style={styles.learningName}>{skill.name}</Text>
          <Text style={styles.learningDetail}>{skill.is_mastered ? 'Mastered' : skill.p_l === null ? 'Not assessed' : `${Math.min(99, Math.floor(skill.p_l * 100))}% · Learning`}</Text>
        </View>)}
        <Text style={styles.learningHeading}>Your learning path</Text>
        {(library?.modules ?? []).map(module => <TouchableOpacity key={module.id} disabled={module.is_locked || module.availability?.available === false} onPress={() => openModule(module)} accessibilityRole="button" accessibilityState={{ disabled: module.is_locked || module.availability?.available === false }} style={styles.learningRow}>
          <View style={{ flex: 1 }}><Text style={styles.learningName}>{module.title}</Text><Text style={styles.learningDetail}>{module.is_locked ? module.availability?.detail || 'Locked · Check release and prerequisite requirements' : module.mastery?.is_mastered ? 'Mastered' : module.is_complete ? 'Needs practice · Ask for a new assessment' : module.completed_items ? 'In progress' : 'Available'}</Text>{module.is_locked && !!module.availability?.next_action && <Text style={styles.learningDetail}>{module.availability.next_action}</Text>}</View>
          <MaterialIcons name={module.is_locked ? 'lock' : module.mastery?.is_mastered ? 'check-circle' : 'chevron-right'} size={22} color="#FFF0C7" />
        </TouchableOpacity>)}
        <TouchableOpacity onPress={() => router.push('/(tabs)/library')} accessibilityRole="button"><Text style={styles.mapButtonText}>View teacher assignments in Library →</Text></TouchableOpacity>
      </View>}
      <View style={styles.learningCard}>
        <Text style={styles.learningHeading}>Teacher assignments</Text>
        {assignmentError ? <Text style={styles.learningDetail}>Assignments unavailable. Pull down to retry.</Text> : assignments.length === 0 ? <Text style={styles.learningDetail}>No assignments to show.</Text> : assignments.slice(0, 3).map(assignment => <TouchableOpacity key={assignment.assignment_id || assignment.id} style={styles.learningRow} accessibilityRole="button" disabled={assignment.availability?.available === false} accessibilityState={{ disabled: assignment.availability?.available === false }} onPress={() => router.push({ pathname: '/quest/splash', params: { questId: assignment.id, assignmentId: assignment.assignment_id, ...(assignment.completion_item_id ? { completionItemId: assignment.completion_item_id } : {}) } } as any)}>
          <View style={{ flex: 1 }}><Text style={styles.learningName}>{assignment.name}</Text><Text style={styles.learningDetail}>{assignment.availability?.available === false ? assignment.availability.detail || 'Locked' : assignment.progress[0]?.status === 'completed' ? 'Submitted' : 'Not submitted'}{assignment.due_date ? ` · Due ${new Date(assignment.due_date).toLocaleDateString()}` : ''}</Text></View>
        </TouchableOpacity>)}
        <TouchableOpacity onPress={() => router.push('/(tabs)/library')} accessibilityRole="button"><Text style={styles.mapButtonText}>All assignments →</Text></TouchableOpacity>
      </View>
    </ScrollView>
    <Modal visible={showCurriculum} transparent animationType="slide" onRequestClose={() => setShowCurriculum(false)}>
      <View style={styles.modalShade}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowCurriculum(false)} accessibilityRole="button" accessibilityLabel="Close curriculum" />
        <SafeAreaView style={styles.modalCard} edges={['bottom']}>
          <View style={styles.modalHeader}><Text style={styles.modalTitle}>What you'll learn</Text><TouchableOpacity onPress={() => setShowCurriculum(false)} accessibilityRole="button" accessibilityLabel="Close curriculum"><MaterialIcons name="close" size={26} color="#634717" /></TouchableOpacity></View>
          <Text style={styles.modalSubtitle}>Mathematics learning guide · Lessons are assigned by your teacher.</Text>
          <View style={styles.curriculumFilters}>{[7, 8, 9, 10].map(grade => <TouchableOpacity key={grade} style={[styles.filterChip, curriculumGrade === grade && styles.filterSelected]} onPress={() => setPreviewGrade(grade)} accessibilityRole="button" accessibilityState={{ selected: curriculumGrade === grade }}><Text style={styles.filterText}>Grade {grade}</Text></TouchableOpacity>)}</View>
          <View style={styles.curriculumFilters}>{[1, 2, 3].map(term => <TouchableOpacity key={term} style={[styles.filterChip, previewTerm === term && styles.filterSelected]} onPress={() => setPreviewTerm(term)} accessibilityRole="button" accessibilityState={{ selected: previewTerm === term }}><Text style={styles.filterText}>Term {term}</Text></TouchableOpacity>)}</View>
          <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>{objectives.map((item, index) => <View key={`${item.week}-${index}`} style={styles.objectiveCard}>{(index === 0 || objectives[index - 1].week !== item.week || objectives[index - 1].domain !== item.domain) && <><Text style={styles.moduleTitle}>{item.week}</Text><Text style={styles.objectiveDomain}>{item.domain}</Text></>}<Text style={styles.objectiveText}>{item.objective}</Text></View>)}</ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  </SafeAreaView>;

  return <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
    {focused && <StatusBar style={theme.dark ? 'light' : 'dark'} />}
    <View style={[styles.header, { backgroundColor: theme.background }]}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back to Home" onPress={() => setShowMap(false)} style={styles.back}>
        <MaterialIcons name="arrow-back" size={24} color={foreground} />
      </TouchableOpacity>
      <View style={styles.heading}>
        <Text style={[styles.title, { color: foreground }]}>SKILL TREE</Text>
        <Text style={[styles.subtitle, { color: foreground }]}>Grade {journeyGrade} · Three term islands{!library ? ' · Preview' : ''}</Text>
      </View>
      <MaterialIcons name="wb-sunny" size={28} color={theme.dark ? '#F5DC88' : '#926113'} />
    </View>
    {!library && <View style={[styles.curriculumFilters, { paddingHorizontal: 18 }]}>{[7, 8, 9, 10].map(grade => <TouchableOpacity key={grade} style={[styles.filterChip, journeyGrade === grade && styles.filterSelected]} onPress={() => { setPreviewGrade(grade); setSelectedIsland(null); }} accessibilityRole="button" accessibilityState={{ selected: journeyGrade === grade }}><Text style={styles.filterText}>Grade {grade}</Text></TouchableOpacity>)}</View>}
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.map}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#7350A2" />}
      scrollEventThrottle={16}
      onScroll={({ nativeEvent }) => {
        const travel = nativeEvent.contentSize.height - nativeEvent.layoutMeasurement.height;
        if (travel > 0) setAtmospherePosition(nativeEvent.contentOffset.y / travel);
      }}
      onContentSizeChange={() => {
        if (!startedAtBottom.current) {
          scrollRef.current?.scrollToEnd({ animated: false });
          startedAtBottom.current = true;
        }
      }}
    >
      <Image source={require('../../../assets/images/skill-tree/journey-background-fantasy.png')} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} />
      <View style={styles.destination}><MaterialIcons name="wb-sunny" size={24} color="#A9670C" /><Text style={styles.destinationText}>REACH THE LIGHT</Text></View>
      {!!error && <View style={styles.pathNotice}><Text style={styles.moduleDetail}>Expected topics are shown below. Published lessons and mastery could not be checked.</Text><TouchableOpacity onPress={refresh} accessibilityRole="button"><Text style={styles.moduleTitle}>Retry lesson status</Text></TouchableOpacity></View>}
      {loading && <ActivityIndicator color={light.student} accessibilityLabel="Checking published lessons" />}
      {islands.slice().reverse().map((island, reverseIndex) => {
        const stage = islands.length - reverseIndex - 1;
        const world = worlds[stage];
        const topics = world?.topics ?? [];
        const here = (library?.modules ?? []).filter(module => topics.some(topic => modulesForTopic(topic, [module]).length > 0));
        const offset = (reverseIndex % 2 === 0 ? 1 : -1) * mapWidth * 0.09;
        return <View key={island.name} style={{ width: mapWidth, alignItems: 'center' }}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${world?.title}: ${island.name}, ${topics.length} topic levels`} accessibilityState={{ disabled: topics.length === 0 }} disabled={topics.length === 0} onPress={() => { setExpandedTopic(null); setSelectedIsland(stage); }} style={[styles.island, { opacity: topics.length ? 1 : 0.45, transform: [{ translateX: offset }] }]}>
            <Image source={island.image} style={{ width: islandSize, height: islandSize }} resizeMode="contain" accessibilityLabel={island.name} />
            <View style={styles.label}><View style={styles.number}><Text style={styles.numberText}>{stage + 1}</Text></View><Text style={styles.islandName}>{island.name}</Text></View>
            <Text style={styles.worldFocus}>{world?.title}</Text>
            <Text style={styles.stageInfo}>{topics.length ? `${topics.length} topic levels · ${topics.reduce((count, topic) => count + topic.objectives.length, 0)} competencies${here.length ? ` · ${here.length} linked lessons` : ''}` : 'Outside this term'}</Text>
            <Text style={[styles.stageInfo, { maxWidth: mapWidth - 48, textAlign: 'center', lineHeight: 18 }]}>{topics.length ? [...new Set(topics.map(topic => topic.domain))].join(' · ') : ''}</Text>
            {stage === 0 && topics.length > 0 && <View style={styles.start}><Text style={styles.startText}>Explore your first topics</Text><MaterialIcons name="arrow-forward" size={18} color="#FFFFFF" /></View>}
          </TouchableOpacity>
          {stage > 0 && <View style={styles.trail} pointerEvents="none">{[0, 1, 2, 3, 4].map(dot => <View key={dot} style={[styles.dot, { transform: [{ translateX: offset * (1 - dot / 2) }] }]} />)}</View>}
        </View>;
      })}
      <View style={styles.beginning}><MaterialIcons name="keyboard-double-arrow-up" size={26} color="#F5DC88" /><Text style={styles.beginningText}>Your journey begins here</Text><Text style={styles.beginningDetail}>Tap a world to explore its expected topics.</Text><Text style={styles.beginningDetail}>Lessons appear after reference material and teacher review.</Text></View>
    </ScrollView>
    <Modal visible={selectedIsland !== null} transparent animationType="slide" onRequestClose={() => setSelectedIsland(null)}>
      <View style={styles.modalShade}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedIsland(null)} accessibilityLabel="Close island lessons" accessibilityRole="button" />
        <SafeAreaView style={styles.modalCard} edges={['bottom']}>
          <View style={styles.modalHeader}><Text style={styles.modalTitle}>{selectedIsland === null ? '' : islands[selectedIsland].name}</Text><TouchableOpacity onPress={() => setSelectedIsland(null)} accessibilityLabel="Close island lessons"><MaterialIcons name="close" size={26} color="#634717" /></TouchableOpacity></View>
          <Text style={styles.modalSubtitle}>Grade {journeyGrade} · {selectedWorld?.title}</Text>
          <Text style={styles.moduleDetail}>Explore each level’s topics. Published lessons and prerequisite mastery determine when you can start.</Text>
          <ScrollView contentContainerStyle={{ paddingTop: 14, paddingBottom: 24 }}>{selectedWorld?.topics.map(topic => {
            const linked = modulesForTopic(topic, library?.modules ?? []);
            return <View key={topic.id} style={styles.topicCard}>
              <TouchableOpacity style={styles.levelHeader} accessibilityRole="button" accessibilityLabel={`Level ${topic.level}: ${topic.title}. ${topic.domain}`} accessibilityState={{ expanded: expandedTopic === topic.id }} onPress={() => setExpandedTopic(expandedTopic === topic.id ? null : topic.id)}>
                <View style={styles.levelNumber}><Text style={styles.levelNumberText}>{topic.level}</Text></View>
                <View style={{ flex: 1 }}><Text style={styles.moduleTitle}>{topic.title}</Text><Text style={styles.objectiveDomain}>{topic.domain}</Text><Text style={styles.moduleDetail}>{topic.week} · {topic.objectives.length} competencies</Text></View>
                <MaterialIcons name={expandedTopic === topic.id ? 'expand-less' : 'expand-more'} size={24} color="#7350A2" />
              </TouchableOpacity>
              {expandedTopic === topic.id && topic.objectives.map(objective => <View key={objective.id} style={styles.competencyRow}><View style={styles.competencyDot} /><Text style={[styles.objectiveText, { flex: 1 }]}>{objective.text}</Text></View>)}
              {linked.length ? linked.map(module => <TouchableOpacity key={module.id} disabled={module.is_locked || module.availability?.available === false} accessibilityRole="button" accessibilityState={{ disabled: module.is_locked || module.availability?.available === false }} onPress={() => openModule(module)} style={styles.moduleCard}>
                <MaterialIcons name={module.is_locked ? 'lock' : module.mastery?.is_mastered ? 'check-circle' : 'menu-book'} size={24} color="#7350A2" />
                <View style={{ flex: 1 }}><Text style={styles.moduleTitle}>{module.title}</Text><Text style={styles.moduleDetail}>{module.is_locked ? module.availability?.detail || 'Locked' : module.mastery?.is_mastered ? 'Mastered' : `${module.completed_items}/${module.total_items} activities complete`}</Text></View>
              </TouchableOpacity>) : <Text style={styles.materialNotice}>{loading ? 'Checking published lessons…' : !library ? 'Lesson availability has not been checked.' : 'No published lesson linked yet. Check Library for teacher materials.'}</Text>}
            </View>;
          })}<Text style={styles.moduleDetail}>Your administrator supplies the PDF references; your teacher reviews and publishes lessons. Missing reference material cannot be replaced by this topic list.</Text><TouchableOpacity accessibilityRole="button" style={styles.libraryButton} onPress={() => { setSelectedIsland(null); router.push('/(tabs)/library'); }}><Text style={styles.startText}>Open lesson Library</Text><MaterialIcons name="arrow-forward" size={18} color="#FFF" /></TouchableOpacity></ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  levelHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 },
  levelNumber: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#EEE6FA', borderWidth: 1, borderColor: '#BDA5D8', alignItems: 'center', justifyContent: 'center' },
  levelNumberText: { color: '#634186', fontSize: 16, fontWeight: '900' },
  worldFocus: { maxWidth: 285, textAlign: 'center', color: '#FFF4D0', fontSize: 20, lineHeight: 26, fontWeight: '800', marginTop: 10, textShadowColor: '#251338', textShadowRadius: 5 },
  topicCard: { padding: 15, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E8DDBE', marginBottom: 12 },
  competencyRow: { flexDirection: 'row', gap: 10, marginVertical: 7 },
  competencyDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#8D6AB5', marginTop: 7 },
  materialNotice: { color: '#79653F', backgroundColor: '#F7F1E3', padding: 10, borderRadius: 8, fontSize: 12, lineHeight: 18, marginTop: 8 },
  pathNotice: { margin: 16, padding: 14, borderRadius: 14, backgroundColor: '#FFF9E8' },
  libraryButton: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, padding: 14, backgroundColor: '#7350A2', borderRadius: 14, marginTop: 16 },
  learningCard: { padding: 18, marginTop: 16, borderRadius: 20, backgroundColor: 'rgba(30,22,49,0.9)', gap: 12 },
  learningHeading: { fontSize: 17, fontWeight: '800', color: '#FFF0C7' },
  learningDetail: { fontSize: 12, lineHeight: 18, color: '#E1D7ED' },
  learningRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#574268' },
  learningName: { flex: 1, fontSize: 14, fontWeight: '600', color: '#FFFFFF' },
  homeActions: { flexDirection: 'row', gap: 12, marginTop: 20, flexWrap: 'wrap', justifyContent: 'center' },
  homeAction: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderRadius: 18, backgroundColor: '#443353', borderWidth: 1, borderColor: '#8F739B' },
  curriculumFilters: { flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
  filterChip: { paddingHorizontal: 13, paddingVertical: 9, backgroundColor: '#F0E7D4', borderRadius: 12, borderWidth: 1, borderColor: '#DFCFAB' },
  filterSelected: { backgroundColor: '#BCE7F5', borderColor: '#258CB8' }, filterText: { color: '#493715', fontWeight: '800', fontSize: 12 },
  objectiveCard: { padding: 12, marginBottom: 6, backgroundColor: '#FFFFFF', borderRadius: 12 }, objectiveDomain: { color: '#258CB8', fontSize: 12, fontWeight: '700', marginVertical: 5 }, objectiveText: { color: '#594B37', fontSize: 14, lineHeight: 21 },
  homeScreen: { flex: 1, backgroundColor: '#211B3B' },
  homeContent: { flexGrow: 1, padding: 20, paddingBottom: 32, width: '100%', maxWidth: 600, alignSelf: 'center' },
  homeTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  homeAvatar: { width: 52, height: 52, backgroundColor: '#71384E', borderRadius: 17, borderWidth: 2, borderColor: '#D8B77D', alignItems: 'center', justifyContent: 'center' },
  homeName: { color: '#FFF8E7', fontSize: 17, fontWeight: '800' }, homeLevel: { color: '#EFD29B', fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginTop: 4 },
  xpPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFF4DD', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 18, borderWidth: 2, borderColor: '#D8B77D' }, xpValue: { color: '#71384E', fontSize: 15, fontWeight: '900' },
  homeHero: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 32 }, homeEyebrow: { color: '#EFD29B', fontSize: 11, fontWeight: '800', letterSpacing: 2 }, homeTitle: { color: '#FFF8E7', fontSize: 32, lineHeight: 38, fontWeight: '900', textAlign: 'center', marginTop: 10 },
  heroIsland: { alignItems: 'center', width: '100%', marginVertical: 16 }, heroImage: { width: '100%', height: 245 }, islandBadge: { color: '#FFF0C7', fontWeight: '800', fontSize: 13, backgroundColor: '#362747', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 },
  nextTitle: { color: '#FFF8E7', fontSize: 19, fontWeight: '800', textAlign: 'center' }, nextDetail: { color: '#E0D4E8', fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 6, maxWidth: 320 },
  playButton: { marginTop: 22, width: '80%', maxWidth: 300, minHeight: 72, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: '#65A744', borderRadius: 22, borderWidth: 3, borderColor: '#B4D780', borderBottomWidth: 7, borderBottomColor: '#365F29', shadowColor: '#111', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 5 }, elevation: 5 }, playText: { color: '#FFF', fontSize: 32, fontWeight: '900' },
  mapButton: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 16, marginTop: 8 }, mapButtonText: { color: '#FFF0C7', fontSize: 14, fontWeight: '700', paddingVertical: 8 },
  screen: { flex: 1 }, header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 }, back: { padding: 10, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.35)' }, heading: { flex: 1, alignItems: 'center' }, title: { fontSize: 20, fontWeight: '900', letterSpacing: 2 }, subtitle: { fontSize: 12, marginTop: 4, opacity: 0.8 }, termBar: { backgroundColor: '#FFF9E8' }, center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }, centerText: { marginTop: 12, textAlign: 'center', color: '#634717' }, retry: { marginTop: 16, backgroundColor: light.student, borderRadius: 14, padding: 14 }, retryText: { color: '#FFF', fontWeight: '700' }, map: { alignItems: 'center', paddingTop: 28, paddingBottom: 120 }, destination: { alignItems: 'center', gap: 8, marginBottom: 12 }, destinationText: { fontSize: 12, letterSpacing: 3, fontWeight: '800', color: '#986813' }, island: { alignItems: 'center' }, label: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#FFFCED', borderWidth: 1, borderColor: '#E8D28D', borderRadius: 24, paddingVertical: 7, paddingLeft: 7, paddingRight: 16 }, number: { width: 27, height: 27, borderRadius: 14, backgroundColor: '#F5DC88', alignItems: 'center', justifyContent: 'center' }, numberText: { fontSize: 13, fontWeight: '900', color: '#735016' }, islandName: { fontSize: 15, fontWeight: '800', color: '#634717' }, stageInfo: { marginTop: 6, fontSize: 12, fontWeight: '700', color: '#FFFBEF', textShadowColor: '#311E4F', textShadowRadius: 4 }, trail: { height: 104, justifyContent: 'space-evenly', alignItems: 'center' }, dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#CDA751' }, start: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, backgroundColor: '#7350A2', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 24 }, startText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' }, beginning: { alignItems: 'center', marginTop: 20 }, beginningText: { color: '#FFF0BE', fontSize: 14, fontWeight: '700', marginTop: 4 }, beginningDetail: { color: '#D6CCE9', fontSize: 12, marginTop: 4 }, modalShade: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(22,14,37,0.65)' }, modalCard: { maxHeight: '75%', backgroundColor: '#FFF9E8', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 }, modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, modalTitle: { fontSize: 20, fontWeight: '900', color: '#634717' }, modalSubtitle: { marginTop: 4, marginBottom: 14, color: '#856B35' }, moduleCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 8, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8D28D' }, moduleTitle: { color: '#493715', fontSize: 15, fontWeight: '800' }, moduleDetail: { color: '#856B35', fontSize: 12, marginTop: 3 },
});

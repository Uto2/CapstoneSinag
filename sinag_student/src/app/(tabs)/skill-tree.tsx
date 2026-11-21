import { topicTitle, lessonTitle } from '../../lib/topicTitle';
import { AppAlert, LightArt, light } from '../../../../sinag_shared/mobileUI';
import TermStrip, { TermRelease } from '../../components/TermStrip';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
  Modal,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Defs, LinearGradient, Stop, Rect, Ellipse, G } from 'react-native-svg';
import StudentScreen from '../../components/StudentScreen';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { readGet } from '../../lib/api';
import { studentReads } from '../../lib/serverReads';
import { useJourneyReady } from '../../../../sinag_shared/journeyMetrics';
import { useReadRefresh } from '../../../../sinag_shared/useReadRefresh';
import { Availability, availabilityMessage } from '../../lib/availability';
import CurriculumPathNode from '../../components/CurriculumPathNode';
import { masteryPresentation, MasteryStatus } from '../../lib/masteryPresentation';
import RecommendationCard from '../../components/RecommendationCard';

type LessonModule = {
  id: string;
  title: string;
  description: string;
  order: number;
  skill_id?: string;
  skill_name: string;
  term_number?: number;
  unlock_at: string | null;
  prerequisite_id: string | null;
  is_locked: boolean;
  lock_reason: string | null;
  availability?: Availability;
  total_items: number;
  completed_items: number;
  is_complete: boolean;
};

type SkillRelationDetail = {
  id: string;
  name: string;
  display_name?: string;
  term_number: number;
  grade_level: number;
  deped_code?: string;
  week_label?: string;
  is_mastered?: boolean;
  relationship?: 'required_prerequisite' | 'topic_grouping';
  enforced_by_server?: boolean;
};

type SkillNodeData = {
  id: string;
  name: string;
  display_name?: string;
  domain: string;
  deped_code: string;
  week_start?: number | null;
  week_end?: number | null;
  week_label?: string;
  term_number: number;
  grade_level: number;
  parent_skill_id: string | null;
  parent_skill_detail?: SkillRelationDetail | null;
  required_skill_ids: string[];
  required_skills_detail?: SkillRelationDetail[];
  mastery_p: number | null;
  mastery_status?: MasteryStatus;
  is_mastered: boolean;
  is_locked: boolean;
  lock_reason: string | null;
  availability?: Availability;
};

type ModuleLibrary = {
  terms?: TermRelease[];
  class_name: string;
  grade_level: number;
  modules: LessonModule[];
  skills?: SkillNodeData[];
};

type EnrichedSkillNode = SkillNodeData & {
  modules: LessonModule[];
  completedModules: number;
  totalModules: number;
  progressRatio: number;
  stars: 0 | 1 | 2 | 3;
  prereqNames: string[];
  parentGroupName: string | null;
};

const MASTERY_GOAL = 0.95;

function getDomainIcon(domain: string, name: string): keyof typeof MaterialIcons.glyphMap {
  const text = `${domain} ${name}`.toLowerCase();
  if (text.includes('geometry') || text.includes('angle') || text.includes('polygon') || text.includes('triangle')) return 'category';
  if (text.includes('stat') || text.includes('probab') || text.includes('data') || text.includes('graph')) return 'pie-chart';
  if (text.includes('algebra') || text.includes('equation') || text.includes('polynomial') || text.includes('linear') || text.includes('expression')) return 'functions';
  if (text.includes('measure') || text.includes('metric') || text.includes('rate')) return 'straighten';
  if (text.includes('set') || text.includes('integer') || text.includes('rational') || text.includes('real') || text.includes('number')) return 'calculate';
  return 'auto-awesome';
}

/**
 * Arrange skill nodes in a Trimester into a true branching DAG:
 * - Respects explicit topological prerequisites (`required_skill_ids` / `parent_skill_id`) when present
 * - Otherwise arranges nodes in a 1 -> 2 -> 1 -> 2 branching constellation rhythm
 */
function buildBranchingTiers(nodes: EnrichedSkillNode[]): EnrichedSkillNode[][] {
  if (nodes.length === 0) return [];
  if (nodes.length === 1) return [[nodes[0]]];

  const byId = new Map(nodes.map(n => [n.id, n]));
  const hasExplicitEdges = nodes.some(
    n => n.required_skill_ids.some(req => byId.has(req)) || (n.parent_skill_id && byId.has(n.parent_skill_id)),
  );

  if (hasExplicitEdges) {
    const depthMemo = new Map<string, number>();
    const visiting = new Set<string>();
    const getDepth = (id: string): number => {
      if (depthMemo.has(id)) return depthMemo.get(id)!;
      if (visiting.has(id)) return 0;
      visiting.add(id);
      const node = byId.get(id);
      if (!node) return 0;
      const parents = [
        ...node.required_skill_ids.filter(req => byId.has(req)),
        ...(node.parent_skill_id && byId.has(node.parent_skill_id) ? [node.parent_skill_id] : []),
      ];
      const depth = parents.length === 0 ? 0 : 1 + Math.max(...parents.map(getDepth));
      visiting.delete(id);
      depthMemo.set(id, depth);
      return depth;
    };

    const groupedByDepth = new Map<number, EnrichedSkillNode[]>();
    for (const node of nodes) {
      const d = getDepth(node.id);
      const list = groupedByDepth.get(d) ?? [];
      list.push(node);
      groupedByDepth.set(d, list);
    }

    const sortedDepths = [...groupedByDepth.keys()].sort((a, b) => a - b);
    const tiers: EnrichedSkillNode[][] = [];
    for (const d of sortedDepths) {
      const group = groupedByDepth.get(d)!;
      if (group.length <= 2) {
        tiers.push(group);
      } else {
        // Chunk large tiers into alternating 1 -> 2 -> 1 -> 2 branching rows
        let i = 0;
        let preferPair = tiers.length % 2 === 1;
        while (i < group.length) {
          const take = preferPair && i + 1 < group.length ? 2 : 1;
          tiers.push(group.slice(i, i + take));
          i += take;
          preferPair = !preferPair;
        }
      }
    }
    return tiers;
  }

  // Default gamified 1 -> 2 -> 1 -> 2 branching constellation rhythm
  const tiers: EnrichedSkillNode[][] = [];
  let idx = 0;
  let rowIndex = 0;
  while (idx < nodes.length) {
    const isBranchRow = rowIndex % 2 === 1;
    if (isBranchRow && idx + 1 < nodes.length) {
      tiers.push([nodes[idx], nodes[idx + 1]]);
      idx += 2;
    } else {
      tiers.push([nodes[idx]]);
      idx += 1;
    }
    rowIndex += 1;
  }
  return tiers;
}

/** Original vector island artwork stays sharp on narrow Android screens. */
function LearningIsland({ locked, mastered }: { locked: boolean; mastered: boolean }) {
  return <Svg pointerEvents="none" accessible={false} width="100%" height={112} viewBox="0 0 200 112">
    <Ellipse cx={100} cy={101} rx={65} ry={8} fill="#4C8494" opacity={0.12} />
    <Path d="M15 48 L39 85 L78 96 L100 108 L126 91 L166 83 L186 48 Z" fill={locked ? '#9A9DA1' : '#A97B54'} />
    <Path d="M39 61 L78 96 L69 64 M100 66 L100 108 L126 63 M151 61 L166 83 L175 56" fill={locked ? '#7D858D' : '#795640'} />
    <Path d="M15 48 Q18 26 54 23 Q77 9 106 20 Q147 11 173 32 L186 48 Q169 73 100 74 Q40 74 15 48" fill={locked ? '#C1CDBA' : '#79AE6B'} stroke={locked ? '#96A58C' : '#4D8154'} strokeWidth={2} />
    <Path d="M22 43 Q45 20 79 27 Q124 15 171 38 Q144 27 112 35 Q63 27 22 43" fill={locked ? '#D9DECF' : '#B7D990'} />
    <Ellipse cx={100} cy={48} rx={43} ry={16} fill={mastered ? '#FFE4A1' : '#E7D2A0'} stroke="#BB955C" strokeWidth={2} />
    <Path d="M98 49 Q126 62 125 72" fill="none" stroke="#FAEBC9" strokeWidth={9} />
    {[32,159].map((x,i) => <G key={x}><Path d={`M${x} 44 L${x} 24`} stroke="#795640" strokeWidth={4}/><Path d={`M${x-12} 31 L${x} ${i ? 9 : 5} L${x+12} 31 Z`} fill={locked ? '#8EAA98' : '#477C60'}/><Path d={`M${x-9} 23 L${x} ${i ? 9 : 5} L${x+9} 23 Z`} fill={locked ? '#B4C6B5' : '#77B180'}/></G>)}
    <Path d="M143 42 L143 13" stroke="#896139" strokeWidth={3}/>
    <Path d="M144 13 L164 17 L144 26 Z" fill={mastered ? '#F8BE3F' : locked ? '#B0A9AD' : '#8D4260'} />
    <Path d="M49 59 L53 51 L57 59 Z M151 60 L155 53 L159 60 Z" fill="#F7DA83" />
  </Svg>;
}

/** Measured anchors keep links attached at every screen width and font scale. */
function SkillMap({ tiers, recommendedId, onSelect }: {
  tiers: EnrichedSkillNode[][]; recommendedId: string | null | undefined;
  onSelect: (node: EnrichedSkillNode) => void;
}) {
  const [width, setWidth] = useState(0);
  const [rows, setRows] = useState<Record<number, { y: number; height: number }>>({});
  const [boxes, setBoxes] = useState<Record<string, { x: number; y: number; width: number; height: number }>>({});
  const flat = tiers.flat();
  const locations = new Map(flat.map(node => {
    const rowIndex = tiers.findIndex(tier => tier.some(item => item.id === node.id));
    const box = boxes[node.id], row = rows[rowIndex];
    return [node.id, box && row ? { x: box.x + box.width / 2, top: row.y + box.y, bottom: row.y + box.y + box.height } : null];
  }));
  const height = Math.max(180, ...Object.values(rows).map(row => row.y + row.height + 32));
  return <View style={styles.mapFrame}>
    <View style={styles.mapBanner}>
      <MaterialIcons name="wb-sunny" size={26} color="#F6CA60" />
      <View style={{ flex: 1 }}><Text style={styles.mapHeading}>Islands of discovery</Text>
        <Text style={styles.mapCaption}>One skill, one island. Build your learning journey.</Text></View>
    </View>
    <View style={styles.mapCanvas} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <Svg pointerEvents="none" accessible={false} width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs><LinearGradient id="mapPaper" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#D9EEF0" /><Stop offset="1" stopColor="#F9EAC7" /></LinearGradient></Defs>
        <Rect width={width} height={height} fill="url(#mapPaper)" />
        {[0,1,2,3,4].map(i => <Path key={i} d={`M ${width/2} 0 L ${width*(i/4)} ${height}`} stroke="#D8AA53" strokeWidth={1} opacity={0.14} />)}
        {Array.from({ length: Math.ceil(height / 100) }, (_, i) => <Circle key={i} cx={i%2 ? width-12 : 12} cy={45+i*100} r={3} fill="#C48B39" opacity={0.45} />)}
        {Array.from({ length: Math.ceil(height / 240) }, (_, i) => <G key={`cloud-${i}`} opacity={0.55} transform={`translate(${i % 2 ? width-65 : 8},${100+i*240})`}><Ellipse cx={25} cy={14} rx={27} ry={9} fill="#FFFFFF"/><Circle cx={18} cy={7} r={11} fill="#FFFFFF"/><Circle cx={33} cy={9} r={8} fill="#FFFFFF"/></G>)}
        {flat.flatMap(target => {
          const reqSet = new Set(target.required_skill_ids);
          const allLinks = [...new Set([...target.required_skill_ids, ...(target.parent_skill_id ? [target.parent_skill_id] : [])])];
          return allLinks.map(parentId => {
            const from = locations.get(parentId), to = locations.get(target.id);
            if (!from || !to || parentId === target.id || to.top <= from.top) return null;
            const isRequiredPrereq = reqSet.has(parentId);
            const source = flat.find(node => node.id === parentId);
            const middle = (from.bottom + to.top) / 2;
            // Route long edges down a side lane, outside intervening cards.
            const long = to.top - from.bottom > 100;
            const lane = from.x <= width/2 ? 8 : width-8;
            const d = long ? `M ${from.x} ${from.bottom} C ${from.x} ${from.bottom+20}, ${lane} ${from.bottom+20}, ${lane} ${from.bottom+32} L ${lane} ${to.top-24} Q ${lane} ${to.top-12}, ${to.x} ${to.top}` : `M ${from.x} ${from.bottom} C ${from.x} ${middle}, ${to.x} ${middle}, ${to.x} ${to.top}`;
            if (!isRequiredPrereq) {
              return (
                <Path
                  key={`group-${parentId}-${target.id}`}
                  d={d}
                  fill="none"
                  stroke="#0D9488"
                  strokeWidth={3}
                  strokeDasharray="3 6"
                  strokeLinecap="round"
                  opacity={0.75}
                />
              );
            }
            return <React.Fragment key={`${parentId}-${target.id}`}><Path d={d} fill="none" stroke="#B8925F" strokeWidth={12}/><Path d={d} fill="none" stroke={source?.is_mastered ? '#C48B26' : '#9A6470'} strokeWidth={8} strokeDasharray={target.is_locked ? '2 7' : '3 3'} strokeLinecap="round" /></React.Fragment>;
          });
        })}
      </Svg>
      {tiers.map((tier,index) => <View key={index} onLayout={event => { const {y,height}=event.nativeEvent.layout; setRows(old => old[index]?.y===y && old[index]?.height===height ? old : {...old,[index]:{y,height}}); }} style={{ flexDirection:'row', justifyContent:'space-around', alignItems:'flex-start', marginBottom:48, paddingTop:index===0 ? 24 : 0 }}>
        {tier.map(node => <View key={node.id} style={{width:tier.length===2 ? '44%' : '70%', alignItems:'center'}} onLayout={event => { const box=event.nativeEvent.layout; setBoxes(old => JSON.stringify(old[node.id])===JSON.stringify(box) ? old : {...old,[node.id]:box}); }}>
          <SkillTreeNodeCard node={node} compact={false} recommended={node.id===recommendedId} onPress={() => onSelect(node)} />
        </View>)}
      </View>)}
    </View>
    <Text style={styles.mapLegend}>Wooden bridges show required prerequisites within this term; dotted teal lines show topic grouping (does not lock access). Tap a skill for its lessons and requirements.</Text>
  </View>;
}

/**
 * Circular Medallion + Mastery Ring + 3-Star Crown for a single Skill Node
 */
function SkillTreeNodeCard({
  node,
  compact,
  recommended,
  onPress,
}: {
  node: EnrichedSkillNode;
  compact?: boolean;
  recommended?: boolean;
  onPress: () => void;
}) {
  const size = compact ? 74 : 82;
  const strokeWidth = 5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ringProgress = Math.min(1, Math.max(0, node.progressRatio));
  const strokeDashoffset = circumference * (1 - ringProgress);

  const isMastered = node.is_mastered;
  const isCompletedAllMods = node.totalModules > 0 && node.completedModules === node.totalModules;
  const isLocked = node.is_locked;

  const ringColor = isMastered
    ? '#F59E0B'
    : isCompletedAllMods
      ? '#16A34A'
      : isLocked
        ? '#D6CFC2'
        : '#7A304A';

  const coreBg = isMastered
    ? '#FEF3C7'
    : isCompletedAllMods
      ? '#DCFCE7'
      : isLocked
        ? '#F3EFE6'
        : '#FFE9CF';

  const iconColor = isMastered
    ? '#B45309'
    : isCompletedAllMods
      ? '#15803D'
      : isLocked
        ? '#A8A29E'
        : '#7A304A';

  const mastery = masteryPresentation(node.mastery_p, node.mastery_status);
  const labelName = node.display_name || node.name;
  const domainIcon = getDomainIcon(node.domain, labelName);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${topicTitle(labelName)}. ${isLocked ? 'Locked. ' : ''}${mastery.label}${isMastered ? ' estimated mastery' : ''}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.nodeContainer,
        compact ? styles.nodeContainerBranch : styles.nodeContainerCenter,
        pressed && { transform: [{ scale: 0.97 }] },
      ]}
    >
      {recommended && <Text style={{ color: '#7A304A', fontSize: 10, fontWeight: '800', marginBottom: 5 }}>RECOMMENDED NEXT</Text>}
      {/* 3-Star Mastery Crown */}
      <View style={styles.starCrown}>
        {[1, 2, 3].map(starIdx => {
          const filled = node.stars >= starIdx;
          return (
            <MaterialIcons
              key={starIdx}
              name={filled ? 'star' : 'star-border'}
              size={starIdx === 2 ? 18 : 15}
              color={filled ? '#F59E0B' : isLocked ? '#D6CFC2' : '#E2C499'}
              style={starIdx === 2 ? { marginTop: -4 } : undefined}
            />
          );
        })}
      </View>

      {/* Circular Medallion with SVG Mastery Progress Ring */}
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={isLocked ? '#E7E0D3' : '#F3E3C3'}
            strokeWidth={strokeWidth}
            fill="none"
          />
          {!isLocked && ringProgress > 0 && (
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={ringColor}
              strokeWidth={strokeWidth}
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              fill="none"
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          )}
        </Svg>

        <View
          style={[
            styles.medallionCore,
            {
              width: size - 14,
              height: size - 14,
              borderRadius: (size - 14) / 2,
              backgroundColor: coreBg,
              borderColor: isMastered ? '#F59E0B' : isLocked ? '#D6CFC2' : '#E9BC58',
            },
          ]}
        >
          {isLocked ? (
            <Feather name="lock" size={24} color="#8A7968" />
          ) : isMastered ? (
            <MaterialIcons name="emoji-events" size={28} color="#D97706" />
          ) : (
            <MaterialIcons name={domainIcon} size={26} color={iconColor} />
          )}
        </View>

        {/* Floating Status Pill on Medallion Bottom */}
        <View
          style={[
            styles.medallionBadge,
            isMastered
              ? styles.medallionBadgeGold
              : isLocked
                ? styles.medallionBadgeLocked
                : styles.medallionBadgeActive,
          ]}
        >
          <Text
            style={[
              styles.medallionBadgeText,
              isMastered && { color: '#78350F' },
              isLocked && { color: '#78716C' },
            ]}
          >
            {isLocked ? 'LOCKED' : mastery.label}
          </Text>
        </View>
      </View>

      <View style={{ width: '100%', marginTop: 4 }}><LearningIsland locked={isLocked} mastered={isMastered} /></View>
      {/* Topic Pedestal Card */}
      <View
        style={[
          styles.nodePedestal,
          isMastered && styles.nodePedestalMastered,
          isLocked && styles.nodePedestalLocked,
        ]}
      >
        {(node.week_label || node.deped_code || node.domain) ? (
          <Text style={styles.nodeCode} numberOfLines={1}>
            {node.week_label || node.deped_code || node.domain}
          </Text>
        ) : null}
        <Text style={[styles.nodeTitle, isLocked && { color: '#78716C' }]} numberOfLines={2}>
          {topicTitle(labelName)}
        </Text>

        <View style={styles.nodeMetaRow}>
          <View
            style={[
              styles.nodeModulePill,
              isCompletedAllMods && { backgroundColor: '#DCFCE7' },
              isLocked && { backgroundColor: '#EAE4D8' },
            ]}
          >
            <MaterialIcons
              name={node.totalModules > 0 ? 'menu-book' : 'bolt'}
              size={11}
              color={isCompletedAllMods ? '#15803D' : isLocked ? '#78716C' : '#7A304A'}
            />
            <Text
              style={[
                styles.nodeModuleText,
                isCompletedAllMods && { color: '#15803D' },
                isLocked && { color: '#78716C' },
              ]}
            >
              {node.totalModules > 0
                ? `${node.completedModules}/${node.totalModules} ${node.totalModules === 1 ? 'lesson' : 'lessons'}`
                : 'Skill Topic'}
            </Text>
          </View>
        </View>

        {node.prereqNames.length > 0 && (
          <View style={styles.prereqTag}>
            <MaterialIcons name="account-tree" size={10} color="#9A4260" />
            <Text style={styles.prereqTagText} numberOfLines={1}>
              Prereq: {node.prereqNames.join(', ')}
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

export default function SkillTreeScreen() {
  const router = useRouter();
  const [selectedTerm, setSelectedTerm] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'tree' | 'modules'>('tree');
  const [activeSkill, setActiveSkill] = useState<EnrichedSkillNode | null>(null);
  const [recommendedSkillId, setRecommendedSkillId] = useState<string | null>(null);
  const [library, setLibrary] = useState<ModuleLibrary | null>(
    () => studentReads.peek<ModuleLibrary>('/classes/my-lesson-modules/')?.data ?? null,
  );
  const [loading, setLoading] = useState(() => !studentReads.peek('/classes/my-lesson-modules/'));
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const sequence = useRef(0);

  const load = useCallback(async (force = false) => {
    const request = ++sequence.current;
    const cached = studentReads.peek<ModuleLibrary>('/classes/my-lesson-modules/');
    if (cached) setLibrary(cached.data);
    setLoading(!cached);
    setError('');
    try {
      const { data } = await readGet<ModuleLibrary>('/classes/my-lesson-modules/', { force });
      if (request === sequence.current) setLibrary(data);
    } catch (e: any) {
      if (request !== sequence.current) return;
      setError(e.response?.data?.error || 'Unable to load your curriculum path.');
      if ([401, 403, 404].includes(e.response?.status)) setLibrary(null);
    } finally {
      if (request === sequence.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void load(true);
  }, [load]);

  useReadRefresh(
    useCallback(() => {
      void load();
      return () => {
        sequence.current += 1;
      };
    }, [load]),
  );

  // Build enriched skill tree nodes (supporting both `library.skills` and module-derived fallback)
  const enrichedSkills = useMemo<EnrichedSkillNode[]>(() => {
    if (!library) return [];
    const mods = library.modules ?? [];
    const rawSkills: SkillNodeData[] = library.skills && library.skills.length > 0
      ? library.skills
      : (() => {
          const map = new Map<string, SkillNodeData>();
          mods.forEach((m, idx) => {
            const key = m.skill_id || m.skill_name || `skill-${idx}`;
            if (!map.has(key)) {
              map.set(key, {
                id: key,
                name: m.skill_name || m.title,
                domain: 'Mathematics',
                deped_code: '',
                term_number: m.term_number ?? 1,
                grade_level: library.grade_level,
                parent_skill_id: null,
                required_skill_ids: [],
                mastery_p: null,
                is_mastered: false,
                is_locked: m.is_locked,
                lock_reason: m.lock_reason,
                availability: m.availability,
              });
            }
          });
          return [...map.values()];
        })();

    const skillById = new Map(rawSkills.map(s => [s.id, s]));

    return rawSkills.map(rawSkill => {
      const presentation = masteryPresentation(rawSkill.mastery_p, rawSkill.mastery_status);
      const sk = { ...rawSkill, mastery_p: presentation.probability, is_mastered: presentation.mastered };
      const skillModules = mods.filter(
        m => (m.skill_id && m.skill_id === sk.id) || (!m.skill_id && m.skill_name === sk.name),
      );
      const completedModules = skillModules.filter(m => m.is_complete).length;
      const totalModules = skillModules.length;
      const moduleProgress = totalModules > 0 ? completedModules / totalModules : 0;
      const masteryRatio = Math.min(1, (sk.mastery_p ?? 0) / MASTERY_GOAL);
      const progressRatio = Math.max(masteryRatio, moduleProgress * 0.9);

      const stars: 0 | 1 | 2 | 3 = sk.is_mastered
        ? 3
        : progressRatio >= 0.5 || (totalModules > 0 && completedModules === totalModules)
          ? 2
          : progressRatio > 0 || skillModules.some(m => m.completed_items > 0)
            ? 1
            : 0;

      const formatLinkedSkillLabel = (ref: { name: string; display_name?: string; term_number?: number }) => {
        const refLabel = ref.display_name || ref.name;
        return ref.term_number && ref.term_number !== sk.term_number
          ? `${refLabel} (Trimester ${ref.term_number})`
          : refLabel;
      };

      const prereqNames =
        Array.isArray(sk.required_skills_detail) && sk.required_skills_detail.length > 0
          ? sk.required_skills_detail.map(d => formatLinkedSkillLabel(d)).filter(Boolean)
          : sk.required_skill_ids
              .map(id => {
                const found = skillById.get(id);
                return found ? formatLinkedSkillLabel(found) : null;
              })
              .filter((n): n is string => Boolean(n));

      let parentGroupName: string | null = null;
      if (sk.parent_skill_id && !sk.required_skill_ids.includes(sk.parent_skill_id)) {
        const parentRef = sk.parent_skill_detail || skillById.get(sk.parent_skill_id);
        if (parentRef) {
          parentGroupName = formatLinkedSkillLabel(parentRef);
        }
      }

      return {
        ...sk,
        modules: skillModules,
        completedModules,
        totalModules,
        progressRatio,
        stars,
        prereqNames,
        parentGroupName,
      };
    });
  }, [library]);

  const filteredSkills = useMemo(
    () => enrichedSkills.filter(s => selectedTerm === null || s.term_number === selectedTerm),
    [enrichedSkills, selectedTerm],
  );

  const filteredModules = useMemo(
    () => library?.modules.filter(m => selectedTerm === null || m.term_number === selectedTerm) ?? [],
    [library, selectedTerm],
  );

  const lessonGroups = useMemo(() => {
    const skillIndex = new Map<string, number>();
    const skillDisplay = new Map<string, string>();
    enrichedSkills.forEach((sk, idx) => {
      skillIndex.set(sk.id, idx);
      skillDisplay.set(sk.id, sk.display_name || sk.name);
    });
    const groups = new Map<string, { key: string; name: string; term?: number; sortOrder: number; lessons: LessonModule[] }>();
    for (const lesson of filteredModules) {
      const key = `${lesson.term_number}:${lesson.skill_id || lesson.skill_name}`;
      const displayName = (lesson.skill_id && skillDisplay.get(lesson.skill_id)) || lesson.skill_name || 'Mathematics';
      const sortOrder = lesson.skill_id && skillIndex.has(lesson.skill_id) ? skillIndex.get(lesson.skill_id)! : 9999;
      if (!groups.has(key)) groups.set(key, { key, name: displayName, term: lesson.term_number, sortOrder, lessons: [] });
      groups.get(key)!.lessons.push(lesson);
    }
    return [...groups.values()]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(group => ({ ...group, lessons: [...group.lessons].sort((a, b) => a.order - b.order) }));
  }, [filteredModules, enrichedSkills]);

  // Group filtered skills by trimester for clear milestone gates
  const trimesterSections = useMemo(() => {
    const termsToRender = selectedTerm !== null ? [selectedTerm] : [1, 2, 3];
    return termsToRender
      .map(termNum => {
        const termSkills = filteredSkills.filter(s => s.term_number === termNum);
        const release = library?.terms?.find(t => t.term_number === termNum);
        return {
          termNumber: termNum,
          isLocked: Boolean(release?.is_locked),
          skills: termSkills,
          tiers: buildBranchingTiers(termSkills),
        };
      })
      .filter(sec => sec.skills.length > 0 || selectedTerm === sec.termNumber);
  }, [filteredSkills, library?.terms, selectedTerm]);

  const totalSkillsCount = enrichedSkills.length;
  const masteredSkillsCount = enrichedSkills.filter(s => s.is_mastered).length;
  const unlockedSkillsCount = enrichedSkills.filter(s => !s.is_locked).length;
  const completedModsCount = library?.modules.filter(m => m.is_complete).length ?? 0;
  const totalModsCount = library?.modules.length ?? 0;

  useJourneyReady('student.skill-tree', !loading && !!library && !error);

  return (
    <StudentScreen style={styles.screen} edges={['top', 'left', 'right']}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={light.student} />
          <Text style={styles.subtitle}>Charting your skill constellation…</Text>
        </View>
      ) : error && !library ? (
        <View style={styles.center}>
          <MaterialIcons name="explore-off" size={56} color="#E9BC58" />
          <Text style={styles.errorTitle}>{error}</Text>
          <TouchableOpacity style={styles.retry} onPress={() => load(true)}>
            <Text style={{ color: '#FFF', fontWeight: '800' }}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: 36 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={light.student} />}
          showsVerticalScrollIndicator={false}
        >
          <RecommendationCard onPrimary={setRecommendedSkillId} />
          {/* Sunlit Adventure Hero Card */}
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={{ flex: 1 }}>
                <View style={styles.eyebrowPill}>
                  <MaterialIcons name="auto-awesome" size={12} color="#B45309" />
                  <Text style={styles.eyebrowText}>
                    {library ? `GRADE ${library.grade_level} · ${library.class_name.toUpperCase()}` : 'SINAG SKILL REALM'}
                  </Text>
                </View>
                <Text style={styles.title}>Skill Tree Path</Text>
                <Text style={styles.subtitle}>
                  Choose a topic to see its lessons. Complete activities and build skill mastery as you learn.
                </Text>
              </View>
              <LightArt kind="path" size={82} />
            </View>

            {/* 3 Adventure Summary Pills */}
            <View style={styles.statsStrip}>
              <View style={[styles.statBox, { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' }]}>
                <MaterialIcons name="stars" size={18} color="#D97706" />
                <View>
                  <Text style={styles.statValue}>{masteredSkillsCount}/{totalSkillsCount}</Text>
                  <Text style={styles.statLabel}>Mastered</Text>
                </View>
              </View>
              <View style={[styles.statBox, { backgroundColor: '#F8E2E5', borderColor: '#DDA7B5' }]}>
                <MaterialIcons name="lock-open" size={17} color="#7A304A" />
                <View>
                  <Text style={styles.statValue}>{unlockedSkillsCount}/{totalSkillsCount}</Text>
                  <Text style={styles.statLabel}>Unlocked</Text>
                </View>
              </View>
              <View style={[styles.statBox, { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' }]}>
                <MaterialIcons name="menu-book" size={17} color="#15803D" />
                <View>
                  <Text style={styles.statValue}>{completedModsCount}/{totalModsCount}</Text>
                  <Text style={styles.statLabel}>Modules</Text>
                </View>
              </View>
            </View>

            {/* View Switcher: Branching Skill Map vs Linear Module List */}
            <View style={styles.modeSwitchRow}>
              <TouchableOpacity
                accessibilityRole="tab"
                accessibilityState={{ selected: viewMode === 'tree' }}
                onPress={() => setViewMode('tree')}
                style={[styles.modeBtn, viewMode === 'tree' && styles.modeBtnActive]}
              >
                <MaterialIcons
                  name="account-tree"
                  size={16}
                  color={viewMode === 'tree' ? '#FFF' : '#542E43'}
                />
                <Text style={[styles.modeBtnText, viewMode === 'tree' && styles.modeBtnTextActive]}>
                  Branching Skill Tree
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="tab"
                accessibilityState={{ selected: viewMode === 'modules' }}
                onPress={() => setViewMode('modules')}
                style={[styles.modeBtn, viewMode === 'modules' && styles.modeBtnActive]}
              >
                <MaterialIcons
                  name="view-agenda"
                  size={16}
                  color={viewMode === 'modules' ? '#FFF' : '#542E43'}
                />
                <Text style={[styles.modeBtnText, viewMode === 'modules' && styles.modeBtnTextActive]}>
                  Topics & Lessons
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {!!error && (
            <Text accessibilityRole="alert" style={[styles.subtitle, { marginHorizontal: 20, marginBottom: 6 }]}>
              {error} Showing previously loaded content.
            </Text>
          )}

          <TermStrip terms={library?.terms} selected={selectedTerm} onSelect={setSelectedTerm} />

          {viewMode === 'tree' ? (
            <>
              {/* Legend Bar */}
              <View style={styles.legendBar}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]} />
                  <Text style={styles.legendText}>Mastered (≥95%)</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#7A304A' }]} />
                  <Text style={styles.legendText}>Active Topic</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#D6CFC2' }]} />
                  <Text style={styles.legendText}>Locked Gate</Text>
                </View>
              </View>

              {trimesterSections.length === 0 || filteredSkills.length === 0 ? (
                <View style={styles.emptyCard}>
                  <MaterialIcons name="explore" size={44} color="#E9BC58" />
                  <Text style={styles.emptyTitle}>No topics in this view yet</Text>
                  <Text style={styles.subtitle}>
                    Select another trimester or check back once your teacher releases curriculum topics.
                  </Text>
                </View>
              ) : (
                trimesterSections.map(section => {
                  const masteredInTerm = section.skills.filter(s => s.is_mastered).length;
                  return (
                    <View key={section.termNumber} style={styles.trimesterCanvas}>
                      {/* Trimester Gate Banner */}
                      <View
                        style={[
                          styles.trimesterGate,
                          section.isLocked && styles.trimesterGateLocked,
                        ]}
                      >
                        <View style={styles.trimesterGateIcon}>
                          <Feather
                            name={section.isLocked ? 'lock' : 'sun'}
                            size={18}
                            color={section.isLocked ? '#78716C' : '#B45309'}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.trimesterGateEyebrow}>
                            TRIMESTER {section.termNumber} REALM
                          </Text>
                          <Text style={styles.trimesterGateTitle}>
                            {section.isLocked
                              ? 'Locked by Teacher'
                              : `${section.skills.length} Curriculum ${section.skills.length === 1 ? 'Topic' : 'Topics'}`}
                          </Text>
                        </View>
                        <View style={styles.trimesterGateBadge}>
                          <MaterialIcons name="stars" size={14} color="#D97706" />
                          <Text style={styles.trimesterGateBadgeText}>
                            {masteredInTerm}/{section.skills.length}
                          </Text>
                        </View>
                      </View>

                      {/* Branching Tiers & SVG Constellation Connectors */}
                      <SkillMap tiers={section.tiers} recommendedId={recommendedSkillId} onSelect={setActiveSkill} />
                    </View>
                  );
                })
              )}
            </>
          ) : (
            <View style={{ marginTop: 6 }}>
              <View style={styles.note}>
                <Text style={styles.noteTitle}>Choose a topic, then a lesson</Text>
                <Text style={styles.subtitle}>
                  Each topic contains several lessons. Lesson progress counts completed activities; skill mastery is shown separately in the skill tree.
                </Text>
              </View>
              {filteredModules.length ? (
                lessonGroups.map(group => (
                  <View key={group.key} style={{ marginBottom: 20 }}>
                    <View style={[styles.note, { marginBottom: 12 }]}>
                      <Text style={styles.subtitle}>TERM {group.term ?? '?'} ? TOPIC</Text>
                      <Text style={styles.noteTitle}>{group.name}</Text>
                      <Text style={styles.subtitle}>
                        {group.lessons.filter(lesson => lesson.is_complete).length} of {group.lessons.length} lessons completed
                      </Text>
                    </View>
                    {group.lessons.map((mod, idx) => (
                      <CurriculumPathNode
                        key={mod.id}
                        module={mod}
                        index={idx}
                        isLast={idx === group.lessons.length - 1}
                        onPress={() => router.push({
                          pathname: '/curriculum/module/[moduleId]',
                          params: { moduleId: mod.id },
                        } as any)}
                      />
                    ))}
                  </View>
                ))
              ) : (
                <View style={styles.emptyCard}>
                  <MaterialIcons name="menu-book" size={44} color="#E9BC58" />
                  <Text style={styles.emptyTitle}>No lessons published yet</Text>
                  <Text style={styles.subtitle}>
                    Your teacher’s lessons will appear here when published.
                  </Text>
                </View>
              )}
            </View>
          )}
        </ScrollView>
      )}

      {/* Interactive Skill Node Inspector Bottom Sheet */}
      <Modal
        visible={activeSkill !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveSkill(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setActiveSkill(null)} />
          {activeSkill && (
            <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheetSafe}>
              <View style={styles.sheetCard}>
                <View style={styles.sheetHandle} />

                {/* Sheet Header */}
                <View style={styles.sheetHeader}>
                  <View
                    style={[
                      styles.sheetIconBox,
                      activeSkill.is_mastered
                        ? { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' }
                        : activeSkill.is_locked
                          ? { backgroundColor: '#F3EFE6', borderColor: '#D6CFC2' }
                          : { backgroundColor: '#FFE9CF', borderColor: '#E9BC58' },
                    ]}
                  >
                    <MaterialIcons
                      name={
                        activeSkill.is_locked
                          ? 'lock'
                          : activeSkill.is_mastered
                            ? 'emoji-events'
                            : getDomainIcon(activeSkill.domain, activeSkill.name)
                      }
                      size={26}
                      color={
                        activeSkill.is_mastered
                          ? '#D97706'
                          : activeSkill.is_locked
                            ? '#78716C'
                            : '#7A304A'
                      }
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sheetEyebrow}>
                      TRIMESTER {activeSkill.term_number}
                      {activeSkill.week_label ? ` · ${activeSkill.week_label.toUpperCase()}` : activeSkill.deped_code ? ` · ${activeSkill.deped_code}` : ''}
                      {activeSkill.domain ? ` · ${activeSkill.domain.toUpperCase()}` : ''}
                    </Text>
                    <Text style={styles.sheetTitle}>{topicTitle(activeSkill.display_name || activeSkill.name)}</Text>
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Close topic details"
                    onPress={() => setActiveSkill(null)}
                    style={styles.closeBtn}
                  >
                    <MaterialIcons name="close" size={22} color="#542E43" />
                  </TouchableOpacity>
                </View>

                <ScrollView
                  style={{ maxHeight: 420 }}
                  contentContainerStyle={{ paddingBottom: 16 }}
                  showsVerticalScrollIndicator={false}
                >
                  {/* Mastery & Progress Meters */}
                  <RecommendationCard skillId={activeSkill.id} />
                  <View style={styles.masteryPanel}>
                    <View style={styles.masteryRow}>
                      <View>
                        <Text style={styles.masteryLabel}>TOPIC MASTERY</Text>
                        <Text style={styles.masteryHint}>
                          Keep answering to reach mastery.
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.masteryPill,
                          activeSkill.is_mastered && { backgroundColor: '#DCFCE7' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.masteryPillText,
                            activeSkill.is_mastered && { color: '#15803D' },
                          ]}
                        >
                          {masteryPresentation(activeSkill.mastery_p, activeSkill.mastery_status).label}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${Math.min(100, Math.round(((activeSkill.mastery_p ?? 0) / MASTERY_GOAL) * 100))}%`,
                            backgroundColor: activeSkill.is_mastered ? '#16A34A' : '#D97706',
                          },
                        ]}
                      />
                    </View>
                  </View>

                  {/* Lock or Prerequisite Notice */}
                  {activeSkill.is_locked && (
                    <View style={styles.lockAlert}>
                      <MaterialIcons name="lock-outline" size={18} color="#9A3412" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lockAlertTitle}>Topic Gate Locked</Text>
                        <Text style={styles.lockAlertBody}>
                          {availabilityMessage(activeSkill.availability)}
                        </Text>
                      </View>
                    </View>
                  )}

                  {activeSkill.prereqNames.length > 0 && (
                    <View style={styles.prereqBox}>
                      <Text style={styles.sectionHeader}>PREREQUISITE SKILLS (REQUIRED FOR ACCESS)</Text>
                      <View style={styles.prereqChipsRow}>
                        {activeSkill.prereqNames.map(pName => (
                          <View key={pName} style={styles.prereqChip}>
                            <MaterialIcons name="account-tree" size={13} color="#7A304A" />
                            <Text style={styles.prereqChipText}>{pName}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  )}

                  {activeSkill.parentGroupName && (
                    <View style={[styles.prereqBox, { backgroundColor: '#F0FDFA', borderRadius: 12, padding: 10, borderWidth: 1, borderColor: '#CCFBF1' }]}>
                      <Text style={[styles.sectionHeader, { color: '#0F766E', marginBottom: 4 }]}>
                        TOPIC GROUPING / RECOMMENDED SEQUENCE
                      </Text>
                      <View style={styles.prereqChipsRow}>
                        <View style={[styles.prereqChip, { backgroundColor: '#CCFBF1', borderColor: '#99F6E4' }]}>
                          <MaterialIcons name="folder-open" size={13} color="#0F766E" />
                          <Text style={[styles.prereqChipText, { color: '#115E59' }]}>
                            {activeSkill.parentGroupName}
                          </Text>
                        </View>
                      </View>
                      <Text style={{ fontSize: 11, color: '#0F766E', marginTop: 6, fontWeight: '600' }}>
                        Recommended sequence — does not lock access.
                      </Text>
                    </View>
                  )}

                  {/* Modules Inside This Skill */}
                  <Text style={styles.sectionHeader}>
                    LESSONS IN THIS TOPIC ({activeSkill.modules.length})
                  </Text>
                  {activeSkill.modules.length === 0 ? (
                    <View style={styles.noModulesBox}>
                      <MaterialIcons name="hourglass-empty" size={28} color="#D97706" />
                      <Text style={styles.noModulesTitle}>No lessons published yet</Text>
                      <Text style={styles.noModulesSub}>
                        Your teacher hasn’t published a lesson under this topic yet.
                      </Text>
                    </View>
                  ) : (
                    [...activeSkill.modules].sort((a, b) => a.order - b.order).map((mod, index) => {
                      const pct =
                        mod.total_items > 0
                          ? Math.round((mod.completed_items / mod.total_items) * 100)
                          : 0;
                      return (
                        <TouchableOpacity
                          key={mod.id}
                          style={[
                            styles.sheetModuleCard,
                            mod.is_complete && styles.sheetModuleComplete,
                            mod.is_locked && styles.sheetModuleLocked,
                          ]}
                          activeOpacity={0.85}
                          onPress={() => {
                            if (mod.is_locked) {
                              AppAlert.alert(
                                'Lesson locked',
                                availabilityMessage(mod.availability),
                              );
                              return;
                            }
                            setActiveSkill(null);
                            router.push({
                              pathname: '/curriculum/module/[moduleId]',
                              params: { moduleId: mod.id },
                            } as any);
                          }}
                        >
                          <View
                            style={[
                              styles.sheetModuleIcon,
                              mod.is_complete
                                ? { backgroundColor: '#DCFCE7' }
                                : mod.is_locked
                                  ? { backgroundColor: '#EAE4D8' }
                                  : { backgroundColor: '#FFE9CF' },
                            ]}
                          >
                            <MaterialIcons
                              name={
                                mod.is_complete
                                  ? 'check-circle'
                                  : mod.is_locked
                                    ? 'lock'
                                    : 'play-arrow'
                              }
                              size={22}
                              color={
                                mod.is_complete
                                  ? '#15803D'
                                  : mod.is_locked
                                    ? '#78716C'
                                    : '#7A304A'
                              }
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.sheetModuleTitle}>Lesson {index + 1}: {lessonTitle(mod.title)}</Text>
                            <Text style={styles.sheetModuleMeta}>
                              {mod.is_locked
                                ? availabilityMessage(mod.availability)
                                : mod.total_items > 0
                                  ? `${mod.completed_items}/${mod.total_items} activities completed (${pct}%)`
                                  : 'Open lesson'}
                            </Text>
                          </View>
                          <MaterialIcons
                            name={mod.is_locked ? 'info-outline' : 'chevron-right'}
                            size={22}
                            color="#7A304A"
                          />
                        </TouchableOpacity>
                      );
                    })
                  )}
                </ScrollView>
              </View>
            </SafeAreaView>
          )}
        </View>
      </Modal>
    </StudentScreen>
  );
}

const styles = StyleSheet.create({
  mapFrame: { marginTop: 16, borderRadius: 24, borderWidth: 2, borderColor: '#C79A48', overflow: 'hidden', backgroundColor: '#F4DEB2' },
  mapBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: '#63374A', borderBottomWidth: 3, borderBottomColor: '#DAB263' },
  mapHeading: { color: '#FFF1CE', fontSize: 18, fontWeight: '900' },
  mapCaption: { color: '#EED5B8', fontSize: 12, marginTop: 3 },
  mapCanvas: { position: 'relative' },
  mapLegend: { color: '#6B4C37', fontSize: 12, lineHeight: 18, padding: 14, backgroundColor: '#FFF2D3' },
  screen: { flex: 1, backgroundColor: '#FFF4DD' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28 },
  errorTitle: { color: '#542E43', fontSize: 15, fontWeight: '700', textAlign: 'center', marginTop: 12 },
  retry: {
    marginTop: 16,
    backgroundColor: light.student,
    borderRadius: 999,
    paddingHorizontal: 24,
    paddingVertical: 12,
    minHeight: 48,
    justifyContent: 'center',
  },

  // Hero Card
  heroCard: {
    marginHorizontal: 14,
    marginTop: 10,
    marginBottom: 4,
    padding: 16,
    backgroundColor: 'rgba(255, 250, 235, 0.96)',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    shadowColor: '#8C4A27',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 4,
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eyebrowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: '#FFE9CF',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 6,
  },
  eyebrowText: { color: '#8C4A27', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  title: { color: '#3D2230', fontSize: 23, fontWeight: '900', letterSpacing: -0.3 },
  subtitle: { color: '#6E5A4F', fontSize: 12.5, lineHeight: 18, marginTop: 4 },

  statsStrip: { flexDirection: 'row', gap: 8, marginTop: 14 },
  statBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 13,
    borderWidth: 1,
  },
  statValue: { color: '#3D2230', fontSize: 13, fontWeight: '900' },
  statLabel: { color: '#6E5A4F', fontSize: 10, fontWeight: '700' },

  modeSwitchRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    backgroundColor: '#F5E8D0',
    padding: 4,
    borderRadius: 14,
  },
  modeBtn: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 11,
    paddingHorizontal: 10,
  },
  modeBtnActive: {
    backgroundColor: '#7A304A',
    shadowColor: '#541D31',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  modeBtnText: { color: '#542E43', fontSize: 12, fontWeight: '800' },
  modeBtnTextActive: { color: '#FFFFFF' },

  // Legend
  legendBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginHorizontal: 18,
    marginTop: 4,
    marginBottom: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255, 252, 244, 0.85)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EAD7B7',
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 9, height: 9, borderRadius: 5 },
  legendText: { color: '#6E5A4F', fontSize: 11, fontWeight: '700' },

  // Trimester Constellation Section
  trimesterCanvas: {
    marginHorizontal: 14,
    marginTop: 10,
    paddingBottom: 20,
    backgroundColor: 'rgba(255, 251, 240, 0.92)',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    overflow: 'hidden',
  },
  trimesterGate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFE9CF',
    borderBottomWidth: 1,
    borderBottomColor: '#E9BC58',
  },
  trimesterGateLocked: {
    backgroundColor: '#EFEAE0',
    borderBottomColor: '#DDD4C5',
  },
  trimesterGateIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#FFFDF8',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E9BC58',
  },
  trimesterGateEyebrow: { color: '#8C4A27', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  trimesterGateTitle: { color: '#3D2230', fontSize: 15, fontWeight: '900', marginTop: 1 },
  trimesterGateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFDF8',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E9BC58',
  },
  trimesterGateBadgeText: { color: '#78350F', fontSize: 12, fontWeight: '900' },

  treeStage: { paddingTop: 18, paddingHorizontal: 10 },
  tierRow: { flexDirection: 'row', alignItems: 'flex-start' },
  tierRowSingle: { justifyContent: 'center' },
  tierRowDual: { justifyContent: 'space-around' },
  connectorWrap: { height: 54, width: '100%', alignItems: 'center', justifyContent: 'center' },

  // Skill Node
  nodeContainer: { alignItems: 'center' },
  nodeContainerCenter: { width: '100%', maxWidth: 200 },
  nodeContainerBranch: { width: '47%', maxWidth: 165 },
  starCrown: { flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: 3 },
  medallionCore: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    shadowColor: '#7A304A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
    elevation: 3,
  },
  medallionBadge: {
    position: 'absolute',
    bottom: -4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#FFFDF8',
  },
  medallionBadgeActive: { backgroundColor: '#7A304A' },
  medallionBadgeGold: { backgroundColor: '#FDE68A', borderColor: '#F59E0B' },
  medallionBadgeLocked: { backgroundColor: '#E7E0D3', borderColor: '#FFF' },
  medallionBadgeText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '900', letterSpacing: 0.3 },

  nodePedestal: {
    marginTop: 9,
    width: '100%',
    backgroundColor: '#FFFDF8',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#E9BC58',
    alignItems: 'center',
    shadowColor: '#8C4A27',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 4,
    elevation: 2,
  },
  nodePedestalMastered: { backgroundColor: '#FFFBEB', borderColor: '#F59E0B' },
  nodePedestalLocked: { backgroundColor: '#F5F1E8', borderColor: '#DDD4C5' },
  nodeCode: { color: '#9A4260', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.4, marginBottom: 2 },
  nodeTitle: {
    color: '#3D2230',
    fontSize: 12.5,
    lineHeight: 16.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  nodeMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  nodeModulePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFE9CF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  nodeModuleText: { color: '#7A304A', fontSize: 10, fontWeight: '800' },
  prereqTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#F8E2E5',
  },
  prereqTagText: { color: '#7A304A', fontSize: 9.5, fontWeight: '700' },

  // Note / Empty
  note: {
    marginHorizontal: 18,
    marginBottom: 12,
    padding: 15,
    backgroundColor: '#FFFDF8',
    borderWidth: 1,
    borderColor: '#E9BC58',
    borderRadius: 16,
  },
  noteTitle: { color: '#3D2230', fontWeight: '800', fontSize: 15 },
  emptyCard: {
    margin: 18,
    padding: 28,
    backgroundColor: '#FFFDF8',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E9BC58',
    alignItems: 'center',
  },
  emptyTitle: { color: '#3D2230', fontSize: 16, fontWeight: '800', marginTop: 10 },

  // Bottom Sheet Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.52)',
    justifyContent: 'flex-end',
  },
  sheetSafe: { width: '100%' },
  sheetCard: {
    backgroundColor: '#FFFDF8',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 20,
    borderTopWidth: 2,
    borderColor: '#E9BC58',
  },
  sheetHandle: {
    width: 42,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#D6CFC2',
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  sheetIconBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetEyebrow: { color: '#8C4A27', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  sheetTitle: { color: '#3D2230', fontSize: 18, fontWeight: '900', marginTop: 2 },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFE9CF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  masteryPanel: {
    backgroundColor: '#FFF6E5',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E9BC58',
    marginBottom: 12,
  },
  masteryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  masteryLabel: { color: '#7A304A', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 },
  masteryHint: { color: '#6E5A4F', fontSize: 11.5, marginTop: 2 },
  masteryPill: {
    backgroundColor: '#FFE9CF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  masteryPillText: { color: '#7A304A', fontSize: 12, fontWeight: '900' },
  progressTrack: {
    height: 8,
    backgroundColor: '#EAD7B7',
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 10,
  },
  progressFill: { height: '100%', borderRadius: 4 },

  lockAlert: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  lockAlertTitle: { color: '#9A3412', fontSize: 12.5, fontWeight: '800' },
  lockAlertBody: { color: '#7C2D12', fontSize: 12, marginTop: 2, lineHeight: 17 },

  prereqBox: { marginBottom: 12 },
  sectionHeader: {
    color: '#785A46',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: 4,
  },
  prereqChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  prereqChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8E2E5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  prereqChipText: { color: '#7A304A', fontSize: 11.5, fontWeight: '700' },

  noModulesBox: {
    padding: 20,
    backgroundColor: '#FFF9EE',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EAD7B7',
    alignItems: 'center',
  },
  noModulesTitle: { color: '#3D2230', fontSize: 14, fontWeight: '800', marginTop: 6 },
  noModulesSub: { color: '#6E5A4F', fontSize: 12, textAlign: 'center', marginTop: 3 },

  sheetModuleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFDF8',
    borderRadius: 15,
    padding: 13,
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
  },
  sheetModuleComplete: { backgroundColor: '#F0FDF4', borderColor: '#86EFAC' },
  sheetModuleLocked: { backgroundColor: '#F5F1E8', borderColor: '#DDD4C5', opacity: 0.85 },
  sheetModuleIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetModuleTitle: { color: '#3D2230', fontSize: 14, fontWeight: '800' },
  sheetModuleMeta: { color: '#6E5A4F', fontSize: 11.5, marginTop: 2 },
});

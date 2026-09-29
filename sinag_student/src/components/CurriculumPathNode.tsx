import React, { useEffect } from 'react';
import Svg, { Path } from 'react-native-svg';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, { 
  useAnimatedStyle, 
  useSharedValue, 
  withRepeat, 
  withSequence, 
  withTiming 
} from 'react-native-reanimated';

const { width } = Dimensions.get('window');
const NODE_SIZE = 80;

type ModuleNode = {
  id: string;
  title: string;
  is_locked: boolean;
  is_complete: boolean;
  lock_reason: 'date' | 'prerequisite' | null;
  unlock_at: string | null;
  completed_items: number;
  total_items: number;
  order: number;
};

type Props = {
  module: ModuleNode;
  index: number;
  isLast?: boolean;
  onPress: () => void;
};

// Simple helper to calculate a winding path offset
function getOffsetX(index: number): number {
  const MAX_OFFSET = width / 3.5;
  // Sin wave pattern: 0, 1, 0, -1, 0...
  const cycle = index % 4;
  if (cycle === 0) return 0;
  if (cycle === 1) return MAX_OFFSET;
  if (cycle === 2) return 0;
  return -MAX_OFFSET;
}

export default function CurriculumPathNode({ module, index, isLast = false, onPress }: Props) {
  const offsetX = getOffsetX(index);
  const isActive = !module.is_locked && !module.is_complete;

  // Pulsing animation for the active node
  const scale = useSharedValue(1);
  useEffect(() => {
    if (isActive) {
      scale.value = withRepeat(
        withSequence(
          withTiming(1.08, { duration: 800 }),
          withTiming(1, { duration: 800 })
        ),
        -1, // infinite
        true // reverse
      );
    } else {
      scale.value = 1;
    }
  }, [isActive]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const renderIcon = () => {
    if (module.is_complete) return <MaterialIcons name="star" size={38} color="#f59e0b" />;
    if (module.is_locked) return <MaterialIcons name="lock" size={32} color="#94a3b8" />;
    return <MaterialIcons name="local-fire-department" size={40} color="#fff" />;
  };

  const pct = module.total_items > 0 ? module.completed_items / module.total_items : 0;

  // SVG Connector Logic
  const nextOffsetX = getOffsetX(index + 1);
  const dx = nextOffsetX - offsetX;
  // A rough estimate of the Y distance to the next node
  const dy = 160; 
  
  // Create an S-curve path
  // Start at center bottom of this node, end at center top of next node.
  const startX = 0;
  const startY = 0;
  const endX = dx;
  const endY = dy;
  const controlY = dy / 2;
  
  const pathD = `M ${startX} ${startY} C ${startX} ${controlY}, ${endX} ${controlY}, ${endX} ${endY}`;
  
  // Color based on completion
  const pathColor = module.is_complete ? '#0284c7' : '#e2e8f0';

  return (
    <View style={[styles.container, { transform: [{ translateX: offsetX }] }]}>
      {/* Tooltip / Label */}
      <View style={[styles.labelBubble, module.is_locked && styles.labelLocked]}>
        <Text style={[styles.labelText, module.is_locked && { color: '#64748b' }]} numberOfLines={2}>
          {module.title}
        </Text>
        {!module.is_locked && (
          <Text style={styles.labelSub}>
            {module.is_complete 
              ? 'Completed!' 
              : `${module.completed_items}/${module.total_items} items · Est. ${module.total_items * 5}m`}
          </Text>
        )}
        {module.is_locked && module.lock_reason === 'date' && (
          <Text style={styles.labelSubLocked}>Unlocks later</Text>
        )}
        {module.is_locked && module.lock_reason === 'prerequisite' && (
          <Text style={styles.labelSubLocked}>Locked</Text>
        )}
      </View>

      {/* Node Button and Connector Wrapper */}
      <View style={{ position: 'relative', alignItems: 'center' }}>
        {!isLast && (
          <View style={styles.svgContainer}>
            <Svg width={Math.max(Math.abs(dx) + 40, 40)} height={dy} style={{ transform: [{ translateX: Math.min(0, dx) - 20 }] }}>
              <Path 
                d={`M ${startX - Math.min(0, dx) + 20} ${startY} C ${startX - Math.min(0, dx) + 20} ${controlY}, ${endX - Math.min(0, dx) + 20} ${controlY}, ${endX - Math.min(0, dx) + 20} ${endY}`} 
                fill="none" 
                stroke={pathColor} 
                strokeWidth={8} 
                strokeLinecap="round"
              />
            </Svg>
          </View>
        )}

        <TouchableOpacity 
          activeOpacity={0.8} 
          onPress={onPress}
          disabled={module.is_locked}
        >
          <Animated.View style={[
            styles.node,
            module.is_complete && styles.nodeComplete,
            module.is_locked && styles.nodeLocked,
            isActive && styles.nodeActive,
            animatedStyle
          ]}>
            {/* Progress Ring Background for Active nodes */}
            {isActive && (
              <View style={styles.progressRingBg} />
            )}
            {isActive && pct > 0 && (
              <View style={[styles.progressRingFill, { height: `${pct * 100}%` as any }]} />
            )}

            {renderIcon()}
          </Animated.View>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginVertical: 20,
    width: 200,
    zIndex: 1, // Ensure nodes sit above SVG
  },
  svgContainer: {
    position: 'absolute',
    top: NODE_SIZE / 2, // Start from center of node
    left: '50%',
    zIndex: -1,
  },
  node: {
    width: NODE_SIZE,
    height: NODE_SIZE,
    borderRadius: NODE_SIZE / 2,
    borderWidth: 6,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 4,
    overflow: 'hidden', // for progress fill
    backgroundColor: '#e2e8f0', // fallback
    borderColor: '#cbd5e1',
  },
  nodeComplete: {
    backgroundColor: '#fef3c7',
    borderColor: '#fbbf24',
  },
  nodeActive: {
    backgroundColor: '#0061a5',
    borderColor: '#0284c7',
  },
  nodeLocked: {
    backgroundColor: '#f1f5f9',
    borderColor: '#e2e8f0',
  },
  progressRingBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#1d4ed8',
  },
  progressRingFill: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#38bdf8', // brighter blue for fill
  },
  
  labelBubble: {
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginBottom: 10,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#0061a5',
    maxWidth: 180,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  labelLocked: {
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  labelText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
  },
  labelSub: {
    fontSize: 11,
    color: '#0284c7',
    fontWeight: '700',
    marginTop: 2,
  },
  labelSubLocked: {
    fontSize: 10,
    color: '#94a3b8',
    fontWeight: '700',
    marginTop: 2,
    textTransform: 'uppercase',
  },
});

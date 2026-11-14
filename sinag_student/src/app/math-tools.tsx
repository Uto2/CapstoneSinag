import Calculator from '../components/visual/Calculator';
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import StudentScreen from '../components/StudentScreen';
import MathEngineView from '../components/visual/MathEngineView';
import NumericVisualAnswer from '../../../sinag_shared/visual/NumericVisualAnswer';
import { CompactChoiceField, type ChoiceOption } from '../../../sinag_shared/MobileChoiceSheet';
import type { WidgetConfig } from '../../../sinag_shared/visual/bridge';

const examples = require('../../../sinag_shared/adaptive/widget_vectors.json').examples;

const TOOL_CATALOGUE: [string, string, string, string][] = [
  ['point', 'Plot points', 'Graphs', 'Plot coordinates (x, y) on the Cartesian plane'],
  ['line', 'Straight lines', 'Graphs', 'Explore slope, intercepts, and linear graphs'],
  ['parabola', 'Parabolas', 'Graphs', 'Explore quadratic vertex and curve openings'],
  ['point1d', 'Number line', 'Geometry & Measurement', 'Place values and measurements on a 1D scale'],
  ['interval', 'Intervals', 'Geometry & Measurement', 'Mark bounded and unbounded solution intervals'],
  ['angle', 'Measure angles', 'Geometry & Measurement', 'Construct and measure angles in degrees'],
  ['polygon', 'Polygons', 'Geometry & Measurement', 'Inspect polygon vertices and side lengths'],
  ['arc', 'Circle arcs', 'Geometry & Measurement', 'Explore central angles and circular arcs'],
  ['trig_ratio', 'Triangle ratios', 'Geometry & Measurement', 'Identify opposite, adjacent, and hypotenuse sides'],
  ['dimension', 'Solid dimensions', 'Geometry & Measurement', 'Adjust 3D solid measurements and dimensions'],
  ['venn_regions', 'Venn diagrams', 'Probability & Sets', 'Shade set unions, intersections, and complements'],
  ['tree_outcomes', 'Probability trees', 'Probability & Sets', 'Trace branches and compound sample-space outcomes'],
];

export default function MathTools() {
  const router = useRouter();
  const [tool, setTool] = useState('point');
  const [values, setValues] = useState<Record<string, string>>({});
  const [resets, setResets] = useState<Record<string, number>>({});
  const [canvasOpen, setCanvasOpen] = useState(false);

  const toolOptions: ChoiceOption[] = useMemo(
    () =>
      TOOL_CATALOGUE.filter(([id]) => examples[id]).map(([id, name, group, subtitle]) => ({
        id,
        name,
        group,
        subtitle,
      })),
    [],
  );

  const config: WidgetConfig = examples[tool];
  const value = values[tool] || '';
  const change = (next: string) => setValues((old) => ({ ...old, [tool]: next }));
  const activeOption = toolOptions.find((opt) => opt.id === tool);
  const activeLabel = activeOption?.name || 'Math Tool';

  return (
    <StudentScreen>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>Back</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>INTERACTIVE SANDBOX</Text>
          <Text style={styles.title}>Math Studio</Text>
        </View>
        <View style={styles.badgePill}>
          <Text style={styles.badgePillText}>UNGRADED</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.workspaceCard}>
          <CompactChoiceField
            label="ACTIVE EXPLORATION TOOL"
            value={tool}
            options={toolOptions}
            onChange={setTool}
            actionLabel="Change tool"
            sheetTitle="Choose Math Studio Tool"
            sheetSubtitle="Grouped by graphs, geometry/measurement, and probability/sets. Your work in each tool is preserved."
            searchPlaceholder="Search tools (e.g. number line, angles, Venn)…"
            tone="student"
          />

          <View style={styles.workspaceHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.workspaceTitle}>{activeLabel}</Text>
              <Text style={styles.muted}>
                Demonstration sandbox — nothing here is graded. Drag on the full-screen canvas or enter values below.
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                change('');
                setResets((old) => ({ ...old, [tool]: (old[tool] || 0) + 1 }));
              }}
              style={styles.resetBtn}
            >
              <Text style={styles.resetBtnText}>Reset this tool</Text>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open interactive canvas"
            onPress={() => setCanvasOpen(true)}
            style={styles.openCanvas}
          >
            <Text style={styles.openCanvasText}>Open interactive canvas</Text>
            <Text style={styles.openCanvasHint}>Full-screen workspace · drag without moving the page</Text>
          </Pressable>

          <NumericVisualAnswer
            key={tool + '/' + (resets[tool] || 0)}
            config={config}
            value={value}
            onChange={change}
          />
        </View>

        <Calculator />
      </ScrollView>

      <Modal
        visible={canvasOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setCanvasOpen(false)}
      >
        <SafeAreaView style={styles.canvasScreen}>
          <View style={styles.canvasHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>INTERACTIVE CANVAS · UNGRADED</Text>
              <Text style={styles.workspaceTitle}>{activeLabel}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close interactive canvas"
              onPress={() => setCanvasOpen(false)}
              style={styles.resetBtn}
            >
              <Text style={styles.resetBtnText}>Done</Text>
            </Pressable>
          </View>
          <Text style={styles.canvasHint}>
            Drag the handles to explore. Your changes stay when you close this workspace.
          </Text>
          <MathEngineView
            stepKey={'explore/' + tool + '/' + (resets[tool] || 0)}
            config={config}
            value={value}
            onChange={change}
            visible={canvasOpen}
            expanded
          />
        </SafeAreaView>
      </Modal>
    </StudentScreen>
  );
}

const styles = StyleSheet.create({
  canvasScreen: { flex: 1, backgroundColor: '#FFF9EC' },
  canvasHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  canvasHint: { paddingHorizontal: 16, paddingBottom: 12, fontSize: 13, lineHeight: 19, color: '#6E5A4F' },
  openCanvas: { padding: 14, borderRadius: 14, backgroundColor: '#7A304A', gap: 4, minHeight: 48 },
  openCanvasText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  openCanvasHint: { fontSize: 12, lineHeight: 18, color: '#FFF0D9' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 14,
    marginTop: 10,
    marginBottom: 6,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: 'rgba(255, 250, 235, 0.96)',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
  },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#FFE9CF',
    borderWidth: 1,
    borderColor: '#E9BC58',
  },
  backText: { color: '#7A304A', fontWeight: '800', fontSize: 13 },
  eyebrow: { fontSize: 10, fontWeight: '900', color: '#8C4A27', letterSpacing: 0.7 },
  title: { fontSize: 20, fontWeight: '900', color: '#3D2230' },
  badgePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  badgePillText: { fontSize: 10, fontWeight: '900', color: '#78350F', letterSpacing: 0.5 },
  scrollContent: { padding: 14, gap: 14, paddingBottom: 28 },
  muted: { color: '#6E5A4F', fontSize: 12.5, lineHeight: 18, fontWeight: '600', marginTop: 2 },
  workspaceCard: {
    padding: 16,
    borderRadius: 18,
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    gap: 12,
  },
  workspaceHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  workspaceTitle: { fontSize: 17, fontWeight: '900', color: '#3D2230' },
  resetBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: '#FFE9CF',
    borderWidth: 1,
    borderColor: '#E9BC58',
  },
  resetBtnText: { color: '#7A304A', fontWeight: '800', fontSize: 12 },
});

const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { harness, all, text } = require('./test-performance-screens.cjs');

// TypeScript does not check Metro's static image requires. Catch missing files here.
const islandCatalog = path.join(__dirname, '../src/lib/topicIslands.ts');
const islandPaths = [...fs.readFileSync(islandCatalog, 'utf8').matchAll(/require\('([^']+)'\)/g)].map(match => match[1]);
assert.equal(islandPaths.length, 30, `Expected 30 unique island assets, got ${islandPaths.length}`);
assert.equal(new Set(islandPaths).size, islandPaths.length, 'TOPIC_ISLANDS must not contain duplicate island assets');
for (const asset of islandPaths) {
  const filename = path.resolve(path.dirname(islandCatalog), asset);
  assert.ok(fs.existsSync(filename), `Missing island image: ${asset}`);
  assert.equal(fs.readFileSync(filename).subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `Expected PNG artwork: ${asset}`);
}

const base = {
  name: 'Polygons',
  term_number: 1,
  islandIndex: 0,
  stars: 0,
  mastery_p: null,
  is_locked: false,
  teacher_quiz_completed: 2,
  teacher_quiz_total: 2,
  teacher_quiz_progress_pct: 100,
  adaptive_unlocked: true,
  completedModules: 0,
  totalModules: 1,
  modules: [{ is_locked: false, is_complete: false, completed_items: 0 }],
};
const topics = [
  { ...base, id: 'new' },
  { ...base, id: 'incomplete-quizzes', name: 'Angles', islandIndex: 1, teacher_quiz_completed: 1, teacher_quiz_total: 2, teacher_quiz_progress_pct: 50, adaptive_unlocked: false },
  { ...base, id: 'resumed', name: 'Triangles', islandIndex: 2, has_in_progress_adaptive: true },
  { ...base, id: 'mastered', name: 'Fractions', islandIndex: 3, mastery_p: .96, mastery_status: 'mastered', is_mastered: true, stars: 3 },
  { ...base, id: 'locked', name: 'Roots', islandIndex: 4, is_locked: true, adaptive_unlocked: false },
  { ...base, id: 'custom-extra', name: 'Custom Admin Topic', islandIndex: 31, is_locked: false },
];
const native = Object.fromEntries(['Image', 'Modal', 'Pressable', 'ScrollView', 'Switch', 'Text', 'View'].map(k => [k, k]));
Object.assign(native, {
  StyleSheet: { create: s => s, absoluteFill: {} },
  useWindowDimensions: () => ({ width: 390, height: 844 }),
  PanResponder: { create: handlers => ({ panHandlers: handlers }) },
  Animated: { Value: class { interpolate() { return 0; } }, View: 'AnimatedView' },
});
const h = harness(path.join(__dirname, '../src/components/IslandAdventure.tsx'), {
  'react-native': native,
  'expo-linear-gradient': { LinearGradient: 'LinearGradient' },
  'expo-router': { useFocusEffect() {} },
  'react-native-svg': { __esModule: true, default: 'Svg', Ellipse: 'Ellipse', Path: 'Path' },
  './TermStrip': { __esModule: true, default: 'TermStrip' },
  '../lib/topicTitle': { topicTitle: value => value },
  '../lib/masteryPresentation': { masteryPresentation: (_score, status) => ({ label: 'Not assessed', percent: null, mastered: status === 'mastered' }) },
  '../lib/topicIslands': { TOPIC_ISLANDS: Array.from({ length: 30 }, (_, i) => i), prefetchIslandAssets: async () => {} },
  '../../../sinag_shared/assets/sinag-symbol.png': 999,
});
let played;
let openedDetails;
const props = {
  topics,
  grade: 7,
  selectedTerm: null,
  onTerm() {},
  onDetails: topic => { openedDetails = topic.id; },
  onPlay: topic => { played = topic.id; },
  onRefresh() {},
  refreshing: false,
  error: '',
};
let tree;
const render = () => { tree = h.render(props); return tree; };
const button = label => all(tree).find(n => n.props?.accessibilityLabel === label);
const action = state => all(tree).find(n => n.props?.accessibilityLabel?.startsWith(`${state}:`));
render();
assert.equal(all(tree).filter(n => n.type === 'Image' && String(n.props?.accessibilityLabel || '').startsWith('Island for ')).length, 1, 'Only one island renders');
assert.equal(button('Previous island').props.disabled, true);
action('PLAY').props.onPress();
assert.equal(played, 'new');
// Topic with active teacher quizzes (<100%) stays unlocked with active golden PLAY button that opens teacher quizzes (not adaptive quiz)
button('Next island').props.onPress(); render();
const playBtn = action('PLAY');
assert.ok(playBtn && !playBtn.props.disabled, 'Unlocked topic with active teacher quiz must show active PLAY button');
playBtn.props.onPress();
assert.equal(openedDetails, 'incomplete-quizzes');
assert.equal(played, 'new', 'Adaptive quiz must not launch before 100% teacher quiz progress');
button('Next island').props.onPress(); render();
assert.ok(action('RESUME'));
const stage = all(tree).find(n => n.props?.onPanResponderRelease);
stage.props.onPanResponderRelease(null, { dx: -80 }); render();
assert.ok(action('MASTERED'));
button('Next island').props.onPress(); render();
assert.equal(action('LOCKED').props.disabled, true);
button('Next island').props.onPress(); render();
assert.ok(action('PLAY'));
assert.equal(button('Next island').props.disabled, true, 'Last topic cannot advance');
props.topics = [];
render();
assert.ok(text(tree).includes('New adventures ahead'));
console.log('Island adventure: 30 unique PNG islands, unlocked teacher-quiz island, adaptive 100% gate, arrows, swipe, action states, wrap-around custom topic, and boundaries passed.');

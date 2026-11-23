const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { harness, all, text } = require('./test-performance-screens.cjs');

// TypeScript does not check Metro's static image requires. Catch missing files here.
const islandCatalog = path.join(__dirname, '../src/lib/topicIslands.ts');
const islandPaths = [...fs.readFileSync(islandCatalog, 'utf8').matchAll(/require\('([^']+)'\)/g)].map(match => match[1]);
assert.ok(islandPaths.length > 0, 'The adventure needs island artwork');
for (const asset of islandPaths) {
  const filename = path.resolve(path.dirname(islandCatalog), asset);
  assert.ok(fs.existsSync(filename), `Missing island image: ${asset}`);
  assert.equal(fs.readFileSync(filename).subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `Expected PNG artwork: ${asset}`);
}

const base = { name: 'Polygons', term_number: 1, islandIndex: 0, stars: 0, mastery_p: null, is_locked: false, completedModules: 0, totalModules: 1, modules: [{ is_locked: false, is_complete: false, completed_items: 0 }] };
const topics = [
  { ...base, id: 'new' },
  { ...base, id: 'started', name: 'Angles', modules: [{ is_locked: false, is_complete: false, completed_items: 2 }] },
  { ...base, id: 'done', mastery_p: .88, mastery_status: 'learning', completedModules: 1, modules: [{ is_locked: false, is_complete: true, completed_items: 5 }] },
  { ...base, id: 'mastered', mastery_p: .95, mastery_status: 'mastered', completedModules: 1, modules: [{ is_locked: false, is_complete: true, completed_items: 5 }] },
  { ...base, id: 'locked', is_locked: true },
  { ...base, id: 'lessons-locked', modules: [{ is_locked: true, is_complete: false, completed_items: 0 }] },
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
  '../lib/topicIslands': { TOPIC_ISLANDS: Array.from({ length: 30 }, (_, i) => i) },
  '../../../sinag_shared/assets/sinag-symbol.png': 999,
});
let played;
const props = { topics, grade: 7, selectedTerm: null, onTerm() {}, onDetails() {}, onPlay: topic => { played = topic.id; }, onRefresh() {}, refreshing: false, error: '' };
let tree;
const render = () => { tree = h.render(props); return tree; };
const button = label => all(tree).find(n => n.props?.accessibilityLabel === label);
const action = state => all(tree).find(n => n.props?.accessibilityLabel?.startsWith(`${state}:`));
render();
assert.equal(all(tree).filter(n => n.type === 'Image' && String(n.props?.accessibilityLabel || '').startsWith('Island for ')).length, 1, 'Only one island renders');
assert.equal(button('Previous island').props.disabled, true);
action('PLAY').props.onPress();
assert.equal(played, 'new');
button('Next island').props.onPress(); render();
assert.ok(action('CONTINUE'));
const stage = all(tree).find(n => n.props?.onPanResponderRelease);
stage.props.onPanResponderRelease(null, { dx: -80 }); render();
assert.ok(action('CONTINUE'));
button('Next island').props.onPress(); render();
assert.ok(action('REPLAY'));
button('Next island').props.onPress(); render();
assert.equal(action('LOCKED').props.disabled, true);
button('Next island').props.onPress(); render();
assert.equal(action('LOCKED').props.disabled, true, 'All locked lessons cannot launch');
assert.equal(button('Next island').props.disabled, true, 'Last topic cannot advance');
props.topics = [];
render();
assert.ok(text(tree).includes('New adventures ahead'));
console.log('Island adventure: single island, arrows, swipe, four action states, locked lessons, boundaries and empty curriculum passed.');

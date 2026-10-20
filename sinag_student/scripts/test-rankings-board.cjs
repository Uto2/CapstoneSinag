// Exercise live data and controls through the actual artwork-backed component.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/components/rankings/RankingsBoard.tsx');
const react = {
  createElement: (type, props, ...children) => typeof type === 'function'
    ? type({ ...props, children: children.flat(Infinity) })
    : { type, props: { ...props, children: children.flat(Infinity) } },
  useState: initial => [initial, () => {}],
};
const native = Object.fromEntries(['ActivityIndicator', 'Image', 'RefreshControl', 'ScrollView', 'Text', 'TouchableOpacity', 'View'].map(name => [name, name]));
native.StyleSheet = { create: value => value, absoluteFill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } };
const mocks = {
  react: { __esModule: true, default: react, ...react }, 'react-native': native,
  'expo-image': { Image: 'Image' },
  '@expo/vector-icons': { MaterialIcons: 'MaterialIcons' },
  '../AvatarWithBorder': { __esModule: true, default: 'AvatarWithBorder' },
  '../ProfileBannerImage': { __esModule: true, default: 'ProfileBannerImage', bannerKeys: ['profile-banner-cats'] },
};
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: {
  module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true,
} }).outputText;
const loaded = { exports: {} };
new Function('require', 'module', 'exports', compiled)(name => {
  if (name.endsWith('.png')) { const file = path.resolve(path.dirname(filename), name); assert.ok(fs.existsSync(file)); return file; }
  assert.ok(mocks[name], `Unexpected dependency ${name}`); return mocks[name];
}, loaded, loaded.exports);
const Board = loaded.exports.default;
function flatten(node) { return node && typeof node === 'object' ? [node, ...(node.props.children || []).flatMap(flatten)] : []; }
function textOf(nodes) { return nodes.filter(node => node.type === 'Text').map(node => node.props.children.join('')).join(' '); }
let selected, refreshed = 0, retried = 0;
const rankings = [3, 1, 4, 2].map(rank => ({ user_id: String(rank), rank, first_name: `Learner ${rank}`, last_name: '',
  username: 'user', xp: rank * 1234, level: 2, avatar_id: 0, border_asset_key: null, profile_banner: 'cats', is_me: rank === 3 }));
const props = { scope: 'class', select: value => { selected = value; }, rankings, title: 'Grade 7 Rizal',
  loading: false, refreshing: false, error: '', refresh: () => refreshed++, retry: () => retried++ };
const nodes = flatten(Board(props));
const medalImages = nodes.filter(node => node.type === 'Image' && node.props.accessibilityLabel);
assert.deepEqual(medalImages.map(node => path.basename(node.props.source)), ['medal-bronze-v1.png', 'medal-gold-v1.png', 'medal-silver-v1.png'], 'Use server rank, not row position');
assert.ok(textOf(nodes).includes('Learner 3'));
assert.ok(textOf(nodes).includes((3 * 1234).toLocaleString()));
assert.ok(textOf(nodes).includes('Grade 7 Rizal'));
assert.equal(nodes.filter(node => node.type === 'ProfileBannerImage').length, 4, 'Keep equipped banners visible');
nodes.find(node => node.type === 'ScrollView').props.refreshControl.props.onRefresh();
assert.equal(refreshed, 1);
for (const state of [{}, { loading: true }, { error: 'Network unavailable' }, { rankings: [] }]) {
  const rendered = flatten(Board({ ...props, ...state }));
  const tabs = rendered.filter(node => node.props.accessibilityRole === 'tab');
  assert.equal(tabs.length, 2, 'Scope selection remains available in all states');
  tabs[1].props.onPress(); assert.equal(selected, 'school');
  if (state.error) { rendered.find(node => node.props.accessibilityRole === 'button').props.onPress(); assert.equal(retried, 1); }
  if (state.rankings) assert.ok(textOf(rendered).includes('No rankings yet'));
}
console.log('Ranking artwork, real rank/XP rendering, banners, refresh, scope tabs and error/empty states passed.');

// Exercise the real Shop component with lightweight host/hook mocks. This checks
// native ScrollView's development invariant without claiming device rendering.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const app = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(app, 'src/app/(tabs)/shop.tsx'), 'utf8');
const nativeScroll = fs.readFileSync(path.join(app, 'node_modules/react-native/Libraries/Components/ScrollView/ScrollView.js'), 'utf8');
const nativeRule = nativeScroll.match(/const childLayoutProps\s*=\s*\(\s*\[([^\]]+)\]/);
assert.ok(nativeRule, 'Read the installed React Native ScrollView rule before auditing styles');
const childLayoutProps = [...nativeRule[1].matchAll(/['"]([^'"]+)['"]/g)].map(match => match[1]);

function flatten(style) {
  if (!style) return {};
  return Array.isArray(style) ? Object.assign({}, ...style.map(flatten)) : style;
}
function assertNativeScrollStyle(style) {
  const resolved = flatten(style);
  const invalid = childLayoutProps.filter(key => resolved[key] !== undefined);
  assert.equal(invalid.length, 0, `Native ScrollView viewport contains child layout: ${invalid.join(', ')}`);
}
assert.throws(() => assertNativeScrollStyle([{ flex: 1 }, { alignItems: 'center', justifyContent: 'center' }]), /Native ScrollView viewport/, 'The reported pre-fix style must fail this check');

function renderShop(dimensions, previewOpen) {
  let stateIndex = 0;
  const react = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children: children.flat(Infinity) } }),
    useState: initial => {
      // The third state slot holds the selected cosmetic; effects/networking stay off.
      const value = stateIndex++ === 2 && previewOpen
        ? { id: 'layout-preview', name: 'Layout preview', asset_key: 'layout-preview', item_type: 'avatar', xp_cost: 10 }
        : typeof initial === 'function' ? initial() : initial;
      return [value, () => {}];
    },
    useCallback: callback => callback,
    useEffect: () => {},
  };
  const native = {
    ...Object.fromEntries(['ActivityIndicator', 'Image', 'Modal', 'Pressable', 'ScrollView', 'Text', 'TouchableOpacity', 'View'].map(name => [name, name])),
    StyleSheet: { create: styles => styles },
    useWindowDimensions: () => dimensions,
  };
  const exports = {};
  const modules = {
    react: { __esModule: true, default: react, ...react },
    'react-native': native,
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    '@expo/vector-icons': { MaterialIcons: 'MaterialIcons' },
    'expo-router': { useFocusEffect: () => {} },
    '../../../../sinag_shared/mobileUI': { ShopAlert: { alert: () => {} } },
    '../../lib/api': { __esModule: true, default: {} },
    '../../components/AvatarWithBorder': { AvatarBorderPreview: 'AvatarBorderPreview', frameKeys: [] },
    '../../components/ProfileBannerImage': { __esModule: true, default: 'ProfileBannerImage', bannerKeys: [] },
  };
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText, {
    exports,
    require: name => {
      if (Object.hasOwn(modules, name)) return modules[name];
      if (name.endsWith('.png')) return name;
      throw new Error(`Add an explicit mock for the Shop dependency: ${name}`);
    },
  });
  return exports.default();
}

let checked = 0;
for (const dimensions of [
  { width: 320, height: 740, fontScale: 1 },
  { width: 390, height: 844, fontScale: 1 },
  { width: 800, height: 360, fontScale: 1 },
  { width: 360, height: 800, fontScale: 2 },
]) {
 for (const previewOpen of [false, true]) {
  const scrolls = [];
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'ScrollView') {
      assertNativeScrollStyle(node.props.style);
      scrolls.push(node);
      checked++;
    }
    for (const child of node.props?.children ?? []) visit(child);
  }
  visit(renderShop(dimensions, previewOpen));
  assert.equal(scrolls.length, previewOpen ? 2 : 1, 'Check both closed and open cosmetic-preview states');
  const main = scrolls[0];
  assert.equal(flatten(main.props.style).flex, 1);
  assert.equal(flatten(main.props.contentContainerStyle).alignItems, 'center');
  assert.equal(flatten(main.props.contentContainerStyle).justifyContent, 'center');
  assert.ok(!flatten(main.props.style).marginBottom, 'The normal-flow tab bar already reserves its own space');
 }
}
console.log(`Native layout checks passed: ${checked} Shop ScrollViews across portrait, landscape and enlarged-text inputs. This is a component/prop check, not a physical-device test.`);

require('./test-visual-layout.cjs');

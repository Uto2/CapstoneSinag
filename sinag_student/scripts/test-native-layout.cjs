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

function renderShop(dimensions, loading, measuredViewport) {
  let stateIndex = 0;
  const catalog = Array.from({ length: 12 }, (_, index) => ({
    id: `layout-item-${index}`, name: `Layout frame ${index}`, asset_key: 'layout-frame', item_type: 'avatar', xp_cost: 10,
  }));
  const react = {
    createElement: (type, props, ...children) => typeof type === 'function' ? type({ ...props, children: children.flat(Infinity) }) : ({ type, props: { ...props, children: children.flat(Infinity) } }),
    useState: initial => {
      // No paging or preview state: items are slot 2 and loading is slot 7.
      const slot = stateIndex++;
      const value = slot === 0 && measuredViewport ? measuredViewport
        : slot === 2 ? catalog : slot === 4 ? 2570 : slot === 6 ? !loading : slot === 7 ? loading
        : typeof initial === 'function' ? initial() : initial;
      return [value, () => {}];
    },
    useCallback: callback => callback,
    useEffect: () => {},
  };
  const native = {
    ...Object.fromEntries(['ActivityIndicator', 'Image', 'ImageBackground', 'Modal', 'Pressable', 'ScrollView', 'Text', 'TouchableOpacity', 'View'].map(name => [name, name])),
    StyleSheet: { create: styles => styles },
    useWindowDimensions: () => dimensions,
  };
  const exports = {};
  const modules = {
    react: { __esModule: true, default: react, ...react },
    'react-native': native,
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    '@expo/vector-icons': { MaterialIcons: 'MaterialIcons' },
    'expo-router': { useFocusEffect: () => {}, useRouter: () => ({ push: () => {} }) },
    '../../../../sinag_shared/mobileUI': { ShopAlert: { alert: () => {} } },
    '../../lib/api': { __esModule: true, default: {} },
    '../../components/AvatarWithBorder': { AvatarBorderPreview: 'AvatarBorderPreview', frameKeys: ['layout-frame'] },
    '../../components/ProfileBannerImage': { __esModule: true, default: 'ProfileBannerImage', bannerKeys: [] },
  };
  function load(file) {
    const exports = {};
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText, {
      exports,
      require: name => {
        if (Object.hasOwn(modules, name)) return modules[name];
        if (name.endsWith('.png')) return name;
        if (name.endsWith('/AvatarWithBorder')) return modules['../../components/AvatarWithBorder'];
        if (name.endsWith('/ProfileBannerImage')) return modules['../../components/ProfileBannerImage'];
        if (name.startsWith('.')) {
          const target = path.resolve(path.dirname(file), name);
          return load(fs.existsSync(target + '.tsx') ? target + '.tsx' : target + '.ts');
        }
        throw new Error(`Add an explicit mock for the Shop dependency: ${name}`);
      },
    });
    return exports;
  }
  Object.assign(exports, load(path.join(app, 'src/app/(tabs)/shop.tsx')));
  return exports.default();
}

let checked = 0;
for (const { dimensions, measuredViewport } of [
  { dimensions: { width: 320, height: 740, fontScale: 1 } },
  { dimensions: { width: 390, height: 844, fontScale: 1 } },
  { dimensions: { width: 800, height: 360, fontScale: 1 } },
  { dimensions: { width: 360, height: 800, fontScale: 2 } },
  // Include the measured space after safe areas, the toolbar, and navigation.
  { dimensions: { width: 390, height: 844, fontScale: 1 }, measuredViewport: { width: 390, height: 610 } },
  { dimensions: { width: 800, height: 360, fontScale: 1 }, measuredViewport: { width: 740, height: 150 } },
]) {
 const viewport = measuredViewport ?? { width: dimensions.width, height: dimensions.height - 120 };
 const compact = viewport.height < 420;
 const expectedArtworkWidth = compact
   ? Math.min(viewport.width, viewport.height * 948 / 1659, 600)
   : Math.min(viewport.width * 1.14, 680);
 for (const loading of [false, true]) {
  const scrolls = [];
  let frameImages = 0;
  let productCards = 0;
  let paginationButtons = 0;
  let fixedFrames = 0;
  let balanceText;
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'ScrollView') {
      assertNativeScrollStyle(node.props.style);
      scrolls.push(node);
      checked++;
    }
    if (node.props?.testID === 'shop-item-card') {
      productCards++;
      assert.equal(node.props.onPress, undefined, 'Cards must not open previews');
    }
    assert.notEqual(node.type, 'Modal', 'Remove the item preview dialog');
    assert.notEqual(node.props?.accessibilityLabel, 'Close shop and return to Home', 'Use the bottom navigation instead of a close button');
    if (node.props?.testID === 'shop-xp-balance') balanceText = node.props.children.join('');
    if (node.props?.testID === 'fixed-shop-frame') {
      fixedFrames++;
      const frame = flatten(node.props.style);
      assert.ok(Math.abs(frame.width - expectedArtworkWidth) < 0.001, 'Use the enlarged storefront on phones and the compact frame in short viewports');
      assert.ok(frame.height > 0 && frame.height <= viewport.height + 0.001, 'The fixed content frame stays inside the measured vertical viewport');
    }
    if (node.props?.onLayout) {
      const viewport = flatten(node.props.style);
      assert.equal(viewport.alignItems, 'center');
      assert.equal(viewport.justifyContent, 'flex-start', 'Anchor the storefront below the toolbar');
    }
    if (['Previous shop page', 'Next shop page'].includes(node.props?.accessibilityLabel)) paginationButtons++;
    if (node.type === 'Image' && String(node.props.source).endsWith('shop-frame-rounded-sign.png')) {
      frameImages++;
      const frame = flatten(node.props.style);
      assert.equal(node.props.resizeMode, 'contain', 'Shop artwork must never stretch');
      assert.ok(Math.abs(frame.width / frame.height - 948 / 1659) < 0.000001, 'Preserve the source artwork aspect ratio');
      assert.ok(Math.abs(frame.width - expectedArtworkWidth) < 0.001, 'Artwork must use the storefront width even when its bottom is cropped');
    }
    for (const child of node.props?.children ?? []) visit(child);
  }
  visit(renderShop(dimensions, loading, measuredViewport));
  assert.equal(frameImages, 1, 'Render the complete shop image without slicing it');
  assert.equal(balanceText, loading ? 'Loading XP…' : `${(2570).toLocaleString()} XP`, 'Display the student XP balance');
  assert.equal(productCards, loading ? 0 : 12, 'All items remain available without paging');
  assert.equal(paginationButtons, 0, 'Remove previous and next buttons');
  assert.equal(fixedFrames, 1, 'Keep one fixed shop frame');
  assert.equal(scrolls.length, 1, 'Only the item list scrolls, never the shop frame');
  assert.equal(flatten(scrolls[0].props.style).flex, 1);

 }
}
console.log(`Native layout checks passed: ${checked} Shop ScrollViews across portrait, landscape and enlarged-text inputs. This is a component/prop check, not a physical-device test.`);

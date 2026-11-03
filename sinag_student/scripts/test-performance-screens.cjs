// Render production screen trees with controlled hooks/HTTP completions.
// This verifies loading order and late-update guards, not handset frame timings.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const settle = () => new Promise(resolve => setImmediate(resolve));
function deferred() { let resolve, reject; const promise = new Promise((ok, bad) => { resolve = ok; reject = bad; }); return { promise, resolve, reject }; }
function harness(filename, extras) {
  const states = [], refs = []; let stateIndex = 0, refIndex = 0, focus, updates = 0;
  const effects = [];
  const react = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children: children.flat(Infinity) } }),
    useState(initial) {
      const index = stateIndex++;
      if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
      return [states[index], value => { updates++; states[index] = typeof value === 'function' ? value(states[index]) : value; }];
    },
    useRef(initial) { const index = refIndex++; return refs[index] ??= { current: initial }; },
    useCallback: callback => callback, useMemo: callback => callback(), useEffect: effect => { effects.push(effect); },
  };
  const native = { ...Object.fromEntries(['ActivityIndicator', 'FlatList', 'SectionList', 'Modal', 'Pressable', 'RefreshControl', 'ScrollView', 'Text', 'TextInput', 'TouchableOpacity', 'View'].map(value => [value, value])), StyleSheet: { create: styles => styles } };
  const ui = { FormSheet: 'FormSheet', LightArt: 'LightArt', SheetBackdrop: 'SheetBackdrop', MobileScreen: 'SafeAreaView',
    AppAlert: { alert() {} }, learningStyles: () => ({}) };
  const modules = {
    './journeyMetrics': { beginJourney() {}, useJourneyReady() {} },
    '../../../../sinag_shared/journeyMetrics': { beginJourney() {}, useJourneyReady() {} },
    react: { __esModule: true, default: react, ...react }, 'react-native': native,
    '@expo/vector-icons': { MaterialIcons: 'MaterialIcons', Feather: 'Feather' },
    'react-native-svg': { __esModule: true, default: 'Svg', Circle: 'Circle', Path: 'Path' },
    'expo-router': { useLocalSearchParams: () => ({}), useRouter: () => ({ push() {}, back() {} }) },
    '../../../../sinag_shared/useReadRefresh': { useReadRefresh: callback => { focus = callback; } },
    './useReadRefresh': { useReadRefresh: callback => { focus = callback; } },
    '../../../../sinag_shared/mobileUI': ui, './mobileUI': ui,
    '../../components/StudentScreen': { __esModule: true, default: 'StudentScreen' },
    '../../components/TermStrip': { __esModule: true, default: 'TermStrip' },
    '../../lib/availability': { availabilityMessage: () => 'Locked' },
    '../../lib/serverReads': { studentReads: { peek: () => undefined } },
    './TeacherInsights': { __esModule: true, default: 'TeacherInsights' },
    './TeacherTieredPool': { __esModule: true, default: 'TeacherTieredPool' },
    './TeacherMarkdownPreview': { __esModule: true, default: 'TeacherMarkdownPreview' },
    './teacherTheme': { gradePalette: () => ({}), teacherColors: {}, teacherCardShadow: {},
      StudioBadge: 'StudioBadge', StudioProgressBar: 'StudioProgressBar' },
    './teacherWorkspace': { workspaceTab: value => value || 'roster' },
    ...extras,
  };
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2020, esModuleInterop: true,
  } }).outputText;
  new Function('require', 'module', 'exports', code)(id => { assert.ok(id in modules, `Explicit dependency mock: ${id}`); return modules[id]; }, mod, mod.exports);
  return { render(props) { stateIndex = refIndex = 0; effects.length = 0; return mod.exports.default(props); },
    focus: () => focus(), effects: () => effects.forEach(effect => effect()), updates: () => updates };
}
function children(node) {
  const content = node.props?.children ?? [];
  return node.type === 'FlatList' && !node.props.data?.length && node.props.ListEmptyComponent
    ? [...content, node.props.ListEmptyComponent] : content;
}
function all(node) { return node && typeof node === 'object' ? [node, ...children(node).flatMap(all)] : []; }
function text(node) { if (node == null || node === false) return ''; if (typeof node !== 'object') return String(node); return children(node).map(text).join(' '); }
async function main() {
  const libraryFile = path.resolve(__dirname, '../src/app/(tabs)/library.tsx');
  const warm = harness(libraryFile, {
    '../../lib/api': { readGet: async () => { throw new Error('Not called during render'); } },
    '../../lib/serverReads': { studentReads: { peek: url => url.includes('my-lesson') ? { data: { class_name: 'Cached class', grade_level: 7, modules: [] } } : undefined } },
  });
  const warmTree = warm.render();
  assert.match(text(warmTree), /Cached class/);
  assert.doesNotMatch(text(warmTree), /Loading curriculum/, 'Warm Library content is available on its first render');
  const curriculum = deferred(), homework = deferred();
  const library = harness(libraryFile, { '../../lib/api': { readGet: url => url.includes('my-lesson') ? curriculum.promise : homework.promise } });
  library.render(); const leave = library.focus();
  curriculum.resolve({ data: { class_name: 'Performance class', grade_level: 7, modules: [] } }); await settle();
  let tree = library.render();
  assert.match(text(tree), /Performance class/, 'Curriculum renders while homework is pending');
  const homeworkTab = all(tree).find(node => node.props.accessibilityRole === 'tab' && /Homework/.test(text(node)));
  assert.ok(homeworkTab, 'The current Library exposes a Homework tab');
  homeworkTab.props.onPress(); tree = library.render();
  assert.ok(all(tree).some(node => node.props.accessibilityLabel === 'Loading homework'));
  assert.doesNotMatch(text(tree), /No released homework/, 'Pending homework is not represented as an empty result');
  homework.reject(new Error('Temporary failure')); await settle();
  tree = library.render(); assert.match(text(tree), /Homework could not be loaded/); assert.match(text(tree), /Performance class/);
  leave();

  const lateCurriculum = deferred(), lateHomework = deferred();
  const late = harness(libraryFile, { '../../lib/api': { readGet: url => url.includes('my-lesson') ? lateCurriculum.promise : lateHomework.promise } });
  late.render(); const unmount = late.focus(); unmount(); const before = late.updates();
  lateCurriculum.resolve({ data: { modules: [] } }); lateHomework.resolve({ data: { modules: [] } }); await settle();
  assert.equal(late.updates(), before, 'Late library responses cannot update an inactive screen');

  const header = deferred(), roster = deferred(); const urls = [];
  const teacher = harness(path.resolve(__dirname, '../../sinag_shared/TeacherClassWorkspace.tsx'), {
    'expo-router': { useLocalSearchParams: () => ({ classId: 'class-one' }), useRouter: () => ({ push() {}, back() {} }) },
  });
  const props = { viewerId: 'teacher-one', remediationRoute: '/remediation', accessRulesRoute: '/access', api: {
    get: async () => ({ data: { total_pending: 0 } }),
    readGet: url => { urls.push(url); return url.endsWith('/roster/') ? roster.promise : header.promise; },
  } };
  teacher.render(props); teacher.effects(); const closeTeacher = teacher.focus();
  assert.deepEqual(urls.sort(), ['/classes/class-one/', '/classes/class-one/roster/'].sort(), 'Roster entry does not eagerly load curriculum/skills');
  header.resolve({ data: { id: 'class-one', name: 'Ready class header', grade_level: 7, invite_code: 'SAMPLE', student_count: 0 } }); await settle();
  tree = teacher.render(props);
  assert.match(text(tree), /Ready class header/, 'Teacher header does not wait for roster');
  assert.ok(all(tree).some(node => node.props.accessibilityLabel === 'Refreshing class section'));
  assert.doesNotMatch(text(tree), /Build your class roster/, 'Pending roster is not shown as empty');
  roster.resolve({ data: [] }); await settle();
  assert.match(text(teacher.render(props)), /Build your class roster/);
  closeTeacher();

  const patches = [];
  const curriculumTeacher = harness(path.resolve(__dirname, '../../sinag_shared/TeacherClassWorkspace.tsx'), {
    'expo-router': { useLocalSearchParams: () => ({ classId: 'class-one', initialTab: 'curriculum' }), useRouter: () => ({ push() {}, back() {} }) },
  });
  const manySkills = Array.from({ length: 30 }, (_, index) => ({ id: `skill-${index}`, name: `Topic ${index}`, term_number: 1 }));
  const curriculumProps = { ...props, api: {
    get: async () => ({ data: { total_pending: 0 } }),
    readGet: async url => ({ data: url.endsWith('/skills/') ? [...manySkills, { id: 'locked-skill', name: 'Locked', term_number: 2 }]
      : url.endsWith('/curriculum/') ? [{ id: 'module-one', skill: 'skill-0', title: 'Module one', is_published: true, items: [{ id: 'item-one', title: 'Note', type: 'note', status: 'published' }] }]
      : { id: 'class-one', name: 'Curriculum class', grade_level: 7, invite_code: 'SAMPLE', term1_locked: false, term2_locked: true, term3_locked: true } }),
    patch: async (url, data) => { patches.push({ url, data }); return { data: {} }; },
  } };
  curriculumTeacher.render(curriculumProps); const closeCurriculum = curriculumTeacher.focus(); await settle();
  tree = curriculumTeacher.render(curriculumProps);
  const sectionList = all(tree).find(node => node.type === 'SectionList');
  assert.ok(sectionList, 'Teacher curriculum is virtualized');
  assert.deepEqual(sectionList.props.sections[0].data.map(row => row.id), manySkills.map(row => row.id), 'Every skill remains in curriculum order');
  assert.equal(sectionList.props.sections[1].data.length, 0, 'Locked terms do not mount content rows');
  assert.ok(sectionList.props.initialNumToRender < manySkills.length, 'Initial mounting is bounded');
  const skillRow = sectionList.props.renderItem({ item: manySkills[0], index: 0, section: sectionList.props.sections[0] });
  assert.match(text(skillRow), /Module one/);
  const liveButtons = all(skillRow).filter(node => node.type === 'Pressable' && text(node) === 'LIVE');
  assert.equal(liveButtons.length, 2);
  await liveButtons[1].props.onPress();
  assert.equal(patches[0].url, '/items/item-one/toggle-publish/', 'An item control retains its original item identity and server action');
  closeCurriculum();

  const moduleSummary = deferred(), moduleItems = deferred();
  const cachedModule = { id: 'module-one', title: 'Cached module header', skill_name: 'Fractions', description: '',
    total_items: 1, completed_items: 0, is_complete: false, items: [{ id: 'item-one', type: 'note', title: 'Cached note' }] };
  function moduleHarness(summary, items) {
    return harness(path.resolve(__dirname, '../src/app/curriculum/module/[moduleId].tsx'), {
      'expo-router': { useLocalSearchParams: () => ({ moduleId: 'module-one' }), useRouter: () => ({ push() {}, back() {} }) },
      '../../../../../sinag_shared/mobileUI': { learningStyles: () => ({}) },
      '../../../../../sinag_shared/useReadRefresh': { useReadRefresh: callback => { moduleFocus = callback; } },
      '../../../components/StudentScreen': { __esModule: true, default: 'StudentScreen' },
      '../../../lib/api': { __esModule: true, default: {}, readGet: url => url.includes('student-summary') ? summary.promise : items.promise },
      '../../../lib/availability': { apiErrorMessage: () => 'Access no longer available' },
      '../../../lib/serverReads': { studentReads: { peek: url => url === '/classes/my-lesson-modules/' ? { data: { modules: [cachedModule] } } : undefined } },
    });
  }
  let moduleFocus;
  const detail = moduleHarness(moduleSummary, moduleItems);
  tree = detail.render();
  assert.match(text(tree), /Cached module header/, 'First module render reuses the same-user curriculum header');
  assert.ok(all(tree).some(node => node.props.accessibilityLabel === 'Loading module content'));
  assert.doesNotMatch(text(tree), /Cached note/, 'Cached metadata cannot expose item actions while details are pending');
  const closeModule = moduleFocus();
  moduleSummary.resolve({ data: { ...cachedModule, title: 'Verified header' } });
  moduleItems.resolve({ data: [{ ...cachedModule.items[0], content: { text: 'Verified note' } }] }); await settle();
  tree = detail.render();
  assert.match(text(tree), /Verified header/);
  assert.ok(all(tree).some(node => typeof node.type === 'function' && node.props.item?.id === 'item-one'));
  assert.ok(!all(tree).some(node => node.props.accessibilityLabel === 'Loading module content'));
  closeModule();
  const deniedSummary = deferred(), deniedItems = deferred();
  const denied = moduleHarness(deniedSummary, deniedItems);
  denied.render(); moduleFocus(); deniedSummary.reject(new Error('Forbidden')); await settle();
  tree = denied.render();
  assert.match(text(tree), /Access no longer available/);
  assert.doesNotMatch(text(tree), /Cached module header/);
  const lateSummary = deferred(), lateItems = deferred();
  const inactive = moduleHarness(lateSummary, lateItems);
  inactive.render(); const closeDetail = moduleFocus(); closeDetail(); const lastUpdate = inactive.updates();
  lateSummary.resolve({ data: cachedModule }); lateItems.resolve({ data: [] }); await settle();
  assert.equal(inactive.updates(), lastUpdate, 'A departed module screen ignores late responses');
  console.log('Performance screen checks passed: independent sections, honest pending/errors, lazy teacher data, immediate module headers and late-response guards.');
}
module.exports = { harness, text, all, deferred, settle };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });

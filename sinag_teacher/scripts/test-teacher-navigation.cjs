// Exercise the actual bottom-bar press handlers for both Expo route trees.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
function load(file, imports = {}) {
  const src = fs.readFileSync(path.join(root, file), 'utf8');
  const code = ts.transpileModule(src, {compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020,
  }}).outputText;
  const exports = {};
  vm.runInNewContext(code, {exports, require(id) {
    assert.ok(id in imports, id);
    return imports[id];
  }});
  return exports;
}
const jsx = (type, props) => ({type, props});
let destination;
const { TeacherBottomNav } = load('sinag_shared/ui/TeacherBottomNav.tsx', {
  react: require('react'),
  'react/jsx-runtime': { jsx, jsxs: jsx },
  'react-native': { StyleSheet: {create: x => x}, useWindowDimensions: () => ({fontScale: 1}) },
  'react-native-safe-area-context': {useSafeAreaInsets: () => ({bottom: 0})},
  '@expo/vector-icons': {Feather: {}}, './tokens': { colors: {}, radius: {}, shadows: {}, space: {}, typography: {} },
  'expo-router': {useRouter: () => ({replace: target => { destination = target; }})},
  '../teacherNavigation': load('sinag_shared/teacherNavigation.ts'),
});
for (const [host, app, prefix] of [['combined','sinag_student','/teacher'], ['standalone','sinag_teacher','']]) {
  for (const from of ['today','classes','review','heatmap','profile']) {
    let local;
    const dashboard = ['today','classes'].includes(from);
    const bar = TeacherBottomNav({host, activeTab: from, onDashboardTab: dashboard ? t => { local = t; } : undefined});
    for (const button of bar.props.children) {
      local = destination = undefined;
      const to = button.props.accessibilityLabel.split(' ')[0].toLowerCase();
      button.props.onPress();
      if (to === from) { assert.equal(destination, undefined); assert.equal(local, undefined); continue; }
      const dashboardTarget = ['today','classes'].includes(to);
      if (dashboard && dashboardTarget) { assert.equal(local, to); assert.equal(destination, undefined); continue; }
      const screen = dashboardTarget ? 'dashboard' : to === 'review' ? 'review-queue' : to;
      assert.equal(destination.pathname, prefix + '/' + screen);
      assert.equal(destination.params?.tab, dashboardTarget ? to : undefined);
      const entry = fs.readFileSync(path.join(root,app,'src/app',destination.pathname+'.tsx'),'utf8');
      assert.ok(entry.includes('host="' + host + '"'), 'Destination must maintain its teacher host');
    }
  }
}
console.log('Passed all five teacher tab destinations from every tab in both apps.');

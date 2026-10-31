const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ts = require('../../sinag_student/node_modules/typescript');
const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../journeyMetrics.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
function fixture(enabled) {
  const frames = new Map(), logs = [], focus = []; let id = 0, time = 0;
  const module = { exports: {} };
  vm.runInNewContext(source, { module, exports: module.exports, process: { env: { EXPO_PUBLIC_JOURNEY_METRICS: String(enabled) } },
    performance: { now: () => time }, console: { info: value => logs.push(JSON.parse(value.split('] ')[1])) },
    requestAnimationFrame: callback => { frames.set(++id, callback); return id; }, cancelAnimationFrame: key => frames.delete(key),
    require: name => name === 'react' ? { useCallback: callback => callback } : { useFocusEffect: callback => focus.push(callback) },
  });
  return { ...module.exports, logs, focus, tick() { time += 16; const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback()); } };
}
const off = fixture(false); off.beginJourney('student.library'); off.contentReady('student.library'); off.tick(); off.tick(); assert.equal(off.logs.length, 0);
const on = fixture(true); on.beginJourney('student.library'); on.contentReady('student.library'); on.tick(); assert.equal(on.logs.length, 0); on.tick(); assert.equal(on.logs[0].js_ready_ms, 32);
on.contentReady('student.library'); on.tick(); on.tick(); assert.equal(on.logs.length, 1, 'A sample completes once');
on.beginJourney('teacher.curriculum'); const cancel = on.contentReady('teacher.curriculum'); on.tick(); cancel(); on.tick(); assert.equal(on.logs.length, 1, 'Canceled readiness never emits a result');
on.beginJourney('teacher.curriculum'); on.contentReady('teacher.curriculum'); on.beginJourney('teacher.curriculum'); on.tick(); on.tick(); assert.equal(on.logs.length, 1, 'A superseded sample cannot complete');
on.beginJourney('teacher.roster'); on.useJourneyReady('teacher.roster', false); const blur = on.focus[0](); on.focus[1](); blur(); on.contentReady('teacher.roster'); on.tick(); on.tick(); assert.equal(on.logs.length, 1, 'Blur discards unfinished timing');
assert.deepEqual(Object.keys(on.logs[0]).sort(), ['js_ready_ms', 'name', 'sample']);
console.log('Journey metric checks passed: opt-in, frame opportunities, cancellation, supersession, blur and restricted output.');

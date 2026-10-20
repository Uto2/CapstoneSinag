const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/lib/curriculumWorlds.ts');
const curriculum = require('../src/lib/mathCurriculum.json');
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
const loaded = { exports: {} };
new Function('require', 'module', 'exports', compiled)(() => curriculum, loaded, loaded.exports);
const { curriculumWorlds, modulesForTopic } = loaded.exports;

for (const grade of [7, 8, 9, 10]) {
  const worlds = curriculumWorlds(grade);
  assert.equal(worlds.length, 3);
  const objectives = worlds.flatMap(world => world.topics.flatMap(topic => topic.objectives));
  assert.equal(objectives.length, curriculum.filter(item => item.grade === grade).length, `Grade ${grade}: all supplied competencies appear`);
  assert.equal(new Set(objectives.map(objective => objective.id)).size, objectives.length, 'No competency appears twice');
  assert.ok(worlds.every(world => world.topics.length > 0));
  worlds.forEach((world, stage) => {
    assert.ok(world.topics.every(topic => topic.term === stage + 1), 'Each island contains only its term');
    assert.deepEqual(world.topics.map(topic => topic.level), world.topics.map((_, index) => index + 1), 'Levels restart at one in each term');
    assert.ok(world.topics.every(topic => topic.title && topic.domain));
  });
  for (const term of [1, 2, 3]) {
    const filtered = curriculumWorlds(grade, term);
    assert.equal(filtered.flatMap(world => world.topics.flatMap(topic => topic.objectives)).length,
      curriculum.filter(item => item.grade === grade && item.term === term).length);
    filtered.forEach((world, stage) => {
      assert.equal(world.title, worlds[stage].title, 'Filtering never changes world identity');
      assert.deepEqual(world.topics, worlds[stage].topics.filter(topic => topic.term === term));
    });
  }
}
const topic = curriculumWorlds(7)[0].topics[0];
assert.equal(topic.week, 'Week 1');
assert.equal(curriculumWorlds(7)[0].title, 'First Term');
assert.equal(topic.title, 'Drawing polygons');
assert.deepEqual(modulesForTopic(topic, []), [], 'Topics do not fabricate lessons');
const exact = { term_number: 1, skill_name: topic.objectives[0].text, id: 'published' };
assert.deepEqual(modulesForTopic(topic, [exact, { ...exact, term_number: 2 },
  { ...exact, skill_name: 'Polygons' }]), [exact], 'Never infer PDF or competency coverage from a keyword');
assert.deepEqual(curriculumWorlds(6), []);
console.log('Curriculum world coverage, stable term filtering, and conservative lesson linking passed.');

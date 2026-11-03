const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache={};function load(file){file=path.resolve(file);if(!file.endsWith('.ts'))return require(file);if(cache[file])return cache[file];const m={exports:{}};cache[file]=m.exports;new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(n=>n.startsWith('.')?load(path.resolve(path.dirname(file),n)+(path.extname(n)?'':'.ts')):require(n),m,m.exports);return m.exports;}
const grader=load(path.resolve(__dirname,'../src/lib/visual/graders/spatial.ts'));
const vectors=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../sinag_shared/adaptive/grader_vectors.json')));
for(const c of vectors.cases){if(c.error)assert.throws(()=>grader.gradeVisual(c.answer,c.spec),undefined,c.id);else assert.equal(grader.gradeVisual(c.answer,c.spec),c.correct,c.id);}
console.log(`Visual grader parity passed: ${vectors.cases.length} shared vectors across ${new Set(vectors.cases.map(c=>c.spec.kind)).size} kinds.`);

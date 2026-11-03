const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const mod={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'../src/components/visual/scratchpad/strokes.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(mod,mod.exports);
const s=mod.exports,stroke=n=>({id:String(n),color:s.COLORS[n%3],width:4,opacity:1,segments:[[{x:n%1000,y:20},{x:n%1000+1,y:30}]]});
assert.equal(s.simplify([{x:0,y:0},{x:1,y:.1},{x:2,y:0}],1.5).length,2);assert.equal(s.simplify([{x:0,y:0},{x:1,y:10},{x:2,y:0}],1.5).length,3);
let h=s.emptyHistory();for(let i=0;i<301;i++)h=s.commit(h,[...h.strokes,stroke(i)]);assert.equal(h.strokes.length,300);assert.equal(h.undo.length,50);assert.equal(h.strokes.reduce((n,x)=>n+x.segments.length,0),301);
const previous=h.strokes;h=s.undo(h);h=s.redo(h);assert.deepEqual(h.strokes,previous);assert.ok(s.hit(stroke(1),{x:1,y:25},3));assert.ok(!s.hit(stroke(1),{x:100,y:100},3));
assert.notEqual(s.storageKey('a','run','step'),s.storageKey('b','run','step'));assert.notEqual(s.storageKey('a','run','step'),s.storageKey('a','run','other'));
assert.deepEqual(s.decodeStrokes(JSON.stringify(h.strokes)),h.strokes);assert.throws(()=>s.decodeStrokes(JSON.stringify([{...stroke(1),color:'url(http://bad)'}])));assert.throws(()=>s.decodeStrokes('['));assert.throws(()=>s.storageKey('','run','step'));
for(const c of s.COLORS){
 assert.deepEqual(s.toolStrokeStyle('pen',c),{color:c,width:4,opacity:1});
 assert.deepEqual(s.toolStrokeStyle('highlighter',c),{color:c,width:18,opacity:0.4});
}
assert.throws(()=>s.toolStrokeStyle('highlighter','#000000'));
const mixedStrokes=[
 {id:'p-green',...s.toolStrokeStyle('pen','#23654d'),segments:[[{x:10,y:10},{x:40,y:40}]]},
 {id:'h-green',...s.toolStrokeStyle('highlighter','#23654d'),segments:[[{x:15,y:10},{x:45,y:40}]]},
 {id:'h-legacy',color:'#edc453',width:18,opacity:0.4,segments:[[{x:20,y:10},{x:50,y:40}]]},
];
assert.deepEqual(s.decodeStrokes(JSON.stringify(mixedStrokes)),mixedStrokes);
const overlaySrc=fs.readFileSync(path.resolve(__dirname,'../src/components/visual/ScratchpadOverlay.tsx'),'utf8');
assert.ok(!overlaySrc.includes('#edc453'),'ScratchpadOverlay must not override highlighter color with hardcoded yellow');
assert.ok(overlaySrc.includes('toolStrokeStyle(tool, color)'),'ScratchpadOverlay must apply selected color to committed pen and highlighter strokes');
assert.ok(overlaySrc.includes('stroke={color}'),'Live AnimatedPath must use the selected color');
console.log('Scratchpad passed: simplification, styled merging at 300, undo/redo 50, eraser hit tests, selected pen/highlighter colors, bounded persistence and owner/run/step isolation.');

const gridModule={exports:{}};
new Function('module','exports',ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'../src/components/visual/scratchpad/grid.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(gridModule,gridModule.exports);
for(const [width,height] of [[360,640],[412,500],[740,360]]) {
 const grid=gridModule.exports.paperGrid(width,height);
 assert.ok(!/[Zz]/.test(grid));
 const vertical=Number(grid.match(/^M([\d.]+)/)[1]);
 const horizontal=Number(grid.match(/M0 ([\d.]+)/)[1]);
 assert.ok(Math.abs(vertical*width/1000-horizontal*height/1000)<.001,'Grid cells remain square in screen pixels');
}
assert.equal(gridModule.exports.paperGrid(0,500),'');
console.log('Paper grid passed: open segments and square cells in portrait/landscape.');

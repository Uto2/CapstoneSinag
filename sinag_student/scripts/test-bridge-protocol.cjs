const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const p=require('../../sinag_shared/visual/protocol.cjs'),nonce='12345678-1234-4234-9234-123456789abc',other='22345678-1234-4234-9234-123456789abc';
const browser={};vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../../sinag_shared/visual/wave6.cjs'),'utf8'),browser);vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../../sinag_shared/math_engine/protocol.js'),'utf8'),browser);
for(const lib of [p,browser.SINAGProtocol]){
 const rn=lib.channel(nonce,'toNative'),web=lib.channel(nonce,'toWeb');
 const config={schema_version:1,mode:'math_input',keypad_layout:'fractions',accessibility:{alt_text:'Type a fraction',numeric_fallback:true}};
 const init=rn.send('INIT',{mode:'math_input',config,theme:'light',readOnly:false,locale:'en',stepKey:'student:run:step'});assert.ok(web.accept(JSON.stringify(init)));assert.equal(web.accept(init),null);
 assert.equal(lib.validate({...init,nonce:other},nonce,0,'toWeb'),null);assert.equal(lib.validate({...init,seq:-1},nonce,0,'toWeb'),null);assert.equal(lib.validate({...init,seq:1.2},nonce,0,'toWeb'),null);
 for(const type of ['UNKNOWN','__proto__','constructor'])assert.equal(lib.validate({...init,type},nonce,0,'toWeb'),null);
 assert.equal(lib.validate({...init,payload:{...init.payload,extra:true}},nonce,0,'toWeb'),null);
 assert.equal(lib.validate({...init,payload:{...init.payload,config:{...config,expected:'2'}}},nonce,0,'toWeb'),null);
 assert.equal(lib.validate('x'.repeat(65537),nonce,0,'toNative'),null);
 assert.equal(lib.bytes('é'),2);assert.equal(lib.bytes('🌞'),4);
 assert.ok(lib.safeLatex('\\frac{1}{2}'));for(const cmd of ['href','url','includegraphics','htmlClass','htmlStyle','gdef'])assert.equal(lib.safeLatex('\\'+cmd+'{x}{y}'),false,cmd);
 const event=web.send('STATE_CHANGED',{stepKey:'student:run:step',latex:'x+1',asciiMath:'x+1'});assert.ok(rn.accept(JSON.stringify(event)));assert.equal(rn.accept(event),null);assert.equal(lib.channel(other,'toNative').accept(event),null);
 assert.throws(()=>rn.send('SET_READONLY',{readOnly:'false'}));assert.throws(()=>web.send('MATH_INPUT',{stepKey:'x',latex:'x',asciiMath:'1'.repeat(129)}));
}
const ts=require('typescript'),mod={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'../../sinag_shared/visual/bridge.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(()=>p,mod,mod.exports);
for(const url of ['https://example.com','javascript:alert(1)','file:///etc/passwd','file:///android_asset/math_engine/../x','file:///android_asset/math_engine/index.html?x=1'])assert.equal(mod.exports.allowedNavigation(url),false,url);
assert.ok(mod.exports.allowedNavigation(mod.exports.ANDROID_ENGINE+'#nonce='+nonce));
const sent={v:1,nonce,seq:1,type:'SET_STATE',payload:{stepKey:'x',latex:'";throw Error(1);//',asciiMath:'x'}};let restored;vm.runInNewContext(mod.exports.injection(sent),{window:{SINAG:{receive:x=>restored=x}}});assert.equal(JSON.stringify(restored),JSON.stringify(sent));
console.log('Bridge protocol passed on native/page validators: nonce, replay, direction, UTF-8 cap, strict schemas, LaTeX safety, navigation and serialized injection.');

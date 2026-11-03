const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const contract=require('../../sinag_shared/visual/wave6.cjs'),protocol=require('../../sinag_shared/visual/protocol.cjs');
const browser={};vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../../sinag_shared/math_engine/wave6.js'),'utf8'),browser);vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../../sinag_shared/math_engine/protocol.js'),'utf8'),browser);
const fixtures=require('../../sinag_shared/adaptive/widget_vectors.json');
for(const c of fixtures.cases)for(const lib of [contract,browser.SINAGWave6])assert.equal(!!lib.widget(c.config),c.valid,c.id);
for(const lib of [protocol,browser.SINAGProtocol]){
 const nonce='12345678-1234-4234-9234-123456789abc',rn=lib.channel(nonce,'toNative'),web=lib.channel(nonce,'toWeb');
 for(const config of Object.values(fixtures.examples)){
  assert.ok(web.accept(rn.send('INIT',{mode:config.mode,config,theme:'light',readOnly:false,locale:'en',stepKey:'owner/run/step'})));
  const state={stepKey:'owner/run/step',kind:config.response_kind,data:contract.initial(config)};
  assert.ok(rn.accept(web.send('STATE_CHANGED',state)));assert.ok(web.accept(rn.send('SET_STATE',state)));
  assert.throws(()=>web.send('STATE_CHANGED',{...state,data:{...state.data,script:'bad'}}));
 }
}
for(const expr of ['alert(1)','x.constructor','2x','x^99','1/0'])assert.throws(()=>contract.expression(expr,1));
assert.equal(contract.expression('x^2-2*x+1',3),4);assert.equal(contract.expression('-x^2',3),-9);
console.log('Wave 6A schemas passed: shared valid/invalid configs, node/browser parity, every structured bridge kind and whitelisted expressions.');

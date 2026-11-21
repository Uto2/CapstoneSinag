const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

async function main() {
  const filename = path.join(__dirname, '../src/lib/pdfReaderHtml.ts');
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const output = { exports: {} };
  vm.runInNewContext(compiled, { exports: output.exports, require: () => ({ pdf: '', 'pdf.worker': '' }) });
  const html = output.exports.pdfReaderHtml('JVBERg==', 1);
  const script = html.match(/<script type="module">([\s\S]*)<\/script>/)[1].replaceAll('import(', 'loadModule(');
  const events = {}, reports = [], pages = [];
  let loads = 0, active = 0;
  const canvas = { style: {}, getContext: () => ({}) };
  const parent = { postMessage: raw => reports.push(JSON.parse(raw)) };
  const context = {
    Blob, URL, Uint8Array, atob, innerWidth: 320, innerHeight: 500, devicePixelRatio: 2,
    parent,
    window: { addEventListener: (name, callback) => { events[name] = callback; } },
    document: { querySelector: selector => selector === 'canvas' ? canvas : {}, addEventListener() {} },
    loadModule: async () => ({ getDocument: () => {
      loads++;
      return { promise: Promise.resolve({ numPages: 3, getPage: async page => {
        pages.push(page);
        return { getViewport: ({ scale }) => ({ width: 600 * scale, height: 800 * scale }), render: () => {
          assert.equal(active++, 0, 'Canvas renders must not overlap');
          return { promise: new Promise(resolve => setTimeout(() => { active--; resolve(); }, 2)) };
        } };
      } }) };
    } }),
  };
  await vm.runInNewContext(`(async () => {${script}})()`, context);
  const next = page => events.message({ source: parent, data: JSON.stringify({ type: 'sinag-pdf-page', page }) });
  const settle = () => new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(reports.at(-1).page, 1);
  next(2); await settle();
  assert.equal(reports.at(-1).page, 2);
  next(3); next(2); next(3); await settle();
  assert.equal(reports.at(-1).page, 3);
  next(99); await settle();
  assert.equal(reports.at(-1).page, 3);
  next(0); await settle();
  assert.equal(reports.at(-1).page, 1);
  assert.equal(loads, 1, 'All navigation must use the same loaded PDF');
  assert.ok(pages.every(page => page >= 1 && page <= 3));
  assert.ok(parseFloat(canvas.style.width) <= 320);
  assert.ok(parseFloat(canvas.style.height) <= 500);
  console.log('PDF navigation, rapid taps, page bounds, and fit checks passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });

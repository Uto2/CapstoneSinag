const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
// Bundle the renderer with the app so saved PDFs also work without a network.
const assets = {};
for (const name of ['pdf', 'pdf.worker']) {
  assets[name] = fs.readFileSync(path.join(root, 'node_modules/pdfjs-dist/legacy/build', `${name}.mjs`), 'utf8');
}
fs.writeFileSync(path.join(root, 'src/lib/pdfRendererAssets.json'), JSON.stringify(assets));

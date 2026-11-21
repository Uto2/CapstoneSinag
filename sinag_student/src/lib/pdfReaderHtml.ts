import assets from './pdfRendererAssets.json';

export function pdfReaderHtml(base64: string, initialPage: number) {
  const safeJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5">
<style>html,body{margin:0;width:100%;height:100%;background:#24131D;overflow:auto}body{display:flex;align-items:center;justify-content:center}canvas{display:block;background:white}#status{color:#E9BC58;font:14px sans-serif}</style></head>
<body><span id="status">Opening PDF...</span><canvas hidden aria-label="PDF page"></canvas>
<script type="module">
const send = (data) => { const message = JSON.stringify({type:'sinag-pdf', ...data}); if(window.ReactNativeWebView) window.ReactNativeWebView.postMessage(message); else parent.postMessage(message, '*'); };
const moduleUrl = (source) => URL.createObjectURL(new Blob([source], {type:'text/javascript'}));
let doc, desired = ${initialPage}, rendering = false, rerender = false;
const canvas = document.querySelector('canvas'), status = document.querySelector('#status');
async function render() {
  if (!doc) return;
  if (rendering) { rerender = true; return; }
  rendering = true;
  const pageNumber = Math.max(1, Math.min(doc.numPages, desired));
  try {
    const page = await doc.getPage(pageNumber);
    const original = page.getViewport({scale:1});
    const scale = Math.min(innerWidth / original.width, innerHeight / original.height);
    const viewport = page.getViewport({scale:Math.max(0.01, scale)});
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.floor(viewport.width * ratio); canvas.height = Math.floor(viewport.height * ratio);
    canvas.style.width = viewport.width + 'px'; canvas.style.height = viewport.height + 'px';
    await page.render({canvasContext:canvas.getContext('2d'), viewport, transform:[ratio,0,0,ratio,0,0]}).promise;
    canvas.hidden = false; status.hidden = true;
    send({page:pageNumber, total:doc.numPages});
  } catch(error) { status.textContent = 'Could not display this page.'; status.hidden = false; send({error:true}); }
  finally { rendering = false; if (rerender) { rerender = false; render(); } }
}
function receive(event) {
  if (event.source && event.source !== parent && event.source !== window) return;
  try { const message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
    if (message?.type === 'sinag-pdf-page' && Number.isInteger(message.page)) { desired = message.page; render(); }
  } catch {}
}
window.addEventListener('message', receive); document.addEventListener('message', receive);
window.addEventListener('resize', () => render());
try {
  const workerUrl = moduleUrl(${safeJson(assets['pdf.worker'])});
  globalThis.pdfjsWorker = await import(workerUrl); URL.revokeObjectURL(workerUrl);
  const libraryUrl = moduleUrl(${safeJson(assets.pdf)});
  const pdfjs = await import(libraryUrl); URL.revokeObjectURL(libraryUrl);
  const data = Uint8Array.from(atob(${safeJson(base64)}), c => c.charCodeAt(0));
  doc = await pdfjs.getDocument({data, isEvalSupported:false, useSystemFonts:true}).promise;
  await render();
} catch(error) { status.textContent = 'Could not open PDF. Close and try again.'; send({error:true}); }
</script></body></html>`;
}

// Measurement-only page. No student data, network, grading or production bridge.
const start = performance.now();
MathfieldElement.fontsDirectory = '../fonts';
MathfieldElement.soundsDirectory = null;
const board = JXG.JSXGraph.initBoard('board', {
  boundingbox: [-5, 5, 5, -5], axis: true, showCopyright: false, showNavigation: false
});
board.create('point', [1, 2], { name: 'A', fixed: true });
const initialized = performance.now();
katex.render('y=2x+1', document.getElementById('formula'), { trust: false });
document.fonts.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'READY',
    jsxGraphInitMs: initialized - start, pageReadyMs: performance.now(),
    fontsReady: document.fonts.status === 'loaded', jsxGraphVersion: JXG.version }));
})));

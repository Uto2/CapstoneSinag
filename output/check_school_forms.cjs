const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const mobileUI = process.env.SINAG_MOBILE_UI_CHECK === '1';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const server = http.createServer((req, res) => {
  const admin = req.url.startsWith('/accept-invitation');
  const relative = decodeURIComponent(req.url.split('?')[0]).replace(/^\/admin\//, '/');
  const base = path.join(root, mobileUI ? 'dist/password-ui-student' : admin ? 'sinag_admin/dist' : 'sinag_appadmin/dist');
  let file = path.join(base, relative);
  if (!fs.existsSync(file) && relative.startsWith('/assets/')) file = path.join(root, 'sinag_admin/dist', relative);
  if ((!file.startsWith(base) && !file.startsWith(path.join(root, 'sinag_admin/dist'))) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(base, 'index.html');
  res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' })[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const child = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${path.join(__dirname, `school-form-browser-${process.pid}`)}`, '--no-first-run', 'about:blank'], { windowsHide: true });
  let stderr = '';
  child.stderr.on('data', bytes => { stderr += bytes; });
  let socket;
  try {
    for (let i = 0; i < 300 && !stderr.match(/DevTools listening on (ws:\/\/\S+)/); i++) await sleep(100);
    const wsUrl = stderr.match(/DevTools listening on (ws:\/\/\S+)/)?.[1];
    assert.ok(wsUrl, 'Chromium starts');
    socket = new WebSocket(wsUrl);
    await new Promise(resolve => socket.addEventListener('open', resolve));
    let nextId = 0;
    const pending = new Map();
    function send(method, params = {}, sessionId) {
      return new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params, sessionId })); });
    }
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') console.log(JSON.stringify(message.params.exceptionDetails));
      if (message.id) {
        const item = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) item?.reject(message.error); else item?.resolve(message.result);
      }
      if (message.method === 'Fetch.requestPaused') {
        const body = message.params.request.url.includes('/auth/change-password/') ? { requirements: ['Your password must contain at least 8 characters.', 'Your password cannot be a commonly used password.'] } : message.params.request.url.includes('/invitations/accept/') ? {
          school: 'Local Layout Preview School', email: 'preview@example.com', school_code: '301234',
          region: 'Region I (Ilocos Region)', division: 'Ilocos Norte',
          password_requirements: ['Your password must contain at least 8 characters.', 'Your password cannot be a commonly used password.']
        } : [];
        send('Fetch.fulfillRequest', { requestId: message.params.requestId, responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Allow-Headers', value: '*' }], body: Buffer.from(JSON.stringify(body)).toString('base64') }, message.sessionId);
      }
    });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const evaluate = async expression => {
      const result = await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId);
      if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
      return result.result.value;
    };
    await send('Page.enable', {}, sessionId);
    await send('Runtime.enable', {}, sessionId);
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }] }, sessionId);
    if (mobileUI) {
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false }, sessionId);
      let fixtureScript;
      for (const page of ['password', 'join']) {
        if (fixtureScript) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: fixtureScript }, sessionId);
        const claims = { user_id: '00000000-0000-4000-8000-000000000001', role: 'student', first_name: 'Preview', last_name: 'Learner',
          school_code: '301234', has_class: false, is_first_login: page === 'password', exp: Math.floor(Date.now() / 1000) + 3600 };
        const token = `${Buffer.from('{}').toString('base64url')}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.local-layout-fixture`;
        const script = await send('Page.addScriptToEvaluateOnNewDocument', { source: `sessionStorage.setItem('@sinag:auth:access_token',${JSON.stringify(token)});sessionStorage.removeItem('@sinag:auth:refresh_token');` }, sessionId);
        fixtureScript = script.identifier;
        await send('Page.navigate', { url: `http://127.0.0.1:${port}/${page === 'password' ? 'force-password-change' : ''}` }, sessionId);
        await sleep(1800);
        let ready = false;
        for (let i = 0; i < 120 && !ready; i++) {
          ready = await evaluate(`document.body.innerText.includes(${JSON.stringify(page === 'password' ? 'Secure your account' : 'Join a Class')})`);
          if (!ready) await sleep(100);
        }
        assert.ok(ready, `Mobile ${page} screen appears`);
        await sleep(700);
        if (page === 'password') {
          assert.equal(await evaluate("document.querySelectorAll('input[type=password]').length"), 2);
          assert.ok(await evaluate("!document.body.innerText.includes('Your password must contain at least')"), 'Requirements start collapsed');
        } else {
          assert.ok(await evaluate("document.body.innerText.includes('Skip for now')"));
        }
        const screenshot = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
        fs.writeFileSync(path.join(__dirname, `mobile-${page}-refined.png`), Buffer.from(screenshot.data, 'base64'));
        console.log(`PASS mobile ${page} at 390px`);
        if (page === 'join') {
          await evaluate("[...document.querySelectorAll('[role=button]')].find(e=>e.textContent.trim()==='Skip for now').click()");
          let home = false;
          for (let i = 0; i < 80 && !home; i++) { home = await evaluate("document.body.innerText.includes('Connect to your classroom')"); if (!home) await sleep(100); }
          assert.ok(home, 'Skip opens regular Home with Join action');
          console.log('PASS Skip for now opens Home');
        }
      }
      await send('Browser.close');
      return;
    }
    for (const portal of (process.env.SINAG_ACTIVATION_ONLY ? ['activation'] : ['application', 'activation'])) for (const width of [1280, 390]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 1100, deviceScaleFactor: 1, mobile: false }, sessionId);
      await send('Page.navigate', { url: `http://127.0.0.1:${port}/${portal === 'activation' ? 'accept-invitation#token=local-layout-fixture' : ''}` }, sessionId);
      let opened = false;
      for (let i = 0; i < 80 && !opened; i++) {
        opened = await evaluate(portal === 'activation' ? "!!document.querySelector('.school-form')" : `(() => { const button = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Apply Your School')); if (!button) return false; button.click(); return true; })()`);
        if (!opened) await sleep(100);
      }
      if (!opened) console.log(await evaluate('({url:location.href,text:document.body.innerText,scripts:[...document.scripts].map(s=>s.src)})'));
      assert.ok(opened, 'Form opens');
      await sleep(600);
      if (portal === 'activation') {
        assert.equal(await evaluate("document.querySelectorAll('.auth-password-toggle').length"), 2, 'Each password has a visibility control');
        await evaluate("document.querySelector('.auth-password-toggle').click()");
        assert.equal(await evaluate("document.querySelector('.auth-password-input input').type"), 'text');
        await evaluate("document.querySelector('.auth-password-toggle').click()");
        assert.equal(await evaluate("document.querySelector('.auth-password-input input').type"), 'password');
        assert.equal(await evaluate("document.querySelector('.auth-password-guidance details').open"), false);
      }
      const layout = await evaluate(`(() => { const form = document.querySelector('.school-form'); const inputs = [...form.querySelectorAll('input,select')].map(e => { const r = e.getBoundingClientRect(); return { id:e.id, left:r.left, right:r.right, width:r.width }; }); const r=form.getBoundingClientRect(); return { width:innerWidth, formLeft:r.left, formRight:r.right, columns:getComputedStyle(form.querySelector('.school-form-grid')).gridTemplateColumns, inputs }; })()`);
      console.log(JSON.stringify({ portal, ...layout }));
      const debugImage = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
      fs.writeFileSync(path.join(__dirname, `school-${portal}-${width}.png`), Buffer.from(debugImage.data, 'base64'));
      assert.ok(layout.formLeft >= 0 && layout.formRight <= width, 'Form fits viewport');
      for (const input of layout.inputs) assert.ok(input.left >= layout.formLeft - 1 && input.right <= layout.formRight + 1, `Input fits: ${input.id}`);
      const screenshot = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
      fs.writeFileSync(path.join(__dirname, `school-${portal}-${width}.png`), Buffer.from(screenshot.data, 'base64'));
      console.log(JSON.stringify({ portal, ...layout }));
    }
    await send('Browser.close');
  } finally {
    socket?.close();
    child.kill();
    server.close();
  }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });

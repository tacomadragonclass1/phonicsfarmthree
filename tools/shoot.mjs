// Screenshot the running game in headless Chromium, with no extra packages.
//   node tools/shoot.mjs <out.png> [--url URL] [--js "expression"] [--wait ms] [--size 1600x900]
// `--js` runs in the page once the game is ready (window.__pf is the debug hook).
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? fallback : args[i + 1];
};
const out = args[0];
const url = option('url', 'http://127.0.0.1:4318/?mute&noui');
const [width, height] = option('size', '1600x900').split('x').map(Number);

function findBrowser() {
  if (process.env.CHROME) return process.env.CHROME;
  const cache = join(homedir(), '.cache/ms-playwright');
  const dir = readdirSync(cache).find((d) => d.startsWith('chromium_headless_shell'));
  return join(cache, dir, 'chrome-headless-shell-linux64/chrome-headless-shell');
}

const profile = mkdtempSync(join(tmpdir(), 'pf-shoot-'));
const browser = spawn(findBrowser(), [
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--mute-audio', '--ignore-gpu-blocklist',
  '--enable-gpu', '--use-gl=angle', `--use-angle=${process.env.ANGLE ?? 'gl-egl'}`, `--window-size=${width},${height}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });

try {
  const endpoint = await new Promise((resolve, reject) => {
    let text = '';
    const timer = setTimeout(() => reject(new Error(`browser did not start: ${text}`)), 10000);
    browser.stderr.on('data', (chunk) => {
      text += chunk;
      const found = text.match(/ws:\/\/(\S+?)\//);
      if (found) { clearTimeout(timer); resolve(found[1]); }
    });
  });
  const tab = (await (await fetch(`http://${endpoint}/json/list`)).json()).find((t) => t.type === 'page');
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => socket.addEventListener('open', r, { once: true }));
  let id = 0;
  const waiting = new Map();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id) { waiting.get(message.id)?.(message); waiting.delete(message.id); }
    if (message.method === 'Runtime.exceptionThrown') console.log('PAGE ERROR', message.params.exceptionDetails.exception?.description);
    if (message.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(message.params.type)) {
      console.log('CONSOLE', message.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 1500));
    }
  });
  const send = (method, params = {}) => new Promise((resolve) => {
    waiting.set(++id, resolve);
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? 'page script failed');
    return result.result.value;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  const deadline = Date.now() + 30000;
  while (!(await evaluate('!!window.__pf?.ready'))) {
    if (Date.now() > deadline) throw new Error(`game not ready: ${await evaluate('document.body.innerText')}`);
    await sleep(100);
  }
  const js = option('js', '');
  if (js) console.log('js:', JSON.stringify(await evaluate(js)));
  await sleep(Number(option('wait', 500)));
  const { result } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(out, Buffer.from(result.data, 'base64'));
  console.log(JSON.stringify(await evaluate(`(() => { const s = __pf.state(); const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return { ...s, gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '?' }; })()`)));
  socket.close();
} finally {
  browser.kill();
  await new Promise((r) => browser.once('exit', r));
  rmSync(profile, { recursive: true, force: true });
}

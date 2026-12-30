/* Lightweight CDP end-to-end check (no external deps) */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9223;
const DIR = path.resolve('tools/.edge-profile');
const OUT = path.resolve('tools');
fs.mkdirSync(DIR, { recursive: true });

const browser = spawn(EDGE, [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
  '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${DIR}`,
  '--window-size=1280,820', 'about:blank'
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getTargets() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json`);
      const arr = await r.json();
      const page = arr.find(t => t.type === 'page');
      if (page) return page;
    } catch {}
    await sleep(250);
  }
  throw new Error('CDP not ready');
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.addEventListener('message', ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id); this.pending.delete(m.id);
        m.error ? rej(new Error(m.error.message)) : res(m.result);
      } else if (m.method === 'Runtime.exceptionThrown') {
        this.errors.push('EXCEPTION: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
      } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        this.errors.push('CONSOLE: ' + m.params.args.map(a => a.value || a.description || '').join(' '));
      } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
        this.errors.push('LOG: ' + m.params.entry.text + ' @ ' + m.params.entry.url);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  async shot(name) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, 'base64'));
    console.log('shot', name);
  }
}

let cdp = null;
try {
  const target = await getTargets();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const c = new CDP(ws); cdp = c;
  await c.send('Page.enable'); await c.send('Runtime.enable'); await c.send('Log.enable');
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 820, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.navigate', { url: `${process.env.BASE || 'http://127.0.0.1:8765'}/index.html` });
  await sleep(2600);
  await c.shot('e2e_home.png');

  await c.eval(`document.getElementById('btnStart').click()`);
  await sleep(1200);
  await c.shot('e2e_editor.png');

  console.log('after tab click', await c.eval(`(()=>{document.querySelector('[data-tab="sticker"]').click(); return document.getElementById('panelBody').innerHTML.slice(0,160)})()`));
  await sleep(300);
  await c.eval(`document.querySelector('[data-add="sheep_01"]').click(); document.querySelector('[data-cat="items"]').click(); document.querySelector('[data-add="items_01"]').click()`);
  await sleep(500);
  await c.shot('e2e_sticker.png');
  console.log('stage', JSON.stringify(await c.eval(`({mode:window.__pixel2027.stage.mode, fold:window.__pixel2027.stage.card.fold, camZ:window.__pixel2027.stage.camera.position.z, rect:document.getElementById('stage').getBoundingClientRect().toJSON(), cardPos:window.__pixel2027.stage.card.root.position.toArray()})`)));
  console.log('picks', JSON.stringify(await c.eval(`[[466,410],[466,300],[600,410],[300,410]].map(p=>window.__pixel2027.stage.debugPick(p[0],p[1]))`)));
  const before = await c.eval(`JSON.stringify(window.__pixel2027.state.surfaces.cover.stickers.map(s=>[s.key,s.x.toFixed(2),s.y.toFixed(2)]))`);
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 460, y: 410, button: 'left', buttons: 1, clickCount: 1 });
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 520, y: 430, button: 'left', buttons: 1 });
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 520, y: 430, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(300);
  const after = await c.eval(`JSON.stringify(window.__pixel2027.state.surfaces.cover.stickers.map(s=>[s.key,s.x.toFixed(2),s.y.toFixed(2)]))`);
  console.log('sticker drag', before !== after, before, '->', after);
  console.log('music tab removed', await c.eval(`!document.querySelector('[data-tab="music"]') && document.querySelectorAll('.tab').length === 5`));
  console.log('rot slider', await c.eval(`(()=>{
    document.querySelector('[data-tab="sticker"]').click();
    const r=document.querySelector('[data-prop="rot"]'); r.value='180'; r.dispatchEvent(new Event('input',{bubbles:true}));
    const arr=window.__pixel2027.state.surfaces.cover.stickers;
    return {rots:arr.map(s=>s.rot), label:r.parentElement.querySelector('.val').textContent};})()`));
  await c.eval(`document.querySelector('[data-prop="rot"]').value='0'; document.querySelector('[data-prop="rot"]').dispatchEvent(new Event('input',{bubbles:true}))`);
  for (let i = 0; i < 20; i++) {
    if (await c.eval(`window.__pixel2027.loadedStickers() >= 31`)) break;
    await sleep(400);
  }
  const rotArc = await c.eval(`(()=>{
    const a=window.__pixel2027, s=a.stage, st=a.state.surfaces.cover.stickers[1];
    const rect=s.card.renderers.cover.stickerRect(st, a.state);
    const mesh=s.card.leftMesh, V=s.camera.position.constructor;
    const cr=s.canvas.getBoundingClientRect();
    const toScreen=(px,py)=>{ const p=new V(-(px/512-0.5)*2.2,(0.5-py/675)*2.9,-0.02); mesh.localToWorld(p); p.project(s.camera); return [cr.left+(p.x+1)*cr.width/2, cr.top+(1-p.y)*cr.height/2]; };
    const cx=st.x*512, cy=st.y*675, off=rect.h/2+40;
    return {handle:toScreen(cx,cy-off), pts:Array.from({length:9},(_,i)=>toScreen(cx+Math.cos(-Math.PI/2+i*Math.PI/8)*off, cy+Math.sin(-Math.PI/2+i*Math.PI/8)*off))};
  })()`);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rotArc.pts[0][0], y: rotArc.pts[0][1] });
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rotArc.pts[0][0], y: rotArc.pts[0][1], button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i < rotArc.pts.length; i++) {
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rotArc.pts[i][0], y: rotArc.pts[i][1], button: 'left', buttons: 1 });
    await sleep(30);
  }
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rotArc.pts[8][0], y: rotArc.pts[8][1], button: 'left', buttons: 0, clickCount: 1 });
  await sleep(200);
  console.log('rotate handle drag', await c.eval(`window.__pixel2027.state.surfaces.cover.stickers.map(s=>Math.round(s.rot))`));

  await c.eval(`document.querySelector('[data-tab="text"]').click()`);
  await sleep(200);
  await c.eval(`(()=>{
    const to=document.querySelector('[data-text="to"]'); to.value='小羊同学'; to.dispatchEvent(new Event('input',{bubbles:true}));
    const body=document.querySelector('[data-text="body"]'); body.value='2027 新年快乐！\\n愿你像小羊一样，软乎乎、元气满满，\\n每一天都有元宝和好心情。'; body.dispatchEvent(new Event('input',{bubbles:true}));
    const from=document.querySelector('[data-text="from"]'); from.value='阿 pix'; from.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  await sleep(300);
  await c.eval(`document.querySelector('[data-page="left"]').click()`);
  await sleep(1000);
  await c.shot('e2e_inside.png');

  await c.eval(`document.getElementById('btnNext').click()`);
  await sleep(1100);
  await c.shot('e2e_pack.png');

  const url = await c.eval(`document.getElementById('btnGenLink').click(); document.getElementById('shareLink').value`);
  console.log('share url length', url?.length, 'starts', url?.slice(0, 60));
  console.log('roundtrip eggs', JSON.stringify(await c.eval(`(()=>{const a=window.__pixel2027; const d=a.decodeConfig('#c='+a.encodeConfig(a.state)); return {app:a.state.eggs, decoded:d.eggs};})()`)));
  const qrOk = await c.eval(`(()=>{document.getElementById('btnShowQR').click();
    const cv=document.querySelector('.modal #qrCanvas');
    const mini=document.getElementById('miniQR');
    const px=mini.getContext('2d').getImageData(0,0,mini.width,mini.height).data;
    let dark=0; for(let i=0;i<px.length;i+=4) if(px[i]<80) dark++;
    return {modal:!!cv, size:cv?.width, miniDark:dark};})()`);
  console.log('QR generated', JSON.stringify(qrOk));
  await c.shot('e2e_qr.png');
  await c.eval(`document.querySelector('[data-close]')?.click()`);

  await c.send('Page.navigate', { url });
  await c.send('Page.reload', { ignoreCache: true });
  await sleep(2800);
  console.log('after nav', JSON.stringify(await c.eval(`({hash:location.hash.slice(0,20), mode:window.__pixel2027?.mode})`)));
  await c.shot('e2e_receiver_box.png');
  await c.eval(`window.__pixel2027 && window.__pixel2027.stage.cb.onBoxOpen()`);
  await sleep(2400);
  await c.shot('e2e_receiver_open.png');

  const fw = await c.eval(`(()=>{const a=window.__pixel2027; for(let i=0;i<5;i++) a.launchFirework(); return a.getFireworkIndex();})()`);
  await sleep(600);
  await c.shot('e2e_fireworks.png');
  console.log('fireworks fired', fw);

  await c.eval(`document.getElementById('btnWho').click()`);
  await sleep(250);
  const who = await c.eval(`document.querySelector('.modal .big')?.textContent`);
  console.log('who', who);
  await c.eval(`document.querySelector('[data-close]')?.click()`);
  await c.eval(`document.getElementById('btnGiftBack').click()`);
  await sleep(700);
  const prefill = await c.eval(`window.__pixel2027.state.text.to`);
  console.log('giftBack prefill To', prefill);

  // Mobile portrait check
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await c.send('Page.navigate', { url: `${process.env.BASE || 'http://127.0.0.1:8765'}/index.html` });
  await sleep(5200);
  // Short-link check (?card=demo2027)
  await c.eval(`window.__marker='old'`);
  await c.send('Page.navigate', { url: `${process.env.BASE || 'http://127.0.0.1:8765'}/index.html?card=demo2027` });
  let shortState = null;
  for (let t = 0; t < 14; t++) {
    await sleep(600);
    shortState = await c.eval(`({mode:window.__pixel2027?.mode, to:window.__pixel2027?.state.text.to, from:window.__pixel2027?.state.text.from})`);
    if (shortState.mode === 'viewer') break;
  }
  console.log('short link', JSON.stringify(shortState));
  console.log('viewer eggs/barrel', JSON.stringify(await c.eval(`(()=>{const a=window.__pixel2027,s=a?.stage;
    return {eggs:a?.state.eggs, stageEggs:s?.state?.eggs, barrelVisible:s?.barrel.visible};})()`)));
  await c.eval(`window.__pixel2027 && window.__pixel2027.stage.cb.onBoxOpen()`);
  await sleep(2200);
  console.log('viewer fireworks', JSON.stringify(await c.eval(`(()=>{const a=window.__pixel2027,s=a.stage;
    return {barrelVisible:s.barrel.visible, hintHidden:document.getElementById('fireworkHint').classList.contains('hidden')};})()`)));
  console.log('mobile stickers', JSON.stringify(await c.eval(`({loaded:window.__pixel2027.loadedStickers(), ready:window.__pixel2027.imgReadySize?.(), mode:window.__pixel2027.mode})`)),
    'imgTest', await c.eval(`new Promise(res=>{const i=new Image();i.onload=()=>res('loaded '+i.naturalWidth);i.onerror=()=>res('error');i.src='./assets/stickers/sheep_01.png';setTimeout(()=>res('timeout'),2000)})`));
  await c.shot('e2e_mobile_home.png');
  await c.eval(`document.getElementById('btnStart').click()`);
  await sleep(900);
  await c.shot('e2e_mobile_editor.png');

  console.log('ERRORS:', c.errors.length ? c.errors.join('\n') : 'NONE');
  ws.close();
} catch (err) {
  console.error('TEST FAILED:', err.message);
  if (cdp) console.error('PAGE ERRORS:', cdp.errors.join('\n') || 'NONE');
  process.exitCode = 1;
} finally {
  browser.kill('SIGKILL');
}

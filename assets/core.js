/* core.js — themes, sticker mapping, state codec, image cache, audio */

export const THEMES = {
  A: {
    id: 'A', name: '国潮红金', paper: '#fbf4e6', paper2: '#f5ebd8',
    cover: '#c8322b', cover2: '#ad2722', accent: '#d9ad57', ink: '#3b2419',
    box: '#c8322b', ribbon: '#d9ad57', pattern: 'gold', edge: '#e7d9be'
  },
  B: {
    id: 'B', name: '奶油低饱和', paper: '#fcf9f2', paper2: '#f6efe2',
    cover: '#f1dfc4', cover2: '#e7d0ae', accent: '#c59b74', ink: '#5e554a',
    box: '#eee3d1', ribbon: '#aebca6', pattern: 'cream', edge: '#e6dccb'
  },
  C: {
    id: 'C', name: '黑金红', paper: '#f7f4ec', paper2: '#ede8dc',
    cover: '#222020', cover2: '#161414', accent: '#c9a35e', ink: '#241d1b',
    box: '#222020', ribbon: '#c9a35e', pattern: 'dark', edge: '#d8d0bf'
  }
};

export const PAPERS = [
  { id: 'watercolor', name: '水彩冷压' },
  { id: 'kraft', name: '牛皮纸' },
  { id: 'pearl', name: '珠光哑光' }
];

export const BOX_SWATCHES = [
  { name: '朱红', color: '#c8322b' }, { name: '奶油', color: '#eee3d1' },
  { name: '墨黑', color: '#222020' }, { name: '豆绿', color: '#b4c0a9' },
  { name: '香槟', color: '#d9c08d' }, { name: '暗红', color: '#7d2424' }
];
export const RIBBON_SWATCHES = [
  { name: '烫金', color: '#d9ad57' }, { name: '米白', color: '#f3ede1' },
  { name: '暗红', color: '#8f2626' }, { name: '灰绿', color: '#9cae95' },
  { name: '炭黑', color: '#2b2826' }, { name: '浅橘', color: '#e3a67b' }
];

export const INK_COLORS = ['#3b2419', '#1c1b19', '#c8322b', '#9a6d2e', '#5e554a', '#2e5a6e', '#7d3a5c', '#ffffff'];
export const DRAW_COLORS = ['#242320', '#c8322b', '#d9a441', '#5e8a6a', '#4a6fa5', '#e08ca0', '#b06b3c', '#ffffff'];

const S = (id, cat, name, interact) => ({ id, cat, name, interact, src: `./assets/stickers/${id}.png` });

/* 31 attachments: canonical 20 (sheep_01..10, items_01..10) + 11 bonus */
export const STICKERS = [
  S('sheep_01', 'sheep', '招财羊', 'coin'), S('sheep_02', 'sheep', '举宝羊', 'coin'),
  S('sheep_03', 'sheep', '拜年羊', 'sheep'), S('sheep_04', 'sheep', '财神羊', 'coin'),
  S('sheep_05', 'sheep', '福包羊', 'redpacket'), S('sheep_06', 'sheep', '饺子羊', 'steam'),
  S('sheep_07', 'sheep', '鞭炮羊', 'spark'), S('sheep_08', 'sheep', '灯笼羊', 'spark'),
  S('sheep_09', 'sheep', '欢呼羊', 'coin'), S('sheep_10', 'sheep', '窗花羊', 'sheep'),
  S('sheep_11', 'sheep', '元宝羊', 'coin'), S('sheep_12', 'sheep', '帽子羊', 'sheep'),
  S('sheep_13', 'sheep', '橘子羊', 'sheep'), S('sheep_14', 'sheep', '金币羊', 'coin'),
  S('items_01', 'items', '金元宝', 'coin'), S('items_02', 'items', '粉爱心', 'heart'),
  S('items_03', 'items', '红火锅', 'steam'), S('items_04', 'items', '福字红包', 'redpacket'),
  S('items_05', 'items', '红灯笼', 'spark'), S('items_06', 'items', '雪花', 'spark'),
  S('items_07', 'items', '雪人', 'spark'), S('items_08', 'items', '热气饺子', 'steam'),
  S('items_09', 'items', '橘子', 'spark'), S('items_10', 'items', '鞭炮串', 'spark'),
  S('items_11', 'items', '红包', 'redpacket'), S('items_12', 'items', '红蜡烛', 'spark'),
  S('items_13', 'items', '舞狮头', 'spark'), S('items_14', 'items', '银杏叶', 'spark'),
  S('items_15', 'items', '蝴蝶结', 'heart'), S('items_16', 'items', '星星', 'coin'),
  S('items_17', 'items', '梅花', 'spark')
];
export const STICKER_MAP = Object.fromEntries(STICKERS.map(s => [s.id, s]));
export const SURFACES = ['cover', 'left', 'right'];

/* 4 gallery examples (stickers only; greeting text is always written by the user) */
export const SAMPLES = [
  { theme: 'A', to: '小羊', from: '像素2027', body: '', stickers: [
    ['sheep_01', 'cover', .55, .58, 1.05], ['items_01', 'cover', .25, .78, .8],
    ['sheep_09', 'right', .52, .48, .95], ['items_04', 'left', .35, .68, .7]
  ] },
  { theme: 'B', to: '朋友', from: '像素2027', body: '', stickers: [
    ['sheep_06', 'cover', .5, .62, 1.0], ['items_09', 'cover', .24, .8, .7],
    ['items_08', 'right', .5, .38, .8], ['sheep_05', 'left', .5, .65, .85]
  ] },
  { theme: 'C', to: '你', from: '像素2027', body: '', stickers: [
    ['sheep_04', 'cover', .5, .58, 1.0], ['items_01', 'cover', .28, .8, .85],
    ['items_16', 'right', .72, .28, .6], ['sheep_10', 'left', .45, .62, .9]
  ] },
  { theme: 'A', to: '家人', from: '像素2027', body: '', stickers: [
    ['sheep_10', 'cover', .5, .6, 1.0], ['items_17', 'cover', .75, .28, .6],
    ['sheep_02', 'right', .48, .48, .95], ['items_11', 'left', .4, .72, .75]
  ] }
];

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const uid = () => Math.random().toString(36).slice(2, 9);
export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function cleanText(s, max = 300) {
  return String(s || '').replace(/[\u0000-\u001F\u007F]/g, '').slice(0, max);
}

export function createDefaultState() {
  return {
    v: 1,
    theme: 'A',
    paper: 'watercolor',
    pattern: true,
    boxColor: null,
    ribbonColor: null,
    text: { to: '', from: '', body: '', size: 14, color: '', align: 'left', anonymous: false },
    surfaces: { cover: { stickers: [], doodles: [] }, left: { stickers: [], doodles: [] }, right: { stickers: [], doodles: [] } },
    music: { volume: 0.45, muted: false },
    eggs: { barrel: true, clickFirework: true, stickerInteract: true },
    date: new Date().toISOString().slice(0, 10).replace(/-/g, '.')
  };
}

const hexRe = /^#[0-9a-fA-F]{6}$/;
function validHex(v, fallback) { return typeof v === 'string' && hexRe.test(v) ? v : fallback; }

export function sanitizeState(raw) {
  const d = createDefaultState();
  if (!raw || typeof raw !== 'object') return d;
  d.theme = THEMES[raw.theme] ? raw.theme : 'A';
  d.paper = PAPERS.some(p => p.id === raw.paper) ? raw.paper : 'watercolor';
  d.pattern = raw.pattern !== false;
  d.boxColor = validHex(raw.boxColor, null);
  d.ribbonColor = validHex(raw.ribbonColor, null);
  const t = raw.text && typeof raw.text === 'object' ? raw.text : {};
  d.text = {
    to: cleanText(t.to, 30), from: cleanText(t.from, 30), body: cleanText(t.body, 320),
    size: clamp(Math.round(Number(t.size) || 14), 11, 22),
    color: validHex(t.color, ''), align: ['left', 'center', 'right'].includes(t.align) ? t.align : 'left',
    anonymous: !!t.anonymous
  };
  d.date = cleanText(raw.date, 20) || d.date;
  const m = raw.music && typeof raw.music === 'object' ? raw.music : {};
  d.music = { volume: clamp(Number(m.volume) || 0.45, 0, 1), muted: !!m.muted };
  const e = raw.eggs && typeof raw.eggs === 'object' ? raw.eggs : {};
  d.eggs = { barrel: e.barrel !== false, clickFirework: e.clickFirework !== false, stickerInteract: e.stickerInteract !== false };
  for (const surf of SURFACES) {
    const s = raw.surfaces && raw.surfaces[surf];
    if (!s || typeof s !== 'object') continue;
    const st = Array.isArray(s.stickers) ? s.stickers.slice(0, 80) : [];
    d.surfaces[surf].stickers = st.map(o => ({
      id: uid(), key: STICKER_MAP[o.key] ? o.key : 'sheep_01',
      x: clamp(Number(o.x) || 0.5, -0.2, 1.2), y: clamp(Number(o.y) || 0.5, -0.2, 1.2),
      scale: clamp(Number(o.scale) || 1, 0.2, 3), rot: clamp(Number(o.rot) || 0, -360, 360),
      flipX: !!o.flipX, flipY: !!o.flipY, opacity: clamp(Number(o.opacity ?? 1), 0.1, 1),
      z: clamp(Math.round(Number(o.z) || 0), 0, 200), locked: !!o.locked, depth: o.depth !== false
    }));
    const dd = Array.isArray(s.doodles) ? s.doodles.slice(0, 200) : [];
    d.surfaces[surf].doodles = dd.map(stroke => ({
      color: validHex(stroke.color, '#242320'), size: clamp(Number(stroke.size) || 5, 2, 16),
      pts: (Array.isArray(stroke.pts) ? stroke.pts : []).slice(0, 400).map(p =>
        [clamp(Number(p[0]) || 0, -0.1, 1.1), clamp(Number(p[1]) || 0, -0.1, 1.1)])
    })).filter(stroke => stroke.pts.length > 0);
  }
  return d;
}

export function encodeConfig(state) {
  const lean = JSON.parse(JSON.stringify(state));
  for (const surf of SURFACES) {
    lean.surfaces[surf].stickers = lean.surfaces[surf].stickers.map(({ id, ...rest }) => rest);
  }
  return LZString.compressToEncodedURIComponent(JSON.stringify(lean));
}
export function decodeConfig(hash) {
  try {
    const m = /^#c=(.+)$/.exec(hash || '');
    if (!m) return null;
    const json = LZString.decompressFromEncodedURIComponent(m[1]);
    if (!json) return null;
    return sanitizeState(JSON.parse(json));
  } catch { return null; }
}

/* ---------- Sticker image cache + runtime edge flood-fill fallback ---------- */
const imgCache = new Map();
export function stripWhiteBg(canvas, tol = 16) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = canvas.width, h = canvas.height;
  const im = ctx.getImageData(0, 0, w, h), px = im.data;
  const near = i => {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    return (255 - r) <= tol && (255 - g) <= tol && (255 - b) <= tol && (Math.max(r, g, b) - Math.min(r, g, b)) <= tol;
  };
  const rem = new Uint8Array(w * h), q = new Int32Array(w * h);
  let head = 0, tail = 0;
  const push = (x, y) => {
    const i = y * w + x;
    if (rem[i]) return;
    const p = i * 4;
    if (px[p + 3] === 0 || near(p)) { rem[i] = 1; q[tail++] = i; }
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (head < tail) {
    const i = q[head++], x = i % w, y = (i / w) | 0;
    if (x > 0 && !rem[i - 1]) push(x - 1, y);
    if (x + 1 < w && !rem[i + 1]) push(x + 1, y);
    if (y > 0 && !rem[i - w]) push(x, y - 1);
    if (y + 1 < h && !rem[i + w]) push(x, y + 1);
  }
  for (let i = 0; i < w * h; i++) if (rem[i]) px[i * 4 + 3] = 0;
  ctx.putImageData(im, 0, 0);
  return canvas;
}

export function loadSticker(key) {
  if (imgCache.has(key)) return imgCache.get(key);
  const meta = STICKER_MAP[key] || STICKER_MAP.sheep_01;
  const p = new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      // Preprocessed assets already carry transparent edges; stripWhiteBg is idempotent on alpha=0.
      let out = img;
      if (img.naturalWidth > 0 && img.naturalWidth <= 512) {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const cx = c.getContext('2d', { willReadFrequently: true }); cx.imageSmoothingEnabled = false;
        cx.drawImage(img, 0, 0);
        // Preprocessed assets are already transparent; only flood-fill raw white-background PNGs
        const data = cx.getImageData(0, 0, c.width, c.height).data;
        let transparent = false;
        for (let i = 3; i < data.length; i += 4) if (data[i] === 0) { transparent = true; break; }
        if (!transparent) stripWhiteBg(c, 16);
        out = c;
      }
      resolve(out);
    };
    img.onerror = () => resolve(makePlaceholder(meta.name));
    img.src = meta.src;
  });
  imgCache.set(key, p);
  return p;
}

function makePlaceholder(label) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#f4e8d6'; x.fillRect(8, 8, 112, 112);
  x.strokeStyle = '#8a6a4b'; x.lineWidth = 4; x.strokeRect(8, 8, 112, 112);
  x.fillStyle = '#3b2419'; x.font = '12px monospace'; x.textAlign = 'center';
  x.fillText(label.slice(0, 4), 64, 68);
  return c;
}

export function preloadAllStickers() {
  STICKERS.forEach(s => loadSticker(s.id));
}

/* ---------- Single AudioContext BGM + SFX ---------- */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.playing = false;
    this.muted = false;
    this.volume = 0.45;
    this.buffer = null;
    this.bufSrc = null;
    this.synthTimer = null;
    this.step = 0;
  }
  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0;
    this.bgmGain.connect(this.master);
    return this.ctx;
  }
  resume() {
    const c = this.ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }
  async loadBgm() {
    const c = this.ensure();
    if (!c) return;
    try {
      const m = await fetch('./assets/music/manifest.json').then(r => r.json());
      if (!m.bgm) return; // reserved path: assets/music/bgm.mp3, placeholder synth used
      const r = await fetch('./assets/music/' + String(m.bgm).replace(/[^a-zA-Z0-9._-]/g, ''));
      if (!r.ok) return;
      this.buffer = await c.decodeAudioData(await r.arrayBuffer());
    } catch { /* placeholder synth used instead */ }
  }
  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.08);
  }
  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.08);
  }
  play() {
    this.resume();
    const c = this.ensure();
    if (!c || this.playing) return;
    this.playing = true;
    this.bgmGain.gain.cancelScheduledValues(c.currentTime);
    this.bgmGain.gain.setTargetAtTime(0.55, c.currentTime, 0.35);
    if (this.buffer) {
      const src = c.createBufferSource();
      src.buffer = this.buffer; src.loop = true;
      src.connect(this.bgmGain); src.start();
      this.bufSrc = src;
    } else {
      this.startSynth();
    }
  }
  stop() {
    this.playing = false;
    const c = this.ctx;
    if (c && this.bgmGain) {
      this.bgmGain.gain.cancelScheduledValues(c.currentTime);
      this.bgmGain.gain.setTargetAtTime(0, c.currentTime, 0.18);
    }
    if (this.bufSrc) {
      try { this.bufSrc.stop(c.currentTime + 0.6); } catch {}
      this.bufSrc = null;
    }
    if (this.synthTimer) { clearInterval(this.synthTimer); this.synthTimer = null; }
  }
  toggle() { this.playing ? this.stop() : this.play(); return this.playing; }
  startSynth() {
    const notes = [523.25, 587.33, 659.25, 783.99, 880, 783.99, 659.25, 587.33,
                   440, 523.25, 659.25, 783.99, 659.25, 587.33, 523.25, 392];
    this.step = 0;
    const tick = () => {
      if (!this.playing || !this.ctx) return;
      const f = notes[this.step % notes.length];
      this.step++;
      this.tone(f, 0.72, 'sine', 0.09, this.bgmGain);
      if (this.step % 4 === 1) this.tone(f / 2, 1.2, 'triangle', 0.05, this.bgmGain);
    };
    tick();
    this.synthTimer = setInterval(tick, 620);
  }
  tone(freq, dur = 0.2, type = 'square', gainVal = 0.12, dest = null) {
    const c = this.ensure(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, c.currentTime);
    g.gain.setValueAtTime(0, c.currentTime);
    g.gain.linearRampToValueAtTime(gainVal, c.currentTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g); g.connect(dest || this.master);
    o.start(); o.stop(c.currentTime + dur + 0.02);
  }
  sfx(type) {
    this.resume();
    if (this.muted) return;
    if (type === 'sheep') { this.tone(340, 0.14, 'sawtooth', 0.08); setTimeout(() => this.tone(300, 0.18, 'sawtooth', 0.07), 110); }
    else if (type === 'coin') { this.tone(988, 0.12, 'square', 0.09); setTimeout(() => this.tone(1318, 0.22, 'square', 0.08), 90); }
    else if (type === 'redpacket') { this.tone(660, 0.09, 'triangle', 0.1); setTimeout(() => this.tone(880, 0.1, 'triangle', 0.1), 80); setTimeout(() => this.tone(1175, 0.2, 'triangle', 0.09), 160); }
    else if (type === 'steam') { this.tone(520, 0.25, 'sine', 0.05); }
    else if (type === 'firework') { this.tone(220, 0.18, 'sawtooth', 0.07); setTimeout(() => this.tone(880, 0.28, 'square', 0.06), 130); }
    else { this.tone(740, 0.1, 'triangle', 0.06); }
  }
}

let toastTimer = null;
export function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

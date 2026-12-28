/* app.js — pixel 2027 gift card: flow, editor panels, FX, QR, sharing */
import {
  THEMES, PAPERS, BOX_SWATCHES, RIBBON_SWATCHES, INK_COLORS, DRAW_COLORS,
  STICKERS, STICKER_MAP, SURFACES, SAMPLES, createDefaultState, sanitizeState,
  encodeConfig, decodeConfig, clamp, uid, escapeHtml, toast, AudioEngine,
  preloadAllStickers, loadSticker
} from './core.js';
import { CW, CH, initStickerImages, imgReady } from './card-canvas.js';
import { Stage } from './three-stage.js';

const $ = id => document.getElementById(id);
let state = createDefaultState();
let mode = 'home';
let activePage = 'cover';
let selectedId = null;
let activeTab = 'theme';
let stickerCat = 'sheep';
let tool = 'select';
let doodle = { color: '#242320', size: 5 };
let undoStack = [], redoStack = [];
let dragUndoDone = false;
let selfHash = null;
let shareUrl = '';
let receivedFrom = '';
let fireworkIndex = 0;
let draftTimer = null;
const audio = new AudioEngine();

/* ---------- FX overlay (fireworks, sticker interactions) ---------- */
const fx = $('fx'), fctx = fx.getContext('2d');
let particles = [], texts = [], fxRunning = false;
function fxResize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  fx.width = Math.round(window.innerWidth * dpr);
  fx.height = Math.round(window.innerHeight * dpr);
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', fxResize); fxResize();

const FW_COLORS = ['#e04b3e', '#e9b949', '#f6e6c6', '#6fa88a', '#6392c7', '#e78aa2'];
function addBurst(x, y, opts = {}) {
  const n = opts.count || 42;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 1.6 + Math.random() * 4.6;
    particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8,
      life: 55 + Math.random() * 35, max: 90,
      size: opts.size || (3 + Math.floor(Math.random() * 3) * 2),
      color: opts.colors ? opts.colors[i % opts.colors.length] : FW_COLORS[i % FW_COLORS.length],
      gravity: opts.gravity ?? 0.075, shape: opts.shape || 'square', rot: 0
    });
  }
  if (particles.length > 260) particles.splice(0, particles.length - 260);
  startFx();
}
function addTextFirework(str, x, y) {
  texts.push({ str, x, y, life: 110, max: 110, color: '#c8322b' });
  addBurst(x, y, { count: 28, colors: ['#d9ad57', '#f6e6c6', '#e04b3e'] });
}
function addRedPacketRain() {
  for (let i = 0; i < 22; i++) {
    particles.push({
      x: Math.random() * window.innerWidth, y: -30 - Math.random() * 260,
      vx: (Math.random() - 0.5) * 0.8, vy: 1.8 + Math.random() * 2.4,
      life: 180, max: 180, size: 14, color: '#d4302a', gravity: 0.01,
      shape: 'packet', rot: Math.random() * 0.6
    });
  }
  startFx();
}
function launchFirework(x, y) {
  const cx = x ?? window.innerWidth * (0.32 + Math.random() * 0.36);
  const cy = y ?? window.innerHeight * (0.22 + Math.random() * 0.2);
  const kind = fireworkIndex++ % 5;
  audio.sfx('firework');
  if (kind === 0) addBurst(cx, cy, { count: 52 });
  else if (kind === 1) addBurst(cx, cy, { count: 40, colors: ['#f7c948', '#e8a52b', '#fff2b8'], shape: 'coin' });
  else if (kind === 2) addTextFirework('2027', window.innerWidth / 2, window.innerHeight * 0.34);
  else if (kind === 3) addTextFirework('新年快乐', window.innerWidth / 2, window.innerHeight * 0.34);
  else addRedPacketRain();
  toast(['粒子烟花', '金币烟花', '2027 字样烟花', '新年快乐 字样烟花', '红包雨'][kind]);
}
function playStickerFx(type, x, y) {
  if (!state.eggs.stickerInteract) return;
  audio.sfx(type);
  const common = { gravity: 0.05, size: 4 };
  if (type === 'coin') addBurst(x, y, { ...common, count: 12, colors: ['#f7c948', '#e8a52b', '#fff2b8'], shape: 'coin' });
  else if (type === 'redpacket') {
    for (let i = 0; i < 10; i++) particles.push({
      x: x + (Math.random() - 0.5) * 30, y, vx: (Math.random() - 0.5) * 1.6, vy: -1.5 - Math.random() * 1.5,
      life: 55, max: 55, size: 5, color: '#f7c948', gravity: 0.12, shape: 'coin', rot: 0
    });
    startFx();
  } else if (type === 'steam') {
    for (let i = 0; i < 8; i++) particles.push({
      x: x + (Math.random() - 0.5) * 24, y, vx: (Math.random() - 0.5) * 0.4, vy: -0.8 - Math.random() * 0.7,
      life: 65, max: 65, size: 5 + Math.floor(Math.random() * 3) * 2, color: '#e8d7bd', gravity: -0.005, shape: 'steam', rot: 0
    });
    startFx();
  } else if (type === 'sheep' || type === 'heart') addBurst(x, y, { ...common, count: 12, colors: ['#ef7b95', '#f7b8c8', '#d9ad57'], shape: 'heart' });
  else addBurst(x, y, { ...common, count: 10, colors: ['#d9ad57', '#f6e6c6', '#e04b3e'] });
}
function startFx() { if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxTick); } }
function drawShape(p) {
  fctx.save();
  fctx.translate(p.x, p.y);
  fctx.rotate(p.rot || 0);
  fctx.globalAlpha = clamp(p.life / p.max * 1.4, 0, 1);
  if (p.shape === 'packet') {
    fctx.fillStyle = p.color; fctx.fillRect(-p.size / 2, -p.size * 0.7, p.size, p.size * 1.4);
    fctx.fillStyle = '#f7d16a'; fctx.fillRect(-3, -2, 6, 5);
  } else if (p.shape === 'coin') {
    fctx.fillStyle = '#e8a52b'; fctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    fctx.fillStyle = p.color; fctx.fillRect(-p.size / 2 + 1, -p.size / 2 + 1, p.size - 3, p.size - 3);
  } else if (p.shape === 'heart') {
    fctx.fillStyle = p.color; const s = p.size;
    fctx.fillRect(-s, -s / 2, s, s); fctx.fillRect(0, -s / 2, s, s);
    fctx.fillRect(-s / 2, s / 2, s, s / 2);
  } else if (p.shape === 'steam') {
    fctx.fillStyle = p.color; fctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
  } else {
    fctx.fillStyle = p.color; fctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
  }
  fctx.restore();
}
function fxTick() {
  fctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  particles = particles.filter(p => p.life > 0);
  texts = texts.filter(t => t.life > 0);
  for (const p of particles) {
    p.x += p.vx; p.y += p.vy; p.vy += p.gravity;
    p.vx *= 0.985; p.life--;
    if (p.shape === 'packet') p.rot = Math.sin(p.life * 0.08) * 0.25;
    drawShape(p);
  }
  for (const t of texts) {
    t.life--;
    const prog = 1 - t.life / t.max;
    fctx.save();
    fctx.globalAlpha = clamp(t.life / 36, 0, 1);
    fctx.font = `${t.str.length > 4 ? 30 : 42}px Zpix, monospace`;
    fctx.textAlign = 'center';
    const y = t.y - prog * 26;
    fctx.fillStyle = '#ffffff';
    fctx.fillText(t.str, t.x + 2, y + 2);
    fctx.fillStyle = t.color;
    fctx.fillText(t.str, t.x, y);
    fctx.restore();
  }
  if (particles.length || texts.length) requestAnimationFrame(fxTick);
  else { fxRunning = false; fctx.clearRect(0, 0, window.innerWidth, window.innerHeight); }
}

/* ---------- Stage ---------- */
const stage = new Stage($('stage'), {
  onEdit: handleEdit,
  onSample: index => { loadSample(index); openEditor(false); },
  onBoxOpen: () => {
    audio.resume(); audio.play();
    stage.startReveal();
    $('revealHint').classList.add('hidden');
    $('fireworkHint').classList.toggle('hidden', !state.eggs.barrel && !state.eggs.clickFirework);
  },
  onBarrel: () => { if (mode === 'viewer') launchFirework(); },
  onCardBlank: (x, y) => {
    if (mode !== 'viewer') return;
    if (!stage.cardOpened) { stage.toggleOpen(); toast('点击贺卡继续翻页 / 拖动旋转'); }
    else if (state.eggs.clickFirework) launchFirework(x, y);
  },
  onSticker: (st, surf, x, y) => {
    if (mode !== 'viewer') return;
    playStickerFx(STICKER_MAP[st.key]?.interact || 'spark', x, y);
  }
});

/* ---------- State / undo ---------- */
function snapshot() { return JSON.stringify(state); }
function pushUndo() {
  undoStack.push(snapshot());
  if (undoStack.length > 32) undoStack.shift();
  redoStack = [];
  updateUndoButtons();
}
function restore(json) {
  state = sanitizeState(JSON.parse(json));
  if (selectedId && !findSticker(activePage, selectedId)) selectedId = null;
  refresh();
  if (activeTab === 'sticker') renderPanel();
}
function doUndo() {
  if (!undoStack.length) return;
  redoStack.push(snapshot());
  restore(undoStack.pop());
  updateUndoButtons();
}
function doRedo() {
  if (!redoStack.length) return;
  undoStack.push(snapshot());
  restore(redoStack.pop());
  updateUndoButtons();
}
function updateUndoButtons() {
  $('btnUndo').disabled = !undoStack.length;
  $('btnRedo').disabled = !redoStack.length;
}
function findSticker(surf, id) { return state.surfaces[surf]?.stickers.find(s => s.id === id); }
function saveDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    try { localStorage.setItem('pixel2027_draft', snapshot()); } catch {}
  }, 450);
}
function refresh() {
  stage.setState(state, { activeSurface: activePage, selectedId });
  if (mode === 'editor') saveDraft();
}

/* ---------- Editor pointer events ---------- */
function handleEdit(e) {
  if (mode !== 'editor') return;
  const surf = e.surface || activePage;
  const st = surf === activePage ? state.surfaces[surf] : null;
  if (e.type === 'select') {
    const changed = surf !== activePage;
    if (changed) activePage = surf;
    selectedId = e.id;
    if (changed) stage.setActivePage(activePage);
    stage.setSelected(selectedId);
    if (activeTab === 'sticker') renderPanel();
    return;
  }
  if (e.type === 'doodle-start') {
    pushUndo();
    state.surfaces[surf].doodles.push({ color: e.style.color, size: e.style.size, pts: [[e.pt.x / CW, e.pt.y / CH]] });
    refresh(); return;
  }
  if (e.type === 'doodle-move') {
    const arr = state.surfaces[surf].doodles;
    const last = arr[arr.length - 1];
    if (last) { last.pts.push([e.pt.x / CW, e.pt.y / CH]); refresh(); }
    return;
  }
  if (e.type === 'erase-at') {
    if (!dragUndoDone) { pushUndo(); dragUndoDone = true; }
    const rad = (e.style.size + 8) / CW;
    const out = [];
    for (const stroke of state.surfaces[surf].doodles) {
      let seg = [];
      for (const p of stroke.pts) {
        if (Math.hypot(p[0] - e.pt.x / CW, p[1] - e.pt.y / CH) < rad) {
          if (seg.length > 1) out.push({ ...stroke, pts: seg });
          seg = [];
        } else seg.push(p);
      }
      if (seg.length > 1) out.push({ ...stroke, pts: seg });
    }
    state.surfaces[surf].doodles = out;
    refresh(); return;
  }
  if (e.type.startsWith('sticker-')) {
    const item = findSticker(surf, e.id);
    if (!item || item.locked) return;
    if (!dragUndoDone) { pushUndo(); dragUndoDone = true; }
    const cx = e.startSt.x * CW, cy = e.startSt.y * CH;
    if (e.type === 'sticker-sticker') {
      item.x = clamp(e.pt.x / CW, 0, 1);
      item.y = clamp(e.pt.y / CH, 0, 1);
    } else if (e.type === 'sticker-scale') {
      const d0 = Math.max(12, Math.hypot(e.startPt.x - cx, e.startPt.y - cy));
      const d1 = Math.hypot(e.pt.x - cx, e.pt.y - cy);
      item.scale = clamp(e.startSt.scale * (d1 / d0), 0.25, 2.6);
    } else if (e.type === 'sticker-rotate') {
      const a0 = Math.atan2(e.startPt.y - cy, e.startPt.x - cx);
      const a1 = Math.atan2(e.pt.y - cy, e.pt.x - cx);
      item.rot = clamp(e.startSt.rot + (a1 - a0) * 180 / Math.PI, -360, 360);
    }
    refresh();
    if (activeTab === 'sticker') renderPanel();
    return;
  }
  if (e.type === 'end') dragUndoDone = false;
}

/* ---------- Panel rendering ---------- */
const COLOR = () => state.text.color || (THEMES[state.theme]?.id === 'C' ? '#f3e6cd' : THEMES[state.theme]?.ink || '#3b2419');

function renderPanel() {
  const body = $('panelBody');
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === activeTab));
  let html = '';
  if (activeTab === 'theme') {
    html = `<div class="sec-title"><span>主题配色</span><span>仅作用于贺卡与礼盒</span></div><div class="theme-list">` +
      Object.values(THEMES).map(t => `<button class="theme-card ${state.theme === t.id ? 'active' : ''}" data-theme="${t.id}">
        <span class="theme-swatches"><i style="background:${t.cover}"></i><i style="background:${t.accent}"></i><i style="background:${t.paper}"></i></span>
        <span>${t.name}</span></button>`).join('') + `</div>
      <div class="divider"></div>
      <div class="sec-title"><span>纸张质感</span></div>
      <div class="chips">${PAPERS.map(p => `<button class="chip ${state.paper === p.id ? 'active' : ''}" data-paper="${p.id}">${p.name}</button>`).join('')}</div>
      <div class="divider"></div>
      <div class="toggle-row"><span>封面像素暗纹</span><button class="switch ${state.pattern ? 'on' : ''}" data-toggle="pattern"></button></div>
      <p class="sub" style="margin-top:12px">纸张纹理由程序化噪点生成，像素贴纸保持锐利边缘。</p>`;
  } else if (activeTab === 'sticker') {
    const sel = findSticker(activePage, selectedId);
    html = `<div class="sec-title"><span>贴纸素材</span><span>共 31 张</span></div>
      <div class="cat-row"><button class="chip ${stickerCat === 'sheep' ? 'active' : ''}" data-cat="sheep">小羊 (14)</button>
      <button class="chip ${stickerCat === 'items' ? 'active' : ''}" data-cat="items">物品 (17)</button></div>
      <div class="sticker-grid">` +
      STICKERS.filter(s => s.cat === stickerCat).map(s =>
        `<button class="sticker-cell" data-add="${s.id}" title="${s.name}"><img src="${s.src}" alt="${escapeHtml(s.name)}" loading="lazy"><span>${s.name}</span></button>`
      ).join('') + `</div><div class="divider"></div>`;
    if (sel) {
      html += `<div class="sel-box"><div class="sel-head"><b>${STICKER_MAP[sel.key].name}</b><span class="sub">${activePage === 'cover' ? '封面' : activePage === 'left' ? '左页' : '右页'}</span></div>
        <div class="sel-actions">
          <button class="mini-btn ${sel.flipX ? 'active' : ''}" data-sact="flipX">左右镜像</button>
          <button class="mini-btn ${sel.flipY ? 'active' : ''}" data-sact="flipY">上下镜像</button>
          <button class="mini-btn" data-sact="top">置顶</button>
          <button class="mini-btn" data-sact="bottom">置底</button>
          <button class="mini-btn ${sel.locked ? 'active' : ''}" data-sact="lock">${sel.locked ? '已锁定' : '锁定'}</button>
          <button class="mini-btn" data-sact="dup">复制</button>
          <button class="mini-btn ${sel.depth ? 'active' : ''}" data-sact="depth">厚度阴影</button>
          <button class="mini-btn" data-sact="del">删除</button>
        </div>
        <div class="slider-row"><label>缩放</label><input type="range" min="25" max="260" value="${Math.round(sel.scale * 100)}" data-prop="scale"><span class="val">${Math.round(sel.scale * 100)}%</span></div>
        <div class="slider-row"><label>旋转</label><input type="range" min="-180" max="180" value="${Math.round(sel.rot)}" data-prop="rot"><span class="val">${Math.round(sel.rot)}°</span></div>
        <div class="slider-row"><label>透明</label><input type="range" min="10" max="100" value="${Math.round(sel.opacity * 100)}" data-prop="opacity"><span class="val">${Math.round(sel.opacity * 100)}%</span></div>
      </div><p class="sub">拖动贴纸移动 · 拖右下角缩放 · 拖顶部圆点旋转</p>`;
    } else html += `<p class="sub">点击上方贴纸添加到当前页；在卡面上点击贴纸可选中并编辑。</p>`;
  } else if (activeTab === 'text') {
    const t = state.text;
    html = `<div class="sec-title"><span>贺卡文字</span><span>由你亲自书写</span></div>
      <div class="field"><label>To（封面与左页）</label><input class="inp" data-text="to" maxlength="30" placeholder="写给谁？" value="${escapeHtml(t.to)}"></div>
      <div class="field"><label>正文（右页）</label><textarea class="inp" data-text="body" maxlength="320" placeholder="写下你的新年祝福……">${escapeHtml(t.body)}</textarea></div>
      <div class="field"><label>From（右页落款）</label><input class="inp" data-text="from" maxlength="30" placeholder="你的名字" value="${escapeHtml(t.from)}" ${t.anonymous ? 'disabled' : ''}></div>
      <div class="toggle-row"><span>匿名送出（显示「神秘朋友」）</span><button class="switch ${t.anonymous ? 'on' : ''}" data-toggle="anonymous"></button></div>
      <div class="divider"></div>
      <div class="field"><label>字号</label><div class="slider-row"><input type="range" min="11" max="22" value="${t.size}" data-textprop="size"><span class="val">${t.size}px</span></div></div>
      <div class="field"><label>文字颜色</label><div class="color-row">${INK_COLORS.map(c => `<button class="color-dot ${COLOR() === c ? 'active' : ''}" data-ink="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div></div>
      <div class="field"><label>对齐</label><div class="chips">${[['left', '左对齐'], ['center', '居中'], ['right', '右对齐']].map(([v, l]) => `<button class="chip ${t.align === v ? 'active' : ''}" data-align="${v}">${l}</button>`).join('')}</div></div>
      <p class="sub">本工具不会代写祝福语，全部文字由你自己输入。</p>`;
  } else if (activeTab === 'doodle') {
    html = `<div class="sec-title"><span>像素涂鸦</span><span>${activePage === 'cover' ? '封面' : activePage === 'left' ? '左页' : '右页'}</span></div>
      <div class="chips" style="margin-bottom:14px">
        <button class="chip ${tool === 'select' ? 'active' : ''}" data-tool="select">选择贴纸</button>
        <button class="chip ${tool === 'doodle' ? 'active' : ''}" data-tool="doodle">像素笔刷</button>
        <button class="chip ${tool === 'eraser' ? 'active' : ''}" data-tool="eraser">橡皮擦</button>
      </div>
      <div class="field"><label>颜色</label><div class="color-row">${DRAW_COLORS.map(c => `<button class="color-dot ${doodle.color === c ? 'active' : ''}" data-draw="${c}" style="background:${c}"></button>`).join('')}</div></div>
      <div class="field"><label>笔刷粗细</label><div class="slider-row"><input type="range" min="2" max="16" value="${doodle.size}" data-brush="size"><span class="val">${doodle.size}px</span></div></div>
      <div class="chips"><button class="chip" data-dact="undo">撤销笔画</button><button class="chip" data-dact="clear">清空本页涂鸦</button></div>
      <p class="sub" style="margin-top:12px">切换到像素笔刷后，直接在卡面拖动绘制；橡皮擦只擦除涂鸦，不影响贴纸与文字。</p>`;
  } else if (activeTab === 'music') {
    html = `<div class="sec-title"><span>背景音乐</span><span>固定 BGM</span></div>
      <div class="chips" style="margin-bottom:16px"><button class="chip ${audio.playing ? 'active' : ''}" data-mact="toggle">${audio.playing ? '暂停播放' : '试听播放'}</button>
      <button class="chip ${audio.muted ? 'active' : ''}" data-mact="mute">${audio.muted ? '取消静音' : '静音'}</button></div>
      <div class="field"><label>音量</label><div class="slider-row"><input type="range" min="0" max="100" value="${Math.round(state.music.volume * 100)}" data-music="volume"><span class="val">${Math.round(state.music.volume * 100)}%</span></div></div>
      <p class="sub">优先加载 assets/music/bgm.mp3；缺失时自动使用 Web Audio 柔和占位音。首次点击后解锁播放，停止时淡出。</p>`;
  } else {
    html = `<div class="sec-title"><span>彩蛋开关</span></div>
      <div class="toggle-row"><span>角落 3D 像素烟花桶</span><button class="switch ${state.eggs.barrel ? 'on' : ''}" data-egg="barrel"></button></div>
      <div class="toggle-row"><span>点击贺卡空白处放烟花</span><button class="switch ${state.eggs.clickFirework ? 'on' : ''}" data-egg="clickFirework"></button></div>
      <div class="toggle-row"><span>贴纸点击轻互动</span><button class="switch ${state.eggs.stickerInteract ? 'on' : ''}" data-egg="stickerInteract"></button></div>
      <div style="margin-top:16px"><button class="btn-ghost" data-eggtest="1" style="width:100%">试放一轮烟花</button></div>
      <p class="sub" style="margin-top:12px">烟花五种轮流：粒子、金币、2027、新年快乐、红包雨。小羊咩叫、元宝弹跳、红包掉金币、饺子冒热气。</p>`;
  }
  body.innerHTML = html;
}

$('panelBody').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset;
  if (d.theme) { state.theme = d.theme; pushUndo(); refresh(); renderPanel(); }
  else if (d.paper) { state.paper = d.paper; pushUndo(); refresh(); renderPanel(); }
  else if (d.toggle) {
    pushUndo(); state[d.toggle] = !state[d.toggle];
    if (d.toggle === 'anonymous' && state[d.toggle]) state.text.from = '';
    refresh(); renderPanel();
  }
  else if (d.cat) { stickerCat = d.cat; renderPanel(); }
  else if (d.add) {
    pushUndo();
    const z = Math.max(0, ...state.surfaces[activePage].stickers.map(s => s.z)) + 1;
    const item = { id: uid(), key: d.add, x: 0.42 + Math.random() * 0.16, y: 0.44 + Math.random() * 0.12,
      scale: 1, rot: 0, flipX: false, flipY: false, opacity: 1, z, locked: false, depth: true };
    state.surfaces[activePage].stickers.push(item);
    selectedId = item.id;
    tool = 'select'; stage.setTool('select');
    refresh(); stage.setSelected(selectedId); renderPanel();
  }
  else if (d.sact) {
    const s = findSticker(activePage, selectedId); if (!s) return;
    pushUndo();
    const arr = state.surfaces[activePage].stickers;
    if (d.sact === 'flipX') s.flipX = !s.flipX;
    else if (d.sact === 'flipY') s.flipY = !s.flipY;
    else if (d.sact === 'lock') s.locked = !s.locked;
    else if (d.sact === 'depth') s.depth = !s.depth;
    else if (d.sact === 'top') s.z = Math.max(0, ...arr.map(x => x.z)) + 1;
    else if (d.sact === 'bottom') s.z = Math.min(0, ...arr.map(x => x.z)) - 1;
    else if (d.sact === 'dup') {
      const copy = { ...s, id: uid(), x: clamp(s.x + 0.08, 0, 1), y: clamp(s.y + 0.06, 0, 1), z: Math.max(0, ...arr.map(x => x.z)) + 1, locked: false };
      arr.push(copy); selectedId = copy.id; stage.setSelected(selectedId);
    } else if (d.sact === 'del') {
      state.surfaces[activePage].stickers = arr.filter(x => x.id !== s.id); selectedId = null;
    }
    refresh(); renderPanel();
  }
  else if (d.ink) { pushUndo(); state.text.color = d.ink; refresh(); renderPanel(); }
  else if (d.align) { pushUndo(); state.text.align = d.align; refresh(); renderPanel(); }
  else if (d.tool) { tool = d.tool; stage.setTool(tool); renderPanel(); updateHint(); }
  else if (d.draw) { doodle.color = d.draw; stage.setDoodleStyle(doodle); renderPanel(); }
  else if (d.dact === 'undo') doUndo();
  else if (d.dact === 'clear') { pushUndo(); state.surfaces[activePage].doodles = []; refresh(); toast('已清空本页涂鸦'); }
  else if (d.mact === 'toggle') { audio.toggle(); renderPanel(); }
  else if (d.mact === 'mute') { audio.setMuted(!audio.muted); state.music.muted = audio.muted; saveDraft(); renderPanel(); }
  else if (d.egg) { pushUndo(); state.eggs[d.egg] = !state.eggs[d.egg]; refresh(); renderPanel(); }
  else if (d.eggtest) launchFirework();
});

$('panelBody').addEventListener('input', e => {
  const el = e.target;
  const d = el.dataset;
  if (d.text) {
    state.text[d.text] = el.value;
    refresh();
    bodySyncText(d.text, el.value);
  } else if (d.textprop === 'size') {
    state.text.size = clamp(Number(el.value) || 14, 11, 22);
    el.parentElement.querySelector('.val').textContent = state.text.size + 'px';
    refresh();
  } else if (d.prop) {
    const s = findSticker(activePage, selectedId); if (!s) return;
    const v = Number(el.value) / 100;
    if (d.prop === 'scale') s.scale = v;
    else if (d.prop === 'opacity') s.opacity = v;
    else if (d.prop === 'rot') s.rot = v;
    el.parentElement.querySelector('.val').textContent = d.prop === 'rot' ? Math.round(s.rot) + '°' : Math.round(v * 100) + '%';
    refresh();
  } else if (d.brush === 'size') {
    doodle.size = Number(el.value); stage.setDoodleStyle(doodle);
    el.parentElement.querySelector('.val').textContent = doodle.size + 'px';
  } else if (d.music === 'volume') {
    state.music.volume = Number(el.value) / 100;
    audio.setVolume(state.music.volume); saveDraft();
    el.parentElement.querySelector('.val').textContent = el.value + '%';
  }
});
function bodySyncText(field, value) {
  // keep textarea/input in sync when undo/redo happens elsewhere
  const el = document.querySelector(`[data-text="${field}"]`);
  if (el && el.value !== value) el.value = value;
}

document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => { activeTab = b.dataset.tab; renderPanel(); }));

/* ---------- flow ---------- */
function showView(v) {
  for (const id of ['homeView', 'editorView', 'packView', 'viewerView']) $(id).classList.toggle('hidden', id !== v);
}
function updateHint() {
  $('editHint').textContent = tool === 'doodle' ? '像素笔刷：在卡面拖动绘制'
    : tool === 'eraser' ? '橡皮擦：在卡面拖动擦除涂鸦'
    : '拖动贴纸编辑 · 拖动空白处旋转 · 滚轮缩放';
}
function setMode(m) {
  mode = m;
  showView({ home: 'homeView', editor: 'editorView', pack: 'packView', viewer: 'viewerView' }[m]);
  const wrap = $('stageWrap');
  const desk = window.innerWidth > 900;
  wrap.style.right = (m === 'editor' && desk) ? '348px' : '0px';
  wrap.style.bottom = (m === 'editor' && !desk) ? '46vh' : '0px';
  stage.setMode(m);
  requestAnimationFrame(() => stage.resize());
  if (m === 'editor') {
    stage.setState(state, { activeSurface: activePage, selectedId });
    stage.setActivePage(activePage); stage.setSelected(selectedId); stage.setTool(tool);
    updateHint(); renderPanel(); updateUndoButtons();
  } else if (m === 'pack') {
    renderPack();
  }
}
function openEditor(restoreDraft = true) {
  selfHash = '';
  history.replaceState(null, '', location.pathname + location.search);
  undoStack = []; redoStack = []; selectedId = null; activePage = 'cover'; tool = 'select';
  stage.setTool('select');
  if (restoreDraft) {
    try {
      const raw = localStorage.getItem('pixel2027_draft');
      if (raw) { state = sanitizeState(JSON.parse(raw)); toast('已恢复上次草稿'); }
      else state = createDefaultState();
    } catch { state = createDefaultState(); }
  }
  audio.setVolume(state.music.volume); audio.setMuted(state.music.muted);
  setMode('editor');
}
function loadSample(i) {
  state = createDefaultState();
  const p = SAMPLES[i] || SAMPLES[0];
  state.theme = p.theme;
  for (const [key, surf, x, y, scale] of p.stickers) {
    state.surfaces[surf].stickers.push({ id: uid(), key, x, y, scale, rot: 0, flipX: false, flipY: false,
      opacity: 1, z: state.surfaces[surf].stickers.length, locked: false, depth: true });
  }
}
function renderPack() {
  $('boxColors').innerHTML = '<span class="lab">礼盒</span>' + BOX_SWATCHES.map(s =>
    `<button class="swatch ${(state.boxColor || THEMES[state.theme].box) === s.color ? 'active' : ''}" data-box="${s.color}" style="background:${s.color}" title="${s.name}"></button>`).join('');
  $('ribbonColors').innerHTML = '<span class="lab">丝带</span>' + RIBBON_SWATCHES.map(s =>
    `<button class="swatch ${(state.ribbonColor || THEMES[state.theme].ribbon) === s.color ? 'active' : ''}" data-ribbon="${s.color}" style="background:${s.color}" title="${s.name}"></button>`).join('');
  $('linkBox').classList.add('hidden');
}
const REPO = 'mikazuki0339/assignment6';
const baseUrl = () => location.href.split(/[?#]/)[0];

function makeQRCanvas(url, targetPx = 360) {
  const qr = qrcode(0, 'L');
  qr.addData(url); qr.make();
  const count = qr.getModuleCount();
  const px = Math.max(2, Math.ceil(targetPx / count));
  const margin = px * 4;
  const cv = document.createElement('canvas');
  cv.width = count * px + margin * 2; cv.height = cv.width;
  const x = cv.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);
  x.fillStyle = '#1c1b19';
  for (let r = 0; r < count; r++) for (let col = 0; col < count; col++)
    if (qr.isDark(r, col)) x.fillRect(margin + col * px, margin + r * px, px, px);
  return cv;
}
function drawMiniQR(url) {
  const cv = makeQRCanvas(url, 80);
  const mini = $('miniQR');
  mini.width = cv.width; mini.height = cv.height;
  mini.getContext('2d').drawImage(cv, 0, 0);
}
function generateLink() {
  const encoded = encodeConfig(state);
  const base = baseUrl();
  shareUrl = `${base}#c=${encoded}`;
  selfHash = `#c=${encoded}`;
  history.replaceState(null, '', base + selfHash);
  $('shareLink').value = shareUrl;
  $('linkBox').classList.remove('hidden');
  $('linkTip').textContent = `自包含链接（${shareUrl.length} 字符），无需登录即可分享；想要更短的永久链接可点「永久短链」。`;
  try { drawMiniQR(shareUrl); } catch { /* ignore */ }
  toast('分享链接与二维码已生成');
  return shareUrl;
}
async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); toast('已复制链接'); }
  catch {
    const el = $('shareLink'); el.value = txt; el.select();
    try { document.execCommand('copy'); toast('已复制链接'); } catch { toast('请手动复制链接'); }
  }
}
function showModal(html) {
  $('modalRoot').innerHTML = `<div class="modal-mask"><div class="modal">${html}</div></div>`;
  $('modalRoot').querySelector('.modal-mask').addEventListener('click', e => {
    if (e.target.classList.contains('modal-mask') || e.target.closest('[data-close]')) $('modalRoot').innerHTML = '';
  });
}
function showQR() {
  if (!shareUrl) generateLink();
  try {
    const cv = makeQRCanvas(shareUrl, 360);
    showModal(`<h3>扫码拆开礼盒</h3>
      <canvas id="qrCanvas"></canvas>
      <p class="sub">手机扫码即可打开观看页 · 链接共 ${shareUrl.length} 字符</p>
      <div class="qr-actions"><button class="btn-ghost" id="btnDlQR">下载二维码</button>
      <button class="btn-ghost" id="btnQRCopy">复制链接</button>
      <button class="btn-ghost" data-close>关闭</button></div>`);
    const target = $('qrCanvas');
    target.width = cv.width; target.height = cv.height;
    target.getContext('2d').drawImage(cv, 0, 0);
    $('btnDlQR').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = cv.toDataURL('image/png'); a.download = 'pixel2027-qr.png'; a.click();
    });
    $('btnQRCopy').addEventListener('click', () => copyText(shareUrl));
  } catch { toast('二维码生成失败：内容过长，请精简文字或涂鸦'); }
}
function getShortLinkToken() {
  const cached = sessionStorage.getItem('gh_shortlink_pat');
  if (cached) return Promise.resolve(cached);
  return new Promise(resolve => {
    showModal(`<h3>生成永久短链</h3>
      <p>把贺卡保存到 <b>${REPO}</b> 的 <b>cards/</b> 目录，获得约 60 字符的永久链接与更易扫描的二维码。</p>
      <p>需要一个具备 <b>repo</b>（或 Fine-grained Contents 读写）权限的 GitHub Token；仅保存在本次浏览器会话，不会写入链接或代码。</p>
      <input class="token-input" id="ghToken" type="password" placeholder="粘贴 GitHub Token（ghp_ / github_pat_）" autocomplete="off">
      <div class="qr-actions"><button class="btn-black" id="btnSaveToken">生成短链</button><button class="btn-ghost" data-close>取消</button></div>`);
    $('btnSaveToken').addEventListener('click', () => {
      const v = ($('ghToken').value || '').trim();
      if (!v) { toast('请先粘贴 GitHub Token'); return; }
      sessionStorage.setItem('gh_shortlink_pat', v);
      $('modalRoot').innerHTML = '';
      resolve(v);
    });
  });
}
async function makeShortLink() {
  const token = await getShortLinkToken();
  if (!token) return;
  const id = Math.random().toString(36).slice(2, 10);
  const payload = JSON.stringify({ v: 2, c: encodeConfig(state), date: state.date });
  $('btnShortLink').disabled = true;
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/contents/cards/${id}.json`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: `Add greeting card ${id}`, content: btoa(payload), branch: 'main' })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    shareUrl = `${baseUrl()}?card=${id}`;
    selfHash = null;
    history.replaceState(null, '', `?card=${id}`);
    $('shareLink').value = shareUrl;
    $('linkBox').classList.remove('hidden');
    $('linkTip').textContent = `永久短链已保存到仓库（${shareUrl.length} 字符）；GitHub Pages 约 1 分钟内生效，之后任何人可随时通过链接或二维码拆开贺卡。`;
    try { drawMiniQR(shareUrl); } catch { /* ignore */ }
    toast('永久短链已生成，可扫码分享');
  } catch (e) {
    sessionStorage.removeItem('gh_shortlink_pat');
    toast('短链生成失败：' + (e.message || '请检查 Token 权限') + '，已保留自包含链接');
  } finally { $('btnShortLink').disabled = false; }
}

/* ---------- buttons ---------- */
$('btnStart').addEventListener('click', () => { state = createDefaultState(); audio.resume(); openEditor(false); });
document.querySelectorAll('.home-thumb').forEach(b => b.addEventListener('click', () => { audio.resume(); loadSample(Number(b.dataset.sample)); openEditor(false); }));
$('btnHomeFromEditor').addEventListener('click', () => setMode('home'));
$('btnNext').addEventListener('click', () => { audio.resume(); setMode('pack'); });
$('btnBackEditor').addEventListener('click', () => setMode('editor'));
$('btnPackHome').addEventListener('click', () => setMode('home'));
$('btnUndo').addEventListener('click', doUndo);
$('btnRedo').addEventListener('click', doRedo);
$('btnClear').addEventListener('click', () => {
  pushUndo();
  state.surfaces[activePage].stickers = [];
  state.surfaces[activePage].doodles = [];
  selectedId = null; stage.setSelected(null); refresh();
  if (activeTab === 'sticker') renderPanel();
  toast('已清空当前页');
});
document.querySelectorAll('.page-btn').forEach(b => b.addEventListener('click', () => {
  activePage = b.dataset.page; selectedId = null;
  document.querySelectorAll('.page-btn').forEach(x => x.classList.toggle('active', x === b));
  stage.setActivePage(activePage); stage.setSelected(null);
  if (activeTab === 'sticker' || activeTab === 'doodle') renderPanel();
}));
$('boxColors').addEventListener('click', e => {
  const b = e.target.closest('[data-box]'); if (!b) return;
  state.boxColor = b.dataset.box; refresh(); renderPack();
});
$('ribbonColors').addEventListener('click', e => {
  const b = e.target.closest('[data-ribbon]'); if (!b) return;
  state.ribbonColor = b.dataset.ribbon; refresh(); renderPack();
});
$('btnGenLink').addEventListener('click', generateLink);
$('btnCopyLink').addEventListener('click', () => copyText(shareUrl || generateLink()));
$('btnCopy2').addEventListener('click', () => copyText(shareUrl));
$('btnShowQR').addEventListener('click', showQR);
$('btnShortLink').addEventListener('click', makeShortLink);
$('miniQR').addEventListener('click', showQR);
$('btnOpenNew').addEventListener('click', () => window.open(shareUrl || generateLink(), '_blank'));

$('btnMusicToggle').addEventListener('click', () => {
  const on = audio.toggle();
  $('btnMusicToggle').textContent = on ? '♪ 暂停' : '♪ 音乐';
});
$('btnWho').addEventListener('click', () => {
  showModal(`<h3>这张贺卡来自</h3><div class="big">${escapeHtml(receivedFrom)}</div>
    <p>送出日期：${escapeHtml(state.date || '')}</p><button class="btn-ghost" data-close>收下祝福</button>`);
});
function giftBack() {
  const to = receivedFrom === '神秘朋友' ? '' : receivedFrom;
  state = createDefaultState();
  state.text.to = to;
  state.theme = THEMES[state.theme] ? state.theme : 'A';
  openEditor(false);
  toast(to ? `已为「${to}」预填 To` : '已打开编辑器');
}
$('btnGiftBack').addEventListener('click', giftBack);
$('btnViewerMake').addEventListener('click', () => { state = createDefaultState(); openEditor(false); });
$('btnMakeOwn').addEventListener('click', () => { state = createDefaultState(); openEditor(false); });

/* ---------- hash / short-link routing ---------- */
function enterViewer(cfg) {
  state = cfg;
  receivedFrom = state.text.anonymous || !state.text.from ? '神秘朋友' : state.text.from;
  audio.setVolume(state.music.volume); audio.setMuted(state.music.muted);
  audio.loadBgm();
  fireworkIndex = 0;
  $('revealHint').classList.remove('hidden');
  $('fireworkHint').classList.add('hidden');
  setMode('viewer');
}
async function loadCardById(id) {
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(`./cards/${encodeURIComponent(id)}.json`, { cache: 'no-cache' });
      if (!res.ok) continue;
      const data = await res.json();
      const cfg = decodeConfig('#c=' + (data.c || ''));
      if (cfg) return cfg;
    } catch { /* retry */ }
    if (i < 3) await new Promise(r => setTimeout(r, 300 * (i + 1)));
  }
  return null;
}
async function route() {
  if (selfHash && location.hash === selfHash) return;
  selfHash = null;
  const qCard = new URLSearchParams(location.search).get('card');
  const hashCard = /^#s=([A-Za-z0-9_-]{4,20})$/.exec(location.hash || '');
  const cardId = qCard || (hashCard && hashCard[1]);
  if (cardId && /^[A-Za-z0-9_-]{4,20}$/.test(cardId)) {
    const cfg = await loadCardById(cardId);
    if (cfg) { enterViewer(cfg); return; }
    toast('短链贺卡暂不可用，请稍后重试或联系送卡人');
  }
  const cfg = decodeConfig(location.hash);
  if (cfg) enterViewer(cfg);
  else if (!cardId && mode === 'viewer') setMode('home');
}
window.addEventListener('hashchange', route);
window.addEventListener('popstate', route);
window.addEventListener('resize', () => {
  const wrap = $('stageWrap'), desk = window.innerWidth > 900;
  wrap.style.right = (mode === 'editor' && desk) ? '348px' : '0px';
  wrap.style.bottom = (mode === 'editor' && !desk) ? '46vh' : '0px';
  requestAnimationFrame(() => stage.resize());
});

window.__pixel2027 = {
  get state() { return state; }, get mode() { return mode; }, stage, audio,
  launchFirework, getFireworkIndex: () => fireworkIndex, encodeConfig, decodeConfig,
  makeQRCanvas, getShareUrl: () => shareUrl, route, loadCardById,
  loadedStickers: () => [...imgReady.values()].filter(Boolean).length,
  imgReadySize: () => imgReady.size
};

/* ---------- boot ---------- */
preloadAllStickers();
initStickerImages(STICKERS.map(s => s.id));
let refreshPending = false;
window.addEventListener('sticker-loaded', () => {
  if (refreshPending) return;
  refreshPending = true;
  requestAnimationFrame(() => { refreshPending = false; stage.setState(state, { activeSurface: activePage, selectedId }); });
});
state = createDefaultState();
stage.setMode('home');
route();
if (document.fonts) document.fonts.ready.then(() => stage.setState(state, { activeSurface: activePage, selectedId }));

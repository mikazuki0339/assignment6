/* card-canvas.js — Canvas2D page rendering: paper, pattern, text, stickers, doodles, handles */
import { THEMES, STICKER_MAP, loadSticker, clamp } from './core.js';

export const CW = 512, CH = 675;
const paperCache = new Map();
const imgReady = new Map();

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function makePaper(theme, texture, isCover) {
  const key = `${theme.id}|${texture}|${isCover}`;
  if (paperCache.has(key)) return paperCache.get(key);
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const x = c.getContext('2d');
  const rnd = seeded(isCover ? 202701 : 202702 + theme.id.charCodeAt(0));
  const base = isCover ? theme.cover : (texture === 'kraft' ? '#ead9bd' : theme.paper);
  x.fillStyle = base; x.fillRect(0, 0, CW, CH);

  if (isCover) {
    const g = x.createLinearGradient(0, 0, CW, CH);
    g.addColorStop(0, theme.cover); g.addColorStop(1, theme.cover2);
    x.fillStyle = g; x.fillRect(0, 0, CW, CH);
  }

  // Procedural paper grain (blocky, pixel-friendly)
  const step = texture === 'kraft' ? 3 : 2;
  for (let y = 0; y < CH; y += step) {
    for (let bx = 0; bx < CW; bx += step) {
      const v = rnd();
      if (texture === 'watercolor') {
        if (v > 0.72) { x.fillStyle = `rgba(120,95,65,${(v - 0.72) * (isCover ? 0.04 : 0.09)})`; x.fillRect(bx, y, step, step); }
        else if (v < 0.14) { x.fillStyle = isCover ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.16)'; x.fillRect(bx, y, step, step); }
      } else if (texture === 'kraft') {
        if (v > 0.62) { x.fillStyle = `rgba(105,72,40,${(v - 0.62) * 0.22})`; x.fillRect(bx, y, step, step); }
        if (v > 0.965) { x.fillStyle = 'rgba(80,55,32,0.35)'; x.fillRect(bx, y, 2, 2); }
      } else { // pearl / matte
        if (v > 0.88) { x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(bx, y, step, step); }
        else if (v < 0.08) { x.fillStyle = 'rgba(160,150,135,0.05)'; x.fillRect(bx, y, step, step); }
      }
    }
  }
  if (texture === 'pearl' && !isCover) {
    const g = x.createLinearGradient(0, 0, CW, CH);
    g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,0.14)');
    x.fillStyle = g; x.fillRect(0, 0, CW, CH);
  }

  // Subtle edge bevel
  x.strokeStyle = isCover ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.75)';
  x.lineWidth = 3; x.strokeRect(2, 2, CW - 4, CH - 4);
  x.strokeStyle = isCover ? 'rgba(0,0,0,0.12)' : 'rgba(100,85,65,0.13)';
  x.lineWidth = 2; x.strokeRect(4, 4, CW - 8, CH - 8);

  if (isCover) drawCoverPattern(x, theme);
  paperCache.set(key, c);
  return c;
}

function px(x, y, size, color, ctx) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x / size) * size, Math.round(y / size) * size, size, size);
}
function diamond(ctx, cx, cy, r, color, s = 6) {
  for (let dy = -r; dy <= r; dy += s) {
    for (let dx = -r; dx <= r; dx += s) {
      if (Math.abs(dx) + Math.abs(dy) <= r) px(cx + dx, cy + dy, s, color, ctx);
    }
  }
}
function drawCoverPattern(ctx, theme) {
  const s = 6;
  const col = theme.accent, soft = theme.id === 'C' ? 'rgba(201,163,94,0.28)' : 'rgba(255,240,205,0.30)';
  // pixel frame with corner ornaments
  for (let i = 30; i <= CW - 30; i += s) {
    px(i, 30, s, soft, ctx); px(i, CH - 30, s, soft, ctx);
  }
  for (let i = 30; i <= CH - 30; i += s) {
    px(30, i, s, soft, ctx); px(CW - 30, i, s, soft, ctx);
  }
  [[42, 42, 1], [CW - 42, 42, -1], [42, CH - 42, 1], [CW - 42, CH - 42, -1]].forEach(([cx, cy, sx]) => {
    diamond(ctx, cx, cy, 18, col, s);
    for (let k = 0; k < 3; k++) px(cx + sx * (42 + k * s), cy, s, soft, ctx);
    for (let k = 0; k < 3; k++) px(cx, cy + (cy < CH / 2 ? 1 : -1) * (42 + k * s), s, soft, ctx);
  });
  // central subtle motif (no big fixed title)
  diamond(ctx, CW / 2, CH / 2 + 40, 48, soft, s);
  diamond(ctx, CW / 2, CH / 2 + 40, 30, 'rgba(255,255,255,0.10)', s);
  for (let y = 66; y < CH - 66; y += s * 4) {
    px(CW / 2, y, s, soft, ctx);
    px(46, y, s, soft, ctx);
    px(CW - 46, y, s, soft, ctx);
  }
}

function wrapText(ctx, text, maxW) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const ch of Array.from(para)) {
      const next = line + ch;
      if (ctx.measureText(next).width > maxW && line) { lines.push(line); line = ch; }
      else line = next;
    }
    lines.push(line);
  }
  return lines;
}

export class SurfaceRenderer {
  constructor(id) {
    this.id = id;
    this.canvas = document.createElement('canvas');
    this.canvas.width = CW; this.canvas.height = CH;
    this.ctx = this.canvas.getContext('2d');
    this.image = null; // optional THREE.CanvasTexture assigned by stage
  }
  getBaseSize(st, state) {
    const img = imgReady.get(st.key);
    if (img && img.width && img.height) {
      const base = Math.min(CW, CH) * 0.34;
      const aspect = img.width / img.height;
      let w, h;
      if (aspect >= 1) { w = base; h = base / aspect; }
      else { h = base; w = base * aspect; }
      return { w: w * st.scale, h: h * st.scale };
    }
    return { w: 150 * st.scale, h: 150 * st.scale };
  }
  stickerRect(st, state) {
    const { w, h } = this.getBaseSize(st, state);
    return { x: st.x * CW - w / 2, y: st.y * CH - h / 2, w, h };
  }
  render(state, opts = {}) {
    const ctx = this.ctx;
    const theme = THEMES[state.theme] || THEMES.A;
    const isCover = this.id === 'cover';
    ctx.clearRect(0, 0, CW, CH);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(makePaper(theme, state.paper, isCover), 0, 0);
    if (isCover && !state.pattern) {
      // cover pattern off → plain clean paper with thin border
      ctx.fillStyle = theme.cover; ctx.fillRect(0, 0, CW, CH);
      ctx.strokeStyle = theme.accent; ctx.lineWidth = 2; ctx.strokeRect(28, 28, CW - 56, CH - 56);
    }

    // fold crease / inner page shadow
    if (!isCover) {
      const isLeft = this.id === 'left';
      const g = isLeft ? ctx.createLinearGradient(CW - 56, 0, CW, 0) : ctx.createLinearGradient(0, 0, 56, 0);
      if (isLeft) { g.addColorStop(0, 'rgba(60,45,30,0)'); g.addColorStop(1, 'rgba(60,45,30,0.14)'); ctx.fillStyle = g; ctx.fillRect(CW - 56, 0, 56, CH); }
      else { g.addColorStop(0, 'rgba(60,45,30,0.14)'); g.addColorStop(1, 'rgba(60,45,30,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 56, CH); }
      ctx.strokeStyle = 'rgba(80,65,48,0.16)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(isLeft ? CW - 2 : 2, 0); ctx.lineTo(isLeft ? CW - 2 : 2, CH); ctx.stroke();
    }

    this.drawText(ctx, state, theme, isCover);
    this.drawDoodles(ctx, state);
    this.drawStickers(ctx, state, opts);
    if (opts.editor && opts.activeSurface === this.id) this.drawSelection(ctx, state, opts);
    if (this.image) this.image.needsUpdate = true;
  }
  drawText(ctx, state, theme, isCover) {
    const t = state.text;
    const size = t.size || 14;
    const color = t.color || (isCover ? (theme.id === 'B' ? theme.ink : '#fff7e8') : theme.ink);
    ctx.save();
    ctx.textBaseline = 'top';
    ctx.imageSmoothingEnabled = false;
    if (isCover) {
      ctx.font = `${size + 6}px Zpix, monospace`;
      ctx.textAlign = 'center';
      const label = `To：${t.to || '________'}`;
      ctx.fillStyle = color;
      ctx.fillText(label, CW / 2, 84, CW - 100);
      ctx.fillStyle = theme.accent;
      ctx.fillRect(CW / 2 - 26, 84 + size + 14, 52, 3);
    } else if (this.id === 'left') {
      ctx.font = `${size + 2}px Zpix, monospace`;
      ctx.textAlign = 'left';
      ctx.fillStyle = color;
      if (t.to) ctx.fillText(`To：${t.to}`, 62, 74, CW - 110);
      else ctx.fillText('To：', 62, 74, CW - 110);
      ctx.font = `${size - 2}px Zpix, monospace`;
      ctx.fillStyle = theme.accent;
      ctx.fillText('2027 · 新春', 62, CH - 74);
    } else {
      ctx.font = `${size}px Zpix, monospace`;
      ctx.textAlign = t.align || 'left';
      ctx.fillStyle = color;
      const anchorX = t.align === 'center' ? CW / 2 : (t.align === 'right' ? CW - 62 : 62);
      const lines = wrapText(ctx, t.body || '在这里写下你的新年祝福……\n（点击右侧「文本」自由输入）', CW - 124);
      lines.slice(0, 18).forEach((ln, i) => ctx.fillText(ln, anchorX, 96 + i * (size + 14)));
      ctx.font = `${size}px Zpix, monospace`;
      ctx.textAlign = 'right';
      const who = t.anonymous ? '神秘朋友' : (t.from || '一位朋友');
      ctx.fillText(`From：${who}`, CW - 62, CH - 108, CW - 124);
      ctx.font = `${size - 3}px Zpix, monospace`;
      ctx.fillStyle = theme.accent;
      ctx.fillText(state.date || '', CW - 62, CH - 78);
    }
    ctx.restore();
  }
  drawDoodles(ctx, state) {
    const strokes = state.surfaces[this.id]?.doodles || [];
    ctx.save(); ctx.imageSmoothingEnabled = false;
    for (const st of strokes) {
      ctx.fillStyle = st.color;
      const rad = Math.max(2, Math.round(st.size * (CW / 512)));
      for (const p of st.pts) {
        ctx.fillRect(Math.round(p[0] * CW - rad / 2), Math.round(p[1] * CH - rad / 2), rad, rad);
      }
    }
    ctx.restore();
  }
  drawStickers(ctx, state, opts) {
    const arr = [...(state.surfaces[this.id]?.stickers || [])].sort((a, b) => a.z - b.z);
    for (const st of arr) {
      const img = imgReady.get(st.key);
      const r = this.stickerRect(st, state);
      ctx.save();
      ctx.translate(st.x * CW, st.y * CH);
      ctx.rotate((st.rot || 0) * Math.PI / 180);
      ctx.scale(st.flipX ? -1 : 1, st.flipY ? -1 : 1);
      ctx.globalAlpha = st.opacity ?? 1;
      ctx.imageSmoothingEnabled = false;
      if (st.depth && opts.preview !== false) {
        // soft studio drop shadow + 2px pixel thickness
        ctx.shadowColor = 'rgba(45,35,25,0.28)';
        ctx.shadowBlur = 9; ctx.shadowOffsetX = 2; ctx.shadowOffsetY = 5;
        if (img) {
          ctx.fillStyle = 'rgba(70,50,35,0.22)';
          ctx.drawImage(img, -r.w / 2 + 2, -r.h / 2 + 3, r.w, r.h);
          ctx.shadowColor = 'transparent';
          ctx.drawImage(img, -r.w / 2 + 1, -r.h / 2 + 1, r.w, r.h);
        }
      }
      if (img) ctx.drawImage(img, -r.w / 2, -r.h / 2, r.w, r.h);
      else {
        ctx.fillStyle = '#f2e5d0'; ctx.strokeStyle = '#8a6a4b'; ctx.lineWidth = 3;
        ctx.fillRect(-r.w / 2, -r.h / 2, r.w, r.h); ctx.strokeRect(-r.w / 2, -r.h / 2, r.w, r.h);
        ctx.fillStyle = '#3b2419'; ctx.font = '14px Zpix, monospace'; ctx.textAlign = 'center';
        ctx.fillText((STICKER_MAP[st.key]?.name || '贴纸').slice(0, 4), 0, 0);
      }
      ctx.restore();
    }
  }
  drawSelection(ctx, state, opts) {
    const sel = opts.selectedId;
    if (!sel) return;
    const st = (state.surfaces[this.id]?.stickers || []).find(s => s.id === sel);
    if (!st) return;
    const r = this.stickerRect(st, state);
    ctx.save();
    ctx.translate(st.x * CW, st.y * CH);
    ctx.rotate((st.rot || 0) * Math.PI / 180);
    ctx.strokeStyle = st.locked ? '#9a968e' : '#1c1b19';
    ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
    ctx.strokeRect(-r.w / 2 - 5, -r.h / 2 - 5, r.w + 10, r.h + 10);
    ctx.setLineDash([]);
    if (!st.locked) {
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1c1b19'; ctx.lineWidth = 2;
      const hs = 12;
      // scale handle bottom-right
      ctx.fillRect(r.w / 2 + 5 - hs / 2, r.h / 2 + 5 - hs / 2, hs, hs);
      ctx.strokeRect(r.w / 2 + 5 - hs / 2, r.h / 2 + 5 - hs / 2, hs, hs);
      // rotate handle above
      ctx.beginPath(); ctx.moveTo(0, -r.h / 2 - 5); ctx.lineTo(0, -r.h / 2 - 34); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -r.h / 2 - 40, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  hitTest(px, py, state, opts = {}) {
    const arr = [...(state.surfaces[this.id]?.stickers || [])].sort((a, b) => a.z - b.z);
    for (let i = arr.length - 1; i >= 0; i--) {
      const st = arr[i];
      if (opts.selectedId === st.id && !st.locked) {
        // handle hit in sticker local space
        const r = this.stickerRect(st, state);
        const rad = Math.PI / 180 * (st.rot || 0);
        const dx = px - st.x * CW, dy = py - st.y * CH;
        const lx = dx * Math.cos(rad) + dy * Math.sin(rad);
        const ly = -dx * Math.sin(rad) + dy * Math.cos(rad);
        if (Math.hypot(lx, ly + r.h / 2 + 40) <= 16) return { type: 'rot', sticker: st };
        if (Math.abs(lx - (r.w / 2 + 5)) <= 14 && Math.abs(ly - (r.h / 2 + 5)) <= 14) return { type: 'scale', sticker: st };
      }
      const r = this.stickerRect(st, state);
      const rad = Math.PI / 180 * (st.rot || 0);
      const dx = px - st.x * CW, dy = py - st.y * CH;
      const lx = dx * Math.cos(rad) + dy * Math.sin(rad);
      const ly = -dx * Math.sin(rad) + dy * Math.cos(rad);
      if (Math.abs(lx) <= r.w / 2 + 6 && Math.abs(ly) <= r.h / 2 + 6) return { type: 'sticker', sticker: st };
    }
    return { type: 'none' };
  }
}

export function initStickerImages(keys) {
  keys.forEach(k => {
    imgReady.set(k, null);
    loadSticker(k).then(img => {
      imgReady.set(k, img);
      window.dispatchEvent(new CustomEvent('sticker-loaded', { detail: { key: k } }));
    });
  });
}
export { imgReady };

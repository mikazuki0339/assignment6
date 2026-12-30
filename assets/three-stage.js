/* three-stage.js — minimal studio 3D stage: folding paper card, gift box, gallery, barrel */
import * as THREE from 'three';
import { THEMES, SAMPLES, clamp } from './core.js';
import { SurfaceRenderer, CW, CH } from './card-canvas.js';

const PW = 2.2, PH = 2.9, PT = 0.036;

function makeBarrelTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#c8322b'; x.fillRect(0, 0, 64, 64);
  x.fillStyle = '#8f1f1c'; x.fillRect(0, 0, 64, 5); x.fillRect(0, 57, 64, 7);
  x.fillStyle = '#d9ad57'; x.fillRect(0, 10, 64, 4); x.fillRect(0, 50, 64, 4);
  x.fillStyle = '#ffd76a';
  for (let i = 0; i < 5; i++) {
    x.fillRect(30, 16 + i * 6, 4, 4);
    x.fillRect(24 + i * 3, 18 + i * 4, 4, 4);
    x.fillRect(34 + i * 3, 16 + i * 4, 4, 4);
  }
  x.fillStyle = '#fff3d6'; x.font = '10px Zpix, monospace'; x.textAlign = 'center';
  x.fillText('2027', 32, 46);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeBackTexture(theme) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 336;
  const x = c.getContext('2d');
  x.fillStyle = theme.paper2; x.fillRect(0, 0, 256, 336);
  x.strokeStyle = theme.accent; x.lineWidth = 2; x.strokeRect(18, 18, 220, 300);
  x.fillStyle = theme.accent;
  for (let i = 0; i < 6; i++) {
    x.fillRect(128 - 2, 138 + i * 8, 4, 4);
    x.fillRect(128 - (i + 1) * 8, 138 + i * 8, 4, 4);
    x.fillRect(128 + i * 8, 138 + i * 8, 4, 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

class CardObject {
  constructor(themeId = 'A') {
    const theme = THEMES[themeId] || THEMES.A;
    this.root = new THREE.Group();
    this.leftPivot = new THREE.Group();
    this.leftPivot.position.set(0, 0, PT / 2 + 0.004);
    this.rightPivot = new THREE.Group();
    this.root.add(this.leftPivot, this.rightPivot);

    this.renderers = { cover: new SurfaceRenderer('cover'), left: new SurfaceRenderer('left'), right: new SurfaceRenderer('right') };
    const tex = {};
    for (const k of ['cover', 'left', 'right']) {
      const t = new THREE.CanvasTexture(this.renderers[k].canvas);
      t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 1;
      tex[k] = t; this.renderers[k].image = t;
    }
    this.tex = tex;
    this.backTex = makeBackTexture(theme);
    this.edgeMat = new THREE.MeshStandardMaterial({ color: theme.edge, roughness: 0.94, metalness: 0 });
    const faceMat = t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.88, metalness: 0.0 });
    this.mats = {
      cover: faceMat(tex.cover), left: faceMat(tex.left), right: faceMat(tex.right), back: faceMat(this.backTex)
    };

    const geo = new THREE.BoxGeometry(PW, PH, PT);
    this.leftMesh = new THREE.Mesh(geo, [this.edgeMat, this.edgeMat, this.edgeMat, this.edgeMat, this.mats.left, this.mats.cover]);
    this.leftMesh.position.set(-PW / 2, 0, 0);
    this.leftMesh.castShadow = true; this.leftMesh.receiveShadow = true;
    this.leftMesh.userData.cardPart = 'left';
    this.leftPivot.add(this.leftMesh);

    this.rightMesh = new THREE.Mesh(geo, [this.edgeMat, this.edgeMat, this.edgeMat, this.edgeMat, this.mats.right, this.mats.back]);
    this.rightMesh.position.set(PW / 2, 0, 0);
    this.rightMesh.castShadow = true; this.rightMesh.receiveShadow = true;
    this.rightMesh.userData.cardPart = 'right';
    this.rightPivot.add(this.rightMesh);

    this.fold = 0;        // 0 = open, PI = closed
    this.foldTarget = 0;
    this.centerShift = true;
    this.leftPivot.rotation.y = 0;
  }
  setThemeColors(theme) {
    this.edgeMat.color.set(theme.edge);
    this.backTex.dispose();
    this.backTex = makeBackTexture(theme);
    this.mats.back.map = this.backTex;
    this.mats.back.needsUpdate = true;
  }
  render(state, opts = {}) {
    this.setThemeColors(THEMES[state.theme] || THEMES.A);
    for (const k of ['cover', 'left', 'right']) this.renderers[k].render(state, opts);
  }
  update(dt) {
    this.fold += (this.foldTarget - this.fold) * Math.min(1, dt * 8);
    this.leftPivot.rotation.y = this.fold;
    if (this.centerShift) this.root.position.x = -(PW / 2) * (this.fold / Math.PI);
  }
}

export class Stage {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.cb = callbacks;
    this.mode = 'home';
    this.state = null;
    this.activePage = 'cover';
    this.selectedId = null;
    this.tool = 'select';
    this.doodleStyle = { color: '#242320', size: 5 };
    this.zoom = 1;
    this.userRot = { x: 0, y: 0, z: 0 };
    this.rotTarget = { x: 0, y: 0, z: 0 };
    this.reveal = 0;
    this.revealTarget = 0;
    this.cardOpened = false;
    this.pointers = new Map();
    this.pinchDist = 0;
    this.drag = null;
    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    this.camera.position.set(0, 0, 10);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xf2eee6, 2.05);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff8ec, 0.85);
    key.position.set(-2.4, 7.8, 3.6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -8; key.shadow.camera.right = 8;
    key.shadow.camera.top = 8; key.shadow.camera.bottom = -8;
    key.shadow.bias = -0.0008;
    key.shadow.radius = 6;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xf3f6ff, 0.32);
    fill.position.set(4, 1, 3);
    this.scene.add(fill);

    // Seamless studio shadow catcher
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.10 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.85;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Main card
    this.card = new CardObject('A');
    this.card.root.scale.setScalar(0.94);
    this.scene.add(this.card.root);

    // Gift box
    this.box = this.buildBox();
    this.scene.add(this.box.root);

    // Firework barrel
    this.barrel = this.buildBarrel();
    this.scene.add(this.barrel);

    // Gallery fan
    this.gallery = [];
    const samples = ['A', 'B', 'C', 'A'];
    for (let i = 0; i < 4; i++) {
      const c = new CardObject(samples[i]);
      c.centerShift = false;
      c.root.scale.setScalar(0.72);
      c.root.userData.sampleIndex = i;
      c.foldTarget = Math.PI;
      c.fold = Math.PI;
      this.scene.add(c.root);
      this.gallery.push(c);
    }

    this.bindEvents();
    this.resize();
    this.loop();
  }

  buildBox() {
    const root = new THREE.Group();
    const boxMat = new THREE.MeshStandardMaterial({ color: '#c8322b', roughness: 0.72, metalness: 0.04 });
    const ribMat = new THREE.MeshStandardMaterial({ color: '#d9ad57', roughness: 0.55, metalness: 0.12 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.92, 2.15), boxMat);
    base.position.y = -0.56; base.castShadow = true; base.receiveShadow = true;
    base.userData.part = 'box';
    root.add(base);

    const lidGroup = new THREE.Group();
    lidGroup.position.set(0, 0.06, 0);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.28, 2.24), boxMat);
    lid.castShadow = true; lid.receiveShadow = true; lid.userData.part = 'box';
    lidGroup.add(lid);
    const rib1 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.31, 2.26), ribMat);
    rib1.position.y = 0.005; rib1.userData.part = 'box'; lidGroup.add(rib1);
    const rib2 = new THREE.Mesh(new THREE.BoxGeometry(3.02, 0.31, 0.34), ribMat);
    rib2.position.y = 0.005; rib2.userData.part = 'box'; lidGroup.add(rib2);
    const knot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.42), ribMat);
    knot.position.y = 0.2; knot.userData.part = 'box'; lidGroup.add(knot);
    const bowL = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.34), ribMat);
    bowL.position.set(-0.42, 0.24, 0); bowL.rotation.z = 0.28; bowL.userData.part = 'box'; lidGroup.add(bowL);
    const bowR = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.34), ribMat);
    bowR.position.set(0.42, 0.24, 0); bowR.rotation.z = -0.28; bowR.userData.part = 'box'; lidGroup.add(bowR);
    root.add(lidGroup);

    const band1 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.94, 2.17), ribMat);
    band1.position.y = -0.56; band1.userData.part = 'box'; root.add(band1);
    const band2 = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.94, 0.34), ribMat);
    band2.position.y = -0.56; band2.userData.part = 'box'; root.add(band2);

    root.rotation.y = -0.18;
    return { root, lidGroup, boxMat, ribMat };
  }
  buildBarrel() {
    const mat = new THREE.MeshStandardMaterial({ map: makeBarrelTexture(), roughness: 0.78 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.46), mat);
    m.castShadow = true; m.userData.part = 'barrel';
    m.visible = false;
    return m;
  }

  setMode(mode) {
    this.mode = mode;
    this.zoom = 1;
    this.rotTarget = { x: 0, y: 0, z: 0 };
    this.userRot = { x: 0, y: 0, z: 0 };
    this.card.root.visible = (mode === 'editor' || mode === 'pack' || mode === 'viewer');
    this.box.root.visible = (mode === 'pack' || mode === 'viewer');
    this.gallery.forEach(c => c.root.visible = mode === 'home');
    this.barrel.visible = false;
    if (mode === 'home') {
      this.renderGallery();
    } else if (mode === 'editor') {
      this.reveal = 0; this.revealTarget = 0;
      this.card.root.position.set(0, 0, 0);
      this.card.root.rotation.set(0, 0, 0);
      this.card.root.scale.setScalar(0.94);
      this.card.foldTarget = Math.PI;
    } else if (mode === 'pack') {
      this.card.root.position.set(0, 1.55, 0);
      this.card.root.scale.setScalar(0.58);
      this.card.foldTarget = Math.PI;
      this.box.root.position.set(0, -0.2, 0);
      this.box.root.rotation.set(0, -0.24, 0);
      this.box.lidGroup.position.set(0, 0.06, 0);
      this.box.lidGroup.rotation.set(0, 0, 0);
    } else if (mode === 'viewer') {
      this.reveal = 0; this.revealTarget = 0;
      this.cardOpened = false; this.autoOpened = false;
      this.card.root.position.set(0, -0.55, 0);
      this.card.root.scale.setScalar(0.001);
      this.card.foldTarget = Math.PI; this.card.fold = Math.PI;
      this.box.root.position.set(0, -0.15, 0);
      this.box.root.rotation.set(0, -0.2, 0);
      this.box.lidGroup.position.set(0, 0.06, 0);
      this.box.lidGroup.rotation.set(0, 0, 0);
    }
    this.resize();
  }

  renderGallery() {
    const narrow = this.canvas.clientWidth < 760;
    const spacing = narrow ? 0.86 : 2.02;
    const scale = narrow ? 0.46 : 0.72;
    this.gallery.forEach((c, i) => {
      const t = i - 1.5;
      c.root.position.set(t * spacing - PW / 2 * scale, -Math.abs(t) * 0.16, -Math.abs(t) * 0.55 + (i === 1 ? 0.2 : 0));
      c.root.rotation.set(0.04, -t * 0.16, -t * 0.075);
      c.root.scale.setScalar(scale);
      c.baseY = c.root.position.y;
      const s = SAMPLES[i] || SAMPLES[0];
      const demo = {
        theme: s.theme, paper: this.state?.paper || 'watercolor', pattern: true,
        date: this.state?.date || '2027.01.01',
        text: { ...(this.state?.text || { size: 14, color: '', align: 'left', anonymous: false }),
          to: s.to, from: s.from, body: s.body },
        surfaces: { cover: { stickers: [], doodles: [] }, left: { stickers: [], doodles: [] }, right: { stickers: [], doodles: [] } }
      };
      for (const [key, surf, x, y, scale] of s.stickers) {
        demo.surfaces[surf].stickers.push({ id: 'g' + i + '_' + key, key, x, y, scale, rot: 0,
          flipX: false, flipY: false, opacity: 1, z: demo.surfaces[surf].stickers.length, locked: true, depth: true });
      }
      c.render(demo, { preview: true });
    });
  }

  setState(state, opts = {}) {
    this.state = state;
    const theme = THEMES[state.theme] || THEMES.A;
    this.card.render(state, {
      editor: this.mode === 'editor',
      activeSurface: opts.activeSurface || this.activePage,
      selectedId: opts.selectedId || this.selectedId,
      preview: true
    });
    this.box.boxMat.color.set(state.boxColor || theme.box);
    this.box.ribMat.color.set(state.ribbonColor || theme.ribbon);
    if (this.mode === 'home') this.renderGallery();
  }
  setActivePage(page) {
    this.activePage = page;
    if (page === 'cover') { this.card.foldTarget = Math.PI; this.rotTarget = { x: 0, y: 0, z: 0 }; }
    else { this.card.foldTarget = 0; this.rotTarget = { x: 0.06, y: page === 'left' ? 0.34 : -0.34, z: 0 }; }
    this.renderNow();
  }
  setSelected(id) { this.selectedId = id; this.renderNow(); }
  setTool(tool) { this.tool = tool; }
  setDoodleStyle(s) { this.doodleStyle = { ...this.doodleStyle, ...s }; }
  toggleOpen() {
    this.cardOpened = !this.cardOpened;
    this.card.foldTarget = this.cardOpened ? 0 : Math.PI;
    this.rotTarget = this.cardOpened ? { x: 0.08, y: 0, z: 0 } : { x: 0, y: 0, z: 0 };
  }
  startReveal() {
    this.revealTarget = 1;
    this.cardOpened = false; this.autoOpened = false;
    this.card.foldTarget = Math.PI;
    this.barrel.visible = !!this.state?.eggs?.barrel;
  }
  bounceBarrel() {
    this.barrel.scale.set(1.18, 0.82, 1.18);
    setTimeout(() => this.barrel.scale.set(1, 1, 1), 180);
  }
  renderNow() {
    if (!this.state) return;
    this.card.render(this.state, {
      editor: this.mode === 'editor', activeSurface: this.activePage,
      selectedId: this.selectedId, preview: true
    });
  }
  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const aspect = this.camera.aspect;
    let base = 9;
    if (this.mode === 'home') base = aspect < 0.9 ? 14.2 : 10.2;
    else if (this.mode === 'editor') {
      base = clamp(0.94 * 2.55 / (Math.tan(15 * Math.PI / 180) * Math.max(0.55, aspect)) + 1.5, 8.4, 15.5);
    } else if (this.mode === 'pack') base = aspect < 0.85 ? 10.2 : 8.6;
    else if (this.mode === 'viewer') base = aspect < 0.85 ? 10.8 : 8.9;
    this.baseDist = base;
    this.camera.position.z = base / this.zoom;
    // Barrel corner position stays inside frame on narrow screens
    if (aspect < 0.85) this.barrel.position.set(1.35, -1.85, 0.9);
    else this.barrel.position.set(2.75, -1.42, 0.7);
    this.barrel.scale.setScalar(aspect < 0.85 ? 0.8 : 1);
    if (this.mode === 'home') this.renderGallery();
  }

  /* ---------- pointer ---------- */
  setNDC(e) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  }
  hits() {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const targets = [];
    if (this.mode === 'home') this.gallery.forEach(c => targets.push(c.leftMesh, c.rightMesh));
    else {
      if (this.card.root.visible) targets.push(this.card.leftMesh, this.card.rightMesh);
      if (this.box.root.visible) this.box.root.traverse(o => { if (o.isMesh) targets.push(o); });
      if (this.barrel.visible) targets.push(this.barrel);
    }
    return this.raycaster.intersectObjects(targets, false);
  }
  canvasCoord(hit) {
    return { x: clamp(hit.uv.x, 0, 1) * CW, y: clamp(1 - hit.uv.y, 0, 1) * CH, u: hit.uv.x, v: hit.uv.y };
  }
  /* Project a pointer onto the card's plane, even outside the mesh: keeps 360° rotation smooth. */
  planeCoord(e, surface) {
    const mesh = surface === 'right' ? this.card.rightMesh : this.card.leftMesh;
    this.setNDC(e);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(mesh.matrixWorld);
    const origin = mesh.getWorldPosition(new THREE.Vector3());
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, origin);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(plane, hit)) return null;
    const local = mesh.worldToLocal(hit);
    const u = surface === 'cover' ? 0.5 - local.x / PW : local.x / PW + 0.5;
    return this.canvasCoord({ uv: { x: u, y: local.y / PH + 0.5 } });
  }
  debugPick(clientX, clientY) {
    this.setNDC({ clientX, clientY });
    const h = this.hits()[0];
    if (!h) return null;
    return { part: h.object.userData.cardPart, uv: [h.uv.x, h.uv.y],
      coord: this.canvasCoord(h), surface: this.surfaceOf(h), fold: this.fold };
  }
  surfaceOf(hit) {
    const part = hit.object.userData.cardPart;
    if (part === 'right') return 'right';
    return this.card.fold > Math.PI / 2 ? 'cover' : 'left';
  }

  bindEvents() {
    const c = this.canvas;
    c.addEventListener('pointerdown', e => {
      this.setNDC(e);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        const p = [...this.pointers.values()];
        this.pinchDist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        this.drag = null;
        return;
      }
      c.setPointerCapture(e.pointerId);
      const hits = this.hits();
      const first = hits[0];
      const start = { x: e.clientX, y: e.clientY, rotX: this.rotTarget.x, rotY: this.rotTarget.y, time: performance.now() };

      if (this.mode === 'home') {
        if (first) {
          let obj = first.object;
          while (obj && obj.userData.sampleIndex === undefined) obj = obj.parent;
          if (obj) { this.drag = { type: 'sample', index: obj.userData.sampleIndex, start }; return; }
        }
        this.drag = { type: 'rotate', start }; return;
      }

      if (this.mode === 'viewer' && first?.object === this.barrel) {
        this.drag = { type: 'barrel', start }; return;
      }
      if (this.mode === 'viewer' && this.revealTarget < 0.5) {
        if (first && first.object.userData.part === 'box') { this.drag = { type: 'box-open', start }; return; }
        this.drag = { type: 'rotate', start }; return;
      }
      if (this.mode === 'viewer' && first && first.object.userData.cardPart) {
        const surf = this.surfaceOf(first);
        const pt = this.canvasCoord(first);
        const st = this.state;
        const rr = this.card.renderers[surf];
        const hitSt = rr.hitTest(pt.x, pt.y, st, { selectedId: null });
        if (hitSt.type === 'sticker') {
          this.drag = { type: 'sticker-click', start, surface: surf, sticker: hitSt.sticker, pt };
          return;
        }
        this.drag = { type: 'card-click', start, surface: surf, pt };
        return;
      }

      if (this.mode === 'editor' && first && first.object.userData.cardPart) {
        const surf = this.surfaceOf(first);
        const pt = this.canvasCoord(first);
        if (this.tool === 'doodle') {
          this.drag = { type: 'doodle', start, surface: surf, pt };
          this.cb.onEdit?.({ type: 'doodle-start', surface: surf, pt, style: this.doodleStyle });
          return;
        }
        if (this.tool === 'eraser') {
          this.drag = { type: 'erase', start, surface: surf, pt, style: this.doodleStyle };
          this.cb.onEdit?.({ type: 'erase-at', surface: surf, pt, style: this.doodleStyle });
          return;
        }
        const rr = this.card.renderers[surf];
        const hit = rr.hitTest(pt.x, pt.y, this.state, { selectedId: surf === this.activePage ? this.selectedId : null });
        if (hit.type !== 'none') {
          const drag = { type: 'sticker-' + (hit.type === 'rot' ? 'rotate' : hit.type),
            start, surface: surf, sticker: hit.sticker, pt };
          if (hit.type === 'rot') {
            drag.center = { x: hit.sticker.x * CW, y: hit.sticker.y * CH };
            drag.lastAngle = Math.atan2(pt.y - drag.center.y, pt.x - drag.center.x);
          }
          this.drag = drag;
          this.cb.onEdit?.({ type: 'select', surface: surf, id: hit.sticker.id });
          return;
        }
        this.cb.onEdit?.({ type: 'select', surface: surf, id: null });
      }
      this.drag = { type: 'rotate', start };
    });

    c.addEventListener('pointermove', e => {
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2 && this.pinchDist) {
        const p = [...this.pointers.values()];
        const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        this.zoom = clamp(this.zoom * (d / this.pinchDist), 0.7, 1.7);
        this.camera.position.z = this.baseDist / this.zoom;
        this.pinchDist = d;
        return;
      }
      if (!this.drag) return;
      const d = this.drag, s = d.start;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (d.type === 'rotate') {
        this.rotTarget.y = clamp(s.rotY + dx * 0.006, -0.95, 0.95);
        this.rotTarget.x = clamp(s.rotX + dy * 0.005, -0.48, 0.48);
      } else if (d.type === 'doodle' || d.type === 'erase') {
        this.setNDC(e);
        const hits = this.hits();
        const h = hits.find(x => x.object.userData.cardPart && this.surfaceOf(x) === d.surface);
        if (h) {
          const pt = this.canvasCoord(h);
          this.cb.onEdit?.({ type: d.type === 'doodle' ? 'doodle-move' : 'erase-at', surface: d.surface, pt, style: this.doodleStyle });
        }
      } else if (d.type === 'sticker-sticker' || d.type === 'sticker-scale' || d.type === 'sticker-rotate') {
        const pt = this.planeCoord(e, d.surface);
        if (!pt) return;
        let rotDelta;
        if (d.type === 'sticker-rotate') {
          const ang = Math.atan2(pt.y - d.center.y, pt.x - d.center.x);
          rotDelta = (ang - d.lastAngle) * 180 / Math.PI;
          while (rotDelta > 180) rotDelta -= 360;
          while (rotDelta < -180) rotDelta += 360;
          d.lastAngle = ang;
        }
        this.cb.onEdit?.({ type: d.type, surface: d.surface, id: d.sticker.id, pt,
          startPt: d.pt, startSt: { ...d.sticker }, rotDelta });
      }
    });

    const end = e => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinchDist = 0;
      if (!this.drag) return;
      const d = this.drag;
      this.drag = null;
      if (d.type === 'sample' && Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) < 12) {
        this.cb.onSample?.(d.index);
      } else if (d.type === 'box-open') {
        this.cb.onBoxOpen?.();
      } else if (d.type === 'barrel') {
        this.bounceBarrel(); this.cb.onBarrel?.();
      } else if (d.type === 'sticker-click') {
        this.cb.onSticker?.(d.sticker, d.surface, e.clientX, e.clientY);
      } else if (d.type === 'card-click') {
        if (Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) < 10) this.cb.onCardBlank?.(e.clientX, e.clientY);
      } else if (['doodle', 'erase', 'sticker-sticker', 'sticker-scale', 'sticker-rotate'].includes(d.type)) {
        this.cb.onEdit?.({ type: 'end', kind: d.type });
      }
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('wheel', e => {
      if (!['editor', 'viewer', 'pack'].includes(this.mode)) return;
      e.preventDefault();
      this.zoom = clamp(this.zoom * (e.deltaY > 0 ? 0.94 : 1.06), 0.7, 1.7);
      this.camera.position.z = this.baseDist / this.zoom;
    }, { passive: false });
    window.addEventListener('resize', () => this.resize());
  }

  loop() {
    requestAnimationFrame(() => this.loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.elapsedTime;
    if (this.mode === 'home') {
      this.camera.position.z += (this.baseDist - this.camera.position.z) * Math.min(1, dt * 5);
      this.camera.lookAt(0, -0.1, 0);
      this.gallery.forEach((c, i) => {
        c.update(dt);
        c.root.position.y = c.baseY + Math.sin(t * 1.2 + i * 0.8) * 0.045;
      });
    } else if (this.mode === 'editor') {
      this.card.update(dt);
      this.card.root.rotation.x += (this.rotTarget.x - this.card.root.rotation.x) * Math.min(1, dt * 7);
      this.card.root.rotation.y += (this.rotTarget.y - this.card.root.rotation.y) * Math.min(1, dt * 7);
      this.card.root.rotation.z += (this.rotTarget.z - this.card.root.rotation.z) * Math.min(1, dt * 7);
      this.camera.position.z += (this.baseDist / this.zoom - this.camera.position.z) * Math.min(1, dt * 7);
      this.camera.lookAt(0, 0, 0);
    } else if (this.mode === 'pack') {
      this.card.update(dt);
      this.card.root.rotation.y = Math.sin(t * 0.7) * 0.22;
      this.card.root.position.y = 1.5 + Math.sin(t * 1.3) * 0.08;
      this.box.root.rotation.y = -0.24 + Math.sin(t * 0.4) * 0.08 + this.rotTarget.y;
      this.camera.position.z += (this.baseDist / this.zoom - this.camera.position.z) * Math.min(1, dt * 7);
      this.camera.lookAt(0, 0.15, 0);
    } else if (this.mode === 'viewer') {
      this.card.update(dt);
      this.reveal += (this.revealTarget - this.reveal) * Math.min(1, dt * 2.6);
      // lid lifts and rests to the left, base sinks slightly so card stays unobstructed
      this.box.lidGroup.position.set(-this.reveal * 2.2, 0.06 + this.reveal * 0.35, -this.reveal * 0.9);
      this.box.lidGroup.rotation.set(-this.reveal * 0.2, this.reveal * 0.18, -this.reveal * 0.42);
      this.box.root.position.set(0, -0.15 - this.reveal * 0.75, -this.reveal * 0.35);
      // card rises out of box and scales up
      const rise = clamp((this.reveal - 0.18) / 0.82, 0, 1);
      const ease = 1 - Math.pow(1 - rise, 3);
      this.card.root.scale.setScalar(0.001 + ease * 0.93);
      this.card.root.position.set(0, -0.55 + ease * 1.05, ease * 0.9);
      if (this.reveal > 0.92 && !this.autoOpened && this.revealTarget > 0.5) {
        this.autoOpened = true;
        this.toggleOpen();
      }
      this.card.root.rotation.x += (this.rotTarget.x - this.card.root.rotation.x) * Math.min(1, dt * 7);
      this.card.root.rotation.y += (this.rotTarget.y - this.card.root.rotation.y) * Math.min(1, dt * 7);
      this.camera.position.z += (this.baseDist / this.zoom - this.camera.position.z) * Math.min(1, dt * 7);
      this.camera.lookAt(0, 0.05, 0);
      if (this.barrel.visible) this.barrel.rotation.y = Math.sin(t * 1.1) * 0.12;
    }
    this.renderer.render(this.scene, this.camera);
  }
}

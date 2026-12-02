/* =========================================================
 *  星屑拾荒者 · 战场渲染与 HUD
 * ========================================================= */
import { ARENA, MAX_WAVE, TIER_COLORS, WEAPONS, ENEMIES, xpForLevel } from './data.js';
import { G } from './state.js';
import { createOffscreenCanvas, isMini, FONT } from './platform.js';
import { Sfx } from './audio.js';
import { pauseGame } from './core.js';
import { TAU, rand, clamp, mulberry32, rr, circ, ell } from './util.js';
import { textStroke, region, isPressed, dustIcon, icon } from './ui-kit.js';

let ctx = null, W = null, run = null;

/* ---------------- 背景 ---------------- */
let arenaCanvas = null, arenaKey = '';
const STARS = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 1.6 + 0.3, a: Math.random() * 0.6 + 0.2 }));

function buildArena() {
  const S = isMini ? 1 : 1.5;
  const c = createOffscreenCanvas(ARENA.w * S, ARENA.h * S);
  const g = c.getContext('2d');
  g.scale(S, S);
  const AW = ARENA.w, AH = ARENA.h;
  const R = mulberry32(20261201);
  const area = AW * AH / (1600 * 1050);
  const gr = g.createRadialGradient(AW / 2, AH / 2, 80, AW / 2, AH / 2, Math.max(AW, AH) * 0.75);
  gr.addColorStop(0, '#2b2340'); gr.addColorStop(1, '#14101f');
  g.fillStyle = gr; g.fillRect(0, 0, AW, AH);
  for (let i = 0; i < 24 * area; i++) {
    const x = R() * AW, y = R() * AH, r = 60 + R() * 170;
    const pg = g.createRadialGradient(x, y, 0, x, y, r);
    pg.addColorStop(0, R() < 0.5 ? 'rgba(90,70,130,0.16)' : 'rgba(8,5,16,0.38)');
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = pg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 1800 * area; i++) {
    g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.13)';
    const s = 1 + R() * 2.5;
    g.fillRect(R() * AW, R() * AH, s, s);
  }
  for (let i = 0; i < 12 * area; i++) {
    const x = R() * AW, y = R() * AH, rx = 30 + R() * 60, ry = rx * 0.6;
    g.fillStyle = 'rgba(14,9,28,0.38)';
    g.beginPath(); ell(g, x, y, rx, ry); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 3;
    g.beginPath(); ell(g, x, y + 2, rx, ry, 0, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  }
  for (let i = 0; i < 36 * area; i++) {
    const x = R() * AW, y = R() * AH, r = 6 + R() * 16, n = 6 + ((R() * 3) | 0);
    const pts = [];
    for (let k = 0; k < n; k++) { const a = k / n * TAU; const q = r * (0.7 + R() * 0.4); pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q * 0.8]); }
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.beginPath(); ell(g, x, y + r * 0.6, r, r * 0.4); g.fill();
    g.fillStyle = '#342b49';
    g.beginPath(); pts.forEach((pt, k) => (k ? g.lineTo(pt[0], pt[1]) : g.moveTo(pt[0], pt[1]))); g.closePath(); g.fill();
    g.fillStyle = '#463c62';
    g.beginPath(); ell(g, x - r * 0.2, y - r * 0.25, r * 0.5, r * 0.3, -0.4); g.fill();
  }
  // 地面水晶刻意避开青色，青色只留给可拾取的星屑
  for (let i = 0; i < 18 * area; i++) {
    const x = R() * AW, y = R() * AH, purple = R() < 0.6, col = purple ? '#9f7aea' : '#d0559a';
    const glow = g.createRadialGradient(x, y, 0, x, y, 46);
    glow.addColorStop(0, purple ? 'rgba(159,122,234,0.18)' : 'rgba(208,85,154,0.18)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow; g.fillRect(x - 46, y - 46, 92, 92);
    const n = 3 + ((R() * 3) | 0);
    for (let k = 0; k < n; k++) {
      const a = -Math.PI / 2 + (R() - 0.5) * 1.4, len = 10 + R() * 18, w = 3 + R() * 3;
      const bx = x + (R() - 0.5) * 12, by = y + (R() - 0.5) * 6;
      const tx = bx + Math.cos(a) * len, ty = by + Math.sin(a) * len;
      const px = -Math.sin(a) * w, py = Math.cos(a) * w;
      g.fillStyle = col; g.globalAlpha = 0.55;
      g.beginPath(); g.moveTo(bx + px, by + py); g.lineTo(tx, ty); g.lineTo(bx - px, by - py); g.closePath(); g.fill();
      g.fillStyle = '#ffffff'; g.globalAlpha = 0.22;
      g.beginPath(); g.moveTo(bx + px * 0.3, by + py * 0.3); g.lineTo(tx, ty); g.lineTo(bx - px * 0.2, by - py * 0.2); g.closePath(); g.fill();
      g.globalAlpha = 1;
    }
  }
  g.strokeStyle = 'rgba(255,255,255,0.03)'; g.lineWidth = 1;
  for (let x = 100; x < AW; x += 100) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, AH); g.stroke(); }
  for (let y = 100; y < AH; y += 100) { g.beginPath(); g.moveTo(0, y); g.lineTo(AW, y); g.stroke(); }
  arenaCanvas = c;
  arenaKey = AW + 'x' + AH;
}

/* ---------------- 每帧渲染入口 ---------------- */
export function render() {
  ctx = G.ctx; W = G.W; run = G.run;
  ctx.setTransform(G.DPR, 0, 0, G.DPR, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#0d0918';
  ctx.fillRect(0, 0, G.VW, G.VH);
  drawStars();
  if (!W) return;
  const sh = W.shake || 0;
  const sx = sh ? rand(-sh, sh) : 0, sy = sh ? rand(-sh, sh) : 0;
  ctx.save();
  ctx.translate(Math.round(G.VW / 2 + sx), Math.round(G.VH / 2 + sy));
  ctx.scale(G.ZOOM, G.ZOOM);
  ctx.translate(-G.cam.x, -G.cam.y);
  drawArena();
  drawPlayerLight();
  drawHazards();
  drawMarkers();
  drawHealers();
  drawMines();
  drawPickups();
  drawTurrets();
  drawVortices();
  W.enemies.sort((a, b) => a.y - b.y);
  for (const e of W.enemies) drawEnemy(e);
  if (!W.demo && run) { drawPlayer(); drawWeapons(); drawDrones(); }
  ctx.globalCompositeOperation = 'lighter';
  drawBullets(); drawBeams(); drawParticles();
  ctx.globalCompositeOperation = 'source-over';
  drawEBullets();
  drawRings();
  drawTexts();
  ctx.restore();
  drawAtmosphere();
  if (!W.demo && run && G.state === 'playing') { drawOffscreen(); drawHUD(); }
  drawJoystick();
}

/* ---------------- 氛围：玩家光源 / 尘埃 / 暗角 / 低血量警示 ---------------- */
let lightGr = null, vignetteGr = null, vignetteKey = '', dangerGr = null;
const MOTES = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 1.8, v: 6 + Math.random() * 14, ph: Math.random() * TAU }));

function drawPlayerLight() {
  if (W.demo || !run || W.player.dead || G.fxLevel) return;
  if (!lightGr) {
    lightGr = ctx.createRadialGradient(0, 0, 0, 0, 0, 230);
    lightGr.addColorStop(0, 'rgba(150,200,255,0.16)');
    lightGr.addColorStop(0.5, 'rgba(120,150,255,0.05)');
    lightGr.addColorStop(1, 'rgba(0,0,0,0)');
  }
  ctx.save();
  ctx.translate(W.player.x, W.player.y);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = lightGr; ctx.fillRect(-230, -230, 460, 460);
  ctx.restore();
}

function drawAtmosphere() {
  const VW = G.VW, VH = G.VH, t = W.time || 0;
  // 漂浮的尘埃（屏幕空间，带一点视差）
  ctx.fillStyle = '#d8d0ff';
  if (!G.fxLevel) for (const m of MOTES) {
    const x = ((m.x * VW - G.cam.x * 0.15 * m.s + Math.sin(t * 0.3 + m.ph) * 20) % VW + VW) % VW;
    const y = ((m.y * VH - G.cam.y * 0.15 * m.s - t * m.v) % VH + VH) % VH;
    ctx.globalAlpha = 0.12 + 0.12 * Math.sin(t * 1.5 + m.ph);
    ctx.fillRect(x, y, m.s, m.s);
  }
  ctx.globalAlpha = 1;
  // 暗角
  const key = VW + 'x' + VH;
  if (vignetteKey !== key) {
    const R = Math.hypot(VW, VH) / 2;
    vignetteGr = ctx.createRadialGradient(VW / 2, VH / 2, R * 0.45, VW / 2, VH / 2, R);
    vignetteGr.addColorStop(0, 'rgba(5,3,12,0)');
    vignetteGr.addColorStop(1, 'rgba(5,3,12,0.62)');
    dangerGr = ctx.createRadialGradient(VW / 2, VH / 2, R * 0.5, VW / 2, VH / 2, R);
    dangerGr.addColorStop(0, 'rgba(200,20,40,0)');
    dangerGr.addColorStop(1, 'rgba(200,20,40,0.55)');
    vignetteKey = key;
  }
  ctx.fillStyle = vignetteGr; ctx.fillRect(0, 0, VW, VH);
  // 低血量时屏幕边缘泛红、随心跳闪动
  if (!W.demo && run && G.state === 'playing' && !W.player.dead) {
    const f = W.player.hp / run.stats.maxHp;
    if (f < 0.35) {
      ctx.globalAlpha = (0.35 - f) / 0.35 * (0.55 + 0.45 * Math.sin(t * 6));
      ctx.fillStyle = dangerGr; ctx.fillRect(0, 0, VW, VH);
      ctx.globalAlpha = 1;
    }
  }
}

function drawStars() {
  for (const s of STARS) {
    const x = ((s.x * G.VW * 1.3 - G.cam.x * 0.06 * s.s) % G.VW + G.VW) % G.VW;
    const y = ((s.y * G.VH * 1.3 - G.cam.y * 0.06 * s.s) % G.VH + G.VH) % G.VH;
    ctx.globalAlpha = s.a;
    ctx.fillStyle = '#c9c2ff';
    ctx.fillRect(x, y, s.s, s.s);
  }
  ctx.globalAlpha = 1;
}

function drawArena() {
  if (!arenaCanvas || arenaKey !== ARENA.w + 'x' + ARENA.h) buildArena();
  ctx.drawImage(arenaCanvas, 0, 0, ARENA.w, ARENA.h);
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(86,240,210,0.07)';
  ctx.strokeRect(-7, -7, ARENA.w + 14, ARENA.h + 14);
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(120,235,255,0.55)';
  ctx.strokeRect(-1.5, -1.5, ARENA.w + 3, ARENA.h + 3);
}

function drawMarkers() {
  ctx.lineCap = 'round';
  for (const m of W.markers) {
    const big = !!ENEMIES[m.type].bar;
    const k = 1 - m.t / m.max;
    const s = (big ? 26 : 10) * (0.75 + 0.25 * Math.sin(W.time * 18));
    ctx.strokeStyle = big ? 'rgba(255,215,64,0.9)' : 'rgba(255,82,110,0.85)';
    ctx.lineWidth = big ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(m.x - s, m.y - s); ctx.lineTo(m.x + s, m.y + s);
    ctx.moveTo(m.x + s, m.y - s); ctx.lineTo(m.x - s, m.y + s);
    ctx.stroke();
    if (big) { circ(ctx, m.x, m.y, 60 * (1 - k) + 22); ctx.stroke(); }
  }
}

function drawPickups() {
  for (const k of W.pickups) {
    const by = Math.sin(W.time * 4 + k.bob) * 2;
    if (k.kind === 'dust') {
      const s = 4.5 + Math.min(k.v, 6) * 0.9;
      ctx.save();
      ctx.translate(k.x, k.y + by);
      ctx.globalAlpha = 0.25; ctx.fillStyle = '#56f0d2';
      circ(ctx, 0, 0, s * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.rotate(Math.PI / 4 + Math.sin(W.time * 2 + k.bob) * 0.2);
      ctx.fillStyle = '#56f0d2'; ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.fillStyle = '#d9fff7'; ctx.fillRect(-s / 2, -s / 2, s / 2, s / 2);
      ctx.restore();
    } else if (k.kind === 'battery') {
      ctx.save(); ctx.translate(k.x, k.y + by);
      ctx.fillStyle = 'rgba(124,255,178,0.25)'; circ(ctx, 0, 0, 16); ctx.fill();
      ctx.fillStyle = '#1b3b2a'; rr(ctx, -7, -10, 14, 20, 3); ctx.fill();
      ctx.fillStyle = '#7CFFB2'; rr(ctx, -5, -6, 10, 14, 2); ctx.fill();
      ctx.fillStyle = '#1b3b2a'; ctx.fillRect(-3, -13, 6, 3);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -3, 2, 8); ctx.fillRect(-4, 0, 8, 2);
      ctx.restore();
    } else if (k.kind === 'crate') {
      ctx.save(); ctx.translate(k.x, k.y + by);
      ctx.fillStyle = 'rgba(255,209,102,0.25)'; circ(ctx, 0, 0, 22); ctx.fill();
      ctx.fillStyle = '#6d4c2f'; rr(ctx, -13, -11, 26, 22, 4); ctx.fill();
      ctx.strokeStyle = '#2c1b10'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ffd166'; ctx.fillRect(-13, -3, 26, 5); ctx.fillRect(-2.5, -11, 5, 22);
      ctx.restore();
    }
  }
}

function drawMines() {
  for (const m of W.mines) {
    ctx.fillStyle = '#2b2236'; circ(ctx, m.x, m.y, 9); ctx.fill();
    ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2; ctx.stroke();
    const on = m.arm <= 0 && Math.floor(m.t * 4) % 2 === 0;
    ctx.fillStyle = m.arm > 0 ? '#777777' : on ? '#ff5252' : '#7a2030';
    circ(ctx, m.x, m.y, 3.5); ctx.fill();
  }
}

/* 回复塔：绿色范围圈 + 十字灯柱；玩家在圈内时圈变亮 */
function drawHealers() {
  if (!W.healers) return;
  for (const h of W.healers) {
    const R = 130, on = h.active;
    ctx.globalAlpha = on ? 0.13 : 0.06; ctx.fillStyle = '#7CFFB2'; circ(ctx, h.x, h.y, R); ctx.fill();
    ctx.globalAlpha = on ? 0.7 : 0.35; ctx.strokeStyle = '#7CFFB2'; ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]); ctx.lineDashOffset = -h.t * 20;
    circ(ctx, h.x, h.y, R); ctx.stroke();
    ctx.setLineDash([]);
    if (h.pulse > 0) {
      ctx.globalAlpha = h.pulse * 1.4; ctx.lineWidth = 4;
      circ(ctx, h.x, h.y, 20 + (0.5 - h.pulse) * 200); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(h.x, h.y);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ell(ctx, 0, 12, 15, 6); ctx.fill();
    ctx.fillStyle = '#334a42'; rr(ctx, -12, -2, 24, 14, 5); ctx.fill();
    ctx.strokeStyle = '#7CFFB2'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#4c6e62'; rr(ctx, -5, -22, 10, 22, 3); ctx.fill();
    const glow = 0.6 + Math.sin(h.t * 4) * 0.25;
    ctx.globalAlpha = glow * 0.4; ctx.fillStyle = '#7CFFB2'; circ(ctx, 0, -26, 11); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = '#c8ffe0';
    ctx.fillRect(-1.8, -32, 3.6, 12); ctx.fillRect(-6, -27.8, 12, 3.6);
    ctx.restore();
  }
}

/* 奇点黑洞：旋转的吸积环 + 黑色核心 */
function drawVortices() {
  if (!W.vortices) return;
  for (const v of W.vortices) {
    const f = Math.min(1, v.t / 0.3, (v.max - v.t) / 0.2 + 0.2);
    ctx.globalAlpha = 0.14 * f; ctx.fillStyle = '#7c4dff'; circ(ctx, v.x, v.y, v.R); ctx.fill();
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const a0 = W.time * 6 + i * TAU / 3, rr2 = v.R * (0.35 + 0.2 * i);
      ctx.globalAlpha = 0.65 * f; ctx.strokeStyle = i === 1 ? '#e1bee7' : '#b388ff';
      ctx.beginPath(); ctx.arc(v.x, v.y, rr2, a0, a0 + 2.2); ctx.stroke();
    }
    ctx.globalAlpha = f; ctx.fillStyle = '#0a0414'; circ(ctx, v.x, v.y, 12); ctx.fill();
    ctx.strokeStyle = '#e1bee7'; ctx.lineWidth = 2; circ(ctx, v.x, v.y, 13); ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawTurrets() {
  for (const t of W.turrets) {
    ctx.save(); ctx.translate(t.x, t.y);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ell(ctx, 0, 12, 16, 6); ctx.fill();
    ctx.fillStyle = '#3a3150'; rr(ctx, -13, -4, 26, 16, 5); ctx.fill();
    ctx.strokeStyle = '#80deea'; ctx.lineWidth = 2; ctx.stroke();
    ctx.rotate(t.aim);
    ctx.fillStyle = '#556080'; ctx.fillRect(4 - t.recoil * 4, -3.5, 16, 7);
    ctx.fillStyle = '#80deea'; ctx.fillRect(18 - t.recoil * 4, -3.5, 3, 7);
    ctx.fillStyle = '#6d7aa0'; circ(ctx, 0, 0, 9); ctx.fill();
    ctx.fillStyle = '#80deea'; circ(ctx, 0, 0, 3.5); ctx.fill();
    ctx.restore();
  }
}

function drawDrones() {
  for (const d of W.dronePos) {
    ctx.save(); ctx.translate(d.x, d.y);
    ctx.fillStyle = 'rgba(128,222,234,0.2)'; circ(ctx, 0, 0, 16); ctx.fill();
    ctx.fillStyle = '#5c6688'; ctx.beginPath(); ell(ctx, 0, 2, 12, 5); ctx.fill();
    ctx.fillStyle = '#80deea'; ctx.beginPath(); ell(ctx, 0, -1, 6, 5, 0, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = Math.floor(W.time * 6) % 2 ? '#ff5252' : '#ffd54f'; circ(ctx, 0, 3, 1.8); ctx.fill();
    ctx.restore();
  }
}

/* ---------------- 敌人外观 ---------------- */
/* 发光的斜眼：深色眼窝 + 微光晕 + 亮色瞳孔（朝 +x 方向） */
function eyesLocal(dist, sep, r, glow = '#ffcf4a') {
  for (const s of [-1, 1]) {
    ctx.fillStyle = 'rgba(10,6,18,0.88)';
    ctx.beginPath(); ell(ctx, dist, sep * s, r * 0.9, r * 0.6, s * 0.4); ctx.fill();
    ctx.globalAlpha = 0.3; ctx.fillStyle = glow;
    circ(ctx, dist + r * 0.15, sep * s, r * 0.8); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath(); ell(ctx, dist + r * 0.18, sep * s, r * 0.46, r * 0.26, s * 0.4); ctx.fill();
  }
}

/* 立体光影：用缓存的径向渐变再填一次当前路径，光源固定在世界坐标左上方 */
const shadeCache = new Map();
function shade(r, ang) {
  if (G.fxLevel) return;
  const rk = Math.max(4, Math.round(r));
  const q = ((Math.round(-ang / (TAU / 16)) % 16) + 16) % 16;
  const key = rk * 16 + q;
  let gr = shadeCache.get(key);
  if (!gr) {
    const a = q * TAU / 16, lx = -0.4 * rk, ly = -0.5 * rk;
    const cx = lx * Math.cos(a) - ly * Math.sin(a), cy = lx * Math.sin(a) + ly * Math.cos(a);
    gr = ctx.createRadialGradient(cx, cy, rk * 0.05, cx * 0.3, cy * 0.3, rk * 1.35);
    gr.addColorStop(0, 'rgba(255,255,255,0.30)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.03)');
    gr.addColorStop(0.7, 'rgba(0,0,0,0.14)');
    gr.addColorStop(1, 'rgba(0,0,0,0.5)');
    shadeCache.set(key, gr);
  }
  ctx.fillStyle = gr; ctx.fill();
}

function drawEnemy(e) {
  const d = e.d;
  const grow = e.spawnT > 0 ? 1 - (e.spawnT / 0.25) * 0.7 : 1;
  const r = e.r * grow;
  const fl = e.flash > 0;
  const col = fl ? '#ffffff' : d.color, dark = fl ? '#ffffff' : d.dark;
  ctx.save();
  ctx.translate(e.x, e.y);
  if (e.type === 'burrower' && (e.state === 'under' || e.state === 'emerge')) {   // 地下：只露出翻动的土包
    const em = e.state === 'emerge';
    const sh = em ? Math.sin(e.t * 50) * 2 : 0;
    ctx.fillStyle = '#3a2c1e';
    ctx.beginPath(); ell(ctx, sh, 2, r * (em ? 1.2 : 0.9), r * (em ? 0.6 : 0.42)); ctx.fill();
    ctx.fillStyle = '#5a4430';
    for (let k = 0; k < 4; k++) { circ(ctx, Math.cos(e.t * 9 + k * 1.6) * r * 0.6 + sh, Math.sin(e.t * 7 + k) * r * 0.25, r * 0.16); ctx.fill(); }
    if (em) { ctx.strokeStyle = 'rgba(255,90,60,0.7)'; ctx.lineWidth = 2; circ(ctx, 0, 0, r * 1.5); ctx.stroke(); }
    ctx.restore();
    return;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ell(ctx, 0, r * 0.75, r * 0.95, r * 0.38); ctx.fill();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  switch (e.type) {
    case 'bomber': drawBomber(e, r, col, dark); break;
    case 'sniper': drawSniper(e, r, col, dark); break;
    case 'burrower': drawBurrower(e, r, col, dark); break;
    case 'crawler': case 'mini': drawBug(e, r, col, dark); break;
    case 'darter': drawDarter(e, r, col, dark); break;
    case 'spitter': drawSpitter(e, r, col, dark); break;
    case 'brute': drawBrute(e, r, col, dark, false); break;
    case 'elite': drawBrute(e, r, col, dark, true); break;
    case 'charger': drawCharger(e, r, col, dark); break;
    case 'splitter': drawSplitter(e, r, col, dark); break;
    case 'hive': drawHive(e, r, col, dark); break;
    case 'queen': drawQueen(e, r, col, dark); break;
    case 'warden': drawWarden(e, r, col, dark); break;
    case 'carrier': drawCarrier(e, r, col, dark); break;
  }
  ctx.restore();
  if (e.slow > 0 && !fl) { ctx.globalAlpha = 0.28; ctx.fillStyle = '#84ffff'; circ(ctx, e.x, e.y, r * 1.05); ctx.fill(); ctx.globalAlpha = 1; }
  if (e.burn > 0 && !fl) {                     // 灼烧：头顶跳动的小火苗
    const fy = e.y - r * 0.9, fh = 6 + Math.sin(e.t * 20) * 2;
    ctx.globalAlpha = 0.85; ctx.fillStyle = '#ff7a2a';
    ctx.beginPath(); ctx.moveTo(e.x - 4, fy); ctx.quadraticCurveTo(e.x - 3, fy - fh, e.x, fy - fh - 3); ctx.quadraticCurveTo(e.x + 3, fy - fh, e.x + 4, fy); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (!d.bar && (e.type === 'brute' || e.type === 'hive') && e.hp < e.maxHp) {
    const w = e.r * 1.6;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(e.x - w / 2, e.y - e.r - 12, w, 4);
    ctx.fillStyle = '#ff5c7a'; ctx.fillRect(e.x - w / 2, e.y - e.r - 12, w * clamp(e.hp / e.maxHp, 0, 1), 4);
  }
}

function drawBug(e, r, col, dark) {
  const wig = Math.sin(e.t * 14) * 0.35;
  ctx.rotate(e.face);
  ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1.2, r * 0.12);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {   // 带关节的节肢腿
      const a = s * (Math.PI / 2) + (i - 1) * 0.6 + wig * (i % 2 ? 1 : -1) * s;
      const kx = Math.cos(a) * r * 1.05, ky = Math.sin(a) * r * 1.05;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5);
      ctx.lineTo(kx, ky);
      ctx.lineTo(kx + Math.cos(a + s * 0.7) * r * 0.5, ky + Math.sin(a + s * 0.7) * r * 0.5);
      ctx.stroke();
    }
  }
  ctx.fillStyle = col; circ(ctx, 0, 0, r); ctx.fill();
  shade(r, e.face);
  ctx.lineWidth = 1.6; ctx.strokeStyle = dark; ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.2;      // 甲壳分节
  ctx.beginPath(); ctx.arc(-r * 0.9, 0, r * 0.9, -0.9, 0.9); ctx.stroke();
  eyesLocal(r * 0.5, r * 0.3, r * 0.24, '#ffd54a');
}

function drawWarden(e, r, col, dark) {
  const ph = e.phase;
  ctx.rotate(e.face);
  const step = Math.sin(e.t * 4) * r * 0.06;
  ctx.fillStyle = dark;                                   // 四条粗腿
  for (const s of [-1, 1]) for (const fx of [0.45, -0.45]) { circ(ctx, r * fx + step * s, s * r * 0.9, r * 0.24); ctx.fill(); }
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : col;           // 六边形甲壳
  ctx.beginPath();
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; const px = Math.cos(a) * r * 1.0, py = Math.sin(a) * r * 0.85; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
  ctx.closePath(); ctx.fill();
  shade(r, e.face);
  ctx.lineWidth = 3; ctx.strokeStyle = dark; ctx.stroke();
  const glow = ph === 2 ? 0.85 + 0.15 * Math.sin(e.t * 10) : 0.55 + 0.2 * Math.sin(e.t * 3);
  ctx.globalAlpha = glow; ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = 3;   // 熔岩裂纹
  ctx.beginPath();
  ctx.moveTo(-r * 0.6, -r * 0.1); ctx.lineTo(-r * 0.2, r * 0.15); ctx.lineTo(r * 0.15, -r * 0.2); ctx.lineTo(r * 0.5, r * 0.1);
  ctx.moveTo(-r * 0.3, -r * 0.55); ctx.lineTo(-r * 0.1, -r * 0.25); ctx.moveTo(0, r * 0.6); ctx.lineTo(r * 0.1, r * 0.25);
  ctx.stroke(); ctx.globalAlpha = 1;
  ctx.fillStyle = dark; circ(ctx, r * 0.88, 0, r * 0.34); ctx.fill();     // 头部
  eyesLocal(r * 1.0, r * 0.15, r * 0.11, ph === 2 ? '#ff3d3d' : '#ff9a3d');
}

function drawCarrier(e, r, col, dark) {
  ctx.rotate(e.face);
  const flap = Math.sin(e.t * 9) * 0.2;
  ctx.fillStyle = 'rgba(170,210,160,0.22)';               // 半透明膜翅
  for (const s of [-1, 1]) { ctx.beginPath(); ell(ctx, -r * 0.1, s * r * 0.85, r * 0.9, r * 0.35, s * (0.35 + flap)); ctx.fill(); }
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : col;           // 纺锤形舰体
  ctx.beginPath(); ell(ctx, 0, 0, r * 1.15, r * 0.7); ctx.fill();
  shade(r, e.face);
  ctx.lineWidth = 2.5; ctx.strokeStyle = dark; ctx.stroke();
  for (let i = 0; i < 4; i++) {                            // 一排发光的孢子囊
    const x = -r * 0.6 + i * r * 0.35, pulse = 0.5 + 0.5 * Math.sin(e.t * 4 + i);
    ctx.fillStyle = dark; circ(ctx, x, 0, r * 0.17); ctx.fill();
    ctx.globalAlpha = 0.4 + 0.5 * pulse; ctx.fillStyle = '#9be37f'; circ(ctx, x, 0, r * 0.1); ctx.fill(); ctx.globalAlpha = 1;
  }
  eyesLocal(r * 0.95, r * 0.22, r * 0.12, '#c6ff4a');
}

function drawHazards() {
  for (const h of W.hazards || []) {
    const k = 1 - h.t / h.max;
    ctx.globalAlpha = 0.12 + 0.22 * k; ctx.fillStyle = '#ff3d2e'; circ(ctx, h.x, h.y, h.r); ctx.fill();
    ctx.globalAlpha = 0.85; ctx.strokeStyle = '#ff6a3d'; ctx.lineWidth = 3; circ(ctx, h.x, h.y, h.r); ctx.stroke();
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#ff8a3d'; circ(ctx, h.x, h.y, h.r * k); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawBomber(e, r, col, dark) {
  const fuse = e.state === 'fuse';
  if (fuse) {   // 爆炸范围预警
    ctx.globalAlpha = 0.18 + 0.2 * Math.sin(e.t * 40);
    ctx.fillStyle = '#ff5a3d'; circ(ctx, 0, 0, 95); ctx.fill();
    ctx.globalAlpha = 0.8; ctx.strokeStyle = '#ff7a3d'; ctx.lineWidth = 2; circ(ctx, 0, 0, 95); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  const s = fuse ? 1 + (0.7 - e.st) * 0.35 : 1 + Math.sin(e.t * 6) * 0.04;
  ctx.rotate(e.face);
  ctx.fillStyle = fuse && Math.floor(e.t * 16) % 2 ? '#fff1d6' : col;
  circ(ctx, 0, 0, r * s); ctx.fill();
  shade(r * s, e.face);
  ctx.lineWidth = 1.6; ctx.strokeStyle = dark; ctx.stroke();
  ctx.strokeStyle = '#ffd166'; ctx.globalAlpha = 0.75; ctx.lineWidth = 1.5;   // 发光的裂纹
  ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.2); ctx.lineTo(-r * 0.1, r * 0.1); ctx.lineTo(r * 0.2, -r * 0.3); ctx.moveTo(-r * 0.2, r * 0.5); ctx.lineTo(r * 0.1, r * 0.15); ctx.stroke();
  ctx.globalAlpha = 1;
  eyesLocal(r * 0.55, r * 0.28, r * 0.2, '#ffd166');
}

function drawSniper(e, r, col, dark) {
  const aiming = e.state === 'aim';
  const dir = aiming ? Math.atan2(e.cy, e.cx) : e.face;
  if (aiming) {   // 瞄准激光：最后锁定时变粗变亮
    const lock = e.st <= 0.35;
    ctx.save(); ctx.rotate(dir);
    ctx.globalAlpha = lock ? 0.85 : 0.35;
    ctx.strokeStyle = '#ff3d3d'; ctx.lineWidth = lock ? 2.5 : 1.2;
    ctx.beginPath(); ctx.moveTo(r * 1.6, 0); ctx.lineTo(900, 0); ctx.stroke();
    ctx.restore();
  }
  ctx.rotate(dir);
  ctx.fillStyle = dark; rr(ctx, r * 0.6, -r * 0.16, r * 1.1, r * 0.32, r * 0.1); ctx.fill();   // 长吻
  ctx.fillStyle = col;
  ctx.beginPath(); ell(ctx, 0, 0, r * 1.1, r * 0.75); ctx.fill();
  shade(r, dir);
  ctx.lineWidth = 1.6; ctx.strokeStyle = dark; ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.6); ctx.lineTo(-r * 0.3, r * 0.6); ctx.stroke();
  ctx.fillStyle = aiming ? '#ff3d3d' : '#ff8a8a';
  ctx.globalAlpha = 0.35; circ(ctx, r * 0.55, 0, r * 0.32); ctx.fill(); ctx.globalAlpha = 1;
  circ(ctx, r * 0.55, 0, r * 0.15); ctx.fill();   // 单只瞄准眼
}

function drawBurrower(e, r, col, dark) {
  ctx.rotate(e.face);
  ctx.fillStyle = dark;
  for (const s of [-1, 1]) {   // 钻头般的前颚
    ctx.beginPath(); ctx.moveTo(r * 0.6, s * r * 0.15); ctx.lineTo(r * 1.45, s * r * 0.35); ctx.lineTo(r * 0.7, s * r * 0.55); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = col;
  ctx.beginPath(); ell(ctx, 0, 0, r * 1.05, r * 0.9); ctx.fill();
  shade(r, e.face);
  ctx.lineWidth = 1.8; ctx.strokeStyle = dark; ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.4;
  for (const x of [-0.5, -0.15, 0.2]) { ctx.beginPath(); ctx.arc(r * x - r * 0.6, 0, r * 0.75, -0.75, 0.75); ctx.stroke(); }
  eyesLocal(r * 0.55, r * 0.3, r * 0.16, '#ff8a3d');
}

function drawDarter(e, r, col, dark) {
  const ang = Math.atan2(e.vy, e.vx) || e.face;
  ctx.rotate(ang);
  const fl = Math.sin(e.t * 45) * 0.35;
  ctx.fillStyle = 'rgba(200,220,255,0.22)';
  for (const s of [-1, 1]) { ctx.beginPath(); ell(ctx, -r * 0.2, s * r * 0.75, r * 0.75, r * 0.3, s * (0.5 + fl)); ctx.fill(); }
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(r * 1.5, 0);
  ctx.quadraticCurveTo(0, r * 1.15, -r * 1.05, 0);
  ctx.quadraticCurveTo(0, -r * 1.15, r * 1.5, 0);
  ctx.fill();
  shade(r, ang);
  ctx.lineWidth = 1.6; ctx.strokeStyle = dark; ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 1.5;
  for (const x of [-0.45, -0.1]) { ctx.beginPath(); ctx.moveTo(r * x, -r * 0.5); ctx.lineTo(r * x, r * 0.5); ctx.stroke(); }
  eyesLocal(r * 0.62, r * 0.28, r * 0.22, '#ff7043');
}

function drawSpitter(e, r, col, dark) {
  const swell = e.cd < 0.45 ? 1 + (0.45 - e.cd) * 0.45 : 1;
  ctx.rotate(e.face);
  ctx.fillStyle = dark;
  for (let i = 0; i < 3; i++) { circ(ctx, -r * 0.75, (i - 1) * r * 0.55, r * 0.3); ctx.fill(); }
  ctx.fillStyle = col; circ(ctx, 0, 0, r * swell); ctx.fill();
  shade(r * swell, e.face);
  ctx.lineWidth = 1.6; ctx.strokeStyle = dark; ctx.stroke();
  ctx.fillStyle = dark; rr(ctx, r * 0.55, -r * 0.27, r * 0.75, r * 0.54, r * 0.2); ctx.fill();
  ctx.fillStyle = '#1e0a26'; circ(ctx, r * 1.28, 0, r * 0.22); ctx.fill();
  ctx.fillStyle = '#c6ff4a'; ctx.globalAlpha = e.cd < 0.45 ? 0.95 : 0.4; circ(ctx, r * 1.28, 0, r * 0.13); ctx.fill(); ctx.globalAlpha = 1;
  eyesLocal(r * 0.1, r * 0.42, r * 0.22, '#c6ff4a');
}

function drawBrute(e, r, col, dark, elite) {
  ctx.rotate(e.face);
  const step = Math.sin(e.t * 6) * r * 0.08;
  ctx.fillStyle = dark;
  for (const s of [-1, 1]) {
    circ(ctx, r * 0.45 + step * s, s * r * 0.85, r * 0.26); ctx.fill();
    circ(ctx, -r * 0.45 - step * s, s * r * 0.85, r * 0.26); ctx.fill();
  }
  if (elite) {
    ctx.fillStyle = '#7d6420';
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * TAU + 0.3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.18) * r * 0.9, Math.sin(a - 0.18) * r * 0.9);
      ctx.lineTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35);
      ctx.lineTo(Math.cos(a + 0.18) * r * 0.9, Math.sin(a + 0.18) * r * 0.9);
      ctx.fill();
    }
  }
  ctx.fillStyle = col;
  ctx.beginPath(); ell(ctx, 0, 0, r * 1.05, r * 0.95); ctx.fill();
  shade(r, e.face);
  ctx.lineWidth = 2.2; ctx.strokeStyle = dark; ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = Math.max(1.5, r * 0.07);
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(-r * 0.15 + i * r * 0.38, 0, r * 0.75, -0.9, 0.9); ctx.stroke(); }
  ctx.fillStyle = dark; circ(ctx, r * 0.85, 0, r * 0.42); ctx.fill();
  eyesLocal(r * 0.98, r * 0.17, r * 0.13, elite ? '#ff3d3d' : '#ffb300');
}

function drawCharger(e, r, col, dark) {
  const locked = e.state === 'aim' || e.state === 'dash';
  const dir = locked ? Math.atan2(e.cy, e.cx) : e.face;
  if (e.state === 'aim') {
    ctx.save(); ctx.rotate(dir);
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(e.t * 30);
    ctx.strokeStyle = '#ff5252'; ctx.lineWidth = r * 1.4; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(300, 0); ctx.stroke();
    ctx.restore();
    ctx.translate(rand(-2, 2), rand(-2, 2));
  }
  ctx.rotate(dir);
  ctx.fillStyle = dark;
  for (let i = 0; i < 3; i++) { circ(ctx, -r * 0.55 + i * r * 0.1, (i - 1) * r * 0.5, r * 0.28); ctx.fill(); }
  ctx.fillStyle = col;
  ctx.beginPath(); ell(ctx, 0, 0, r * 1.15, r * 0.85); ctx.fill();
  shade(r, dir);
  ctx.lineWidth = 1.8; ctx.strokeStyle = dark; ctx.stroke();
  ctx.fillStyle = '#d8cfc4';
  ctx.beginPath(); ctx.moveTo(r * 0.9, -r * 0.28); ctx.lineTo(r * 1.8, 0); ctx.lineTo(r * 0.9, r * 0.28); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = dark; ctx.lineWidth = 1.2; ctx.stroke();
  eyesLocal(r * 0.5, r * 0.36, r * 0.18, e.state === 'aim' ? '#ff1744' : '#ff8a3d');
}

function drawSplitter(e, r, col, dark) {
  const pulse = 1 + Math.sin(e.t * 5) * 0.05;
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = col; circ(ctx, 0, 0, r * pulse); ctx.fill();
  ctx.globalAlpha = 1;
  shade(r * pulse, 0);
  ctx.lineWidth = 1.6; ctx.strokeStyle = dark; ctx.stroke();
  ctx.fillStyle = dark;
  for (let i = 0; i < 3; i++) {
    const a = e.t * 1.6 + i * TAU / 3;
    circ(ctx, Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, r * 0.24); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.72, -2.4, -1.5); ctx.stroke();
  ctx.rotate(e.face);
  eyesLocal(r * 0.58, r * 0.28, r * 0.18, '#ff6fb0');
}

function drawHive(e, r, col, dark) {
  const pulse = 1 + Math.sin(e.t * 3) * 0.04;
  ctx.scale(pulse, pulse);
  ctx.fillStyle = dark; circ(ctx, 0, r * 0.15, r * 1.05); ctx.fill();
  ctx.fillStyle = col; circ(ctx, 0, 0, r); ctx.fill();
  shade(r, 0);
  ctx.lineWidth = 2.2; ctx.strokeStyle = dark; ctx.stroke();
  const glow = e.cd < 0.8 ? 0.5 + 0.5 * Math.sin(e.t * 20) : 0.15;
  const holes = [[-0.4, -0.3], [0.35, -0.35], [0, 0.25], [-0.45, 0.4], [0.5, 0.35]];
  for (const h of holes) {
    ctx.fillStyle = '#2a1a14'; circ(ctx, h[0] * r, h[1] * r, r * 0.17); ctx.fill();
    if (glow) { ctx.globalAlpha = glow; ctx.fillStyle = '#8bdc5a'; circ(ctx, h[0] * r, h[1] * r, r * 0.09); ctx.fill(); ctx.globalAlpha = 1; }
  }
}

function drawQueen(e, r, col, dark) {
  const ph = e.phase;
  const body = e.flash > 0 ? '#ffffff' : ph === 3 ? '#ff4f9a' : col;
  ctx.rotate(e.face);
  const flap = Math.sin(e.t * 22) * 0.25;
  ctx.fillStyle = 'rgba(255,200,255,0.25)';
  for (const s of [-1, 1]) { ctx.beginPath(); ell(ctx, -r * 0.4, s * r * 0.95, r * 1.0, r * 0.38, s * (0.55 + flap)); ctx.fill(); }
  ctx.fillStyle = dark;
  ctx.beginPath(); ell(ctx, -r * 0.95, 0, r * 0.95, r * 0.7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 4;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-r * 0.6 - i * r * 0.32, 0, r * 0.62, 1.9, 4.4); ctx.stroke(); }
  ctx.fillStyle = body; circ(ctx, 0, 0, r * 0.78); ctx.fill();
  shade(r * 0.78, e.face);
  ctx.lineWidth = 3; ctx.strokeStyle = dark; ctx.stroke();
  ctx.save(); ctx.translate(r * 0.75, 0);
  ctx.fillStyle = body; circ(ctx, 0, 0, r * 0.48); ctx.fill();
  shade(r * 0.48, e.face); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ffd740';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(r * 0.55, i * r * 0.12 - r * 0.06);
    ctx.lineTo(r * 0.3, i * r * 0.16);
    ctx.lineTo(r * 0.55, i * r * 0.12 + r * 0.06);
    ctx.fill();
  }
  const eyeCol = ph === 3 ? '#ff1744' : '#fff59d';
  for (const p of [[0.95, -0.2], [0.95, 0.2], [0.82, -0.32], [0.82, 0.32]]) {
    ctx.fillStyle = eyeCol;
    ctx.globalAlpha = 0.3; circ(ctx, p[0] * r, p[1] * r, r * 0.12); ctx.fill();
    ctx.globalAlpha = 1; circ(ctx, p[0] * r, p[1] * r, r * 0.06); ctx.fill();
  }
  ctx.strokeStyle = dark; ctx.lineWidth = 5;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(r * 1.1, s * r * 0.15); ctx.quadraticCurveTo(r * 1.45, s * r * 0.4, r * 1.35, s * r * 0.05); ctx.stroke(); }
}

/* ---------------- 玩家外观（选角界面也复用） ---------------- */
export function drawRobot(g, ch, o) {
  const baseA = g.globalAlpha;
  const face = o.face || 1, walk = o.walkT || 0, moving = !!o.moving, t = o.t || 0;
  const bob = moving ? Math.abs(Math.sin(walk)) * 3 : Math.sin(t * 3);
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.beginPath(); ell(g, 0, 16, 16, 5.5); g.fill();
  const l = moving ? Math.sin(walk) * 3.5 : 0;
  // 腿：金属关节
  const legGr = g.createLinearGradient(0, 4, 0, 18);
  legGr.addColorStop(0, '#4a4260'); legGr.addColorStop(1, '#1c1730');
  g.fillStyle = legGr;
  rr(g, -11, 6 - Math.max(0, l), 8, 10, 2.5); g.fill();
  rr(g, 3, 6 - Math.max(0, -l), 8, 10, 2.5); g.fill();
  g.save();
  g.translate(0, -bob);
  // 天线
  g.strokeStyle = '#2a2440'; g.lineWidth = 2; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, -15); g.lineTo(-face * 4, -26); g.stroke();
  g.globalAlpha = baseA * 0.35; g.fillStyle = ch.accent; circ(g, -face * 4, -27, 6); g.fill(); g.globalAlpha = baseA;
  g.fillStyle = ch.accent; circ(g, -face * 4, -27, 2.8 + Math.sin(t * 6) * 0.5); g.fill();
  // 机身：底色 + 上亮下暗的金属渐变 + 分板缝
  g.fillStyle = o.hurt ? '#ff8a80' : ch.color;
  rr(g, -17, -16, 34, 29, 9); g.fill();
  const bodyGr = g.createLinearGradient(-17, -16, 10, 14);
  bodyGr.addColorStop(0, 'rgba(255,255,255,0.32)');
  bodyGr.addColorStop(0.45, 'rgba(255,255,255,0.02)');
  bodyGr.addColorStop(1, 'rgba(0,0,0,0.42)');
  g.fillStyle = bodyGr; g.fill();
  g.lineWidth = 1.8; g.strokeStyle = '#141024'; g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(-15, 4.5); g.lineTo(15, 4.5); g.moveTo(-9, 4.5); g.lineTo(-9, 12); g.moveTo(9, 4.5); g.lineTo(9, 12); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.45)';
  for (const [rx, ry] of [[-14, -13], [14, -13], [-14, 10], [14, 10]]) { circ(g, rx, ry, 0.9); g.fill(); }
  // 面罩：深色玻璃 + 反光条
  const visorGr = g.createLinearGradient(0, -11, 0, 2);
  visorGr.addColorStop(0, '#2a2342'); visorGr.addColorStop(1, '#07050f');
  g.fillStyle = visorGr; rr(g, -13, -11, 26, 13, 4); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1; g.stroke();
  // 眼睛：发光的 LED 条
  const ex = face * 2.5;
  g.fillStyle = ch.accent;
  g.globalAlpha = baseA * 0.3;
  if (ch.eye === 'one') { circ(g, ex, -4.5, 6.5); g.fill(); }
  else { rr(g, ex - 9.5, -8, 9, 7, 3); g.fill(); rr(g, ex + 0.5, -8, 9, 7, 3); g.fill(); }
  g.globalAlpha = baseA;
  if (ch.eye === 'one') {
    circ(g, ex, -4.5, 3.6); g.fill();
    g.fillStyle = '#ffffff'; circ(g, ex + 1, -5.5, 1.1); g.fill();
  } else {
    rr(g, ex - 8, -6, 6, 3, 1.5); g.fill();
    rr(g, ex + 2, -6, 6, 3, 1.5); g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.1)';
  g.beginPath(); g.moveTo(-11, -10); g.lineTo(-4, -10); g.lineTo(-9, 1); g.lineTo(-12, 1); g.closePath(); g.fill();
  switch (ch.id) {
    case 'rivet':
      g.fillStyle = '#e0e0e0';
      circ(g, -13, 7, 1.8); g.fill(); circ(g, 13, 7, 1.8); g.fill();
      circ(g, -13, -13, 1.6); g.fill(); circ(g, 13, -13, 1.6); g.fill();
      break;
    case 'canister':
      g.fillStyle = ch.accent; rr(g, -17, 4, 34, 4, 2); g.fill();
      g.fillStyle = '#6b7b86'; rr(g, -21, -6, 5, 14, 2); g.fill(); rr(g, 16, -6, 5, 14, 2); g.fill();
      break;
    case 'cyclops':
      g.strokeStyle = ch.accent; g.lineWidth = 1.5; circ(g, ex, -4.5, 6.8); g.stroke();
      break;
    case 'spark':
      g.fillStyle = ch.accent;
      g.beginPath(); g.moveTo(2, 2); g.lineTo(-3, 8); g.lineTo(0, 8); g.lineTo(-2, 13); g.lineTo(4, 6); g.lineTo(1, 6); g.closePath(); g.fill();
      break;
    case 'magnet':
      g.strokeStyle = ch.accent; g.lineWidth = 3.5; g.lineCap = 'butt';
      g.beginPath(); g.arc(12, 6, 5, Math.PI * 0.1, Math.PI * 1.1, true); g.stroke();
      g.fillStyle = '#eeeeee'; g.fillRect(14.5, 4, 4, 4); g.fillRect(5.5, 5, 4, 4);
      break;
    case 'cog': {
      g.fillStyle = ch.accent;
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + t; g.fillRect(12 + Math.cos(a) * 5 - 1.5, 6 + Math.sin(a) * 5 - 1.5, 3, 3); }
      circ(g, 12, 6, 4); g.fill();
      g.fillStyle = '#1b1430'; circ(g, 12, 6, 1.6); g.fill();
      break;
    }
    case 'furnace': {
      const fl = Math.sin(t * 12) * 1.5;
      g.fillStyle = '#ff6d00';
      g.beginPath(); g.moveTo(-8, -16); g.quadraticCurveTo(-6, -26 - fl, 0, -30 + fl); g.quadraticCurveTo(6, -24 - fl, 8, -16); g.closePath(); g.fill();
      g.fillStyle = '#ffd54f';
      g.beginPath(); g.moveTo(-4, -16); g.quadraticCurveTo(-2, -22, 0, -24 - fl); g.quadraticCurveTo(3, -21, 4, -16); g.closePath(); g.fill();
      break;
    }
    case 'medic':                                   // 胸前红十字 + 护士帽
      g.fillStyle = ch.accent; g.fillRect(-2, 3, 4, 10); g.fillRect(-5, 6, 10, 4);
      g.fillStyle = '#ffffff'; rr(g, -9, -21, 18, 7, 3); g.fill();
      g.strokeStyle = '#1b1430'; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = ch.accent; g.fillRect(-1.2, -20, 2.4, 5); g.fillRect(-2.5, -18.7, 5, 2.4);
      break;
    case 'dice':                                    // 身侧一颗骰子
      g.fillStyle = '#ffffff'; rr(g, 9, 0, 11, 11, 2.5); g.fill();
      g.strokeStyle = '#1b1430'; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = '#1b1430';
      for (const [dx, dy] of [[12, 3], [17, 8], [14.5, 5.5]]) { circ(g, dx, dy, 1.1); g.fill(); }
      break;
    case 'twin':                                    // 双色半身 + 两根天线
      g.globalAlpha = baseA * 0.35; g.fillStyle = ch.accent; rr(g, 0, -16, 17, 29, 8); g.fill(); g.globalAlpha = baseA;
      g.strokeStyle = '#1b1430'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(8, -15); g.lineTo(10, -24); g.stroke();
      g.fillStyle = ch.accent; circ(g, 10, -25, 3); g.fill();
      break;
    case 'bastion':                                 // 厚重肩甲 + 胸前护板
      g.fillStyle = '#5d4037';
      rr(g, -23, -12, 8, 18, 3); g.fill(); rr(g, 15, -12, 8, 18, 3); g.fill();
      g.fillStyle = ch.accent; rr(g, -8, 4, 16, 7, 2); g.fill();
      break;
    case 'shade':                                   // 兜帽 + 围巾
      g.fillStyle = '#211d35';
      g.beginPath(); g.moveTo(-18, -4); g.quadraticCurveTo(-18, -24, 0, -24); g.quadraticCurveTo(18, -24, 18, -4); g.lineTo(13, -10); g.quadraticCurveTo(0, -18, -13, -10); g.closePath(); g.fill();
      g.fillStyle = ch.accent; rr(g, -15, 2, 30, 5, 2.5); g.fill();
      g.fillRect(8, 5, 5, 10);
      break;
    case 'miner':                                   // 矿工头盔 + 头灯
      g.fillStyle = ch.accent; g.beginPath(); g.moveTo(-17, -12); g.quadraticCurveTo(-16, -25, 0, -25); g.quadraticCurveTo(16, -25, 17, -12); g.closePath(); g.fill();
      g.strokeStyle = '#1b1430'; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = '#5d4b2a'; rr(g, -19, -14, 38, 4, 2); g.fill();
      g.globalAlpha = baseA * 0.35; g.fillStyle = '#fff8c4'; circ(g, face * 5, -19, 7); g.fill(); g.globalAlpha = baseA;
      g.fillStyle = '#fff8c4'; circ(g, face * 5, -19, 3); g.fill();
      break;
    case 'hawk':                                    // 瞄准镜单片 + 翼形耳
      g.fillStyle = '#2c3e5c';
      g.beginPath(); g.moveTo(-17, -10); g.lineTo(-26, -20); g.lineTo(-17, -2); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(17, -10); g.lineTo(26, -20); g.lineTo(17, -2); g.closePath(); g.fill();
      g.strokeStyle = ch.accent; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(ex - 8, -4.5); g.lineTo(ex + 8, -4.5); g.moveTo(ex, -12); g.lineTo(ex, 3); g.stroke();
      break;
    case 'brawler':                                 // 拳套 + 头带
      g.fillStyle = ch.accent; rr(g, -17, -15, 34, 4, 2); g.fill();
      g.fillRect(-face * 17 - 2, -14, 4, 8);
      g.fillStyle = '#d32f2f'; circ(g, -21, 5, 6); g.fill(); circ(g, 21, 5, 6); g.fill();
      g.strokeStyle = '#1b1430'; g.lineWidth = 1.5; circ(g, -21, 5, 6); g.stroke(); circ(g, 21, 5, 6); g.stroke();
      break;
    case 'mechanic':                                // 护目镜 + 胸口扳手标志
      g.fillStyle = '#80deea'; g.globalAlpha = baseA * 0.8;
      circ(g, -7, -17, 4); g.fill(); circ(g, 7, -17, 4); g.fill(); g.globalAlpha = baseA;
      g.strokeStyle = '#3e2c1a'; g.lineWidth = 2; circ(g, -7, -17, 4); g.stroke(); circ(g, 7, -17, 4); g.stroke();
      g.strokeStyle = ch.accent; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(-4, 11); g.lineTo(4, 5); g.stroke();
      circ(g, 5, 4.5, 2.5); g.stroke();
      break;
    case 'batwing': {                               // 蝠翼
      const fl = Math.sin(t * 8) * 2;
      g.fillStyle = '#3a1828';
      for (const sd of [-1, 1]) {
        g.beginPath(); g.moveTo(sd * 16, -10); g.lineTo(sd * 30, -18 + fl); g.lineTo(sd * 26, -8 + fl); g.lineTo(sd * 31, -2 + fl);
        g.lineTo(sd * 24, 0); g.lineTo(sd * 16, 6); g.closePath(); g.fill();
      }
      g.fillStyle = ch.accent; g.beginPath(); g.moveTo(-4, 4); g.lineTo(0, 10); g.lineTo(4, 4); g.closePath(); g.fill();
      break;
    }
    case 'gunner':                                  // 背后弹药筒 + 肩炮
      g.fillStyle = '#4a5528'; rr(g, -face * 22 - 4, -14, 8, 22, 3); g.fill();
      g.fillStyle = ch.accent;
      for (let i = 0; i < 3; i++) { circ(g, -face * 22, -9 + i * 7, 2); g.fill(); }
      g.fillStyle = '#3d4520'; rr(g, -6, 5, 12, 7, 2); g.fill();
      break;
    case 'quantum': {                               // 环绕的相位残影
      g.strokeStyle = ch.accent; g.lineWidth = 1.5;
      g.globalAlpha = baseA * 0.6;
      g.beginPath(); ell(g, 0, -2, 24, 8, t * 1.5); g.stroke();
      g.beginPath(); ell(g, 0, -2, 24, 8, -t * 1.5 + 1); g.stroke();
      g.globalAlpha = baseA;
      g.fillStyle = '#ffffff'; circ(g, Math.cos(t * 3) * 24, -2 + Math.sin(t * 3) * 6, 2); g.fill();
      break;
    }
    case 'thorn':                                   // 身上的尖刺
      g.fillStyle = ch.accent;
      for (const [x, y, a] of [[-17, -8, Math.PI], [17, -8, 0], [-17, 6, Math.PI], [17, 6, 0], [-8, -16, -Math.PI / 2], [8, -16, -Math.PI / 2]]) {
        g.beginPath();
        g.moveTo(x + Math.cos(a + 1.57) * 3, y + Math.sin(a + 1.57) * 3);
        g.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7);
        g.lineTo(x + Math.cos(a - 1.57) * 3, y + Math.sin(a - 1.57) * 3);
        g.closePath(); g.fill();
      }
      break;
    case 'broker':                                  // 礼帽 + 领结
      g.fillStyle = '#211d2c'; rr(g, -18, -18, 36, 4, 2); g.fill(); rr(g, -11, -32, 22, 15, 3); g.fill();
      g.fillStyle = ch.accent; g.fillRect(-11, -21, 22, 3);
      g.beginPath(); g.moveTo(0, 7); g.lineTo(-6, 4); g.lineTo(-6, 10); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(0, 7); g.lineTo(6, 4); g.lineTo(6, 10); g.closePath(); g.fill();
      break;
    case 'desperado':                               // 裂纹 + 绷带
      g.strokeStyle = '#1b1430'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(10, -16); g.lineTo(6, -9); g.lineTo(11, -4); g.lineTo(7, 3); g.stroke();
      g.fillStyle = '#e8dcc0'; g.save(); g.rotate(-0.5); rr(g, -16, 0, 22, 4.5, 1.5); g.fill(); g.restore();
      g.fillStyle = ch.accent; g.globalAlpha = baseA * (0.5 + Math.sin(t * 5) * 0.3); circ(g, -10, 8, 2.5); g.fill(); g.globalAlpha = baseA;
      break;
    case 'hivebot':                                 // 蜂巢纹 + 条纹
      g.fillStyle = ch.accent; g.globalAlpha = baseA * 0.55;
      g.fillRect(-17, 5, 34, 2.5); g.fillRect(-17, 9.5, 34, 2.5); g.globalAlpha = baseA;
      g.strokeStyle = ch.accent; g.lineWidth = 1.2;
      for (const [hx, hy] of [[-20, -18], [-13, -22], [-6, -18]]) {
        g.beginPath();
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.lineTo(hx + Math.cos(a) * 3.5, hy + Math.sin(a) * 3.5); }
        g.closePath(); g.stroke();
      }
      break;
    case 'glass':                                   // 透明感高光 + 晶簇
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.beginPath(); g.moveTo(-15, -14); g.lineTo(-6, -14); g.lineTo(-15, 10); g.closePath(); g.fill();
      g.fillStyle = ch.accent;
      g.beginPath(); g.moveTo(-6, -15); g.lineTo(-3, -27); g.lineTo(0, -15); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(1, -15); g.lineTo(6, -23); g.lineTo(8, -15); g.closePath(); g.fill();
      break;
  }
  g.restore();
}

function drawPlayer() {
  const p = W.player;
  if (p.dead) return;
  const blink = p.iframe > 0 && !W.ending && Math.floor(W.time * 18) % 2 === 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.globalAlpha = blink ? 0.45 : 1;
  drawRobot(ctx, run.char, { face: p.face, walkT: p.walkT, moving: p.moving, hurt: p.hurtT > 0, t: W.time });
  ctx.restore();
  if (p.shield > 0) {
    ctx.globalAlpha = 0.12; ctx.fillStyle = '#80deea'; circ(ctx, p.x, p.y - 2, 28); ctx.fill();
    ctx.globalAlpha = 0.75; ctx.strokeStyle = '#80deea'; ctx.lineWidth = 2;
    circ(ctx, p.x, p.y - 2, 28 + Math.sin(W.time * 5) * 1.5); ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/* ---------------- 武器外观 ---------------- */
function drawWeapons() {
  for (const w of run.weapons) {
    const def = WEAPONS[w.id], tc = TIER_COLORS[w.tier];
    ctx.save();
    ctx.translate(w.bx, w.by);
    if (def.type === 'melee') {
      const ang = w.atk ? w.atk.ang : w.aim;
      const reach = w.atk ? w.ext * w.atk.reach : 0;
      ctx.rotate(ang);
      if (w.atk && reach > 12) {
        ctx.globalAlpha = 0.22; ctx.strokeStyle = def.color; ctx.lineCap = 'round';
        ctx.lineWidth = def.hitR * 1.1;
        ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(reach + 18, 0); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      drawMeleeShape(w.id, reach, tc, def.color);
    } else {
      ctx.rotate(w.aim);
      if (Math.cos(w.aim) < 0) ctx.scale(1, -1);
      drawGunShape(w.id, -w.recoil * 5, tc, def.color);
    }
    ctx.restore();
  }
}

function drawMeleeShape(id, off, tc, col) {
  ctx.lineCap = 'round';
  const shaft = (x1, x2, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, 0); ctx.lineTo(x2, 0); ctx.stroke(); };
  switch (id) {
    case 'wrench':
      shaft(off - 4, off + 18, 5, '#6b5f86');
      ctx.fillStyle = tc; circ(ctx, off + 22, 0, 7); ctx.fill();
      ctx.fillStyle = '#211936'; circ(ctx, off + 27, 0, 3.5); ctx.fill();
      break;
    case 'chainsaw':
      ctx.fillStyle = '#4a3f60'; rr(ctx, off - 6, -6, 14, 12, 3); ctx.fill();
      ctx.fillStyle = tc; rr(ctx, off + 6, -4.5, 24, 9, 4); ctx.fill();
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 5; i++) { const x = off + 8 + ((i * 5 + W.time * 120) % 22); ctx.fillRect(x, -6, 2, 2); ctx.fillRect(x, 4, 2, 2); }
      break;
    case 'hammer':
      shaft(off - 4, off + 22, 5, '#6b5f86');
      ctx.fillStyle = tc; rr(ctx, off + 18, -11, 13, 22, 3); ctx.fill();
      ctx.strokeStyle = '#211936'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = col; ctx.fillRect(off + 22, -11, 3, 22);
      break;
    case 'blade':
      shaft(off - 4, off + 6, 5, '#3c3252');
      ctx.strokeStyle = tc; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(off + 6, -6); ctx.lineTo(off + 6, 6); ctx.stroke();
      ctx.fillStyle = col; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.moveTo(off + 8, -3.5); ctx.lineTo(off + 34, 0); ctx.lineTo(off + 8, 3.5); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      break;
    case 'harpoon':
      shaft(off - 8, off + 30, 3.5, '#9c8b6e');
      ctx.strokeStyle = tc; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(off + 28, -6); ctx.lineTo(off + 28, 6);
      ctx.moveTo(off + 28, 0); ctx.lineTo(off + 40, 0);
      ctx.moveTo(off + 28, -6); ctx.lineTo(off + 37, -6);
      ctx.moveTo(off + 28, 6); ctx.lineTo(off + 37, 6);
      ctx.stroke();
      break;
  }
}

function drawGunShape(id, rc, tc, col) {
  ctx.fillStyle = '#3a3150';
  rr(ctx, -6 + rc, -5, 17, 10, 3); ctx.fill();
  ctx.strokeStyle = tc; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#2a2340'; ctx.fillRect(-2 + rc, 4, 5, 6);
  switch (id) {
    case 'nailgun': ctx.fillStyle = '#5d5476'; ctx.fillRect(10 + rc, -2.5, 11, 5); ctx.fillStyle = col; ctx.fillRect(19 + rc, -2.5, 2, 5); break;
    case 'arc':
      ctx.fillStyle = '#5d5476'; ctx.fillRect(10 + rc, -2.5, 10, 5);
      ctx.fillStyle = col; for (let i = 0; i < 3; i++) ctx.fillRect(11 + i * 3 + rc, -4, 1.5, 8);
      break;
    case 'shotgun': ctx.fillStyle = '#5d5476'; ctx.fillRect(10 + rc, -4, 15, 3.5); ctx.fillRect(10 + rc, 0.5, 15, 3.5); break;
    case 'railgun':
      ctx.fillStyle = '#5d5476'; ctx.fillRect(10 + rc, -4.5, 22, 2.5); ctx.fillRect(10 + rc, 2, 22, 2.5);
      ctx.fillStyle = col; ctx.globalAlpha = 0.7; ctx.fillRect(10 + rc, -1.5, 20, 3); ctx.globalAlpha = 1;
      break;
    case 'rocket': ctx.fillStyle = '#5d5476'; rr(ctx, 4 + rc, -6, 22, 12, 3); ctx.fill(); ctx.fillStyle = col; ctx.fillRect(24 + rc, -6, 3, 12); break;
    case 'disc':
      ctx.fillStyle = '#5d5476'; ctx.fillRect(10 + rc, -2, 8, 4);
      ctx.strokeStyle = col; ctx.lineWidth = 2.5; circ(ctx, 4 + rc, -8, 5); ctx.stroke();
      break;
    case 'frost':
      ctx.fillStyle = '#5d5476'; ctx.fillRect(10 + rc, -2.5, 12, 5);
      ctx.fillStyle = col; circ(ctx, 2 + rc, -8, 4); ctx.fill();
      break;
    case 'laser':
      ctx.fillStyle = '#5d5476'; rr(ctx, 9 + rc, -3.5, 16, 7, 3); ctx.fill();
      ctx.fillStyle = col; ctx.fillRect(12 + rc, -1, 14, 2);
      circ(ctx, 26 + rc, 0, 2.5); ctx.fill();
      break;
    case 'flamer':
      ctx.fillStyle = '#c0392b'; rr(ctx, -4 + rc, -12, 9, 9, 3); ctx.fill();
      ctx.fillStyle = '#5d5476'; ctx.fillRect(10 + rc, -3, 12, 6);
      ctx.fillStyle = '#ff8a3d'; ctx.beginPath(); ctx.moveTo(22 + rc, -4); ctx.lineTo(27 + rc, -5.5); ctx.lineTo(27 + rc, 5.5); ctx.lineTo(22 + rc, 4); ctx.closePath(); ctx.fill();
      break;
    case 'singularity':
      ctx.fillStyle = '#5d5476'; rr(ctx, 8 + rc, -5, 14, 10, 3); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 2; circ(ctx, 26 + rc, 0, 5); ctx.stroke();
      ctx.fillStyle = '#0a0414'; circ(ctx, 26 + rc, 0, 3); ctx.fill();
      break;
  }
}

/* ---------------- 弹幕与特效 ---------------- */
function drawBullets() {
  ctx.lineCap = 'round';
  for (const b of W.bullets) {
    if (b.kind === 'disc') {
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot);
      ctx.strokeStyle = b.color; ctx.lineWidth = 3; circ(ctx, 0, 0, b.r); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-b.r, 0); ctx.lineTo(b.r, 0); ctx.stroke();
      ctx.restore();
    } else if (b.kind === 'flame') {          // 火焰：越飞越大、越淡
      const f = Math.min(1, b.dist / b.maxDist);
      ctx.globalAlpha = 0.55 * (1 - f) + 0.1;
      ctx.fillStyle = f < 0.35 ? '#ffd54f' : '#ff7a2a'; circ(ctx, b.x, b.y, b.r * (0.8 + f * 1.6)); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (b.kind === 'sing') {
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#b388ff'; circ(ctx, b.x, b.y, b.r * 1.8); ctx.fill();
      ctx.globalAlpha = 1; ctx.fillStyle = '#0a0414'; circ(ctx, b.x, b.y, b.r * 0.8); ctx.fill();
      ctx.strokeStyle = '#e1bee7'; ctx.lineWidth = 2; circ(ctx, b.x, b.y, b.r); ctx.stroke();
    } else if (b.kind === 'rocket') {
      ctx.fillStyle = '#ff7043'; circ(ctx, b.x, b.y, b.r); ctx.fill();
      ctx.fillStyle = '#fff3c4'; circ(ctx, b.x, b.y, b.r * 0.5); ctx.fill();
    } else {
      const k = 0.022;
      if (!G.fxLevel) {   // 外层光晕
        ctx.globalAlpha = 0.22; ctx.strokeStyle = b.color; ctx.lineWidth = b.r * 4;
        ctx.beginPath(); ctx.moveTo(b.x - b.vx * k * 1.4, b.y - b.vy * k * 1.4); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = b.color; ctx.lineWidth = b.r * 1.5;
      ctx.beginPath(); ctx.moveTo(b.x - b.vx * k, b.y - b.vy * k); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = b.r * 0.6;
      ctx.beginPath(); ctx.moveTo(b.x - b.vx * k * 0.4, b.y - b.vy * k * 0.4); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
}

function drawEBullets() {
  for (const b of W.ebullets) {
    ctx.globalAlpha = 0.35; ctx.fillStyle = b.color; circ(ctx, b.x, b.y, b.r * 1.7); ctx.fill();
    ctx.globalAlpha = 1; circ(ctx, b.x, b.y, b.r); ctx.fill();
    ctx.fillStyle = '#ffffff'; circ(ctx, b.x, b.y, b.r * 0.45); ctx.fill();
  }
}

function drawBeams() {
  ctx.lineCap = 'round';
  for (const b of W.beams) {
    const f = b.life / b.max;
    ctx.globalAlpha = f;
    ctx.strokeStyle = b.color; ctx.lineWidth = b.width * f + 1;
    ctx.beginPath();
    if (b.zig) {
      const n = 6;
      ctx.moveTo(b.x1, b.y1);
      for (let i = 1; i < n; i++) {
        const t = i / n;
        ctx.lineTo(b.x1 + (b.x2 - b.x1) * t + rand(-9, 9), b.y1 + (b.y2 - b.y1) * t + rand(-9, 9));
      }
      ctx.lineTo(b.x2, b.y2);
    } else {
      ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2);
    }
    ctx.stroke();
    if (!b.zig) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = b.width * f * 0.35 + 0.5;
      ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawParticles() {
  for (const q of W.particles) {
    ctx.globalAlpha = Math.max(0, q.life / q.max);
    ctx.fillStyle = q.color;
    const s = q.size * (0.4 + 0.6 * q.life / q.max);
    ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
}

function drawRings() {
  for (const r of W.rings) {
    const f = r.life / r.max;
    ctx.globalAlpha = f;
    ctx.strokeStyle = r.color; ctx.lineWidth = r.width * f + 1;
    circ(ctx, r.x, r.y, r.maxR + (r.r - r.maxR) * f); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawTexts() {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const t of W.texts) {
    const age = t.max - t.life;
    const pop = age < 0.1 ? 1 + (0.1 - age) * 4 : 1;
    ctx.globalAlpha = Math.min(1, t.life / 0.3);
    ctx.font = `800 ${Math.round(t.size * pop)}px ${FONT}`;
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(15,8,25,0.85)';
    ctx.strokeText(t.s, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.s, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

/* ---------------- 屏幕外提示：精英 / Boss 在画面外时，边缘显示箭头 ---------------- */
function drawOffscreen() {
  const Z = G.ZOOM, VW = G.VW, VH = G.VH;
  const list = [];
  for (const e of W.enemies) if (e.d.bar && !e.dead) list.push({ x: e.x, y: e.y, c: e.d.boss ? '#ff6bd6' : '#ffd740' });
  for (const m of W.markers) if (ENEMIES[m.type].bar) list.push({ x: m.x, y: m.y, c: '#ffd740' });
  if (!list.length) return;
  const bars = Math.min(2, W.enemies.filter(e => e.d.bar && !e.dead).length);
  const top = (G.hudBottom || 0) + 26 + bars * 30, mg = 20, bottom = VH - mg - G.safeBottom;
  for (const it of list) {
    const sx = (it.x - G.cam.x) * Z + VW / 2, sy = (it.y - G.cam.y) * Z + VH / 2;
    if (sx >= mg && sx <= VW - mg && sy >= top && sy <= bottom) continue;
    const cx = VW / 2, cy = (top + bottom) / 2;
    const dx = sx - cx, dy = sy - cy;
    const kx = Math.abs(dx) > 1e-6 ? (VW / 2 - mg) / Math.abs(dx) : Infinity;
    const ky = Math.abs(dy) > 1e-6 ? (dy < 0 ? cy - top : bottom - cy) / Math.abs(dy) : Infinity;
    const k = Math.min(kx, ky);
    const ax = cx + dx * k, ay = cy + dy * k, a = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(a);
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(W.time * 8);
    ctx.fillStyle = it.c;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(12,7,22,0.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/* ---------------- HUD ---------------- */
function hudBar(x, y, w, h, f, col, bg) {
  f = clamp(f, 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; rr(ctx, x - 2, y - 2, w + 4, h + 4, (h + 4) / 2); ctx.fill();
  ctx.fillStyle = bg; rr(ctx, x, y, w, h, h / 2); ctx.fill();
  if (f > 0) {
    ctx.fillStyle = col; rr(ctx, x, y, Math.max(h, w * f), h, h / 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; rr(ctx, x + 3, y + 2, Math.max(0, w * f - 6), h * 0.3, h * 0.15); ctx.fill();
  }
}

function hudButton(key, x, y, s, drawIcon, onTap) {
  const pr = isPressed(key);
  ctx.fillStyle = pr ? 'rgba(58,45,106,0.9)' : 'rgba(24,18,42,0.72)';
  rr(ctx, x, y, s, s, 11); ctx.fill();
  ctx.strokeStyle = '#57478f'; ctx.lineWidth = 1.5; ctx.stroke();
  drawIcon(x + s / 2, y + s / 2);
  region(key, x - 4, y - 4, s + 8, s + 8, onTap);
}

function drawHUD() {
  const s = run.stats, p = W.player, VW = G.VW;
  // 左上：血条 / 经验 / 星屑
  const x = 14, y = G.safeTop + 10;
  const bw = clamp(VW * 0.48, 150, 260);
  hudBar(x, y, bw, 20, p.hp / s.maxHp, '#ff4d6d', '#4a1626');
  textStroke(`${Math.max(0, Math.ceil(p.hp))} / ${s.maxHp}`, x + bw / 2, y + 10.5, 13, '#ffffff', 'center');
  for (let i = 0; i < p.shield; i++) { ctx.fillStyle = '#80deea'; circ(ctx, x + bw + 12 + i * 13, y + 10, 5); ctx.fill(); }
  const need = xpForLevel(run.level);
  hudBar(x, y + 27, bw, 8, run.xp / need, '#5ef2a0', '#173426');
  textStroke(`Lv.${run.level}`, x + bw + 8, y + 31, 12, '#a8ffcf', 'left', 800, 3);
  dustIcon(x + 8, y + 52, 11);
  textStroke(String(run.stardust), x + 20, y + 52, 18, '#bffcf0', 'left', 900);
  if (run.pendingLevels > 0) {
    ctx.font = `900 18px ${FONT}`;
    textStroke(`↑${run.pendingLevels}`, x + 28 + ctx.measureText(String(run.stardust)).width, y + 52, 15, '#7CFFB2', 'left', 900);
  }
  const leftBottom = y + 64;

  // 右上：暂停 / 静音按钮（避开小游戏右上角胶囊），下面是波次和倒计时
  const mb = G.menuBtn;
  const ry = mb ? mb.bottom + 8 : G.safeTop + 10;
  const bs = 38, bx1 = VW - 12 - bs, bx2 = bx1 - 8 - bs;
  if (G.state === 'playing') {
    hudButton('hud-pause', bx1, ry, bs, (cx, cy) => {
      ctx.fillStyle = '#f1ecff'; ctx.fillRect(cx - 6, cy - 8, 4.5, 16); ctx.fillRect(cx + 1.5, cy - 8, 4.5, 16);
    }, () => pauseGame());
    hudButton('hud-mute', bx2, ry, bs, (cx, cy) => icon(Sfx.isMuted() ? 'ui:mute' : 'ui:sound', cx, cy, 26), () => Sfx.toggle());
  }
  const rx = VW - 12;
  textStroke(run.endless ? `无尽 · 第 ${run.wave} 波` : `第 ${run.wave}/${MAX_WAVE} 波`, rx, ry + bs + 14, 13, run.endless ? '#ffb3f3' : '#cfc6ff', 'right', 700);
  if (W.timer === Infinity) textStroke('BOSS', rx, ry + bs + 42, 26, '#ff6bd6', 'right', 900);
  else {
    const tt = Math.max(0, Math.ceil(W.timer));
    textStroke(String(tt), rx, ry + bs + 42, 30, tt <= 5 && !W.ending ? '#ff5c7a' : '#ffffff', 'right', 900);
  }
  const rightBottom = ry + bs + 60;
  G.hudBottom = Math.max(leftBottom, rightBottom);

  // 精英 / Boss 血条
  let i = 0;
  for (const e of W.enemies) {
    if (!e.d.bar || e.dead) continue;
    const w = Math.min(520, VW - 40), bx = VW / 2 - w / 2, by = G.hudBottom + 18 + i * 30;
    textStroke(e.d.name, bx, by - 9, 12, e.d.boss ? '#ffb3f3' : '#ffe9a3', 'left', 700, 3);
    hudBar(bx, by, w, 10, e.hp / e.maxHp, e.d.boss ? '#e040fb' : '#ffd740', '#2a1838');
    if (++i >= 2) break;
  }
  // 中央横幅
  if (W.banner) {
    const b = W.banner;
    ctx.globalAlpha = Math.min(1, b.t * 2.5);
    textStroke(b.text, VW / 2, G.VH * 0.34, Math.min(48, VW / 8.5), '#ffffff', 'center', 900, 6);
    if (b.sub) textStroke(b.sub, VW / 2, G.VH * 0.34 + Math.min(42, VW / 10), Math.min(22, VW / 18), '#ffd166', 'center', 700);
    ctx.globalAlpha = 1;
  }
}

function drawJoystick() {
  const j = G.joy;
  if (!j.active || G.state !== 'playing') return;
  ctx.globalAlpha = 0.3;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  circ(ctx, j.ox, j.oy, 52); ctx.stroke();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#ffffff';
  circ(ctx, j.ox + j.dx * 52, j.oy + j.dy * 52, 22); ctx.fill();
  ctx.globalAlpha = 1;
}

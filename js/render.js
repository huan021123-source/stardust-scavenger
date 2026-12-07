/* =========================================================
 *  星屑拾荒者 · 战场渲染与 HUD
 * ========================================================= */
import { ARENA, MAX_WAVE, TIER_COLORS, WEAPONS, ENEMIES, xpForLevel, waveDuration, CHARACTERS } from './data.js';
import { G } from './state.js';
import { createOffscreenCanvas, isMini, FONT } from './platform.js';
import { Sfx } from './audio.js';
import { pauseGame } from './core.js';
import { TAU, rand, clamp, mulberry32, rr, circ, ell } from './util.js';
import { textStroke, region, isPressed, dustIcon, icon, drawGem } from './ui-kit.js';
import { ART, sprite, frameIndex, drawFrame, weaponSprite, drawWeapon, decorSprite, drawDecor } from './sprites.js';

let ctx = null, W = null, run = null;

/* ---------------- 背景 ---------------- */
let arenaCanvas = null, arenaKey = '';
const STARS = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 1.6 + 0.3, a: Math.random() * 0.6 + 0.2 }));

const DECOR_IDS = ['rock1', 'rock2', 'rock3', 'crys1', 'crys2', 'scrap1', 'scrap2', 'mush', 'tuft', 'crater1', 'crater2'];
function decorReady() { return ART.on && DECOR_IDS.every(id => decorSprite(id)); }

function arenaScale() { return isMini || G.fxLevel ? 1 : 1.5; }   // 地面背景的分辨率：低画质 / 小游戏用 1 倍，省一半以上内存
function buildArena() {
  const S = arenaScale();
  const c = createOffscreenCanvas(ARENA.w * S, ARENA.h * S);
  const g = c.getContext('2d');
  g.scale(S, S);
  const AW = ARENA.w, AH = ARENA.h;
  const R = mulberry32(20261201);
  const area = AW * AH / (1600 * 1050);
  const ok = decorReady();
  if (ok) buildGround(g, AW, AH, R, area); else buildGroundOld(g, AW, AH, R, area);
  arenaCanvas = c;
  arenaKey = AW + 'x' + AH + '@' + S + '|' + (ok ? '+d' : '');
}

/* ---------------- 新地面：卡通分色的地块 + 裂缝 + 碎石，再印上 Blender 渲染的装饰物 ---------------- */
function blob(g, x, y, r, R, n = 10, sy = 0.62) {          // 圆润不规则的地块轮廓
  const pts = [];
  for (let k = 0; k < n; k++) { const a = k / n * TAU, q = r * (0.72 + R() * 0.5); pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q * sy]); }
  g.beginPath();
  const m0 = [(pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2];
  g.moveTo(m0[0], m0[1]);
  for (let k = 0; k < n; k++) { const p = pts[k], q = pts[(k + 1) % n]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
  g.closePath();
}

function buildGround(g, AW, AH, R, area) {
  const gr = g.createRadialGradient(AW / 2, AH / 2, 80, AW / 2, AH / 2, Math.max(AW, AH) * 0.75);
  gr.addColorStop(0, '#2c2443'); gr.addColorStop(1, '#17121f');
  g.fillStyle = gr; g.fillRect(0, 0, AW, AH);
  // 大块的明暗色调，柔和过渡打底
  for (let i = 0; i < 18 * area; i++) {
    const x = R() * AW, y = R() * AH, r = 90 + R() * 200;
    const pg = g.createRadialGradient(x, y, 0, x, y, r);
    pg.addColorStop(0, R() < 0.5 ? 'rgba(96,76,140,0.14)' : 'rgba(8,5,16,0.32)');
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = pg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 卡通分色地块：凸起的台地（亮面 + 下沿暗边 + 上沿高光）和凹下的洼地
  for (let i = 0; i < 9 * area; i++) {
    const x = R() * AW, y = R() * AH, r = 60 + R() * 110, seed = R() * 1e9;
    const raised = R() < 0.6;
    const Rb = () => mulberry32(seed | 0);
    if (raised) {
      g.fillStyle = 'rgba(10,6,20,0.2)'; blob(g, x, y + 5, r, Rb()); g.fill();
      g.fillStyle = 'rgba(62,51,92,0.45)'; blob(g, x, y, r, Rb()); g.fill();
      g.save(); blob(g, x, y, r, Rb()); g.clip();
      g.strokeStyle = 'rgba(150,130,200,0.18)'; g.lineWidth = 4; blob(g, x, y + 4, r, Rb()); g.stroke();
      g.restore();
    } else {
      g.fillStyle = 'rgba(12,8,24,0.32)'; blob(g, x, y, r * 0.8, Rb()); g.fill();
      g.save(); blob(g, x, y, r * 0.8, Rb()); g.clip();
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 6; blob(g, x, y + 5, r * 0.8, Rb()); g.stroke();
      g.restore();
    }
  }
  // 细小颗粒
  for (let i = 0; i < 1300 * area; i++) {
    g.fillStyle = R() < 0.45 ? 'rgba(200,180,255,0.05)' : 'rgba(0,0,0,0.12)';
    const s = 1 + R() * 2;
    g.fillRect(R() * AW, R() * AH, s, s);
  }
  // 裂缝：折线 + 分叉，下方一道浅色描边制造刻痕感
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < 6 * area; i++) {
    let x = R() * AW, y = R() * AH, a = R() * TAU;
    const pts = [[x, y]];
    for (let k = 0; k < 5 + R() * 4; k++) { a += (R() - 0.5) * 1.1; const l = 10 + R() * 18; x += Math.cos(a) * l; y += Math.sin(a) * l * 0.7; pts.push([x, y]); }
    const line = (dy) => { g.beginPath(); pts.forEach((p, k) => (k ? g.lineTo(p[0], p[1] + dy) : g.moveTo(p[0], p[1] + dy))); };
    g.strokeStyle = 'rgba(160,140,210,0.1)'; g.lineWidth = 2; line(1.5); g.stroke();
    g.strokeStyle = 'rgba(6,3,14,0.55)'; g.lineWidth = 1.6; line(0); g.stroke();
    const b = pts[(pts.length / 2) | 0];
    let bx = b[0], by = b[1], ba = a + (R() < 0.5 ? 1 : -1) * 0.9;
    g.beginPath(); g.moveTo(bx, by);
    for (let k = 0; k < 3; k++) { ba += (R() - 0.5) * 0.8; bx += Math.cos(ba) * 10; by += Math.sin(ba) * 7; g.lineTo(bx, by); }
    g.lineWidth = 1.1; g.stroke();
  }
  // 小碎石（描边 + 顶部高光，和精灵的画风一致）
  for (let i = 0; i < 30 * area; i++) {
    const x = R() * AW, y = R() * AH, r = 2 + R() * 3.5;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); ell(g, x + 1, y + r * 0.6, r * 1.1, r * 0.45); g.fill();
    g.fillStyle = R() < 0.5 ? '#4a3f68' : '#5b4f7d'; g.strokeStyle = '#1a1428'; g.lineWidth = 1;
    g.beginPath(); ell(g, x, y, r, r * 0.75); g.fill(); g.stroke();
    g.fillStyle = 'rgba(190,170,240,0.35)'; g.beginPath(); ell(g, x - r * 0.25, y - r * 0.3, r * 0.45, r * 0.25); g.fill();
  }
  // 装饰物：陨坑先印（最扁），其余按 y 排序后印，避免前后穿插；彼此保持间距
  const placed = [];
  const place = (ids, n, minD, scLo, scHi) => {
    const out = [];
    for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
      const x = 40 + R() * (AW - 80), y = 50 + R() * (AH - 90);
      const sc = scLo + R() * (scHi - scLo);
      if (placed.some(p => Math.hypot(p.x - x, (p.y - y) * 1.3) < (p.d + minD * sc))) continue;
      const it = { id: ids[(R() * ids.length) | 0], x, y, sc, flip: R() < 0.5, d: minD * sc };
      placed.push(it); out.push(it); i++;
    }
    return out;
  };
  // 数量刻意偏少：背景只做点缀，别和敌人、子弹抢视线
  const craters = place(['crater1', 'crater2'], Math.round(3 * area), 70, 1.25, 1.65);
  const items = [
    ...place(['crys1', 'crys2'], Math.round(3 * area), 34, 1.1, 1.4),
    ...place(['rock1', 'rock2', 'rock3'], Math.round(7 * area), 30, 1.0, 1.5),
    ...place(['scrap1', 'scrap2'], Math.round(2 * area), 34, 1.1, 1.4),
    ...place(['mush'], Math.round(2 * area), 26, 1.1, 1.4),
    ...place(['tuft'], Math.round(10 * area), 14, 1.0, 1.4),
  ].sort((a, b) => a.y - b.y);
  for (const it of craters) drawDecor(g, decorSprite(it.id), it.x, it.y, it.sc, it.flip);
  const GLOW = { crys1: 'rgba(167,124,240,', crys2: 'rgba(224,90,166,', mush: 'rgba(255,138,61,' };
  for (const it of items) {
    const sp = decorSprite(it.id), w = sp.s.w * sp.s.u * it.sc;
    const gc = GLOW[it.id];
    if (gc) {                                     // 晶簇 / 蘑菇脚下的光（很淡）
      const r = w * 0.9, gl = g.createRadialGradient(it.x, it.y, 0, it.x, it.y, r);
      gl.addColorStop(0, gc + '0.07)'); gl.addColorStop(1, gc + '0)');
      g.fillStyle = gl; g.fillRect(it.x - r, it.y - r, r * 2, r * 2);
    }
    if (it.id !== 'tuft') { g.fillStyle = 'rgba(5,2,12,0.35)'; g.beginPath(); ell(g, it.x + 2, it.y + 1, w * 0.4, w * 0.15); g.fill(); }
    drawDecor(g, sp, it.x, it.y, it.sc, it.flip);
  }
  // 整体压暗、降饱和：让背景退后，敌人和子弹更醒目
  g.fillStyle = 'rgba(24,19,36,0.42)'; g.fillRect(0, 0, AW, AH);
}

/* ---------------- 旧地面（?art=old，或装饰图集还没加载完） ---------------- */
function buildGroundOld(g, AW, AH, R, area) {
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
  if (!W.demo && run) { drawWeapons(true); drawPlayer(); drawWeapons(false); drawDrones(); }   // 身后的武器先画，被角色挡住
  ctx.globalCompositeOperation = 'lighter';
  drawBullets(); drawBeams(); drawParticles(); drawHealOrbs();
  ctx.globalCompositeOperation = 'source-over';
  drawEBullets();
  drawRings();
  drawHits();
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
  if (!W.demo && run && W.hurtFlash > 0 && dangerGr) {             // 受伤：屏幕边缘红闪
    ctx.globalAlpha = Math.min(1, W.hurtFlash / 0.35) * 0.85;
    ctx.fillStyle = dangerGr; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1;
  }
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
  if (!arenaCanvas || !arenaKey.startsWith(ARENA.w + 'x' + ARENA.h + '@' + arenaScale() + '|') || (!arenaKey.endsWith('+d') && decorReady())) buildArena();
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
  if (!G.fxLevel) {                              // 星屑的地面辉光（统一叠加一遍）
    ctx.globalCompositeOperation = 'lighter';
    for (const k of W.pickups) if (k.kind === 'dust') glow(k.x, k.y - 3, 9 + Math.min(k.v, 6) * 1.6, '#56f0d2', 0.45);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  for (const k of W.pickups) {
    const by = Math.sin(W.time * 4 + k.bob) * 2;
    if (k.kind === 'dust') {
      const s = 6 + Math.min(k.v, 6) * 1.1;
      const lift = k.mag ? 0 : 3 + by;             // 浮在地面上方，下面一块影子
      if (!k.mag) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ell(ctx, k.x, k.y + s * 0.55, s * 0.45, s * 0.16); ctx.fill(); }
      if (k.mag && !G.fxLevel) {                   // 被吸走时拖一条光尾
        const sp = Math.min(1, k.sp / 900), dx = W.player.x - k.x, dy = W.player.y - k.y, dd = Math.hypot(dx, dy) || 1;
        ctx.strokeStyle = 'rgba(86,240,210,0.45)'; ctx.lineWidth = s * 0.45; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.lineTo(k.x - dx / dd * s * 2.2 * sp, k.y - dy / dd * s * 2.2 * sp); ctx.stroke();
      }
      const tw = Math.sin(W.time * 3 + k.bob);
      drawGem(ctx, k.x, k.y - lift, s, tw * 0.18);
      if (k.v >= 3) drawGem(ctx, k.x + s * 0.55, k.y - lift + s * 0.3, s * 0.6, 0.5 - tw * 0.1);   // 大块星屑旁边多一颗小晶体
      const sh = (W.time * 0.8 + k.bob * 0.37) % 2.2;                                              // 偶尔闪一下星光
      if (sh < 0.25 && !G.fxLevel) {
        const a = Math.sin(sh / 0.25 * Math.PI), cx = k.x - s * 0.2, cy = k.y - lift - s * 0.45, L = s * 0.9 * a;
        ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx - L, cy); ctx.lineTo(cx + L, cy); ctx.moveTo(cx, cy - L); ctx.lineTo(cx, cy + L); ctx.stroke();
      }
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
  const ms = sprite('mine');
  for (const m of W.mines) {
    if (ms) {
      const on = m.arm <= 0 && Math.floor(m.t * 4) % 2 === 0;
      drawFrame(ctx, ms, m.arm > 0 ? 0 : on ? 2 : 3, m.x, m.y + 5, PROP_SC, false, 0);
      if (on && !G.fxLevel) { ctx.globalCompositeOperation = 'lighter'; glow(m.x, m.y - 2, 12, '#ff4040', 0.6); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
      continue;
    }
    ctx.fillStyle = '#2b2236'; circ(ctx, m.x, m.y, 9); ctx.fill();
    ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2; ctx.stroke();
    const on = m.arm <= 0 && Math.floor(m.t * 4) % 2 === 0;
    ctx.fillStyle = m.arm > 0 ? '#777777' : on ? '#ff5252' : '#7a2030';
    circ(ctx, m.x, m.y, 3.5); ctx.fill();
  }
}

/* 回复塔：十字灯柱；脚下一个小光圈，发射时晶体闪一下（射程很大，不再画范围圈） */
function drawHealers() {
  if (!W.healers) return;
  for (const h of W.healers) {
    const on = h.active;
    ctx.globalAlpha = on ? 0.5 : 0.25; ctx.strokeStyle = '#7CFFB2'; ctx.lineWidth = 2;
    ctx.beginPath(); ell(ctx, h.x, h.y + 12, 22, 8); ctx.stroke();
    if (h.pulse > 0) {                                        // 发射：脚下扩散一圈
      ctx.globalAlpha = h.pulse / 0.35 * 0.8; ctx.lineWidth = 3;
      const k = 1 - h.pulse / 0.35;
      ctx.beginPath(); ell(ctx, h.x, h.y + 12, 22 + k * 26, 8 + k * 9); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const hs = sprite('healer');
    if (hs) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ell(ctx, h.x, h.y + 12, 16, 6); ctx.fill();
      drawFrame(ctx, hs, frameIndex(true, h.t, h.t * 4), h.x, h.y + 12, PROP_SC, false, 0);
      if (!G.fxLevel) {                            // 十字晶体的光晕，站在圈里时更亮
        ctx.globalCompositeOperation = 'lighter';
        glow(h.x, h.y - 26, (on ? 22 : 15) + h.pulse * 40, '#7CFFB2', Math.min(1, (on ? 0.6 : 0.3) + Math.sin(h.t * 4) * 0.1 + h.pulse * 2));
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
      continue;
    }
    ctx.save(); ctx.translate(h.x, h.y);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ell(ctx, 0, 12, 15, 6); ctx.fill();
    ctx.fillStyle = '#334a42'; rr(ctx, -12, -2, 24, 14, 5); ctx.fill();
    ctx.strokeStyle = '#7CFFB2'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#4c6e62'; rr(ctx, -5, -22, 10, 22, 3); ctx.fill();
    const pulseA = 0.6 + Math.sin(h.t * 4) * 0.25;
    ctx.globalAlpha = pulseA * 0.4; ctx.fillStyle = '#7CFFB2'; circ(ctx, 0, -26, 11); ctx.fill();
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

/* 建筑精灵和角色同一套相机：0.36 = 每个 256 渲染像素对应的世界尺寸，锚点 = 地面中心 */
const PROP_SC = 0.36;
function drawTurrets() {
  const base = sprite('turret'), head = weaponSprite('turrethead');
  for (const t of W.turrets) {
    if (base && head) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ell(ctx, t.x, t.y + 12, 17, 6); ctx.fill();
      drawFrame(ctx, base, frameIndex(true, t.t || 0, (t.t || 0) * 5), t.x, t.y + 12, PROP_SC, false, 0);
      ctx.save(); ctx.translate(t.x, t.y - 2); ctx.rotate(t.aim);
      if (Math.cos(t.aim) < 0) ctx.scale(1, -1);
      drawWeapon(ctx, head, 0, -t.recoil * 4);
      if (t.recoil > 0.6 && !G.fxLevel) {        // 炮口火光
        const k = (t.recoil - 0.6) / 0.4, mx = (head.s.w - head.s.ax) * head.s.u - t.recoil * 4 + 1;
        ctx.globalCompositeOperation = 'lighter';
        glow(mx, 0, 9 + k * 7, '#80deea', k); glow(mx, 0, 4 + k * 3, '#ffffff', k);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
      ctx.restore();
      continue;
    }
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
  const ds = sprite('drone');
  for (const d of W.dronePos) {
    if (ds) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ell(ctx, d.x, d.y + 16, 10, 3.5); ctx.fill();
      drawFrame(ctx, ds, frameIndex(true, W.time, W.time * 14 + d.x * 0.01), d.x, d.y, PROP_SC, false, 0);
      continue;
    }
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

/* 轮廓高光：光源在世界左上方，在身体左上边缘描一道亮边（ang 为当前局部坐标的旋转角） */
function rim(rx, ry, ang, w = 1.6) {
  if (G.fxLevel) return;
  const a = -2.36 - ang;
  ctx.strokeStyle = 'rgba(255,240,220,0.32)'; ctx.lineWidth = w;
  ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.9, ry * 0.9, 0, a - 0.75, a + 0.75); ctx.stroke();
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
  if (e.hitT > 0) {                                               // 受击：沿子弹方向后仰 + 挤压回弹
    const k = e.hitT / 0.14, bk = (d.bar ? 1.5 : 3.5) * k;
    ctx.translate(Math.cos(e.hitA) * bk, Math.sin(e.hitA) * bk);
    ctx.scale(1 + 0.16 * k, 1 - 0.13 * k);
  }
  const esp = sprite(e.type === 'queen' && e.phase === 3 ? 'queen3' : e.type);
  if (esp) drawEnemySprite(e, r, esp, fl);
  else switch (e.type) {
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
    default: drawBrute(e, r, col, dark, true);                    // 新精英还没有精灵时的占位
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

/* Blender 精灵版敌人：精灵本体 + 代码绘制的战斗预警（自爆范围、狙击激光、冲锋路线） */
const WALK_RATE = { brute: 8, elite: 7, warden: 6, hive: 4, queen: 10, carrier: 8, charger: 10, mantis: 11, mortar: 7, brood: 6, jelly: 5 };
function drawEnemySprite(e, r, sp, fl) {
  let dir = e.face, sc = 1, flash = fl ? 0.7 : 0;
  if (e.type === 'bomber' && e.state === 'fuse') {
    ctx.globalAlpha = 0.18 + 0.2 * Math.sin(e.t * 40);
    ctx.fillStyle = '#ff5a3d'; circ(ctx, 0, 0, 95); ctx.fill();
    ctx.globalAlpha = 0.8; ctx.strokeStyle = '#ff7a3d'; ctx.lineWidth = 2; circ(ctx, 0, 0, 95); ctx.stroke();
    ctx.globalAlpha = 1;
    sc = 1 + (0.7 - e.st) * 0.35;
    if (Math.floor(e.t * 16) % 2) flash = Math.max(flash, 0.6);
  } else if (e.type === 'sniper' && e.state === 'aim') {
    dir = Math.atan2(e.cy, e.cx);
    const lock = e.st <= 0.35;
    ctx.save(); ctx.rotate(dir);
    ctx.globalAlpha = lock ? 0.85 : 0.35;
    ctx.strokeStyle = '#ff3d3d'; ctx.lineWidth = lock ? 2.5 : 1.2;
    ctx.beginPath(); ctx.moveTo(r * 1.6, 0); ctx.lineTo(900, 0); ctx.stroke();
    ctx.restore(); ctx.globalAlpha = 1;
  } else if ((e.type === 'charger' || e.type === 'mantis') && (e.state === 'aim' || e.state === 'dash')) {
    dir = Math.atan2(e.cy, e.cx);
    if (e.state === 'aim') {
      ctx.save(); ctx.rotate(dir);
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(e.t * 30);
      ctx.strokeStyle = '#ff5252'; ctx.lineWidth = r * 1.4; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(e.type === 'mantis' ? 250 : 300, 0); ctx.stroke();
      ctx.restore(); ctx.globalAlpha = 1; ctx.lineCap = 'round';
      ctx.translate(rand(-2, 2), rand(-2, 2));
    }
  } else if (e.type === 'hive' && e.cd < 0.8) {
    flash = Math.max(flash, 0.2 + 0.2 * Math.sin(e.t * 20));       // 快要孵出小虫时闪烁
  }
  drawFrame(ctx, sp, frameIndex(true, e.t, e.t * (WALK_RATE[e.type] || 13)), 0, 0, r * 0.021 * sp.s.o / 3 * sp.s.z * sc, Math.cos(dir) < 0, flash);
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
  ctx.fillStyle = dark;                                    // 后腹
  ctx.beginPath(); ell(ctx, -r * 0.55, 0, r * 0.75, r * 0.62); ctx.fill();
  ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1, r * 0.1);   // 触角
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(r * 0.75, s * r * 0.25);
    ctx.quadraticCurveTo(r * 1.25, s * (r * 0.35 + wig * r * 0.3), r * 1.45, s * r * 0.75); ctx.stroke();
  }
  ctx.fillStyle = col; circ(ctx, 0, 0, r); ctx.fill();
  shade(r, e.face);
  ctx.lineWidth = 1.6; ctx.strokeStyle = dark; ctx.stroke();
  rim(r, r, e.face);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.2;      // 甲壳分节
  ctx.beginPath(); ctx.arc(-r * 0.9, 0, r * 0.9, -0.9, 0.9); ctx.moveTo(-r * 0.15, -r * 0.95); ctx.lineTo(-r * 0.15, r * 0.95); ctx.stroke();
  ctx.fillStyle = dark;                                    // 口器
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(r * 0.85, s * r * 0.12); ctx.quadraticCurveTo(r * 1.25, s * r * 0.3, r * 1.15, s * r * 0.02); ctx.lineTo(r * 0.95, s * r * 0.3); ctx.closePath(); ctx.fill();
  }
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
  rim(r * s, r * s, e.face);
  const core = fuse ? 0.9 : 0.35 + 0.25 * Math.sin(e.t * 5);              // 体内的发光核心
  ctx.globalAlpha = core * 0.45; ctx.fillStyle = '#ffb347'; circ(ctx, -r * 0.1, 0, r * 0.55); ctx.fill();
  ctx.globalAlpha = 1;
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
  rim(r * 1.1, r * 0.75, dir);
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
  rim(r * 1.05, r * 0.9, e.face);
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
  ctx.fillStyle = dark;                                    // 尾刺
  ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.2); ctx.lineTo(-r * 1.65, 0); ctx.lineTo(-r * 0.8, r * 0.2); ctx.closePath(); ctx.fill();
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
  rim(r * swell, r * swell, e.face);
  ctx.globalAlpha = 0.55 + (swell - 1) * 2; ctx.fillStyle = '#c6ff4a';   // 背上的酸液囊，蓄力时变亮
  ctx.beginPath(); ell(ctx, -r * 0.3, 0, r * 0.42 * swell, r * 0.32 * swell); ctx.fill();
  ctx.globalAlpha = 0.5; ctx.fillStyle = '#ffffff'; circ(ctx, -r * 0.4, -r * 0.12, r * 0.08); ctx.fill();
  ctx.globalAlpha = 1;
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
  rim(r * 1.05, r * 0.95, e.face, 2);
  for (let i = -1; i <= 1; i++) {                          // 背甲板：暗缝 + 亮边
    const x = -r * 0.15 + i * r * 0.38;
    ctx.strokeStyle = 'rgba(0,0,0,0.32)'; ctx.lineWidth = Math.max(1.5, r * 0.07);
    ctx.beginPath(); ctx.arc(x, 0, r * 0.75, -0.9, 0.9); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = Math.max(1, r * 0.04);
    ctx.beginPath(); ctx.arc(x - r * 0.06, 0, r * 0.75, -0.7, 0.2); ctx.stroke();
  }
  if (elite) {                                             // 精英：一对弯角 + 背上的发光核
    ctx.fillStyle = '#e8d9b0';
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(r * 0.95, s * r * 0.25); ctx.quadraticCurveTo(r * 1.45, s * r * 0.55, r * 1.5, s * r * 0.15);
      ctx.quadraticCurveTo(r * 1.25, s * r * 0.35, r * 0.95, s * r * 0.05); ctx.closePath(); ctx.fill();
    }
    const gp = 0.5 + 0.3 * Math.sin(e.t * 5);
    ctx.globalAlpha = gp * 0.5; ctx.fillStyle = '#ff5252'; circ(ctx, -r * 0.2, 0, r * 0.3); ctx.fill();
    ctx.globalAlpha = gp; circ(ctx, -r * 0.2, 0, r * 0.13); ctx.fill(); ctx.globalAlpha = 1;
  }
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
  ctx.fillStyle = dark;                                    // 背脊骨刺
  for (let i = 0; i < 4; i++) {
    const x = -r * 0.85 + i * r * 0.42;
    ctx.beginPath();
    for (const sd of [-1, 1]) { ctx.moveTo(x - r * 0.14, sd * r * 0.55); ctx.lineTo(x - r * 0.05, sd * r * 1.0); ctx.lineTo(x + r * 0.1, sd * r * 0.55); }
    ctx.fill();
  }
  ctx.fillStyle = col;
  ctx.beginPath(); ell(ctx, 0, 0, r * 1.15, r * 0.85); ctx.fill();
  shade(r, dir);
  ctx.lineWidth = 1.8; ctx.strokeStyle = dark; ctx.stroke();
  rim(r * 1.15, r * 0.85, dir);
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-r * 0.9, 0); ctx.lineTo(r * 0.3, 0); ctx.stroke();
  ctx.fillStyle = '#d8cfc4';
  ctx.beginPath(); ctx.moveTo(r * 0.9, -r * 0.28); ctx.lineTo(r * 1.8, 0); ctx.lineTo(r * 0.9, r * 0.28); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = dark; ctx.lineWidth = 1.2; ctx.stroke();
  eyesLocal(r * 0.5, r * 0.36, r * 0.18, e.state === 'aim' ? '#ff1744' : '#ff8a3d');
}

function drawSplitter(e, r, col, dark) {
  const pulse = 1 + Math.sin(e.t * 5) * 0.05;
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, r * 0.07); ctx.globalAlpha = 0.7;   // 摆动的纤毛
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU + Math.sin(e.t * 6 + i) * 0.12;
    ctx.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95); ctx.lineTo(Math.cos(a) * r * 1.28, Math.sin(a) * r * 1.28);
  }
  ctx.stroke(); ctx.globalAlpha = 1;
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
  ctx.strokeStyle = dark; ctx.lineWidth = Math.max(2, r * 0.12); ctx.lineCap = 'round';   // 扎进地面的根须
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * TAU + 0.4, k = 1.25 + (i % 3) * 0.12;
    ctx.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
    ctx.quadraticCurveTo(Math.cos(a + 0.25) * r * 1.1, Math.sin(a + 0.25) * r * 1.1, Math.cos(a + 0.1) * r * k, Math.sin(a + 0.1) * r * k);
  }
  ctx.stroke();
  ctx.fillStyle = dark; circ(ctx, 0, r * 0.15, r * 1.05); ctx.fill();
  ctx.fillStyle = col; circ(ctx, 0, 0, r); ctx.fill();
  shade(r, 0);
  ctx.lineWidth = 2.2; ctx.strokeStyle = dark; ctx.stroke();
  rim(r, r, 0, 2);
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

/* ---------------- 玩家外观（选角界面也复用） ----------------
 * 每个角色 = 机身轮廓 + 腿型 + 整体比例 + 专属配件，缩小到选角格子里也能靠轮廓认出来
 *   机身：box 方箱 / barrel 圆桶 / dome 钟罩 / tall 瘦高 / orb 球形 / crystal 晶体 / heavy 倒梯形宽肩 / hex 六边 / stove 炉体
 *   腿型：legs 双腿 / tracks 履带 / hover 悬浮 / digi 细长腿 / stubby 短粗脚
 */
const BUILD = {
  rivet:    ['box', 'legs', 1, 1],          canister: ['barrel', 'tracks', 1.12, 0.96],
  cyclops:  ['tall', 'digi', 0.92, 1.06],   spark:    ['orb', 'hover', 0.92, 0.92],
  magnet:   ['dome', 'legs', 1.04, 1],      cog:      ['box', 'stubby', 1.02, 0.98],
  furnace:  ['stove', 'stubby', 1.08, 1],   medic:    ['dome', 'hover', 0.96, 1],
  dice:     ['box', 'stubby', 0.98, 0.98],  twin:     ['tall', 'legs', 1, 1],
  bastion:  ['heavy', 'tracks', 1.15, 1],   shade:    ['tall', 'hover', 0.9, 1.05],
  miner:    ['barrel', 'stubby', 1.12, 0.9], hawk:    ['tall', 'digi', 0.86, 1.12],
  brawler:  ['heavy', 'legs', 1.14, 1],     mechanic: ['box', 'tracks', 1.04, 1],
  batwing:  ['orb', 'hover', 0.9, 0.95],    gunner:   ['heavy', 'tracks', 1.1, 0.98],
  quantum:  ['orb', 'hover', 0.85, 0.9],    thorn:    ['hex', 'stubby', 1.05, 1],
  broker:   ['dome', 'legs', 1, 1.02],      desperado: ['heavy', 'legs', 1.05, 1.02],
  hivebot:  ['hex', 'hover', 1, 0.95],      glass:    ['crystal', 'hover', 0.92, 1.08],
};
const NO_ANTENNA = new Set(['miner', 'broker', 'shade', 'medic']);
/* 机身路径；返回机身顶部 y（天线从这里长出来）和面罩半宽 */
function bodyPath(g, shape) {
  g.beginPath();
  switch (shape) {
    case 'barrel': rr(g, -17, -16, 34, 29, 13); return [-16, 13];
    case 'tall': rr(g, -14, -19, 28, 32, 7); return [-19, 11.5];
    case 'orb': ell(g, 0, -1.5, 18, 16.5); return [-18, 13];
    case 'crystal':
      g.moveTo(0, -21); g.lineTo(16, -9); g.lineTo(15, 8); g.lineTo(0, 15); g.lineTo(-15, 8); g.lineTo(-16, -9); g.closePath();
      return [-21, 11];
    case 'heavy':
      g.moveTo(-17, -16); g.lineTo(17, -16); g.quadraticCurveTo(21, -16, 20, -11); g.lineTo(14, 10);
      g.quadraticCurveTo(13, 13, 10, 13); g.lineTo(-10, 13); g.quadraticCurveTo(-13, 13, -14, 10);
      g.lineTo(-20, -11); g.quadraticCurveTo(-21, -16, -17, -16); g.closePath();
      return [-16, 13];
    case 'dome':
      g.moveTo(-17, 9); g.lineTo(-17, -3); g.bezierCurveTo(-17, -22, 17, -22, 17, -3); g.lineTo(17, 9);
      g.quadraticCurveTo(17, 13, 13, 13); g.lineTo(-13, 13); g.quadraticCurveTo(-17, 13, -17, 9); g.closePath();
      return [-17, 12.5];
    case 'hex':
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; const x = Math.cos(a) * 19, y = Math.sin(a) * 16.5 - 1.5; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.closePath();
      return [-16, 12];
    case 'stove': rr(g, -17, -16, 34, 29, 4); return [-16, 13];
    default: rr(g, -17, -16, 34, 29, 9); return [-16, 13];
  }
}
function drawLegs(g, type, ch, moving, walk, t, baseA) {
  const l = moving ? Math.sin(walk) * 3.5 : 0;
  const legGr = g.createLinearGradient(0, 4, 0, 20);
  legGr.addColorStop(0, '#4a4260'); legGr.addColorStop(1, '#1c1730');
  switch (type) {
    case 'tracks': {                                   // 履带：转动的履带齿
      g.fillStyle = '#1c1730'; rr(g, -19, 6, 38, 12, 6); g.fill();
      g.strokeStyle = '#4a4260'; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = '#5a5272';
      const off = moving ? (walk * 2) % 6 : 0;
      for (let x = -17 + off; x < 17; x += 6) g.fillRect(x, 7.5, 2.2, 2.2), g.fillRect(x, 14.3, 2.2, 2.2);
      g.fillStyle = '#2e2742';
      for (const x of [-12, 0, 12]) { circ(g, x, 12, 3.2); g.fill(); }
      break;
    }
    case 'hover': {                                    // 悬浮：底部喷口光晕
      const p = 0.55 + Math.sin(t * 9) * 0.2;
      g.globalAlpha = baseA * 0.35 * p; g.fillStyle = ch.accent;
      g.beginPath(); ell(g, 0, 15, 12, 5); g.fill();
      g.globalAlpha = baseA * 0.8 * p;
      g.beginPath(); ell(g, 0, 14, 6, 2.5); g.fill();
      g.globalAlpha = baseA;
      g.fillStyle = '#2a2440'; rr(g, -8, 9, 16, 6, 3); g.fill();
      break;
    }
    case 'digi': {                                     // 细长反关节腿
      g.strokeStyle = '#2a2440'; g.lineWidth = 3.5; g.lineCap = 'round';
      for (const sd of [-1, 1]) {
        const sw = sd * l;
        g.beginPath(); g.moveTo(sd * 6, 6); g.lineTo(sd * 10 + sw * 0.3, 12); g.lineTo(sd * 6 + sw, 19); g.stroke();
      }
      g.fillStyle = '#4a4260';
      for (const sd of [-1, 1]) { rr(g, sd * 6 + sd * l - 4, 18, 8, 3, 1.5); g.fill(); }
      break;
    }
    case 'stubby': {                                   // 短粗脚
      g.fillStyle = legGr;
      g.beginPath(); ell(g, -9, 13 - Math.max(0, l) * 0.6, 7.5, 4.5); g.fill();
      g.beginPath(); ell(g, 9, 13 - Math.max(0, -l) * 0.6, 7.5, 4.5); g.fill();
      break;
    }
    default:
      g.fillStyle = legGr;
      rr(g, -11, 6 - Math.max(0, l), 8, 10, 2.5); g.fill();
      rr(g, 3, 6 - Math.max(0, -l), 8, 10, 2.5); g.fill();
  }
}

export function drawRobot(g, ch, o) {
  const baseA = g.globalAlpha;
  const face = o.face || 1, walk = o.walkT || 0, moving = !!o.moving, t = o.t || 0;
  const sp = sprite(ch.id);
  if (sp) {                                          // Blender 预渲染精灵：脚底对齐机器人原来的脚底 y≈17
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.beginPath(); ell(g, 0, 16, 15, 5); g.fill();
    drawFrame(g, sp, frameIndex(moving, t, walk), 0, 17, 0.36, face < 0, o.hurt ? 0.55 : 0);
    return;
  }
  const [shape, legs, sx, sy] = BUILD[ch.id] || BUILD.rivet;
  const hover = legs === 'hover', tracks = legs === 'tracks';
  const bob = hover ? 2 + Math.sin(t * 3) * 2.5 : tracks ? (moving ? Math.sin(walk * 2) * 0.6 : 0) : moving ? Math.abs(Math.sin(walk)) * 3 : Math.sin(t * 3);
  g.fillStyle = hover ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.3)';
  g.beginPath(); ell(g, 0, tracks ? 18 : 16, hover ? 12 : tracks ? 19 : 16, hover ? 4 : 5.5); g.fill();
  g.save();
  g.scale(sx, sy);
  drawLegs(g, legs, ch, moving, walk, t, baseA);
  g.translate(0, -bob);
  const [top, vh] = bodyPath(g, shape);
  // 天线
  if (!NO_ANTENNA.has(ch.id)) {
    g.strokeStyle = '#2a2440'; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, top + 1); g.lineTo(-face * 4, top - 10); g.stroke();
    g.globalAlpha = baseA * 0.35; g.fillStyle = ch.accent; circ(g, -face * 4, top - 11, 6); g.fill(); g.globalAlpha = baseA;
    g.fillStyle = ch.accent; circ(g, -face * 4, top - 11, 2.8 + Math.sin(t * 6) * 0.5); g.fill();
  }
  // 机身：底色 + 上亮下暗的金属渐变
  bodyPath(g, shape);
  g.fillStyle = o.hurt ? '#ff8a80' : ch.color; g.fill();
  const bodyGr = g.createLinearGradient(-17, -18, 10, 14);
  bodyGr.addColorStop(0, 'rgba(255,255,255,0.32)');
  bodyGr.addColorStop(0.45, 'rgba(255,255,255,0.02)');
  bodyGr.addColorStop(1, 'rgba(0,0,0,0.42)');
  g.fillStyle = bodyGr; g.fill();
  g.lineWidth = 1.8; g.strokeStyle = '#141024'; g.lineJoin = 'round'; g.stroke();
  // 分板缝 / 铆钉 / 造型细节
  g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1;
  if (shape === 'box' || shape === 'tall' || shape === 'stove') {
    const w = shape === 'tall' ? 12 : 15;
    g.beginPath(); g.moveTo(-w, 4.5); g.lineTo(w, 4.5); g.moveTo(-w * 0.6, 4.5); g.lineTo(-w * 0.6, 11); g.moveTo(w * 0.6, 4.5); g.lineTo(w * 0.6, 11); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.45)';
    for (const [rx, ry] of [[-w + 1, top + 3], [w - 1, top + 3], [-w + 1, 10], [w - 1, 10]]) { circ(g, rx, ry, 0.9); g.fill(); }
  } else if (shape === 'barrel') {                    // 桶箍
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-16, 5); g.lineTo(16, 5); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(-16, 7); g.lineTo(16, 7); g.stroke();
  } else if (shape === 'heavy') {                     // 肩甲分缝
    g.beginPath(); g.moveTo(-17, -9); g.lineTo(-12, -9); g.moveTo(17, -9); g.lineTo(12, -9); g.moveTo(-10, 5); g.lineTo(10, 5); g.stroke();
  } else if (shape === 'crystal') {                   // 晶面
    g.strokeStyle = 'rgba(255,255,255,0.3)';
    g.beginPath(); g.moveTo(0, -21); g.lineTo(0, 15); g.moveTo(-16, -9); g.lineTo(0, 3); g.lineTo(16, -9); g.stroke();
  } else if (shape === 'hex') {
    g.beginPath(); g.moveTo(-9.5, 12.5); g.lineTo(-9.5, 4.5); g.lineTo(9.5, 4.5); g.lineTo(9.5, 12.5); g.stroke();
  } else if (shape === 'orb') {                       // 赤道环
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1.4;
    g.beginPath(); g.ellipse(0, 4, 17, 4, 0, 0, Math.PI); g.stroke();
  }
  if (shape === 'stove') {                            // 炉体格栅
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 4; i++) g.fillRect(-9 + i * 5, 6.5, 2.5, 5);
  }
  // 面罩：深色玻璃 + 反光条
  const vy = shape === 'tall' ? -13 : shape === 'crystal' ? -12 : -11;
  const visorGr = g.createLinearGradient(0, vy, 0, vy + 13);
  visorGr.addColorStop(0, '#2a2342'); visorGr.addColorStop(1, '#07050f');
  g.fillStyle = visorGr; rr(g, -vh, vy, vh * 2, 13, shape === 'orb' || shape === 'dome' ? 6 : 4); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1; g.stroke();
  // 眼睛：发光的 LED 条
  const ex = face * 2.5, ey = vy + 6.5;
  g.fillStyle = ch.accent;
  g.globalAlpha = baseA * 0.3;
  if (ch.eye === 'one') { circ(g, ex, ey, 6.5); g.fill(); }
  else { rr(g, ex - 9.5, ey - 3.5, 9, 7, 3); g.fill(); rr(g, ex + 0.5, ey - 3.5, 9, 7, 3); g.fill(); }
  g.globalAlpha = baseA;
  if (ch.eye === 'one') {
    circ(g, ex, ey, 3.6); g.fill();
    g.fillStyle = '#ffffff'; circ(g, ex + 1, ey - 1, 1.1); g.fill();
  } else {
    rr(g, ex - 8, ey - 1.5, 6, 3, 1.5); g.fill();
    rr(g, ex + 2, ey - 1.5, 6, 3, 1.5); g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.1)';
  g.beginPath(); g.moveTo(-vh + 2, vy + 1); g.lineTo(-vh + 9, vy + 1); g.lineTo(-vh + 4, vy + 12); g.lineTo(-vh + 1, vy + 12); g.closePath(); g.fill();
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
      g.strokeStyle = ch.accent; g.lineWidth = 1.5; circ(g, ex, ey, 6.8); g.stroke();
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
      g.globalAlpha = baseA * 0.35; g.fillStyle = ch.accent; g.save(); bodyPath(g, 'tall'); g.clip(); g.fillRect(0, -20, 15, 34); g.restore(); g.globalAlpha = baseA;
      g.strokeStyle = '#1b1430'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(8, -18); g.lineTo(10, -27); g.stroke();
      g.fillStyle = ch.accent; circ(g, 10, -28, 3); g.fill();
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
      g.beginPath(); g.moveTo(ex - 8, ey); g.lineTo(ex + 8, ey); g.moveTo(ex, ey - 7.5); g.lineTo(ex, ey + 7.5); g.stroke();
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
      for (const [x, y, a] of [[-18.5, -1.5, Math.PI], [18.5, -1.5, 0], [-9.5, -17, -2.1], [9.5, -17, -1.05], [-9.5, 14, 2.1], [9.5, 14, 1.05]]) {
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
      g.beginPath(); g.moveTo(-13, -9); g.lineTo(-5, -15); g.lineTo(-13, 6); g.closePath(); g.fill();
      g.fillStyle = ch.accent;
      g.beginPath(); g.moveTo(-7, -15); g.lineTo(-5, -28); g.lineTo(-1, -18); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(3, -18); g.lineTo(8, -25); g.lineTo(9, -14); g.closePath(); g.fill();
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
function drawWeapons(behind) {
  for (const w of run.weapons) {
    if (!!w.behind !== behind) continue;
    const def = WEAPONS[w.id], tc = TIER_COLORS[w.tier];
    ctx.save();
    ctx.translate(w.bx, w.by);
    if (def.type === 'melee') {
      const sw = w.atk && w.atk.sweep;
      const ang = w.atk ? (sw ? w.atk.cur : w.atk.ang) : w.aim;
      const reach = w.atk ? w.ext * w.atk.reach : 0;
      if (sw && reach > 12) {                                     // 横扫弧光：从起点扫到当前角度
        const a0 = w.atk.ang - w.atk.sweep / 2 * w.atk.dir, a1 = ang;
        ctx.globalCompositeOperation = G.fxLevel ? 'source-over' : 'lighter';
        ctx.globalAlpha = 0.3; ctx.strokeStyle = def.color; ctx.lineCap = 'round'; ctx.lineWidth = def.hitR * 1.6;
        ctx.beginPath(); ctx.arc(0, 0, reach * 0.82, Math.min(a0, a1), Math.max(a0, a1)); ctx.stroke();
        ctx.globalAlpha = 0.7; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, reach + 6, Math.min(a0, a1), Math.max(a0, a1)); ctx.stroke();
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
      ctx.rotate(ang);
      if (w.atk && reach > 12 && !sw) {
        ctx.globalAlpha = 0.22; ctx.strokeStyle = def.color; ctx.lineCap = 'round';
        ctx.lineWidth = def.hitR * 1.1;
        ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(reach + 18, 0); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      const ws = weaponSprite(w.id);
      if (ws) { if (Math.cos(ang) < 0) ctx.scale(1, -1); drawWeapon(ctx, ws, w.tier, reach); }
      else drawMeleeShape(w.id, reach, tc, def.color);
    } else {
      ctx.rotate(w.aim);
      if (Math.cos(w.aim) < 0) ctx.scale(1, -1);
      const ws = weaponSprite(w.id);
      if (ws) {
        drawWeapon(ctx, ws, w.tier, -w.recoil * 5);
        if (w.recoil > 0.55 && !G.fxLevel && def.proj && !def.proj.hitscan) {   // 枪口火光
          const mx = (ws.s.w - ws.s.ax) * ws.s.u - w.recoil * 5 + 2, k = (w.recoil - 0.55) / 0.45;
          ctx.globalCompositeOperation = 'lighter';
          glow(mx, 0, 10 + k * 8, def.color, k);
          glow(mx, 0, 5 + k * 4, '#ffffff', k);
          ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        }
      } else drawGunShape(w.id, -w.recoil * 5, tc, def.color);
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
/* ---------------- 发光贴图缓存：每种颜色画一次径向渐变，之后都 drawImage（比 shadowBlur 快很多，小游戏也支持） ---------------- */
const GLOW = new Map(), DOT = new Map();
function rgba(hex, a) {
  if (hex[0] !== '#') return hex;
  const n = parseInt(hex.length === 4 ? hex.slice(1).replace(/./g, c => c + c) : hex.slice(1, 7), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
function darken(hex, k) {
  if (hex[0] !== '#') return hex;
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgb(${((n >> 16) * k) | 0},${(((n >> 8) & 255) * k) | 0},${((n & 255) * k) | 0})`;
}
function glowTex(color) {
  let c = GLOW.get(color);
  if (!c) {
    c = createOffscreenCanvas(64, 64);
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, rgba(color, 1)); gr.addColorStop(0.25, rgba(color, 0.6)); gr.addColorStop(0.6, rgba(color, 0.15)); gr.addColorStop(1, rgba(color, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    GLOW.set(color, c);
  }
  return c;
}
function dotTex(color) {                       // 碎屑：带一点高光的小圆
  let c = DOT.get(color);
  if (!c) {
    c = createOffscreenCanvas(16, 16);
    const g = c.getContext('2d');
    g.fillStyle = darken(color, 0.55); g.beginPath(); g.arc(8, 8, 8, 0, TAU); g.fill();
    g.fillStyle = color; g.beginPath(); g.arc(7.4, 7.4, 6.4, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.arc(5.6, 5.4, 2.2, 0, TAU); g.fill();
    DOT.set(color, c);
  }
  return c;
}
/* 叠加发光：调用前后要自己切换 globalCompositeOperation = 'lighter' / 'source-over' */
function glow(x, y, r, color, a = 1) {
  ctx.globalAlpha = a; ctx.drawImage(glowTex(color), x - r, y - r, r * 2, r * 2);
}
const DEF_ID = new Map(Object.entries(WEAPONS).map(([k, v]) => [v, k]));

/* ---------------- 子弹：每种武器一种弹头造型 ---------------- */
function drawBullets() {
  const fx = !G.fxLevel;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // 第一遍：叠加发光（统一切一次混合模式）
  if (fx) {
    ctx.globalCompositeOperation = 'lighter';
    for (const b of W.bullets) {
      const id = b.def ? DEF_ID.get(b.def) : 'turret';
      if (b.kind === 'flame') {
        const f = Math.min(1, b.dist / b.maxDist), R = b.r * (1 + f * 2.2);
        glow(b.x, b.y, R * 2.2, '#ff6a1a', 0.55 * (1 - f));
        glow(b.x, b.y, R * 1.1, '#ffd54f', 0.8 * (1 - f) * (1 - f));
      } else if (b.kind === 'sing') glow(b.x, b.y, b.r * 3.2, '#b388ff', 0.55);
      else if (b.kind === 'rocket') glow(b.x - b.vx * 0.022, b.y - b.vy * 0.022, 16, '#ff9a3d', 0.7 + Math.random() * 0.3);
      else if (b.kind === 'missile') glow(b.x - b.vx * 0.03, b.y - b.vy * 0.03, 11, '#ff6e5a', 0.6 + Math.random() * 0.3);
      else if (b.kind === 'disc') glow(b.x, b.y, b.r * 2.4, b.color, 0.35);
      else glow(b.x, b.y, b.r * (id === 'arc' ? 4.5 : 3.4), b.color, id === 'nailgun' ? 0.3 : 0.55);
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  for (const b of W.bullets) {
    const id = b.def ? DEF_ID.get(b.def) : 'turret';
    const ang = Math.atan2(b.vy, b.vx);
    if (b.kind === 'disc') {                       // 旋转锯片：齿 + 深色边 + 轴心
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot);
      const r = b.r;
      ctx.fillStyle = '#eef7e0'; ctx.strokeStyle = darken(b.color, 0.35); ctx.lineWidth = 1.4; ctx.beginPath();
      for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, rr2 = i % 2 ? r * 0.95 : r * 1.32; ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = b.color; circ(ctx, 0, 0, r * 0.88); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(0, 0, r * 0.7, -2.4, -0.9); ctx.arc(0, 0, r * 0.4, -0.9, -2.4, true); ctx.fill();
      ctx.fillStyle = '#2f3d22'; circ(ctx, 0, 0, r * 0.32); ctx.fill();
      ctx.fillStyle = '#eaffc0'; circ(ctx, 0, 0, r * 0.12); ctx.fill();
      ctx.restore();
    } else if (b.kind === 'flame') {               // 火焰：中心亮黄，外圈橙红，飞远了变成暗烟
      const f = Math.min(1, b.dist / b.maxDist), R = b.r * (0.8 + f * 1.8);
      if (f > 0.55) { ctx.globalAlpha = (f - 0.55) * 0.9 * (1 - f) * 4; ctx.fillStyle = '#4a3a44'; circ(ctx, b.x, b.y - f * 6, R * 1.1); ctx.fill(); }
      const ph = b.x * 0.13 + b.y * 0.07 + W.time * 18;      // 每团火焰各自跳动
      const ox = Math.cos(ph) * R * 0.18, oy = Math.sin(ph * 1.3) * R * 0.18;
      ctx.globalAlpha = 0.75 * (1 - f) + 0.15;
      ctx.fillStyle = f < 0.5 ? '#ff7a2a' : '#e8452a'; circ(ctx, b.x + ox, b.y + oy, R * 0.85); ctx.fill();
      ctx.fillStyle = '#ffb347'; circ(ctx, b.x - ox * 0.6, b.y - oy * 0.6 - R * 0.1, R * 0.58); ctx.fill();
      if (f < 0.65) { ctx.fillStyle = '#fff3b0'; circ(ctx, b.x - ox, b.y - oy - R * 0.15, R * 0.3 * (1 - f)); ctx.fill(); }
      ctx.globalAlpha = 1;
    } else if (b.kind === 'sing') {                // 奇点：黑核 + 旋转的吸积环
      const t = W.time * 6;
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = i === 1 ? '#ff79d6' : '#c7a4ff';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (1.05 + i * 0.28), t + i * 2.1, t + i * 2.1 + 2.2); ctx.stroke();
      }
      ctx.fillStyle = '#07030f'; circ(ctx, b.x, b.y, b.r * 0.85); ctx.fill();
      ctx.strokeStyle = '#ead6ff'; ctx.lineWidth = 1.5; circ(ctx, b.x, b.y, b.r * 0.85); ctx.stroke();
    } else if (b.kind === 'rocket') {              // 火箭弹：弹体 + 红色弹头 + 尾翼 + 闪烁的尾焰
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang);
      const fl = 6 + Math.random() * 5;
      ctx.fillStyle = '#ffcf4a'; ctx.beginPath(); ctx.moveTo(-7, -2.6); ctx.lineTo(-7 - fl, 0); ctx.lineTo(-7, 2.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2a2438';
      ctx.beginPath(); ctx.moveTo(-7, -2); ctx.lineTo(-10, -6); ctx.lineTo(-4, -2); ctx.moveTo(-7, 2); ctx.lineTo(-10, 6); ctx.lineTo(-4, 2); ctx.fill();
      ctx.fillStyle = '#6b7a4a'; rr(ctx, -8, -3.4, 12, 6.8, 3); ctx.fill();
      ctx.strokeStyle = '#2a2438'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#ff5a3d'; ctx.beginPath(); ctx.moveTo(4, -3.4); ctx.quadraticCurveTo(11, 0, 4, 3.4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(-6, -2.6, 9, 1.4);
      ctx.restore();
    } else if (b.kind === 'missile') {             // 追踪导弹：小号弹体 + 红色弹头 + 尾焰
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang);
      const fl = 4 + Math.random() * 4;
      ctx.fillStyle = '#ffcf4a'; ctx.beginPath(); ctx.moveTo(-5, -1.8); ctx.lineTo(-5 - fl, 0); ctx.lineTo(-5, 1.8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8e3f0'; rr(ctx, -6, -2.4, 9, 4.8, 2.2); ctx.fill();
      ctx.strokeStyle = '#2a2438'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.moveTo(3, -2.4); ctx.quadraticCurveTo(8, 0, 3, 2.4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else if (id === 'sniper') {                  // 狙击弹：细长曳光
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang);
      ctx.globalAlpha = 0.45; ctx.strokeStyle = b.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-46, 0); ctx.lineTo(0, 0); ctx.stroke();
      ctx.globalAlpha = 1; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(4, 0); ctx.stroke();
      ctx.restore();
    } else if (id === 'nailgun') {                 // 钉子：钢钉 + 钉帽 + 淡淡的轨迹
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang);
      ctx.globalAlpha = 0.35; ctx.strokeStyle = b.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(-6, 0); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.strokeStyle = '#2a2438'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.stroke();
      ctx.strokeStyle = '#e3e8ee'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.stroke();
      ctx.fillStyle = '#e3e8ee'; ctx.beginPath(); ctx.moveTo(6, -1); ctx.lineTo(9, 0); ctx.lineTo(6, 1); ctx.fill();
      ctx.fillStyle = '#9aa3b2'; rr(ctx, -8, -3.2, 2.6, 6.4, 1); ctx.fill();
      ctx.restore();
    } else if (id === 'frost') {                   // 冰晶：菱形冰刺 + 白色反光
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang);
      ctx.globalAlpha = 0.4; ctx.strokeStyle = '#bff7ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-5, 0); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#d8fbff'; ctx.strokeStyle = '#1f6f86'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(0, -4); ctx.lineTo(-7, 0); ctx.lineTo(0, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7fe8ff'; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(0, 4); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(4, -1); ctx.lineTo(0, -2.6); ctx.lineTo(-2, -1); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (id === 'arc') {                     // 电弧：白色球心 + 跳动的小电弧
      ctx.strokeStyle = '#cfe3ff'; ctx.lineWidth = 1.3;
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * TAU, l = b.r * rand(1.8, 2.8);
        ctx.beginPath(); ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x + Math.cos(a + 0.5) * l * 0.5, b.y + Math.sin(a + 0.5) * l * 0.5);
        ctx.lineTo(b.x + Math.cos(a) * l, b.y + Math.sin(a) * l); ctx.stroke();
      }
      ctx.fillStyle = b.color; circ(ctx, b.x, b.y, b.r * 1.1); ctx.fill();
      ctx.fillStyle = '#ffffff'; circ(ctx, b.x, b.y, b.r * 0.6); ctx.fill();
    } else {                                       // 其余（霰弹 / 炮塔 / 基础弹）：炽热弹丸 + 渐细拖尾
      const k = id === 'shotgun' ? 0.016 : 0.024, tx = b.x - b.vx * k, ty = b.y - b.vy * k;
      ctx.strokeStyle = b.color; ctx.globalAlpha = 0.55; ctx.lineWidth = b.r * 1.2;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.lineWidth = b.r * 0.7; ctx.beginPath(); ctx.moveTo(b.x - b.vx * k * 0.5, b.y - b.vy * k * 0.5); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.fillStyle = b.color; circ(ctx, b.x, b.y, b.r * 0.95); ctx.fill();
      ctx.fillStyle = '#ffffff'; circ(ctx, b.x, b.y, b.r * 0.5); ctx.fill();
    }
  }
}

/* 敌人子弹：酸液球 —— 外发光 + 深色描边 + 本体 + 高光，和 3D 敌人的卡通质感一致 */
/* 治疗弹：绿色光球 + 白色十字 + 拖尾（和敌人子弹的样子完全不同，避免误躲） */
function drawHealOrbs() {
  const os = W.healOrbs; if (!os || !os.length) return;
  for (const o of os) {
    const l = Math.hypot(o.vx, o.vy) || 1, tx = -o.vx / l, ty = -o.vy / l;
    for (let k = 1; k <= 4; k++) glow(o.x + tx * k * 7, o.y + ty * k * 7, 12 - k * 2, '#7CFFB2', 0.5 - k * 0.1);
    glow(o.x, o.y, 24, '#7CFFB2', 0.9);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  for (const o of os) {
    ctx.fillStyle = '#0f3d2a'; circ(ctx, o.x, o.y, 9.5); ctx.fill();
    ctx.fillStyle = '#2fd07f'; circ(ctx, o.x, o.y, 8); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(o.x - 1.7, o.y - 5.2, 3.4, 10.4); ctx.fillRect(o.x - 5.2, o.y - 1.7, 10.4, 3.4);
  }
  ctx.globalCompositeOperation = 'lighter';
}

/* 敌人子弹：必须一眼看清——深色粗描边 + 亮色弹体 + 白热芯 + 一圈光晕，比判定略大一点 */
function drawEBullets() {
  const pulse = 1 + 0.12 * Math.sin((W.time || 0) * 14);
  ctx.globalCompositeOperation = 'lighter';
  for (const b of W.ebullets) glow(b.x, b.y, b.r * 3.4 * pulse, b.color, G.fxLevel ? 0.45 : 0.75);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  for (const b of W.ebullets) {
    const r = b.r * 1.15;
    ctx.fillStyle = '#12081e'; circ(ctx, b.x, b.y, r + 2.2); ctx.fill();
    ctx.fillStyle = b.color; circ(ctx, b.x, b.y, r); ctx.fill();
    ctx.fillStyle = '#fffbea'; circ(ctx, b.x, b.y, r * 0.55); ctx.fill();
  }
}

/* 光束 / 电链：外层叠加辉光 + 本色 + 白芯，两端加光点 */
function drawBeams() {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const b of W.beams) {
    const f = b.life / b.max;
    let pts;
    if (b.zig) {
      pts = [[b.x1, b.y1]];
      for (let i = 1; i < 6; i++) { const t = i / 6; pts.push([b.x1 + (b.x2 - b.x1) * t + rand(-9, 9), b.y1 + (b.y2 - b.y1) * t + rand(-9, 9)]); }
      pts.push([b.x2, b.y2]);
    } else pts = [[b.x1, b.y1], [b.x2, b.y2]];
    const path = () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); };
    if (!G.fxLevel) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.35 * f; ctx.strokeStyle = b.color; ctx.lineWidth = b.width * 3.2 * f + 3; path(); ctx.stroke();
      glow(b.x1, b.y1, b.width * 3 + 6, b.color, 0.8 * f);
      glow(b.x2, b.y2, b.width * 4 + 8, b.color, 0.9 * f);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = f; ctx.strokeStyle = b.color; ctx.lineWidth = b.width * f + 1; path(); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = (b.zig ? 1 : b.width * f * 0.4) + 0.5; path(); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawParticles() {
  const fx = !G.fxLevel;
  for (const q of W.particles) {             // 先画不发光的：碎屑 / 烟 / 尘雾
    if (q.kind === 'spark') continue;
    const f = Math.max(0, q.life / q.max);
    if (q.kind === 'smoke' || q.kind === 'puff') {
      ctx.globalAlpha = (q.kind === 'puff' ? 0.4 : 0.35) * f;
      ctx.fillStyle = q.color; circ(ctx, q.x, q.y, q.size * (1.6 - f * 0.8)); ctx.fill();
    } else {
      ctx.globalAlpha = Math.min(1, f * 1.6);
      const s = q.size * (0.5 + 0.6 * f) * 1.3;
      if (fx) ctx.drawImage(dotTex(q.color), q.x - s / 2, q.y - s / 2, s, s);
      else { ctx.fillStyle = q.color; ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s); }
    }
  }
  ctx.globalCompositeOperation = fx ? 'lighter' : 'source-over';
  ctx.lineCap = 'round';
  for (const q of W.particles) {             // 火花：沿速度方向的亮线
    if (q.kind !== 'spark') continue;
    const f = Math.max(0, q.life / q.max);
    ctx.globalAlpha = f; ctx.strokeStyle = q.color; ctx.lineWidth = q.size * 0.55;
    ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.035, q.y - q.vy * 0.035); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

/* 命中火花：沿子弹方向的十字星芒 + 白色核心，0.13 秒内收缩消失 */
function drawHits() {
  if (!W.hits || !W.hits.length) return;
  ctx.globalCompositeOperation = 'lighter';
  for (const h of W.hits) {
    const f = h.life / h.max, k = 1 - f, L = (8 + 12 * k) * h.s, Wd = (3.2 * f + 0.6) * h.s;
    ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.a);
    ctx.globalAlpha = f; ctx.fillStyle = h.c;
    ctx.beginPath();                                              // 长轴沿子弹方向，短轴垂直
    ctx.moveTo(-L * 1.25, 0); ctx.lineTo(0, -Wd); ctx.lineTo(L * 0.6, 0); ctx.lineTo(0, Wd); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -L * 0.7); ctx.lineTo(Wd * 0.8, 0); ctx.lineTo(0, L * 0.7); ctx.lineTo(-Wd * 0.8, 0); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = f * 0.9; ctx.fillStyle = '#ffffff'; circ(ctx, 0, 0, (2.5 + 3 * f) * h.s); ctx.fill();
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}

/* 冲击波：宽而淡的辉光圈 + 清晰的亮圈 */
function drawRings() {
  for (const r of W.rings) {
    const f = r.life / r.max, R = r.maxR + (r.r - r.maxR) * f;
    if (!G.fxLevel) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = f * 0.3; ctx.strokeStyle = r.color; ctx.lineWidth = r.width * 3 * f + 3;
      circ(ctx, r.x, r.y, R); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = f; ctx.strokeStyle = r.color; ctx.lineWidth = r.width * f + 1;
    circ(ctx, r.x, r.y, R); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/* 飘字：先弹大再回落，带深色描边和向下的投影（像贴纸一样有厚度）
 * 暴击 = 金色渐变 + 背后星芒；玩家受伤 = 红字抖动；回血 = 绿字带光；灼烧 = 小号橙字 */
const TEXT_EDGE = { crit: '#4a1d00' };     // 其余统一用近黑描边，彩色字才显得清楚
function drawTexts() {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const fx = !G.fxLevel, zk = clamp(0.9 / G.ZOOM, 1, 1.5);   // 竖屏世界缩小时把字放大回来，保证手机上看得清
  for (const t of W.texts) {
    const age = t.max - t.life, k = t.kind;
    const pop = k === 'msg' ? (age < 0.1 ? 1 + (0.1 - age) * 4 : 1)
      : age < 0.08 ? 0.5 + age / 0.08 * (k === 'crit' ? 1.0 : 0.75)       // 弹出：先放大
      : age < 0.2 ? (k === 'crit' ? 1.5 : 1.25) - (age - 0.08) / 0.12 * (k === 'crit' ? 0.5 : 0.25) : 1;
    const fade = Math.min(1, t.life / 0.25);
    const size = Math.round(t.size * zk * pop * (0.85 + 0.15 * fade));
    let x = t.x, y = t.y;
    if (k === 'hurt' && age < 0.25) x += Math.sin(age * 90) * 3 * (1 - age / 0.25);
    ctx.globalAlpha = fade;
    if (k === 'crit' && fx && age < 0.35) {        // 暴击星芒
      const r = size * (0.9 + age * 2), a = 1 - age / 0.35;
      ctx.globalCompositeOperation = 'lighter';
      glow(x, y, r * 1.2, '#ffb347', 0.7 * a * fade);
      ctx.strokeStyle = 'rgba(255,240,180,' + (0.8 * a * fade).toFixed(2) + ')'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < 4; i++) { const an = i * Math.PI / 4 + 0.3; ctx.moveTo(x + Math.cos(an) * r * 0.5, y + Math.sin(an) * r * 0.5); ctx.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r); ctx.moveTo(x - Math.cos(an) * r * 0.5, y - Math.sin(an) * r * 0.5); ctx.lineTo(x - Math.cos(an) * r, y - Math.sin(an) * r); }
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = fade;
    }
    if (k === 'heal' && fx) { ctx.globalCompositeOperation = 'lighter'; glow(x, y, size * 1.1, '#3dff9a', 0.35 * fade); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = fade; }
    const rot = t.rot || 0;
    if (rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); x = 0; y = 0; }
    ctx.font = `900 ${size}px ${FONT}`;
    const edge = TEXT_EDGE[k] || '#150b22';
    const lw = Math.max(3, size * 0.22);
    if (fx) { ctx.fillStyle = edge; ctx.strokeStyle = edge; ctx.lineWidth = lw; ctx.strokeText(t.s, x, y + size * 0.12); }   // 投影
    ctx.lineWidth = lw; ctx.strokeStyle = edge; ctx.strokeText(t.s, x, y);
    if (k === 'crit') {
      const gr = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
      gr.addColorStop(0, '#fff6c2'); gr.addColorStop(0.5, '#ffd54f'); gr.addColorStop(1, '#ff8f1f');
      ctx.fillStyle = gr;
    } else ctx.fillStyle = t.color;
    ctx.fillText(t.s, x, y);
    if (k === 'dmg' || k === 'crit') {            // 字顶上一道细高光
      ctx.save(); ctx.beginPath(); ctx.rect(x - size * 3, y - size, size * 6, size * 0.62); ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillText(t.s, x, y); ctx.restore();
    }
    if (rot) ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/* ---------------- 屏幕外提示：精英 / 首领在画面外时，边缘显示「头像徽章 + 箭头」 ----------------
 * 颜色和敌人外圈描边一致：精英金色、Boss 红色；徽章里是这只敌人的缩略图，越近越大越亮 */
const OFF_COL = { elite: '#ffc846', boss: '#ff3850' };
function drawOffscreen() {
  const Z = G.ZOOM, VW = G.VW, VH = G.VH, p = W.player;
  const list = [];
  for (const e of W.enemies) if (e.d.bar && !e.dead && !e.hidden) list.push({ x: e.x, y: e.y, type: e.type, boss: !!e.d.boss });
  for (const m of W.markers) if (ENEMIES[m.type].bar) list.push({ x: m.x, y: m.y, type: m.type, boss: !!ENEMIES[m.type].boss, spawning: true });
  if (!list.length) return;
  const bars = Math.min(2, W.enemies.filter(e => e.d.bar && !e.dead).length);
  const top = (G.hudBottom || 0) + 26 + bars * 30, bottom = VH - 20 - G.safeBottom;
  const reach = Math.hypot(VW, VH) / Z;                            // 一屏对角线的世界距离，用来衡量「远近」
  for (const it of list) {
    const sx = (it.x - G.cam.x) * Z + VW / 2, sy = (it.y - G.cam.y) * Z + VH / 2;
    const R = it.boss ? 19 : 16, pad = R + 16;                     // 徽章半径 + 箭头长度，整块都留在屏幕里
    if (sx >= 8 && sx <= VW - 8 && sy >= top - 8 && sy <= bottom + 8) continue;
    const cx = VW / 2, cy = (top + bottom) / 2;
    const dx = sx - cx, dy = sy - cy;
    const kx = Math.abs(dx) > 1e-6 ? (VW / 2 - pad) / Math.abs(dx) : Infinity;
    const ky = Math.abs(dy) > 1e-6 ? ((bottom - top) / 2 - pad + 10) / Math.abs(dy) : Infinity;
    const k = Math.min(kx, ky);
    const ax = cx + dx * k, ay = cy + dy * k, a = Math.atan2(dy, dx);
    const near = clamp(1 - (Math.hypot(it.x - p.x, it.y - p.y) - reach * 0.5) / reach, 0, 1);   // 0 = 很远，1 = 就在画面边上
    const s = 0.85 + 0.25 * near, col = it.boss ? OFF_COL.boss : OFF_COL.elite;
    const pulse = 0.5 + 0.5 * Math.sin(W.time * (it.boss ? 7 : 5));
    ctx.save();
    ctx.translate(ax, ay); ctx.scale(s, s);
    ctx.globalAlpha = 0.75 + 0.25 * near;
    // 指向敌人的箭头（徽章外侧）
    ctx.save(); ctx.rotate(a);
    ctx.fillStyle = col; ctx.strokeStyle = 'rgba(12,7,22,0.85)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(R + 11 + pulse * 3, 0); ctx.lineTo(R - 1, -8); ctx.lineTo(R - 1, 8); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
    // 徽章：深色底 + 彩色圈 + 敌人缩略图
    ctx.fillStyle = 'rgba(14,9,26,0.88)'; circ(ctx, 0, 0, R); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = col; circ(ctx, 0, 0, R); ctx.stroke();
    const sp = sprite(it.type);
    if (sp) {
      const S = sp.s, [fx, fy] = S.f[0], d = R * 1.6, q = d / Math.max(S.w, S.h);
      ctx.save(); circ(ctx, 0, 0, R - 1.5); ctx.clip();
      if (it.spawning) ctx.globalAlpha *= 0.55;                    // 还在刷出预警中：半透明
      ctx.drawImage(sp.img, fx, fy, S.w, S.h, -S.w * q / 2, -S.h * q / 2, S.w * q, S.h * q);
      ctx.restore();
    } else {
      ctx.fillStyle = col; circ(ctx, 0, 0, R * 0.45); ctx.fill();
    }
    ctx.restore();
    const ph = (W.time * (it.boss ? 1.6 : 1.2)) % 1;              // 向外扩散的提示圈
    ctx.globalAlpha = 0.55 * (1 - ph); ctx.strokeStyle = col; ctx.lineWidth = 2; circ(ctx, ax, ay, (R + 2 + ph * 14) * s); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/* ---------------- HUD ---------------- */
/* 立体血条：深色槽 + 渐变填充 + 「残影」（刚掉的血先留着再慢慢缩回）+ 顶部高光 */
function hudBar(x, y, w, h, f, c1, c2, bg, ghost) {
  f = clamp(f, 0, 1);
  const r = h / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; rr(ctx, x - 2.5, y - 2.5 + 1.5, w + 5, h + 5, r + 2.5); ctx.fill();
  ctx.fillStyle = bg; rr(ctx, x, y, w, h, r); ctx.fill();
  if (ghost != null && ghost > f) { ctx.fillStyle = 'rgba(255,240,240,0.55)'; rr(ctx, x, y, Math.max(h, w * clamp(ghost, 0, 1)), h, r); ctx.fill(); }
  if (f > 0) {
    const gr = ctx.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    ctx.fillStyle = gr; rr(ctx, x, y, Math.max(h, w * f), h, r); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; rr(ctx, x + 3, y + 1.5, Math.max(0, w * f - 6), h * 0.32, h * 0.16); ctx.fill();
  }
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.14)'; rr(ctx, x, y, w, h, r); ctx.stroke();
}

function hudButton(key, x, y, s, drawIcon, onTap) {
  const pr = isPressed(key), lip = 3;
  ctx.fillStyle = 'rgba(10,6,20,0.75)'; rr(ctx, x, y + lip, s, s - lip, 11); ctx.fill();
  const dy = pr ? lip : 0;
  const gr = ctx.createLinearGradient(0, y + dy, 0, y + dy + s - lip);
  gr.addColorStop(0, pr ? 'rgba(70,56,124,0.95)' : 'rgba(52,40,92,0.88)'); gr.addColorStop(1, 'rgba(30,22,54,0.88)');
  ctx.fillStyle = gr; rr(ctx, x, y + dy, s, s - lip, 11); ctx.fill();
  ctx.strokeStyle = '#6a58a8'; ctx.lineWidth = 1.5; ctx.stroke();
  drawIcon(x + s / 2, y + dy + (s - lip) / 2);
  region(key, x - 4, y - 4, s + 8, s + 8, onTap);
}

const hudFx = { hp: 1, boss: new WeakMap() };                                 // 残影进度（跨帧平滑）
function ghostOf(prev, f, dt) { return f >= prev ? f : Math.max(f, prev - dt * 0.6); }

function drawHUD() {
  const s = run.stats, p = W.player, VW = G.VW, dt = 1 / 60;
  // ---------- 左上：头像 + 血条 / 经验条 / 星屑 ----------
  const x = 12, y = G.safeTop + 10, pr = 25, pcx = x + pr, pcy = y + pr;
  const bw = clamp(VW * 0.44, 140, 250), bx = x + pr * 2 + 8;
  const hpF = p.hp / s.maxHp, low = hpF < 0.3;
  {                                                               // 头像：角色主色圆底 + 角色上半身
    const ch = run.char;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; circ(ctx, pcx, pcy + 2, pr + 2); ctx.fill();
    const gr = ctx.createRadialGradient(pcx, pcy - 6, 2, pcx, pcy, pr);
    gr.addColorStop(0, ch.color + 'aa'); gr.addColorStop(1, '#1a1430');
    ctx.fillStyle = gr; circ(ctx, pcx, pcy, pr); ctx.fill();
    ctx.save(); circ(ctx, pcx, pcy, pr - 1); ctx.clip();
    const sp = sprite(ch.id);
    if (sp) {                                                     // 精灵：按图像实际边框居中，取头部 + 上半身
      const S = sp.s, hgt = pr * 1.75, sc = hgt / S.h * S.k, k = sc / S.k;
      const ox = pcx - (S.w / 2 - S.ax) * k, oy = pcy + hgt * 0.06 - (S.h / 2 - S.ay) * k;   // 整个角色放进圆里，略微偏下
      drawFrame(ctx, sp, frameIndex(false, W.time, 0), ox, oy, sc, false, p.hurtT > 0 ? 0.55 : 0);
    } else {
      ctx.translate(pcx, pcy + 14); ctx.scale(0.95, 0.95);
      drawRobot(ctx, ch, { face: 1, t: W.time, hurt: p.hurtT > 0 });
    }
    ctx.restore();
    ctx.lineWidth = 2.5; ctx.strokeStyle = low ? `rgba(255,77,109,${0.6 + 0.4 * Math.sin(W.time * 10)})` : ch.color; circ(ctx, pcx, pcy, pr); ctx.stroke();
    // 等级徽章（头像右下）
    const lv = String(run.level);
    ctx.font = `900 11px ${FONT}`;
    const tw = Math.max(20, ctx.measureText(lv).width + 10), lx = pcx + pr - tw + 6, ly = pcy + pr - 9;
    ctx.fillStyle = '#3a2200'; rr(ctx, lx, ly + 1.5, tw, 16, 8); ctx.fill();
    const lg = ctx.createLinearGradient(0, ly, 0, ly + 16); lg.addColorStop(0, '#ffe08f'); lg.addColorStop(1, '#f0a53a');
    ctx.fillStyle = lg; rr(ctx, lx, ly, tw, 16, 8); ctx.fill();
    ctx.fillStyle = '#3a2200'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(lv, lx + tw / 2, ly + 8.5);
  }
  hudFx.hp = ghostOf(hudFx.hp, hpF, dt);
  const hy = y + 4;
  hudBar(bx, hy, bw, 20, hpF, low ? '#ff8099' : '#ff6b81', low ? '#d4183f' : '#e0284f', '#3a1020', hudFx.hp);
  if (low) { ctx.globalAlpha = 0.25 + 0.25 * Math.sin(W.time * 10); ctx.fillStyle = '#ff4d6d'; rr(ctx, bx, hy, bw, 20, 10); ctx.fill(); ctx.globalAlpha = 1; }
  textStroke(`${Math.max(0, Math.ceil(p.hp))} / ${s.maxHp}`, bx + bw / 2, hy + 10.5, 13, '#ffffff', 'center', 900, 3.5);
  const need = xpForLevel(run.level);
  hudBar(bx, hy + 27, bw, 8, run.xp / need, '#8affc4', '#2bd47f', '#10301f');
  // 星屑胶囊
  {
    ctx.font = `900 16px ${FONT}`;
    const ds = String(run.stardust), tw = ctx.measureText(ds).width, px0 = bx, py0 = hy + 42, ph = 22, pw = tw + 34;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; rr(ctx, px0, py0 + 1.5, pw, ph, ph / 2); ctx.fill();
    ctx.fillStyle = 'rgba(6,30,32,0.82)'; rr(ctx, px0, py0, pw, ph, ph / 2); ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(86,240,210,0.5)'; ctx.stroke();
    dustIcon(px0 + 12, py0 + ph / 2, 9.5);
    G.hudAnchor = { dust: { x: px0 + 12, y: py0 + ph / 2, w: pw } };
    textStroke(ds, px0 + 22, py0 + ph / 2 + 0.5, 16, '#c8fff3', 'left', 900, 3);
    for (let i = 0; i < p.shield; i++) {                            // 护盾：青色六边形
      const sx = px0 + pw + 12 + i * 15, sy = py0 + ph / 2;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + Math.PI / 6; ctx.lineTo(sx + Math.cos(a) * 6.5, sy + Math.sin(a) * 6.5); }
      ctx.closePath(); ctx.fillStyle = '#80deea'; ctx.fill(); ctx.strokeStyle = '#0d3f44'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    if (run.pendingLevels > 0) {                                  // 待选升级
      const lx = px0 + pw + 6 + (p.shield > 0 ? p.shield * 15 + 6 : 0), t2 = `升级 ×${run.pendingLevels}`;
      ctx.font = `900 11px ${FONT}`;
      const w2 = ctx.measureText(t2).width + 14, bob = Math.sin(W.time * 6) * 1.5;
      ctx.fillStyle = 'rgba(43,212,127,0.9)'; rr(ctx, lx, py0 + 2 + bob, w2, 18, 9); ctx.fill();
      ctx.fillStyle = '#062019'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t2, lx + w2 / 2, py0 + 11.5 + bob);
    }
  }
  const leftBottom = hy + 70;

  // ---------- 右上：暂停 / 静音按钮（避开小游戏胶囊），下面是波次和倒计时圆环 ----------
  const mb = G.menuBtn;
  const ry = mb ? mb.bottom + 8 : G.safeTop + 10;
  const bs = 38, bx1 = VW - 12 - bs, bx2 = bx1 - 8 - bs;
  if (G.state === 'playing') {
    hudButton('hud-pause', bx1, ry, bs, (cx, cy) => {
      ctx.fillStyle = '#f1ecff'; rr(ctx, cx - 6.5, cy - 8, 4.5, 16, 1.5); ctx.fill(); rr(ctx, cx + 2, cy - 8, 4.5, 16, 1.5); ctx.fill();
    }, () => pauseGame());
    hudButton('hud-mute', bx2, ry, bs, (cx, cy) => icon(Sfx.isMuted() ? 'ui:mute' : 'ui:sound', cx, cy, 24), () => Sfx.toggle());
  }
  const rx = VW - 12;
  const ringR = 26, rcx = rx - ringR, rcy = ry + bs + 10 + ringR;
  {
    // 波次标签
    const wt = run.endless ? `无尽 ${run.wave}` : `第 ${run.wave}/${MAX_WAVE} 波`;
    ctx.font = `800 12px ${FONT}`;
    const ww = ctx.measureText(wt).width + 16, wx = Math.min(rx - ww, rcx - ww / 2), wy = rcy + ringR + 7;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; rr(ctx, wx, wy + 1.5, ww, 20, 10); ctx.fill();
    ctx.fillStyle = run.endless ? 'rgba(120,40,110,0.85)' : 'rgba(40,30,76,0.85)'; rr(ctx, wx, wy, ww, 20, 10); ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = run.endless ? '#ffb3f3' : '#6a58a8'; ctx.stroke();
    ctx.fillStyle = run.endless ? '#ffd6f8' : '#e3dcff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(wt, wx + ww / 2, wy + 10.5);
    // 倒计时圆环
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; circ(ctx, rcx, rcy + 2, ringR + 3); ctx.fill();
    ctx.fillStyle = 'rgba(24,18,42,0.88)'; circ(ctx, rcx, rcy, ringR); ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.08)'; circ(ctx, rcx, rcy, ringR - 4); ctx.stroke();
    if (W.timer === Infinity) {
      const pulse = 0.5 + 0.5 * Math.sin(W.time * 5);
      ctx.strokeStyle = `rgba(255,107,214,${0.5 + 0.5 * pulse})`; circ(ctx, rcx, rcy, ringR - 4); ctx.stroke();
      textStroke('首领', rcx, rcy + 1, 14, '#ff9be6', 'center', 900, 3);
    } else {
      const tt = Math.max(0, Math.ceil(W.timer)), f = clamp(W.timer / waveDuration(run.wave), 0, 1), warn = tt <= 5 && !W.ending;
      ctx.strokeStyle = warn ? '#ff5c7a' : '#56f0d2'; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(rcx, rcy, ringR - 4, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke(); ctx.lineCap = 'butt';
      const sc = warn ? 1 + 0.15 * Math.max(0, Math.sin((W.timer % 1) * Math.PI)) : 1;
      textStroke(String(tt), rcx, rcy + 1, 20 * sc, warn ? '#ff8099' : '#ffffff', 'center', 900, 4);
    }
  }
  const rightBottom = rcy + ringR + 31;
  G.hudAnchor.ring = { x: rcx, y: rcy, r: ringR };
  G.hudBottom = Math.max(leftBottom, rightBottom);

  // ---------- 精英 / 首领血条 ----------
  let i = 0;
  for (const e of W.enemies) {
    if (!e.d.bar || e.dead) continue;
    const w = Math.min(480, VW - 48), ebx = VW / 2 - w / 2, eby = G.hudBottom + 22 + i * 34;
    const boss = e.d.boss, f = e.hp / e.maxHp;
    const gh = ghostOf(hudFx.boss.has(e) ? hudFx.boss.get(e) : f, f, dt);
    hudFx.boss.set(e, gh);
    hudBar(ebx, eby, w, 12, f, boss ? '#f07cff' : '#ffe27a', boss ? '#a020c8' : '#e0a020', '#24122e', gh);
    // 名牌：居中压在血条上沿
    ctx.font = `900 12px ${FONT}`;
    const nm = e.d.name, nw = ctx.measureText(nm).width + 20, nx = VW / 2 - nw / 2, ny = eby - 15;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; rr(ctx, nx, ny + 1.5, nw, 18, 9); ctx.fill();
    ctx.fillStyle = boss ? '#4a1452' : '#4a3610'; rr(ctx, nx, ny, nw, 18, 9); ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = boss ? '#f07cff' : '#ffd740'; ctx.stroke();
    ctx.fillStyle = boss ? '#ffd6f8' : '#fff1c4'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(nm, VW / 2, ny + 9.5);
    textStroke(`${Math.ceil(f * 100)}%`, ebx + w - 4, eby + 6.5, 10, '#ffffff', 'right', 900, 3);
    if (++i >= 2) break;
  }
  // ---------- 中央横幅：深色飘带 + 渐变大字 ----------
  if (W.banner) {
    const b = W.banner, a = Math.min(1, b.t * 2.5), by = G.VH * 0.34, fs = Math.min(46, VW / 8.5);
    ctx.globalAlpha = a * 0.75;
    const rg = ctx.createLinearGradient(0, 0, VW, 0);
    rg.addColorStop(0, 'rgba(12,7,26,0)'); rg.addColorStop(0.2, 'rgba(12,7,26,0.85)'); rg.addColorStop(0.8, 'rgba(12,7,26,0.85)'); rg.addColorStop(1, 'rgba(12,7,26,0)');
    const bh = fs * 1.5 + (b.sub ? 30 : 0);
    ctx.fillStyle = rg; ctx.fillRect(0, by - fs * 0.85, VW, bh);
    ctx.fillStyle = 'rgba(255,209,102,0.5)'; ctx.fillRect(VW * 0.15, by - fs * 0.85, VW * 0.7, 1.5); ctx.fillRect(VW * 0.15, by - fs * 0.85 + bh, VW * 0.7, 1.5);
    ctx.globalAlpha = a;
    ctx.font = `900 ${Math.round(fs)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = '#1a0f33'; ctx.strokeText(b.text, VW / 2, by);
    const tg = ctx.createLinearGradient(0, by - fs / 2, 0, by + fs / 2);
    tg.addColorStop(0, '#ffffff'); tg.addColorStop(0.55, '#fff1c4'); tg.addColorStop(1, '#ffc35c');
    ctx.fillStyle = tg; ctx.fillText(b.text, VW / 2, by);
    if (b.sub) textStroke(b.sub, VW / 2, by + fs * 0.85, Math.min(20, VW / 18), '#ffd166', 'center', 800);
    ctx.globalAlpha = 1;
  }
}

function drawJoystick() {
  const j = G.joy;
  if (!j.active || G.state !== 'playing') return;
  const R = 52, kx = j.ox + j.dx * R, ky = j.oy + j.dy * R, m = Math.hypot(j.dx, j.dy);
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = 'rgba(12,8,26,0.55)'; circ(ctx, j.ox, j.oy, R + 6); ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(160,140,230,0.7)'; circ(ctx, j.ox, j.oy, R); ctx.stroke();
  if (m > 0.2) {                                                  // 方向指示：外圈上的亮弧
    const a = Math.atan2(j.dy, j.dx);
    ctx.globalAlpha = 0.85; ctx.lineWidth = 5; ctx.strokeStyle = '#56f0d2'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(j.ox, j.oy, R, a - 0.45, a + 0.45); ctx.stroke(); ctx.lineCap = 'butt';
  }
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; circ(ctx, kx, ky + 3, 22); ctx.fill();
  const gr = ctx.createRadialGradient(kx - 6, ky - 7, 2, kx, ky, 22);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#b9aee6');
  ctx.fillStyle = gr; circ(ctx, kx, ky, 22); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(60,44,110,0.8)'; ctx.stroke();
  ctx.globalAlpha = 1;
}

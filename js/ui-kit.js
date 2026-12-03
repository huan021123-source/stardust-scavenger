/* =========================================================
 *  星屑拾荒者 · 画布界面基础件
 *  即时模式：每帧重新绘制界面，同时登记可点击区域（按 key 匹配按下与抬起）。
 * ========================================================= */
import { G } from './state.js';
import { FONT, createOffscreenCanvas } from './platform.js';
import { rr } from './util.js';
import { drawIcon } from './icons.js';

export const C = {
  text: '#f1ecff', muted: '#9d93c2', pos: '#7cffb2', neg: '#ff6b81', spec: '#ffe7a3', gold: '#ffd166',
  accent: '#56f0d2', pink: '#ff5fa2', soft: '#cfe0ff',
  panel: 'rgba(24,18,42,0.97)', panel2: '#1a1430', deep: '#120d24', line: '#3a2f63', line2: '#57478f',
};

export function font(size, weight = 700) { return `${weight} ${Math.round(size)}px ${FONT}`; }

/* ---------- 点击区域 ---------- */
const regions = [];
let pressed = null;
const inside = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

export function beginUIFrame() { regions.length = 0; }
export function region(key, x, y, w, h, onTap) { regions.push({ key, x, y, w, h, onTap }); }
export function isPressed(key) { return !!pressed && pressed.key === key && pressed.inside; }

/* 按下：命中最上层（最后登记）的区域就返回 true，表示被界面接住 */
export function uiDown(id, x, y) {
  for (let i = regions.length - 1; i >= 0; i--) {
    const r = regions[i];
    if (inside(r, x, y)) { pressed = { key: r.key, id, inside: true }; return true; }
  }
  return false;
}
export function uiMove(id, x, y) {
  if (!pressed || pressed.id !== id) return;
  const r = regions.find(q => q.key === pressed.key);
  pressed.inside = !!r && inside(r, x, y);
}
export function uiUp(id, x, y) {
  if (!pressed || pressed.id !== id) return false;
  const key = pressed.key;
  pressed = null;
  for (let i = regions.length - 1; i >= 0; i--) {
    const r = regions[i];
    if (r.key === key) { if (inside(r, x, y) && r.onTap) r.onTap(); return true; }
  }
  return true;
}

/* ---------- 文字 ---------- */
export function text(s, x, y, size, color, align = 'left', weight = 700) {
  const g = G.ctx;
  g.font = font(size, weight);
  g.textAlign = align; g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(s, x, y);
}
export function textStroke(s, x, y, size, color, align = 'left', weight = 800, lw = 4) {
  const g = G.ctx;
  g.font = font(size, weight);
  g.textAlign = align; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = 'rgba(12,7,22,0.88)';
  g.strokeText(s, x, y);
  g.fillStyle = color;
  g.fillText(s, x, y);
}
export function measure(s, size, weight = 700) { const g = G.ctx; g.font = font(size, weight); return g.measureText(s).width; }

/* 按字符折行（中文友好）：标点不放在行首 */
const NO_LINE_START = '，。、；：！？）」』】》…·,.;:!?)%';
export function wrap(s, maxW, size, weight = 400) {
  const g = G.ctx;
  g.font = font(size, weight);
  const lines = [];
  let cur = '';
  for (const ch of s) {
    if (ch === '\n') { lines.push(cur); cur = ''; continue; }
    const t = cur + ch;
    if (cur && g.measureText(t).width > maxW && !NO_LINE_START.includes(ch)) { lines.push(cur); cur = ch; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

/* 多色一行：segs = [[文字, 颜色], ...]，超宽时截断加省略号 */
export function segLine(segs, x, y, size, maxW = Infinity, weight = 400) {
  const g = G.ctx;
  g.font = font(size, weight);
  g.textAlign = 'left'; g.textBaseline = 'middle';
  let cx = x;
  for (const [s0, c] of segs) {
    if (!s0) continue;
    let s = s0;
    const w = g.measureText(s).width;
    if (cx + w - x > maxW) {
      while (s.length > 0 && cx + g.measureText(s + '…').width - x > maxW) s = s.slice(0, -1);
      g.fillStyle = c;
      g.fillText(s + '…', cx, y);
      return maxW;
    }
    g.fillStyle = c;
    g.fillText(s, cx, y);
    cx += w;
  }
  return cx - x;
}

/* ---------- 图形 ---------- */
/* 星屑晶体：四个切面不同明暗 + 深色描边 + 高光，只画一次缓存成贴图（宽 : 高 = 20 : 28） */
let gem = null;
export function gemTex() {
  if (gem) return gem;
  const S = 4;                                   // 画成 4 倍，缩小显示时边缘干净
  gem = createOffscreenCanvas(24 * S, 32 * S);
  const g = gem.getContext('2d');
  g.translate(12 * S, 16 * S); g.scale(S, S);
  const T = [0, -14], L = [-10, -4], R = [10, -4], B = [0, 14], M = [1.5, -3];
  const face = (pts, c) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) g.lineTo(q[0], q[1]); g.closePath(); g.fillStyle = c; g.fill(); };
  g.lineJoin = 'round';
  g.beginPath(); g.moveTo(T[0], T[1]); g.lineTo(R[0], R[1]); g.lineTo(B[0], B[1]); g.lineTo(L[0], L[1]); g.closePath();
  g.lineWidth = 3.2; g.strokeStyle = '#0d3f44'; g.stroke();
  face([T, L, M], '#c9fff2'); face([T, M, R], '#6ff5da');
  face([L, M, B], '#35cdb3'); face([M, R, B], '#1b958d');
  g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 0.8;
  g.beginPath(); g.moveTo(L[0], L[1]); g.lineTo(M[0], M[1]); g.lineTo(R[0], R[1]); g.moveTo(M[0], M[1]); g.lineTo(B[0], B[1]); g.stroke();
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(-1.5, -11); g.lineTo(-6.5, -4.5); g.lineTo(-4.2, -4.5); g.closePath(); g.fill();
  return gem;
}
/* 以 (x, y) 为中心、高 s*1.4 画一颗星屑（s 与旧版方块边长相当） */
export function drawGem(g, x, y, s, rot = 0) {
  const h = s * 1.55, w = h * 24 / 32;
  if (rot) { g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(gemTex(), -w / 2, -h / 2, w, h); g.restore(); }
  else g.drawImage(gemTex(), x - w / 2, y - h / 2, w, h);
}
export function dustIcon(x, y, s) { drawGem(G.ctx, x, y, s * 1.05); }
export function panel(x, y, w, h, o = {}) {
  const g = G.ctx;
  g.fillStyle = o.fill || C.panel;
  rr(g, x, y, w, h, o.r != null ? o.r : 14); g.fill();
  g.lineWidth = o.lw || 1.5; g.strokeStyle = o.stroke || C.line; g.stroke();
}
/* 星屑余额胶囊：右对齐到 rx，返回宽度 */
export function dustPill(rx, cy, n, size = 20) {
  const g = G.ctx, s = String(n), tw = measure(s, size, 900), h = size + 14, w = tw + size * 1.3 + 22, x = rx - w;
  g.fillStyle = 'rgba(6,30,32,0.75)'; rr(g, x, cy - h / 2, w, h, h / 2); g.fill();
  g.lineWidth = 1.5; g.strokeStyle = 'rgba(86,240,210,0.55)'; g.stroke();
  dustIcon(x + 8 + size * 0.5, cy, size * 0.6);
  text(s, rx - 12, cy + 1, size, '#c8fff3', 'right', 900);
  return w;
}
export function overlay(a = 0.78) { const g = G.ctx; g.fillStyle = `rgba(8,5,18,${a})`; g.fillRect(0, 0, G.VW, G.VH); }
/* 画图标（key 见 icons.js），(x, y) 为中心 */
export function icon(key, x, y, size, tier) { drawIcon(G.ctx, key, x, y, size, tier); }

/* 按钮：o.kind = primary | gold | normal | danger | on；o.icon 左侧图标；o.price 显示星屑价格；o.dim 变暗但仍可点 */
export function button(key, x, y, w, h, label, o = {}, onTap) {
  const g = G.ctx, pr = isPressed(key), kind = o.kind || 'normal';
  const r = o.r != null ? o.r : 10, lip = Math.min(4, h * 0.09);     // 玩具感：按钮底下有一道厚边，按下时整体压下去
  g.save();
  g.globalAlpha = o.dim ? 0.5 : 1;
  g.fillStyle = kind === 'primary' ? '#12806f' : kind === 'gold' ? '#9a5a12' : kind === 'on' ? '#1f9c86' : kind === 'danger' ? '#4a1830' : '#120c22';
  rr(g, x, y + lip, w, h - lip, r); g.fill();
  const dy = pr ? lip : 0, fh = h - lip;
  g.translate(0, dy);
  if (kind === 'primary') {
    const gr = g.createLinearGradient(0, y, 0, y + fh);
    gr.addColorStop(0, pr ? '#5fe6cc' : '#7dfbe2'); gr.addColorStop(1, '#2cc9ac');
    g.fillStyle = gr;
  } else if (kind === 'gold') {
    const gr = g.createLinearGradient(0, y, 0, y + fh);
    gr.addColorStop(0, pr ? '#f5cd72' : '#ffe08f'); gr.addColorStop(1, '#f0a53a');
    g.fillStyle = gr;
  } else if (kind === 'on') g.fillStyle = C.accent;
  else {
    const gr = g.createLinearGradient(0, y, 0, y + fh);
    gr.addColorStop(0, pr ? '#3d3070' : '#33285c'); gr.addColorStop(1, pr ? '#2c2254' : '#221a3e');
    g.fillStyle = gr;
  }
  rr(g, x, y, w, fh, r); g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = kind === 'primary' ? '#b5fff0' : kind === 'gold' ? '#fff0c4' : kind === 'danger' ? '#a04563' : kind === 'on' ? '#a8fff0' : C.line2;
  g.stroke();
  g.save(); rr(g, x, y, w, fh, r); g.clip();                          // 上半部高光
  g.fillStyle = kind === 'primary' || kind === 'on' || kind === 'gold' ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.06)';
  rr(g, x + 3, y + 2, w - 6, fh * 0.42, Math.max(2, r - 3)); g.fill();
  g.restore();
  h = fh;
  const col = kind === 'primary' || kind === 'on' ? '#062019' : kind === 'gold' ? '#3a2200' : (o.color || C.text);
  const size = o.size || 15, cy = y + h / 2, gap = 6;
  // 依次排列：图标 / 文字 / 星屑价格，整体水平居中
  g.font = font(size, 800);
  const isz = o.icon ? Math.round(size * (o.iconScale || 1.35)) : 0;
  const lw = label ? g.measureText(label).width : 0;
  const ps = o.price != null ? String(o.price) : '';
  const dw = size * 0.7 + 4, pw = ps ? dw + g.measureText(ps).width : 0;
  const parts = [isz, lw, pw].filter(v => v > 0);
  let sx = x + w / 2 - (parts.reduce((a, b) => a + b, 0) + gap * (parts.length - 1)) / 2;
  if (isz) { icon(o.icon, sx + isz / 2, cy, isz); sx += isz + gap; }
  if (lw) { text(label, sx, cy + 0.5, size, col, 'left', 800); sx += lw + gap; }
  if (pw) { dustIcon(sx + size * 0.32, cy, size * 0.52); text(ps, sx + dw, cy + 0.5, size, col, 'left', 800); }
  if (o.draw) o.draw(x, y, w, h, col);
  g.restore();
  if (onTap) region(key, x, y, w, h + lip, onTap);
}

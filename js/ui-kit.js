/* =========================================================
 *  星屑拾荒者 · 画布界面基础件
 *  即时模式：每帧重新绘制界面，同时登记可点击区域（按 key 匹配按下与抬起）。
 * ========================================================= */
import { G } from './state.js';
import { FONT } from './platform.js';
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
export function dustIcon(x, y, s) {
  const g = G.ctx;
  g.save();
  g.translate(x, y); g.rotate(Math.PI / 4);
  g.fillStyle = '#56f0d2'; g.fillRect(-s / 2, -s / 2, s, s);
  g.fillStyle = '#e3fff9'; g.fillRect(-s / 2, -s / 2, s / 2, s / 2);
  g.restore();
}
export function panel(x, y, w, h, o = {}) {
  const g = G.ctx;
  g.fillStyle = o.fill || C.panel;
  rr(g, x, y, w, h, o.r != null ? o.r : 14); g.fill();
  g.lineWidth = o.lw || 1.5; g.strokeStyle = o.stroke || C.line; g.stroke();
}
export function overlay(a = 0.78) { const g = G.ctx; g.fillStyle = `rgba(8,5,18,${a})`; g.fillRect(0, 0, G.VW, G.VH); }
/* 画图标（key 见 icons.js），(x, y) 为中心 */
export function icon(key, x, y, size, tier) { drawIcon(G.ctx, key, x, y, size, tier); }

/* 按钮：o.kind = primary | normal | danger | on；o.icon 左侧图标；o.price 显示星屑价格；o.dim 变暗但仍可点 */
export function button(key, x, y, w, h, label, o = {}, onTap) {
  const g = G.ctx, pr = isPressed(key), kind = o.kind || 'normal';
  g.save();
  if (pr) g.translate(0, 1.5);
  g.globalAlpha = o.dim ? 0.5 : 1;
  if (kind === 'primary') {
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, pr ? '#58e0c6' : '#6ff7dc'); gr.addColorStop(1, '#24c2a6');
    g.fillStyle = gr;
  } else if (kind === 'on') g.fillStyle = C.accent;
  else g.fillStyle = pr ? '#3a2d6a' : '#261d42';
  rr(g, x, y, w, h, o.r != null ? o.r : 10); g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = kind === 'primary' ? '#9ffbe9' : kind === 'danger' ? '#a04563' : kind === 'on' ? C.accent : C.line2;
  g.stroke();
  const col = kind === 'primary' || kind === 'on' ? '#062019' : (o.color || C.text);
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
  if (onTap) region(key, x, y, w, h, onTap);
}

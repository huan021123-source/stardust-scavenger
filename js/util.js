/* =========================================================
 *  星屑拾荒者 · 通用工具函数
 * ========================================================= */
export const TAU = Math.PI * 2;
export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const pick = arr => arr[(Math.random() * arr.length) | 0];
export const tierVal = (v, t) => (Array.isArray(v) ? v[t] : v);

export function d2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }

export function weightedPick(list) {
  let total = 0;
  for (const e of list) total += e[1];
  let r = Math.random() * total;
  for (const e of list) { r -= e[1]; if (r <= 0) return e[0]; }
  return list[list.length - 1][0];
}

export function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
export function lerpAngle(a, b, t) { return a + angDiff(a, b) * t; }

export function segDist2(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
  let t = l2 > 0 ? ((px - ax) * vx + (py - ay) * vy) / l2 : 0;
  t = clamp(t, 0, 1);
  const cx = ax + vx * t - px, cy = ay + vy * t - py;
  return cx * cx + cy * cy;
}

export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---- 画布路径 ---- */
export function rr(g, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
export function circ(g, x, y, r) { g.beginPath(); g.arc(x, y, Math.max(0.1, r), 0, TAU); }

/* 椭圆：部分小游戏机型的画布可能没有 ellipse，这里做兼容（只追加路径，不 beginPath） */
export function ell(g, x, y, rx, ry, rot = 0, a0 = 0, a1 = TAU) {
  rx = Math.max(0.1, rx); ry = Math.max(0.1, ry);
  if (g.ellipse) { g.ellipse(x, y, rx, ry, rot, a0, a1); return; }
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry); g.arc(0, 0, 1, a0, a1); g.restore();
}

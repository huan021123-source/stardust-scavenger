/* =========================================================
 *  星屑拾荒者 · 原创矢量图标
 *  所有图标都用代码绘制（100×100 设计坐标），启动后一次性画进一张图集，
 *  之后按需缩放贴图。没有图片文件，各机型显示一致。
 *  图标 key：武器 'w:<id>'、道具 'i:<id>'、属性 's:<key>'、界面 'ui:<name>'
 * ========================================================= */
import { WEAPONS, ITEMS, STAT_DEFS } from './data.js';
import { createOffscreenCanvas } from './platform.js';
import { TAU, rr, ell } from './util.js';
import { weaponSprite, drawWeaponIcon } from './sprites.js';

const OL = '#1b1430';                                   // 描边色
const M1 = '#e3e9ef', M2 = '#aab6c4', M3 = '#6f7c8c';   // 金属色（亮 / 中 / 暗）
let g = null;                                           // 当前绘制的上下文

/* ---------------- 绘制小工具 ---------------- */
function F(fill, lw = 5) {               // 填充 + 深色描边
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (lw) { g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = lw; g.strokeStyle = OL; g.stroke(); }
}
function FL(fill) { g.fillStyle = fill; g.fill(); }
function P(...a) { g.beginPath(); g.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.closePath(); }
function C(x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
function R(x, y, w, h, r = 4) { rr(g, x, y, w, h, r); }
function E(x, y, rx, ry, rot = 0) { g.beginPath(); ell(g, x, y, rx, ry, rot); }
function stroke2(w, col) {               // 给当前路径画"带描边的粗线"
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = OL; g.lineWidth = w + 10; g.stroke();
  g.strokeStyle = col; g.lineWidth = w; g.stroke();
}
function LS(segs, w, col) {              // 多条带描边的粗线（先统一描边，再统一上色，交叉处干净）
  g.beginPath();
  for (const s of segs) { g.moveTo(s[0], s[1]); for (let i = 2; i < s.length; i += 2) g.lineTo(s[i], s[i + 1]); }
  stroke2(w, col);
}
function L(x1, y1, x2, y2, w, col) { LS([[x1, y1, x2, y2]], w, col); }
function LN(x1, y1, x2, y2, w, col) {    // 不带描边的细线
  g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
  g.strokeStyle = col; g.lineWidth = w; g.stroke();
}
function HL(x, y, rx, ry, rot = 0, a = 0.38) {   // 高光
  g.save(); g.globalAlpha = a; g.fillStyle = '#ffffff'; g.beginPath(); ell(g, x, y, rx, ry, rot); g.fill(); g.restore();
}
function multi(paths, col) {             // 几个形状合成一个整体：先画全部描边，再画全部填充
  for (const p of paths) { p(); g.lineJoin = 'round'; g.strokeStyle = OL; g.lineWidth = 10; g.stroke(); }
  for (const p of paths) { p(); g.fillStyle = col; g.fill(); }
}
function glow(cx, cy, r, col) {
  const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
  gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
}
function heart(cx, cy, s) {
  g.beginPath();
  g.moveTo(cx, cy + s * 0.9);
  g.bezierCurveTo(cx - s * 1.4, cy + s * 0.05, cx - s * 0.75, cy - s * 1.0, cx, cy - s * 0.35);
  g.bezierCurveTo(cx + s * 0.75, cy - s * 1.0, cx + s * 1.4, cy + s * 0.05, cx, cy + s * 0.9);
  g.closePath();
}
function drop(x, y, r) {                 // 水滴：(x, y) 是圆底中心
  g.beginPath();
  g.moveTo(x, y - r * 1.8);
  g.bezierCurveTo(x + r * 1.4, y - r * 0.5, x + r, y + r, x, y + r);
  g.bezierCurveTo(x - r, y + r, x - r * 1.4, y - r * 0.5, x, y - r * 1.8);
  g.closePath();
}
function star(cx, cy, r1, r2, n, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1, a = rot + i * Math.PI / n;
    const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
    if (i) g.lineTo(px, py); else g.moveTo(px, py);
  }
  g.closePath();
}
function shield(cx, top, w, h) {
  g.beginPath();
  g.moveTo(cx, top);
  g.lineTo(cx + w / 2, top + h * 0.14);
  g.lineTo(cx + w / 2 - 3, top + h * 0.5);
  g.quadraticCurveTo(cx + w * 0.38, top + h * 0.86, cx, top + h);
  g.quadraticCurveTo(cx - w * 0.38, top + h * 0.86, cx - w / 2 + 3, top + h * 0.5);
  g.lineTo(cx - w / 2, top + h * 0.14);
  g.closePath();
}
function hex(cx, cy, r) {
  g.beginPath();
  for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + i * Math.PI / 3; const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
  g.closePath();
}
function gear(cx, cy, ro, ri, n) {
  g.beginPath();
  const s = TAU / n;
  for (let i = 0; i < n; i++) {
    const a = i * s;
    const pts = [[ri, a], [ro, a + s * 0.12], [ro, a + s * 0.42], [ri, a + s * 0.55]];
    pts.forEach(([r, b], k) => { const px = cx + Math.cos(b) * r, py = cy + Math.sin(b) * r; if (i === 0 && k === 0) g.moveTo(px, py); else g.lineTo(px, py); });
  }
  g.closePath();
}
function speaker() {
  R(14, 38, 18, 24, 3); F('#f1ecff');
  P(30, 38, 50, 20, 50, 80, 30, 62); F('#f1ecff');
}

/* ---------------- 图标定义 ---------------- */
const DRAW = {
  /* ===== 武器 ===== */
  'w:wrench'() {
    L(24, 78, 60, 42, 12, M2);
    C(66, 34, 19); F(M1);
    C(74, 25, 8); FL(OL);
    C(24, 78, 4); FL(M3);
    HL(58, 31, 7, 4, -0.7);
  },
  'w:chainsaw'() {
    R(18, 24, 22, 16, 7); F(M3);
    R(44, 42, 46, 22, 11); F(M1);
    for (let i = 0; i < 6; i++) { P(48 + i * 7, 43, 51.5 + i * 7, 35, 55 + i * 7, 43); F('#ffffff', 3); }
    R(12, 34, 38, 34, 9); F('#ff9a3d');
    C(30, 51, 6); FL(OL);
    HL(24, 41, 9, 3);
  },
  'w:hammer'() {
    L(26, 82, 54, 48, 10, '#b98a5e');
    g.save(); g.translate(62, 38); g.rotate(-Math.PI / 4);
    R(-26, -14, 52, 28, 6); F('#ff8a65');
    R(-26, -14, 11, 28, 4); F(M1, 4);
    R(15, -14, 11, 28, 4); F(M1, 4);
    g.restore();
    HL(58, 30, 6, 3, -0.8);
  },
  'w:blade'() {
    L(22, 80, 34, 68, 10, '#4a3f60');
    P(34, 60, 86, 12, 44, 70); F('#80d8ff');
    LN(41, 63, 78, 22, 3, 'rgba(255,255,255,0.75)');
    L(26, 58, 46, 78, 6, '#b57bff');
  },
  'w:harpoon'() {
    L(16, 86, 60, 42, 6, '#b39b74');
    g.save(); g.translate(62, 40); g.rotate(-Math.PI / 4);
    LS([[0, -14, 0, 14], [0, 0, 30, 0], [0, -14, 22, -14], [0, 14, 22, 14]], 6, '#a5d6a7');
    P(30, -7, 40, 0, 30, 7); F('#a5d6a7', 4);
    P(22, -20, 30, -14, 22, -8); F('#a5d6a7', 4);
    P(22, 8, 30, 14, 22, 20); F('#a5d6a7', 4);
    g.restore();
  },
  'w:nailgun'() {
    P(30, 56, 44, 56, 40, 84, 26, 84); F(M3);
    R(62, 40, 26, 12, 3); F(M2);
    R(14, 34, 54, 26, 8); F('#ffd54f');
    R(20, 40, 18, 6, 3); FL('rgba(255,255,255,0.45)');
    C(54, 47, 5); F('#ff9a3d', 3);
  },
  'w:arc'() {
    P(28, 56, 42, 56, 38, 84, 22, 84); F(M3);
    R(60, 38, 22, 18, 5); F('#82b1ff');
    LN(67, 40, 67, 54, 2, '#e3f2ff'); LN(75, 40, 75, 54, 2, '#e3f2ff');
    R(14, 34, 52, 24, 8); F('#4fc3f7');
    P(70, 8, 56, 30, 66, 30, 58, 48, 82, 22, 71, 22, 80, 8); F('#ffe066', 4);
  },
  'w:shotgun'() {
    L(12, 70, 34, 58, 12, '#b98a5e');
    R(32, 40, 56, 9, 4); F(M2);
    R(32, 51, 56, 9, 4); F(M2);
    R(26, 42, 24, 20, 5); F('#6d4c2f');
    for (const [x, y] of [[70, 24], [80, 28], [89, 34]]) { C(x, y, 4); F('#ffab91', 3); }
  },
  'w:railgun'() {
    g.save(); g.translate(50, 52); g.rotate(-0.7);
    R(-40, -15, 82, 9, 3); F(M2);
    R(-40, 6, 82, 9, 3); F(M2);
    LN(-34, 0, 42, 0, 7, '#ea80fc');
    LN(-34, 0, 42, 0, 2.5, '#ffffff');
    R(-42, -18, 20, 36, 6); F(M3);
    g.restore();
  },
  'w:rocket'() {
    C(16, 74, 7); F('#ffb74d', 3);
    C(24, 82, 5); F('#ffd54f', 3);
    g.save(); g.translate(52, 50); g.rotate(-0.55);
    R(-36, -11, 60, 22, 6); F('#7d8f62');
    R(-40, -13, 10, 26, 3); F(M3);
    P(24, -10, 42, 0, 24, 10); F('#ff7043', 4);
    R(-10, -11, 6, 22, 2); FL('rgba(0,0,0,0.22)');
    g.restore();
  },
  'w:disc'() {
    g.save(); g.strokeStyle = 'rgba(178,255,89,0.6)'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.arc(50, 50, 40, 2.6, 3.6); g.stroke();
    g.beginPath(); g.arc(50, 50, 40, 5.75, 6.6); g.stroke();
    g.restore();
    C(50, 50, 30); F('#b2ff59');
    C(50, 50, 21); F('#8bd93a', 3);
    C(50, 50, 9); F('#24301a', 4);
    HL(40, 38, 10, 5, -0.6);
  },
  'w:frost'() {
    const segs = [];
    for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; segs.push([50 - Math.cos(a) * 36, 50 - Math.sin(a) * 36, 50 + Math.cos(a) * 36, 50 + Math.sin(a) * 36]); }
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3, bx = 50 + Math.cos(a) * 24, by = 50 + Math.sin(a) * 24;
      for (const s of [-1, 1]) { const b = a + s * 0.8; segs.push([bx, by, bx + Math.cos(b) * 10, by + Math.sin(b) * 10]); }
    }
    LS(segs, 6, '#84ffff');
    C(50, 50, 8); F('#e0ffff', 4);
  },
  'w:laser'() {
    g.save(); g.translate(46, 56); g.rotate(-0.6);
    R(-38, -12, 52, 24, 8); F('#4a3f66');
    R(12, -7, 22, 14, 4); F(M2);
    C(-20, 0, 6); F('#ff5fd2', 3);
    g.restore();
    g.save(); g.translate(46, 56); g.rotate(-0.6);
    LN(34, 0, 62, 0, 9, 'rgba(255,95,210,0.5)');
    LN(34, 0, 62, 0, 3.5, '#ffffff');
    g.restore();
  },
  'w:flamer'() {
    g.save(); g.translate(44, 58); g.rotate(-0.5);
    R(-36, -22, 18, 30, 7); F('#d84315');
    R(-22, -8, 44, 16, 5); F(M3);
    R(18, -6, 12, 12, 3); F(M2);
    g.restore();
    g.beginPath(); g.moveTo(66, 38); g.bezierCurveTo(74, 30, 80, 20, 90, 10); g.bezierCurveTo(92, 26, 88, 36, 94, 44);
    g.bezierCurveTo(84, 44, 78, 46, 70, 46); g.closePath(); F('#ff8a3d', 4);
    g.beginPath(); g.moveTo(70, 42); g.bezierCurveTo(76, 36, 80, 30, 86, 24); g.bezierCurveTo(86, 34, 86, 38, 88, 42); g.closePath(); FL('#ffd54f');
  },
  'w:singularity'() {
    glow(50, 50, 46, 'rgba(124,77,255,0.45)');
    g.save(); g.strokeStyle = '#b388ff'; g.lineWidth = 5; g.lineCap = 'round';
    for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(50, 50, 22 + k * 9, k * 2.1, k * 2.1 + 2.4); g.stroke(); }
    g.restore();
    C(50, 50, 16); F('#0a0414');
    C(50, 50, 16); g.strokeStyle = '#e1bee7'; g.lineWidth = 3; g.stroke();
  },
  'i:healtower'() {
    glow(50, 30, 30, 'rgba(124,255,178,0.45)');
    R(22, 72, 56, 18, 6); F('#334a42');
    R(38, 36, 24, 40, 5); F('#4c6e62');
    R(44, 12, 12, 34, 3); F('#c8ffe0', 4);
    R(33, 23, 34, 12, 3); F('#c8ffe0', 4);
    R(46, 14, 8, 30, 2); FL('#7CFFB2'); R(35, 25, 30, 8, 2); FL('#7CFFB2');
  },
  'i:overdrive'() {
    glow(50, 52, 44, 'rgba(255,82,82,0.4)');
    hex(50, 52, 36); F('#3a2236');
    hex(50, 52, 24); F('#ff5252', 4);
    P(56, 30, 40, 56, 50, 56, 44, 76, 62, 48, 52, 48, 58, 30); F('#fff3c4', 3);
    drop(80, 22, 7); F('#ff3355', 3);
  },
  'i:aegis'() {
    shield(50, 8, 74, 84); F('#90a4ae');
    shield(50, 20, 50, 58); F('#ffd54f', 4);
    star(50, 48, 13, 6, 5); F('#fff8e1', 3);
    HL(34, 26, 8, 4, -0.5);
  },
  'i:chrono'() {
    R(44, 6, 12, 10, 3); F('#ffd54f');
    C(50, 54, 36); F('#ffd54f');
    C(50, 54, 28); F('#e8f7ff', 3);
    LS([[50, 54, 50, 34], [50, 54, 64, 62]], 4, '#2a2140');
    C(50, 54, 4); FL('#2a2140');
    g.save(); g.globalAlpha = 0.5; g.fillStyle = '#84ffff'; P(20, 40, 30, 28, 40, 40); g.fill(); P(64, 80, 74, 70, 82, 82); g.fill(); g.restore();
  },
  'i:goldheart'() {
    glow(50, 50, 46, 'rgba(255,213,79,0.45)');
    heart(50, 52, 36); F('#ffc107');
    heart(50, 52, 24); FL('#ffe082');
    HL(36, 36, 8, 5, -0.6, 0.55);
  },

  /* ===== 道具 · 普通 ===== */
  'i:battery'() {
    R(42, 12, 16, 12, 3); F(M2);
    R(28, 20, 44, 66, 10); F('#7cdc6a');
    LS([[50, 40, 50, 66], [37, 53, 63, 53]], 7, '#ffffff');
    HL(37, 34, 4, 10);
  },
  'i:grease'() {
    g.beginPath(); g.arc(22, 62, 11, Math.PI * 0.5, Math.PI * 1.5); stroke2(5, M2);
    L(60, 50, 84, 30, 7, M2);
    R(32, 32, 22, 12, 4); F(M3);
    P(20, 44, 66, 44, 70, 86, 16, 86); F('#4fc3f7');
    drop(86, 50, 6); F('#ffd54f', 4);
    HL(30, 60, 4, 12);
  },
  'i:scope'() {
    LS([[50, 8, 50, 30], [50, 70, 50, 92], [8, 50, 30, 50], [70, 50, 92, 50]], 6, '#ff5c6c');
    g.beginPath(); g.arc(50, 50, 28, 0, TAU); stroke2(7, '#ff5c6c');
    C(50, 50, 5); F('#ff5c6c', 3);
  },
  'i:plate'() {
    shield(50, 10, 68, 80); F(M2);
    shield(50, 22, 46, 56); F('#c9d3dc', 3);
    for (const [x, y] of [[28, 26], [72, 26], [30, 58], [70, 58]]) { C(x, y, 3.5); FL(M3); }
    HL(40, 34, 6, 12, 0.3);
  },
  'i:spring'() {
    g.beginPath(); g.moveTo(30, 70); g.lineTo(70, 74); g.lineTo(30, 80); g.lineTo(70, 85); g.lineTo(32, 91); stroke2(4, M2);
    g.beginPath(); g.moveTo(20, 22); g.lineTo(42, 22); g.lineTo(46, 40); g.quadraticCurveTo(84, 40, 86, 56); g.lineTo(86, 60); g.lineTo(20, 60); g.closePath(); F('#ff7ab8');
    R(16, 58, 74, 10, 5); F('#f4f1ff');
    LN(26, 34, 40, 34, 3, 'rgba(255,255,255,0.6)');
  },
  'i:clover'() {
    L(52, 60, 68, 88, 5, '#3f9c45');
    multi([() => C(36, 36, 15), () => C(64, 36, 15), () => C(36, 62, 15), () => C(64, 62, 15)], '#7cdc6a');
    C(50, 49, 6); FL('#3f9c45');
    HL(32, 30, 5, 3, -0.5);
  },
  'i:gloves'() {
    multi([
      () => R(28, 38, 42, 40, 14),
      () => R(28, 18, 10, 30, 5), () => R(39, 14, 10, 30, 5), () => R(50, 14, 10, 30, 5), () => R(61, 18, 10, 30, 5),
      () => E(24, 56, 7, 15, -0.5),
    ], '#ff9a3d');
    LN(40, 50, 60, 50, 3, 'rgba(0,0,0,0.2)');
    R(30, 72, 38, 16, 4); F(M3);
  },
  'i:ammo'() {
    g.beginPath(); g.moveTo(34, 46); g.quadraticCurveTo(34, 12, 50, 8); g.quadraticCurveTo(66, 12, 66, 46); g.closePath(); F('#d7dee6');
    R(32, 44, 36, 46, 5); F('#e0b050');
    R(30, 40, 40, 9, 3); F('#b8862e');
    HL(42, 24, 3, 9); HL(40, 66, 3, 14);
  },
  'i:toolbox'() {
    g.beginPath(); g.moveTo(36, 34); g.lineTo(36, 20); g.lineTo(64, 20); g.lineTo(64, 34); stroke2(6, M2);
    R(12, 30, 76, 54, 8); F('#ff5c6c');
    LN(14, 48, 86, 48, 4, OL);
    R(43, 42, 14, 13, 3); F('#ffd54f', 3);
    HL(26, 38, 9, 3);
  },
  'i:magnet'() {
    g.beginPath(); g.moveTo(28, 26); g.lineTo(28, 52); g.arc(50, 52, 22, Math.PI, 0, true); g.lineTo(72, 26);
    g.lineCap = 'butt'; g.lineJoin = 'round';
    g.strokeStyle = OL; g.lineWidth = 26; g.stroke();
    g.strokeStyle = '#ff5c6c'; g.lineWidth = 16; g.stroke();
    R(16, 12, 24, 16, 3); F(M1);
    R(60, 12, 24, 16, 3); F(M1);
  },
  'i:bandage'() {
    g.save(); g.translate(50, 50); g.rotate(-Math.PI / 4);
    R(-40, -14, 80, 28, 13); F('#ffd9a8');
    R(-13, -14, 26, 28, 3); F('#f4f1ff', 3);
    for (const [x, y] of [[-28, -5], [-28, 5], [-20, 0], [28, -5], [28, 5], [20, 0]]) { C(x, y, 2.2); FL('#c9925a'); }
    g.restore();
  },
  'i:fang'() {
    g.beginPath(); g.moveTo(30, 22); g.quadraticCurveTo(52, 18, 72, 22); g.quadraticCurveTo(70, 52, 46, 78); g.quadraticCurveTo(40, 50, 30, 22); g.closePath(); F('#f4f1ff');
    R(16, 10, 68, 18, 9); F('#ff6b81');
    drop(46, 88, 5); F('#ff3355', 3);
    HL(42, 38, 3, 10, 0.3);
  },
  'i:seed'() {
    E(50, 80, 32, 11); F('#7a5536');
    L(50, 78, 50, 44, 5, '#4caf50');
    g.beginPath(); g.moveTo(50, 54); g.quadraticCurveTo(24, 56, 20, 32); g.quadraticCurveTo(46, 30, 50, 54); F('#7cdc6a');
    g.beginPath(); g.moveTo(50, 46); g.quadraticCurveTo(76, 48, 82, 22); g.quadraticCurveTo(56, 20, 50, 46); F('#9be37f');
    star(80, 60, 8, 3, 4); FL('#56f0d2');
  },
  'i:coffee'() {
    g.beginPath(); g.arc(72, 58, 10, -Math.PI / 2, Math.PI / 2); stroke2(6, '#f4f1ff');
    g.beginPath(); g.moveTo(18, 40); g.lineTo(72, 40); g.lineTo(68, 78); g.quadraticCurveTo(66, 88, 56, 88); g.lineTo(34, 88); g.quadraticCurveTo(24, 88, 22, 78); g.closePath(); F('#f4f1ff');
    E(45, 42, 25, 5); F('#6d4c2f', 3);
    g.save(); g.strokeStyle = 'rgba(220,210,255,0.85)'; g.lineWidth = 4; g.lineCap = 'round';
    for (const x of [36, 52]) { g.beginPath(); g.moveTo(x, 32); g.bezierCurveTo(x - 6, 24, x + 6, 20, x, 10); g.stroke(); }
    g.restore();
  },
  'i:lens'() {
    R(30, 74, 40, 14, 4); F('#7a5536');
    C(50, 44, 30); F('#b57bff');
    E(57, 52, 18, 13, -0.4); FL('rgba(0,0,0,0.14)');
    g.beginPath(); g.moveTo(38, 22); g.lineTo(48, 38); g.lineTo(40, 48); g.lineTo(52, 64);
    g.strokeStyle = OL; g.lineWidth = 3; g.lineJoin = 'miter'; g.stroke();
    HL(40, 32, 9, 5, -0.6, 0.5);
  },
  'i:feather'() {
    g.save(); g.translate(50, 50); g.rotate(-Math.PI / 4);
    g.beginPath(); g.moveTo(-38, 0); g.quadraticCurveTo(-8, -24, 38, -5); g.quadraticCurveTo(42, 0, 38, 5); g.quadraticCurveTo(-8, 24, -38, 0); F('#9be7ff');
    LN(-42, 0, 36, 0, 3, '#4a7a99');
    for (let i = 0; i < 4; i++) { const x = -16 + i * 12; LN(x, 0, x + 8, -10, 2, 'rgba(255,255,255,0.75)'); LN(x, 0, x + 8, 10, 2, 'rgba(255,255,255,0.75)'); }
    g.restore();
  },
  'i:whetstone'() {
    R(12, 50, 76, 32, 8); F('#8f96a3');
    R(16, 53, 68, 7, 3); FL('rgba(255,255,255,0.25)');
    L(30, 44, 70, 20, 5, M1);
    star(76, 30, 11, 4, 4); FL('#ffd54f');
  },

  /* ===== 道具 · 稀有 ===== */
  'i:turret'() {
    R(20, 64, 60, 22, 6); F('#3a3150');
    L(50, 50, 84, 28, 10, M2);
    C(50, 52, 19); F('#6d7aa0');
    C(50, 52, 7); F('#80deea', 3);
    HL(43, 44, 6, 3, -0.5);
  },
  'i:mine'() {
    const segs = [];
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; segs.push([50 + Math.cos(a) * 24, 52 + Math.sin(a) * 24, 50 + Math.cos(a) * 36, 52 + Math.sin(a) * 36]); }
    LS(segs, 5, M3);
    C(50, 52, 25); F('#3a3150');
    R(25, 48, 50, 9, 3); F('#ffd54f', 3);
    C(50, 38, 6); F('#ff3355', 3);
    HL(40, 42, 5, 3, -0.5);
  },
  'i:drone'() {
    g.beginPath(); g.moveTo(32, 50); g.quadraticCurveTo(32, 26, 50, 26); g.quadraticCurveTo(68, 26, 68, 50); g.closePath(); F('#80deea');
    E(50, 56, 40, 14); F(M2);
    for (const x of [28, 50, 72]) { C(x, 58, 3.5); FL('#ffd54f'); }
    HL(43, 36, 6, 4, -0.4);
  },
  'i:adrenaline'() {
    g.save(); g.translate(50, 50); g.rotate(-Math.PI / 4);
    LN(28, 0, 46, 0, 3, M1);
    R(-22, -11, 52, 22, 4); F('#e8f6ff');
    R(-8, -7, 34, 14, 2); FL('#ff5c6c');
    L(-38, 0, -22, 0, 5, M2);
    R(-44, -12, 8, 24, 3); F(M2);
    R(-24, -16, 5, 32, 2); F(M2, 4);
    g.restore();
  },
  'i:piggy'() {
    R(28, 70, 11, 16, 4); F('#f07aa8'); R(58, 70, 11, 16, 4); F('#f07aa8');
    P(30, 34, 34, 16, 46, 28); F('#ff9ec4');
    E(48, 54, 32, 25); F('#ff9ec4');
    E(80, 56, 8, 10); F('#ff7ab8', 4);
    C(77, 54, 1.8); FL(OL); C(83, 58, 1.8); FL(OL);
    C(64, 46, 3.5); FL(OL);
    R(38, 30, 20, 5, 2); FL(OL);
    C(48, 18, 9); F('#ffd54f', 4);
    HL(34, 46, 8, 5, -0.4);
  },
  'i:helmet'() {
    g.beginPath(); g.moveTo(16, 64); g.quadraticCurveTo(16, 20, 50, 20); g.quadraticCurveTo(84, 20, 84, 64); g.closePath(); F('#ffd54f');
    R(44, 18, 12, 46, 5); F('#ffe082', 3);
    R(8, 60, 84, 13, 6); F('#ffb300');
    HL(30, 38, 6, 11, 0.4);
  },
  'i:regenCore'() {
    heart(50, 52, 34); F('#ff7ab8');
    LS([[50, 40, 50, 64], [38, 52, 62, 52]], 6, '#7cffb2');
    HL(36, 36, 6, 4, -0.6);
  },
  'i:spikes'() {
    star(50, 52, 40, 24, 10); F(M1);
    C(50, 52, 22); F('#8d6e63');
    C(50, 52, 10); F('#a1887f', 3);
  },
  'i:bloodbag'() {
    L(50, 78, 50, 92, 4, '#ff7a8a');
    R(42, 8, 16, 10, 3); F(M2);
    R(24, 16, 52, 64, 14); F('#ff3355');
    R(32, 34, 36, 22, 4); F('#f4f1ff', 3);
    LN(50, 39, 50, 51, 4, '#ff3355'); LN(44, 45, 56, 45, 4, '#ff3355');
    HL(34, 26, 4, 7);
  },
  'i:goggles'() {
    L(12, 50, 88, 50, 6, M3);
    for (const x of [33, 67]) { C(x, 50, 18); F(M2); C(x, 50, 11); F('#56f0d2', 3); HL(x - 4, 45, 4, 3, -0.5, 0.6); }
    R(45, 45, 10, 10, 3); F(M2, 3);
  },
  'i:powder'() {
    g.beginPath(); g.moveTo(50, 30); g.bezierCurveTo(52, 20, 62, 22, 66, 12); stroke2(3, '#d6c9a0');
    for (const [x, y, h] of [[20, 36, 50], [41, 32, 54], [62, 36, 50]]) { R(x, y, 18, h, 6); F('#ff5c6c'); }
    R(16, 58, 68, 10, 3); F('#6d4c2f');
    star(68, 11, 9, 3.5, 6); FL('#ffd54f');
  },
  'i:jetpack'() {
    for (const x of [24, 60]) {
      g.beginPath(); g.moveTo(x + 2, 80); g.quadraticCurveTo(x + 3, 88, x + 9, 94); g.quadraticCurveTo(x + 15, 88, x + 16, 80); g.closePath(); F('#ff9a3d', 3);
    }
    R(18, 20, 28, 58, 12); F(M1);
    R(54, 20, 28, 58, 12); F(M1);
    R(40, 34, 20, 30, 4); F(M3);
    R(22, 74, 20, 8, 3); F(M3); R(58, 74, 20, 8, 3); F(M3);
    HL(26, 36, 3, 10); HL(62, 36, 3, 10);
  },
  'i:scrapbag'() {
    P(36, 26, 42, 10, 50, 22); F('#c8a070', 4);
    P(50, 22, 58, 10, 64, 26); F('#c8a070', 4);
    g.beginPath(); g.moveTo(32, 30); g.quadraticCurveTo(10, 62, 22, 88); g.lineTo(78, 88); g.quadraticCurveTo(90, 62, 68, 30); g.closePath(); F('#c8a070');
    R(34, 22, 32, 10, 4); F('#a07650');
    R(54, 56, 18, 16, 2); F(M2, 3);
    HL(32, 58, 5, 12, 0.2);
  },
  'i:berserk'() {
    const pins = [];
    for (let i = 0; i < 4; i++) { const y = 32 + i * 12; pins.push([14, y, 24, y], [76, y, 86, y]); }
    LS(pins, 4, M1);
    R(22, 22, 56, 56, 8); F('#ff3355');
    LN(32, 38, 46, 45, 5, OL); LN(68, 38, 54, 45, 5, OL);
    C(39, 53, 4.5); FL('#ffffff'); C(61, 53, 4.5); FL('#ffffff');
    LN(40, 67, 60, 67, 4, OL);
  },

  /* ===== 道具 · 史诗 ===== */
  'i:reactor'() {
    glow(50, 50, 46, 'rgba(255,230,80,0.35)');
    C(50, 50, 36); F('#ffd54f');
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + k * TAU / 3;
      g.beginPath(); g.moveTo(50, 50); g.arc(50, 50, 28, a - 0.52, a + 0.52); g.closePath(); FL(OL);
    }
    C(50, 50, 10); FL('#ffd54f'); C(50, 50, 6); FL(OL);
  },
  'i:exo'() {
    L(24, 68, 58, 68, 18, M1);                 // 上臂
    L(64, 64, 66, 34, 16, M1);                 // 前臂
    C(62, 66, 11); F(M3);                      // 肘关节
    R(52, 10, 30, 26, 9); F(M2);               // 拳头
    LN(58, 19, 76, 19, 3, M3); LN(58, 27, 76, 27, 3, M3);
    E(16, 66, 12, 16); F(M2);                  // 肩甲
    E(40, 62, 11, 6); F('#ffd54f', 3);         // 肱二头肌护板
  },
  'i:barrel'() {
    g.save(); g.translate(50, 50); g.rotate(-Math.PI / 4);
    R(-24, -17, 30, 7, 2); F(M3, 4);
    R(-42, -8, 78, 16, 4); F(M2);
    for (const x of [-22, -4, 14]) { R(x, -11, 6, 22, 2); F(M3, 4); }
    R(34, -11, 10, 22, 3); F(M1);
    g.restore();
  },
  'i:phoenix'() {
    glow(50, 56, 42, 'rgba(255,140,60,0.35)');
    g.beginPath(); g.moveTo(50, 92); g.bezierCurveTo(14, 82, 16, 40, 38, 10); g.bezierCurveTo(40, 34, 56, 32, 60, 12); g.bezierCurveTo(86, 40, 86, 80, 50, 92); g.closePath(); F('#ff7043');
    g.beginPath(); g.moveTo(50, 84); g.bezierCurveTo(30, 78, 30, 54, 44, 38); g.bezierCurveTo(46, 52, 58, 50, 60, 40); g.bezierCurveTo(72, 58, 70, 78, 50, 84); g.closePath(); FL('#ffd54f');
  },
  'i:medbay'() {
    g.beginPath(); g.moveTo(38, 22); g.lineTo(38, 12); g.lineTo(62, 12); g.lineTo(62, 22); stroke2(5, M2);
    R(14, 20, 72, 64, 10); F('#f4f1ff');
    R(42, 30, 16, 44, 3); FL('#ff3355');
    R(28, 44, 44, 16, 3); FL('#ff3355');
    HL(26, 30, 8, 3);
  },
  'i:luckycat'() {
    R(68, 12, 16, 30, 8); F('#f4f1ff');
    P(24, 40, 26, 14, 44, 28); F('#ffd54f');
    P(56, 28, 74, 14, 76, 40); F('#ffd54f');
    C(50, 56, 30); F('#ffd54f');
    g.strokeStyle = OL; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.arc(38, 54, 6, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    g.beginPath(); g.arc(62, 54, 6, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    C(50, 62, 3.5); FL('#ff7ab8');
    LN(18, 62, 32, 64, 2.5, OL); LN(18, 70, 32, 68, 2.5, OL); LN(82, 62, 68, 64, 2.5, OL); LN(82, 70, 68, 68, 2.5, OL);
    R(32, 78, 36, 8, 4); F('#ff3355', 3);
    C(50, 86, 6); F('#ffb300', 3);
  },
  'i:overclock'() {
    R(43, 6, 14, 10, 3); F(M2);
    C(50, 54, 34); F(M1);
    C(50, 54, 26); F('#2a2140', 3);
    P(55, 32, 40, 58, 50, 58, 44, 78, 62, 48, 52, 48, 58, 32); F('#ffd54f', 3);
  },
  'i:rage'() {
    g.save(); g.translate(50, 50);
    for (let k = 0; k < 4; k++) {
      g.save(); g.rotate(k * Math.PI / 2);
      g.beginPath(); g.moveTo(-34, -10); g.quadraticCurveTo(-12, -12, -10, -34);
      stroke2(9, '#ff3355');
      g.restore();
    }
    g.restore();
  },
  'i:shieldgen'() {
    glow(50, 50, 46, 'rgba(80,190,255,0.35)');
    hex(50, 50, 38); F('#4fc3f7');
    hex(50, 50, 25); F('#82b1ff', 4);
    P(54, 34, 42, 54, 50, 54, 46, 68, 60, 46, 52, 46, 57, 34); F('#ffffff', 3);
  },
  'i:medal'() {
    P(30, 8, 46, 8, 56, 44, 42, 44); F('#ff5c6c');
    P(54, 8, 70, 8, 58, 44, 44, 44); F('#4fc3f7');
    C(50, 64, 25); F('#ffd54f');
    star(50, 65, 14, 6, 5); F('#ffb300', 3);
    HL(40, 56, 6, 4, -0.5);
  },

  /* ===== 道具 · 传说 ===== */
  'i:starcore'() {
    glow(50, 50, 46, 'rgba(255,240,150,0.45)');
    star(50, 52, 40, 17, 5); F('#ffd54f');
    star(50, 52, 20, 9, 5); FL('#fff59d');
    star(82, 20, 9, 3, 4); FL('#ffffff');
    star(18, 26, 6, 2, 4); FL('#ffffff');
  },
  'i:twinEngine'() {
    R(42, 44, 16, 12, 3); F(M2, 4);
    for (const x of [28, 72]) {
      C(x, 50, 22); F('#4f5f7a');
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; E(x + Math.cos(a) * 10, 50 + Math.sin(a) * 10, 9, 4, a + 0.6); FL('#c9d3dc'); }
      C(x, 50, 5); F('#4fc3f7', 3);
    }
  },
  'i:hydra'() {
    for (const x of [30, 44, 58]) {
      g.beginPath(); g.moveTo(x, 32); g.quadraticCurveTo(x, 12, x + 6.5, 8); g.quadraticCurveTo(x + 13, 12, x + 13, 32); g.closePath(); F('#e0b050', 4);
    }
    P(26, 30, 74, 30, 80, 88, 36, 88); F('#4f8a5a');
    R(34, 44, 34, 8, 3); FL('rgba(255,255,255,0.2)');
    C(46, 66, 3.5); FL('#b2ff59'); C(60, 66, 3.5); FL('#b2ff59');
  },
  'i:titan'() {
    E(22, 34, 16, 13); F(M2);
    E(78, 34, 16, 13); F(M2);
    g.beginPath(); g.moveTo(26, 22); g.lineTo(74, 22); g.lineTo(80, 56); g.quadraticCurveTo(72, 84, 50, 90); g.quadraticCurveTo(28, 84, 20, 56); g.closePath(); F(M1);
    LN(50, 28, 50, 84, 3, M2);
    C(50, 46, 9); F('#ffd54f', 3);
    HL(36, 38, 5, 10, 0.2);
  },
  'i:crown'() {
    P(16, 76, 12, 30, 34, 50, 50, 20, 66, 50, 88, 30, 84, 76); F('#ffd54f');
    for (const [x, y] of [[12, 30], [50, 20], [88, 30]]) { C(x, y, 5); F('#ffd54f', 3); }
    R(16, 66, 68, 14, 4); F('#ffb300');
    C(50, 73, 6); F('#ff3355', 3);
    C(31, 73, 4); F('#4fc3f7', 3); C(69, 73, 4); F('#4fc3f7', 3);
  },
  'i:midas'() {
    for (let k = 0; k < 3; k++) { E(38, 80 - k * 10, 26, 9); F('#ffb300', 4); }
    E(38, 50, 26, 9); F('#ffd54f', 4);
    C(72, 40, 18); F('#ffd54f');
    C(72, 40, 12); F('#ffca28', 3);
    star(72, 40, 7, 3, 5); FL('#ffb300');
  },

  /* ===== 属性 ===== */
  's:maxHp'() { heart(50, 50, 36); F('#ff4d6d'); HL(36, 36, 7, 5, -0.6); },
  's:regen'() { heart(50, 50, 36); F('#5ef2a0'); LS([[50, 38, 50, 62], [38, 50, 62, 50]], 6, '#ffffff'); },
  's:lifesteal'() { drop(50, 60, 24); F('#ff3355'); HL(42, 58, 5, 9, 0.3); },
  's:dmgPct'() {
    L(22, 78, 80, 20, 7, M1); L(78, 78, 20, 20, 7, M1);
    L(24, 64, 36, 76, 5, '#ffd54f'); L(76, 64, 64, 76, 5, '#ffd54f');
  },
  's:melee'() { DRAW['w:wrench'](); },
  's:ranged'() {
    C(50, 50, 36); F('#f4f1ff');
    C(50, 50, 25); F('#ff5c6c', 4);
    C(50, 50, 13); F('#f4f1ff', 4);
    C(50, 50, 5); FL('#ff5c6c');
  },
  's:engineering'() { gear(50, 50, 38, 28, 8); F(M2); C(50, 50, 12); F('#2a2140', 4); },
  's:atkSpd'() {
    g.beginPath(); g.moveTo(20, 24); g.lineTo(46, 50); g.lineTo(20, 76); stroke2(10, '#ff9a3d');
    g.beginPath(); g.moveTo(50, 24); g.lineTo(76, 50); g.lineTo(50, 76); stroke2(10, '#ffd54f');
  },
  's:crit'() { star(50, 50, 42, 20, 8); F('#ffd54f'); star(50, 50, 20, 9, 8); FL('#ff7043'); },
  's:range'() {
    g.save(); g.translate(50, 50); g.rotate(-Math.PI / 4);
    R(-42, -12, 84, 24, 4); F('#ffd54f');
    for (let k = 0; k < 10; k++) { const x = -36 + k * 8; LN(x, -12, x, k % 2 ? -5 : 1, 2.5, OL); }
    g.restore();
  },
  's:armor'() { shield(50, 10, 68, 80); F('#4fc3f7'); shield(50, 22, 44, 56); F('#82d8ff', 3); HL(40, 34, 5, 11, 0.3); },
  's:dodge'() {
    for (const [x, y, w] of [[22, 32, 66], [12, 52, 76], [24, 72, 60]]) {
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + w - 12, y); g.arc(x + w - 12, y - 8, 8, Math.PI / 2, -Math.PI * 0.6, true);
      stroke2(6, '#9be7ff');
    }
  },
  's:speed'() {
    g.beginPath(); g.moveTo(40, 34); g.quadraticCurveTo(22, 14, 8, 22); g.quadraticCurveTo(18, 30, 14, 38); g.quadraticCurveTo(28, 40, 40, 44); g.closePath(); F('#f4f1ff');
    g.beginPath(); g.moveTo(36, 26); g.lineTo(56, 26); g.lineTo(60, 46); g.quadraticCurveTo(90, 46, 92, 62); g.lineTo(92, 66); g.lineTo(34, 66); g.closePath(); F('#4fc3f7');
    R(30, 64, 64, 10, 5); F('#f4f1ff');
    LN(8, 56, 24, 56, 4, '#9be7ff'); LN(6, 72, 22, 72, 4, '#9be7ff');
  },
  's:luck'() { DRAW['i:clover'](); },
  's:harvest'() {
    L(50, 90, 50, 30, 4, '#c79a3a');
    for (let k = 0; k < 4; k++) { const y = 36 + k * 12; for (const s of [-1, 1]) { E(50 + s * 9, y, 9, 5, s * 0.6); F('#ffd54f', 3); } }
    E(50, 24, 6, 10); F('#ffd54f', 3);
  },
  's:pickup'() { DRAW['i:magnet'](); },

  /* ===== 界面 ===== */
  'ui:sound'() {
    speaker();
    for (const r of [14, 26]) { g.beginPath(); g.arc(52, 50, r, -0.8, 0.8); stroke2(5, '#f1ecff'); }
  },
  'ui:mute'() { speaker(); LS([[60, 36, 84, 64], [84, 36, 60, 64]], 6, '#ff6b81'); },
  'ui:music'() {
    LS([[38, 70, 38, 22, 76, 14, 76, 62]], 5, '#f1ecff');
    E(30, 72, 11, 8, -0.4); F('#f1ecff');
    E(68, 64, 11, 8, -0.4); F('#f1ecff');
  },
  'ui:musicOff'() {
    LS([[38, 70, 38, 22, 76, 14, 76, 62]], 5, '#8a82aa');
    E(30, 72, 11, 8, -0.4); F('#8a82aa');
    E(68, 64, 11, 8, -0.4); F('#8a82aa');
    LS([[18, 18, 86, 86]], 6, '#ff6b81');
  },
  'ui:lock'() {
    g.beginPath(); g.moveTo(34, 46); g.lineTo(34, 32); g.arc(50, 32, 16, Math.PI, 0); g.lineTo(66, 46); stroke2(7, M2);
    R(22, 44, 56, 42, 8); F('#ffd166');
    C(50, 60, 6); FL(OL); R(47, 62, 6, 12, 2); FL(OL);
  },
  'ui:unlock'() {
    g.beginPath(); g.moveTo(50, 46); g.lineTo(50, 26); g.arc(66, 26, 16, Math.PI, 0); g.lineTo(82, 34); stroke2(7, M2);
    R(14, 44, 56, 42, 8); F('#b9b1d8');
    C(42, 60, 6); FL(OL); R(39, 62, 6, 12, 2); FL(OL);
  },
};

/* 第二批武器：精灵图集加载前的占位，借用相近武器的手绘图标 */
for (const [k, v] of Object.entries({ drill: 'chainsaw', whip: 'blade', scythe: 'blade', fist: 'hammer', lance: 'harpoon',
  minigun: 'nailgun', sniper: 'railgun', ricochet: 'arc', swarm: 'rocket', tesla: 'arc' })) DRAW['w:' + k] = DRAW['w:' + v];

/* ---------------- 图集 ---------------- */
export const ICON_KEYS = [
  ...Object.keys(WEAPONS).map(k => 'w:' + k),
  ...Object.keys(ITEMS).map(k => 'i:' + k),
  ...STAT_DEFS.map(d => 's:' + d.key),
  'ui:sound', 'ui:mute', 'ui:music', 'ui:musicOff', 'ui:lock', 'ui:unlock',
];
const CELL = 96, COLS = 10;
let atlas = null;
const index = {};

function fallback() {             // 没有定义的图标画一个问号圆，方便发现遗漏
  C(50, 50, 34); F('#57478f');
  g.fillStyle = '#ffffff'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 50, 52);
}

function buildAtlas() {
  const rows = Math.ceil(ICON_KEYS.length / COLS);
  atlas = createOffscreenCanvas(COLS * CELL, rows * CELL);
  const ctx = atlas.getContext('2d');
  ICON_KEYS.forEach((key, i) => {
    index[key] = i;
    g = ctx;
    ctx.setTransform(CELL / 100, 0, 0, CELL / 100, (i % COLS) * CELL, Math.floor(i / COLS) * CELL);
    ctx.globalAlpha = 1;
    try { (DRAW[key] || fallback)(); } catch (e) { console.error('icon', key, e); }
  });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/* 在 (x, y) 居中画一个 size 大小的图标 */
export function drawIcon(ctx, key, x, y, size, tier = 0) {
  if (key.startsWith('w:')) {                     // 武器优先用 Blender 精灵（按品阶换色）
    const ws = weaponSprite(key.slice(2));
    if (ws) { drawWeaponIcon(ctx, ws, tier, x, y, size); return; }
  }
  if (!atlas) buildAtlas();
  const i = index[key];
  if (i == null) return;
  ctx.drawImage(atlas, (i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL, x - size / 2, y - size / 2, size, size);
}
export function hasIcon(key) { return !!DRAW[key]; }

/* =========================================================
 *  星屑拾荒者 · Blender 预渲染精灵
 *  图集与帧坐标由 Blender 工程的 scripts/pack.py 生成（js/sprite-data.js）。
 *  默认启用（浏览器和小游戏都是）；图集还没加载完、或某个 id 没有精灵时，继续用代码绘制。
 *  浏览器网址加 ?art=old 可以切回旧的代码画风做对比。
 * ========================================================= */
import { SPRITES, WEAPON_SPRITES, DECOR_SPRITES } from './sprite-data.js';
import { isMini, loadImage } from './platform.js';

export const ART = { on: false };
const atlas = {};
let ready = 0, settled = 0, total = 0;

const oldArt = !isMini && typeof location !== 'undefined' && /[?&]art=old/.test(location.search);
if (!oldArt) {
  ART.on = true;
  for (const name of new Set([...Object.values(SPRITES), ...Object.values(WEAPON_SPRITES), ...Object.values(DECOR_SPRITES)].map(s => s.atlas))) {
    total++;
    atlas[name] = loadImage(`assets/sprites/${name}.png`, () => { ready++; settled++; }, () => { settled++; });
  }
}

/* 加载进度（失败的也算结束，失败时游戏退回代码绘制） */
export function loadProgress() { return total ? settled / total : 1; }

/* 有可用精灵就返回 { s, img }，否则 null（调用方退回代码绘制） */
export function sprite(id) {
  if (!ART.on || !ready) return null;
  const s = SPRITES[id];
  if (!s) return null;
  const img = atlas[s.atlas];
  return img && img.width ? { s, img } : null;
}

/* 地面装饰：图集加载完才返回 { s, img }（地面背景据此决定是否重建） */
export function decorSprite(id) {
  if (!ART.on) return null;
  const s = DECOR_SPRITES[id];
  const img = s && atlas[s.atlas];
  return img && img.width ? { s, img } : null;
}
export function drawDecor(g, sp, x, y, sc = 1, flip = false) {
  const { s, img } = sp, [fx, fy] = s.f[0], u = s.u * sc;
  g.save(); g.translate(x, y); if (flip) g.scale(-1, 1);
  g.drawImage(img, fx, fy, s.w, s.h, -s.ax * u, -s.ay * u, s.w * u, s.h * u);
  g.restore();
}

/* 帧序：idle0 idle1 walk0..walk3 */
export function frameIndex(moving, t, walkT) {
  return moving ? 2 + (Math.floor(walkT / (Math.PI / 2)) % 4 + 4) % 4 : Math.floor(t * 2.2) % 2;
}

/* 以锚点 (ax, ay) 对齐到 (x, y)；sc = 世界尺寸 / 256 渲染图像素 */
export function drawFrame(g, sp, fi, x, y, sc, flip, flash) {
  const { s, img } = sp;
  const [fx, fy] = s.f[fi];
  const k = sc / s.k;
  g.save();
  g.translate(x, y);
  if (flip) g.scale(-1, 1);
  g.drawImage(img, fx, fy, s.w, s.h, -s.ax * k, -s.ay * k, s.w * k, s.h * k);
  if (flash) {
    const a = g.globalAlpha;
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * flash;
    g.drawImage(img, fx, fy, s.w, s.h, -s.ax * k, -s.ay * k, s.w * k, s.h * k);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = a;
  }
  g.restore();
}

/* ---------------- 武器：侧视精灵，原点 = 握把，枪口朝 +x；4 个品阶各一帧 ---------------- */
export function weaponSprite(id) {
  if (!ART.on || !ready) return null;
  const s = WEAPON_SPRITES[id];
  const img = s && atlas[s.atlas];
  return img && img.width ? { s, img } : null;
}
/* 战场上：在当前坐标系里把握把放在 (x, 0)，调用方负责旋转 / 翻转 */
export function drawWeapon(g, sp, tier, x) {
  const { s, img } = sp, [fx, fy] = s.f[Math.min(3, tier | 0)], u = s.u;
  g.drawImage(img, fx, fy, s.w, s.h, x - s.ax * u, -s.ay * u, s.w * u, s.h * u);
}
/* 图标：斜放在 size×size 的格子里居中 */
export function drawWeaponIcon(g, sp, tier, cx, cy, size) {
  const { s, img } = sp, [fx, fy] = s.f[Math.min(3, tier | 0)];
  const a = -0.5, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a));
  const k = size * 0.98 / Math.max(s.w * ca + s.h * sa, s.w * sa + s.h * ca);
  g.save(); g.translate(cx, cy); g.rotate(a);
  g.drawImage(img, fx, fy, s.w, s.h, -s.w * k / 2, -s.h * k / 2, s.w * k, s.h * k);
  g.restore();
}

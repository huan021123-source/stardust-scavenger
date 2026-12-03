/* =========================================================
 *  星屑拾荒者 · Blender 预渲染精灵
 *  图集与帧坐标由 Blender 工程的 scripts/pack.py 生成（js/sprite-data.js）。
 *  目前只有第一批模型；没有精灵的角色/敌人继续用代码绘制。
 *  浏览器加 ?art=3d 启用（全部模型完成前，小游戏端保持旧画风）。
 * ========================================================= */
import { SPRITES } from './sprite-data.js';
import { isMini, loadImage } from './platform.js';

export const ART = { on: false };
const atlas = {};
let ready = 0;

if (!isMini && typeof location !== 'undefined' && /[?&]art=3d/.test(location.search)) {
  ART.on = true;
  for (const name of new Set(Object.values(SPRITES).map(s => s.atlas))) {
    atlas[name] = loadImage(`assets/sprites/${name}.png`, () => { ready++; });
  }
}

/* 有可用精灵就返回 { s, img }，否则 null（调用方退回代码绘制） */
export function sprite(id) {
  if (!ART.on || !ready) return null;
  const s = SPRITES[id];
  if (!s) return null;
  const img = atlas[s.atlas];
  return img && img.width ? { s, img } : null;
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

/* =========================================================
 *  星屑拾荒者 · 全局共享状态
 *  各模块之间通过这个对象共享数据，避免模块循环引用。
 * ========================================================= */
export const G = {
  // menu | char | playing | paused | between | levelup | shop | gameover | victory
  state: 'menu',
  run: null,        // 一局游戏的持久数据（角色、武器、道具、星屑……）
  W: null,          // 当前这一波的战场
  ctx: null,        // 主画布 2D 上下文
  VW: 375, VH: 667, DPR: 2, ZOOM: 1, portrait: true,
  safeTop: 0, safeBottom: 0, menuBtn: null, hudBottom: 0,
  settings: { vibrate: true, dmgNums: true, quality: 'auto', tutorialDone: false },
  fxLevel: 0,      // 画质档：0 全特效 / 1 关闭光影等 / 2 再降分辨率（掉帧时自动调整）
  cam: { x: 0, y: 0 },
  keys: Object.create(null),
  joy: { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 },
  locked: new Set(),  // 尚未解锁的武器 / 道具（'w:id' / 'i:id'），不会出现在商店里
  hooks: {},        // 逻辑层通知界面层：waveStart / afterWave / pause / resume / gameOver / onHurt
};

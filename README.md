# 星屑拾荒者 · Stardust Scavenger

竞技场生存 + 波次商店构筑类的原创小游戏。24 个可选角色；正常模式 20 波，通关后可以带着构筑继续挑战无尽模式。
武器套装加成、每波自动存档、代码合成的背景音乐，掉帧时自动降低画质。
18 个角色和 7 件强力装备需要达成条件解锁（多数是"用某个角色通关"），标题页「解锁图鉴」可查看全部条件和进度；可购买回复塔，站在绿圈里持续回血；无尽模式三个 Boss 轮换；首次游玩有新手引导；设置页可调震动 / 伤害数字 / 画质。竖屏，纯画布绘制，没有任何第三方依赖，没有内购。
**同一套代码**同时跑在：微信小游戏、抖音小游戏、浏览器（手机竖屏 / 电脑横屏自动适配）。

## 目录结构

| 路径 | 内容 |
|---|---|
| `game.js` | 小游戏入口（微信 / 抖音开发者工具从这里启动） |
| `game.json` | 小游戏配置：竖屏、隐藏状态栏 |
| `project.config.json` | 微信开发者工具工程配置（**上传前把 `appid` 换成你自己的**） |
| `index.html` | 浏览器版入口（调试用，不会打包进小游戏） |
| `js/data.js` | **数值表**：角色、武器、道具、敌人、刷怪表、成长曲线 |
| `js/core.js` | 战斗逻辑：刷怪、敌人 AI、Boss、伤害、掉落、商店经济 |
| `js/render.js` | 战场绘制、武器外观、预警特效、HUD；角色 / 敌人优先用精灵，缺精灵时退回代码绘制 |
| `js/sprites.js` | 角色 / 敌人精灵的加载与逐帧绘制 |
| `js/sprite-data.js` + `assets/sprites/` | **Blender 预渲染精灵**：图集（角色 / 普通敌人 / Boss / 武器四张）和帧坐标，由 Blender 工程自动生成，不要手改 |
| `js/ui.js` | 全部界面：标题、选角、升级、商店、暂停、结算、弹窗 |
| `js/ui-kit.js` | 画布界面基础件：按钮、文字折行、点击区域 |
| `js/icons.js` | **原创矢量图标**：武器 15 + 道具 52 + 属性 16 + 界面 6，全部用代码绘制 |
| `js/platform.js` | **平台适配层**：微信 `wx` / 抖音 `tt` / 浏览器的差异都在这里 |
| `js/audio.js` | 合成音效（WebAudio，不需要音频文件） |
| `tools/` | 开发工具：数值模拟器、小游戏环境模拟页（不会打包） |

## 在浏览器里调试

代码用的是 ES 模块，**不能直接双击打开**，需要在本目录起一个本地服务器：

```
python -m http.server 5179
```

然后用浏览器打开：

- http://localhost:5179/ —— 游戏本体（按 F12 切到手机模式就是竖屏效果）
- http://localhost:5179/tools/wx-mock.html —— 假装成微信环境运行，检查刘海和右上角胶囊按钮有没有挡住界面
- http://localhost:5179/?sim —— 加载数值模拟器，在控制台运行 `simMany('rivet', 'normal', 10, 0.6, true)` 统计通关率（第 4 个参数是走位水平，0 = 站桩；第 5 个参数 true = 像会玩的人那样挑东西买）
- http://localhost:5179/?art=old —— 切回旧的代码画风，和新模型对比
- http://localhost:5179/tools/icons.html?size=130 —— 查看全部图标（大图 + 商店里的实际尺寸）

## 上微信小游戏

1. 到 [微信公众平台](https://mp.weixin.qq.com/) 注册账号，类型选 **小游戏**，拿到 AppID。
2. 安装「微信开发者工具」，选 **导入项目** → 目录选本文件夹 → 填入你的 AppID（先用测试号也可以）。
3. 模拟器里能玩之后，点「预览」用手机扫码真机测试。
4. 点「上传」，再到公众平台后台填写资料、提交审核。

## 上抖音小游戏

1. 到抖音开放平台注册，创建 **小游戏**，拿到 AppID。
2. 安装「抖音开发者工具」，导入本文件夹（抖音小游戏接口和微信基本一致，`js/platform.js` 已经自动识别 `tt`）。
3. 同样先真机预览，再上传提审。

## 真机上要重点确认的事

这些在浏览器里测不出来，第一次真机预览时请留意：

- **音效**：微信基础库 2.19.0 以上支持 WebAudio；抖音如果不支持，游戏会自动静音运行，不会报错。
- **性能**：同屏最多 220 只敌人，低端安卓机如果卡顿，可以调小 `js/data.js` 里的 `MAX_ENEMIES`。
- **资质**：版号、软件著作权等上架要求以平台后台的最新规范为准。

## 加内容 / 调平衡

- **新武器**：在 `WEAPONS` 里加一项（近战 `type: 'melee'`，远程写 `proj`）；外观在 Blender 工程的 `weapons.py` 里建模（旧画风的代码外观在 `render.js` 的 `drawMeleeShape` / `drawGunShape`），图标在 `icons.js` 里加 `'w:新id'`。
- **新精英**：在 `ENEMIES` 里加一项（`bar: true` + 自己的 `ai`），把 id 加进 `ELITE_TYPES`（精英波会从中随机挑选），在 `core.js` 的 `updateEnemies` 里写 AI；模型在 `build.py` 里加 `e_新id`，并在 `pack.py` 的 `ENEMY_R` / `SIZE` / `BOSS` 里登记。
- **新道具**：在 `ITEMS` 里加一项。只改属性写 `mods`；特殊效果写 `special`，再到 `core.js` 里用 `run.special.xxx` 实现；图标在 `icons.js` 里加 `'i:新id'`（忘了加会显示一个问号，图标预览页里也会标出"缺"）。
- **新角色**：在 `CHARACTERS` 里加一项，配件外观在 `render.js` 的 `drawRobot` 里画（旧画风 / 精灵缺失时用）。
- **角色 / 敌人模型**：在 Blender 工程 `D:\Blender\Project\星屑拾荒者\scripts\` 里改：`build.py` 建模并渲染（`blender -b -P build.py -- <渲染目录> c_新角色id`，敌人用 `e_` 前缀），`pack.py` 打包图集并生成 `js/sprite-data.js`（`python pack.py <渲染目录> <游戏目录>`），`sheet.py` 出对比图；武器在 `weapons.py` 里（`blender -b -P weapons.py -- <武器渲染目录>`，每把 4 个品阶各一张，渲染完同样跑一次 `pack.py`）。地面装饰（岩石、晶簇、废铁、陨坑、蘑菇、草丛）在 `decor.py` 里（`blender -b -P decor.py -- <装饰渲染目录>`，渲染到 `renders\decor\`，再跑 `pack.py`），游戏里由 `render.js` 的 `buildGround` 一次性印进地面背景画布。
- **解锁条件**：`ui.js` 的 `UNLOCKS` 列表。角色写角色 id，装备写 `'w:武器id'` / `'i:道具id'`；未解锁的装备不会进商店。
- **难度曲线**：`data.js` 末尾的 `spawnRate`、`enemyHpMul`、`enemyDmgMul`、`priceMul`、`dropRate`。

当前数值下（机器人会挑东西买）：站桩第 3~4 波就倒；标准难度会走位约 30% 通关；轻松基本都能通关。

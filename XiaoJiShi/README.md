# 小集市（XiaoJiShi）

江南水乡风的街边游乐集市小游戏合集。打开游戏即进入阳光洒满石板路的 3D 集市场景，玩家可以自由走动探索整条游乐街，选择任意摊位进入游玩。所有摊位共用同一份钱包余额（首次游玩 100 元，本地存储键 `streetFair.save.v1`）。

目前集市已开放四个游乐摊位：**乌龟赛跑**、**套大鹅**、**刮彩票**、**抓娃娃**。

## 集市场景操作

| 操作 | 方法 |
| --- | --- |
| 自由走动 | 键盘按 `WASD` 或 `↑ ↓ ← →` 方向键走动；也可以直接点击/轻触石板路面走到目标位置、按住屏幕拖拽虚拟摇杆，或点顶部摊位导览标签让角色自动走过去。 |
| 选择并进入摊位 | 走到任意摊位前的金色区域，按 `E` / `空格` / `回车` 或点击屏幕下方「进入 xx 摊位」按钮进入；直接点击摊位或摊位招牌也会自动走过去并进入。 |
| 返回集市 | 在任意摊位中，随时点右上角小房子按钮即可回到集市场景，未扔完的余圈、未刮完的彩票、进行中的赛龟、剩余抓取次数都会自动保留，并在对应摊位招牌下显示提示。 |
| 邮箱与开发者发钱 | 集市右上角点信封按钮打开「小集市邮箱」，可一键领取开发者发放的零花钱，或粘贴 `XJS-...` 发钱口令/专属链接兑领。连点顶部「小集市」招牌 5 次、按 `Ctrl + Shift + D` 或访问 `?dev=1` 输入口令（默认 `8888`）可进入开发者模式，支持本机秒发到邮箱（同源多标签页实时弹窗）以及生成一次性防重领的发钱口令与链接。 |

## 四个游乐摊位一览

| 摊位 | 位置 | 玩法与价目 |
| --- | --- | --- |
| **乌龟赛跑** | 集市最左侧 | 选择 1~4 号冠军乌龟并押注 5 / 10 / 20 / 50 元：1号闪电绿龟 `2倍`、2号旋风蓝龟 `3倍`、3号烈焰红龟 `4倍`、4号皇冠金龟 `5倍`。途中会触发冲刺加速与打盹悬念，可按空格/按钮敲锣助威，押中冠军即时按赔率派奖！ |
| **套大鹅** | 集市中左 | 20 圈 10 元 / 50 圈 25 元 / 100 圈 50 元，支持中途补圈与一次甩多圈。白鹅/灰鹅 1 元、皇冠鹅王 5 元，含摊主大爷 10 段离线普通话语音。 |
| **刮彩票** | 集市中右 | 好运连连 20 元（最高 200 元）/ 招财大鹅 50 元（最高 500 元）/ 金玉满堂 100 元（最高 1000 元）/ 鸿运当头 200 元（最高 2000 元）。按住银金涂层实时刮开（或一键刮开），刮出中奖号码、★金鹅或★皇冠即中对应奖金。 |
| **抓娃娃** | 集市最右侧 | 投币 1 次 5 元 / 5 次 20 元。用方向键或左下角方向键移动 3D 机械爪，借助地面落点光圈对准玩偶中心按空格/「下爪！」；玩偶 8~12 元，稀有皇冠金鹅 25 元。 |

## 直接游玩

- Windows 双击 [启动游戏.cmd](启动游戏.cmd)，或用 Chrome、Edge 打开 [index.html](index.html)。无需安装依赖或启动服务器。
- 拷贝到其他设备时，单独带上 [小集市.html](小集市.html) 即可，所有脚本、图片与配音均已内嵌。

## 项目结构

| 路径 | 用途 |
| --- | --- |
| [Source/js/wallet.js](Source/js/wallet.js) | 小集市通用钱包与各摊位存档（`streetFair.save.v1`） |
| [Source/js/mail.js](Source/js/mail.js) · [mailApp.js](Source/js/mailApp.js) | 零后端邮箱系统、发钱口令/专属链接编解码校验与开发者发钱面板 |
| [Source/js/market.js](Source/js/market.js) · [marketModels.js](Source/js/marketModels.js) · [marketStage.js](Source/js/marketStage.js) · [marketApp.js](Source/js/marketApp.js) | 4 摊位 3D 集市场景模拟、建模、渲染与场景切换路由 |
| [Source/js/round.js](Source/js/round.js) · [flick.js](Source/js/flick.js) · [models.js](Source/js/models.js) · [hand.js](Source/js/hand.js) · [stage.js](Source/js/stage.js) · [keeper.js](Source/js/keeper.js) · [game.js](Source/js/game.js) | 「套大鹅」摊位完整逻辑、3D 渲染与摊主语音交互 |
| [Source/js/turtle.js](Source/js/turtle.js) · [turtleApp.js](Source/js/turtleApp.js) | 「乌龟赛跑」摊位赔率赛程模拟、3D 跑道与四只 3D 竞速乌龟 |
| [Source/js/lottery.js](Source/js/lottery.js) · [lotteryApp.js](Source/js/lotteryApp.js) | 「刮彩票」摊位彩票生成、银金刮奖涂层画布与即时兑奖 |
| [Source/js/claw.js](Source/js/claw.js) · [clawApp.js](Source/js/clawApp.js) | 「抓娃娃」摊位物理状态机、3D 玩偶柜与三爪机械臂 |
| [Source/js/feedback.js](Source/js/feedback.js) · [Source/audio/voice.js](Source/audio/voice.js) | 粒子特效、全摊位合成音效与摊主离线配音 |
| [Source/game.css](Source/game.css) | 集市与四个摊位的横竖屏响应式样式 |
| [Source/art](Source/art) | 小集市与四摊位立体招牌、文化墙、摊主、草坪、木桌与结算插画，详见 [dev/art.md](dev/art.md) |

## 开发与验证

```powershell
node dev/market.test.cjs
node dev/stalls.test.cjs
node dev/mail.test.cjs
node dev/round.test.cjs
node dev/keeper.test.cjs
node dev/build.cjs
```

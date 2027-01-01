# 小集市（XiaoJiShi）

江南水乡风的街边游乐集市小游戏合集。打开游戏即进入阳光洒满石板路的 3D 集市场景，玩家可以自由走动探索整条游乐街，选择任意摊位进入游玩。所有摊位共用同一份钱包余额（首次游玩 1000 元，本地存储键 `streetFair.save.v1`）。

目前集市已开放六个游乐摊位：**乌龟赛跑**、**套大鹅**、**刮刮乐**、**抓娃娃**、**开盲盒**、**弹弹珠**。

## 集市场景操作

| 操作 | 方法 |
| --- | --- |
| 自由走动 | 键盘按 `WASD` 或 `↑ ↓ ← →` 方向键走动；也可以直接点击/轻触石板路面走到目标位置或按住屏幕拖拽虚拟摇杆。 |
| 选择并进入摊位 | 直接点击摊位，角色会自动走过去并进入。也可以走到摊位前，按 `E` / `空格` / `回车` 或点击屏幕下方的进入按钮。 |
| 返回集市 | 在任意摊位中，随时点右上角小房子按钮即可回到集市场景，未扔完的余圈、刮奖进度和待领奖金、进行中的赛龟、剩余抓取次数、未拆的盲盒和手办图鉴都会自动保留。走近对应摊位时，下方按钮会提示继续游玩。 |
| 邮箱领奖 | 集市右上角点信封按钮打开「小集市邮箱」，可一键领取收到的礼金邮件，或在邮箱顶部粘贴礼金口令（`XJS-...`）即时兑换入账。 |

## 六个游乐摊位一览

| 摊位 | 位置 | 玩法与价目 |
| --- | --- | --- |
| **乌龟赛跑** | 集市最左侧 | 看头绳选小红、小黄、小白或小紫，押 5 / 10 / 20 / 50 元。每局随机分配 2、3、4、5 倍，每只都和上一局不同。开赛后倍率锁定，押中冠军按本局倍率派奖。可按空格或点按钮敲锣助威。 |
| **套大鹅** | 集市中左 | 20 圈 10 元 / 50 圈 25 元 / 100 圈 50 元，支持中途补圈与一次甩多圈。白鹅/灰鹅 1 元、皇冠鹅王 5 元，含摊主大爷 10 段离线普通话语音。 |
| **刮刮乐** | 集市中央 | 从两层货架挑票。好运连连、星光闪耀 20 元（最高 200 元）/ 招财大鹅、福猫送宝 50 元（最高 500 元）/ 金玉满堂、紫钻奇缘 100 元（最高 1000 元）/ 鸿运当头、金龙腾飞 200 元（最高 2000 元），支持一次买 1 / 5 / 10 张。买票时扣除票价，可一张一张手动刮开或点「刮开本张」，也可点「全部一次开完」瞬间开出整沓刮刮乐并切票查看每张结果。账单累计本次花费、已刮回金额和净收支，点「结算」一次领取全部奖金。 |
| **抓娃娃** | 集市右侧 | 投币 1 次 5 元 / 5 次 20 元。用方向键、WASD 或屏幕方向键移动机械爪。观察底板投影和两侧导轨滑块，按空格或点「下爪」。玩偶 8~12 元，稀有皇冠金鹅 25 元。抓到的玩偶落入左下方的取物仓，保留到下次下爪。 |
| **开盲盒** | 集市右侧 | 江南小伙伴毛绒系列每盒 10 元，常规款为歪嘴大鹅、发呆青蛙、打工小猪和咸鱼猫，稀有款为招财胖虎。各款按原图鉴位置继承解锁状态和持有数量。隐藏款「玉兰小羊」概率 2%，回收价 60 元。选盒购买，点盒子拆封。图鉴记录已解锁的手办和持有数，可按件回收。回收不会抹去解锁状态。 |
| **弹弹珠** | 集市最右侧 | 每颗 1 元。一次投 1、5 或 10 元。下拉红杆或按住空格蓄力，松开发射。奖金自动入账，余珠可原价兑换。 |

## 弹弹珠

力度不足 35% 时，球碰到顶部红白挡板后沿轨道退回，消耗本颗弹珠且无奖。力度达到 35% 后，挡回概率随力度从 13.8% 线性降到满力时的 6%。

| 从左到右 | 1 号 | 2 号 | 3 号 | 4 号 | 5 号 | 6 号 | 7 号 | 8 号 | 9 号 | 10 号 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 奖励 | 200 元 | 100 元 | 50 元 | 20 元 | 10 元 | 5 元 | 1 元 | 补一颗 | 无 | 无 |
| 通过挡板后的概率 | 0.03% | 0.08% | 0.20% | 0.55% | 1.15% | 2.90% | 10.90% | 17% | 27.60% | 39.59% |

发射时按权重选入口，再从对应的 24 条轨迹中选一条，按固定时间步模拟弹珠与碰钉、挡边的碰撞。发射中刷新会沿用原来的入口和轨迹，落孔时只结算一次。

## 直接游玩

- Windows 双击 [启动游戏.cmd](启动游戏.cmd)，或用 Chrome、Edge 打开 [index.html](index.html)。无需安装依赖或启动服务器。
- 拷贝到其他设备时，单独带上 [小集市.html](小集市.html) 即可，所有脚本、图片与配音均已内嵌。

## 刮刮乐玩法

| 款式 | 获奖条件 |
| --- | --- |
| 好运连连 | 与票上中奖号码一致，或刮出皇冠、金鹅 |
| 招财大鹅 | 每只金鹅都能拿到该格奖金 |
| 金玉满堂 | 一格中出现三个相同图案 |
| 鸿运当头 | 锦鲤重量超过本张的鱼王 |
| 星光闪耀 | 同一横排刮出三颗星，领取该排奖金 |
| 福猫送宝 | 猫爪倍率乘以格内金额，空袋无奖 |
| 紫钻奇缘 | 同名宝石凑成一对，按标注金额兑一次 |
| 金龙腾飞 | 全票集齐三颗龙珠，领取本张宝藏 |

旧票继续沿用购买时的号码规则。新购票从货架到刮奖页使用同一套插画和奖金信息。

## 项目结构

| 路径 | 用途 |
| --- | --- |
| [Source/js/wallet.js](Source/js/wallet.js) | 小集市通用钱包与各摊位存档（`streetFair.save.v1`） |
| [Source/js/mail.js](Source/js/mail.js) · [mailApp.js](Source/js/mailApp.js) | 玩家邮箱系统与礼金口令/专属链接校验兑领 |
| [Source/js/market.js](Source/js/market.js) · [marketModels.js](Source/js/marketModels.js) · [marketStage.js](Source/js/marketStage.js) · [marketApp.js](Source/js/marketApp.js) | 4 摊位 3D 集市场景模拟、建模、渲染与场景切换路由 |
| [Source/js/batches.js](Source/js/batches.js) | 重复模型合批、阴影和 3D 分辨率自适应 |
| [Source/js/round.js](Source/js/round.js) · [flick.js](Source/js/flick.js) · [models.js](Source/js/models.js) · [hand.js](Source/js/hand.js) · [stage.js](Source/js/stage.js) · [keeper.js](Source/js/keeper.js) · [game.js](Source/js/game.js) | 「套大鹅」摊位完整逻辑、3D 渲染与摊主语音交互 |
| [Source/js/turtle.js](Source/js/turtle.js) · [turtleApp.js](Source/js/turtleApp.js) | 「乌龟赛跑」摊位赔率赛程模拟、3D 跑道与四只 3D 竞速乌龟 |
| [Source/js/lottery.js](Source/js/lottery.js) · [lotteryApp.js](Source/js/lotteryApp.js) | 「刮刮乐」货架选票、刮奖涂层、本次购彩账单与手动结算 |
| [Source/js/blind.js](Source/js/blind.js) | 开盲盒、图鉴收藏、回收与存档 |
| [Source/js/claw.js](Source/js/claw.js) · [clawApp.js](Source/js/clawApp.js) · [clawCabinet.js](Source/js/clawCabinet.js) | 「抓娃娃」摊位物理状态机、3D 玩偶柜与三爪机械臂 |
| [弹珠规则](Source/js/pinball.js) · [3D 机台](Source/js/pinballStage.js) · [操作与结算](Source/js/pinballApp.js) | 挡板、轨迹、入口概率和奖金 |
| [摊主台词](Source/js/stallKeeper.js) · [录音切分](dev/boss-voice.cjs) | 按事件播放独立配音，刮刮乐、抓娃娃、盲盒和弹珠共 30 句新录音 |
| [Source/js/feedback.js](Source/js/feedback.js) · [Source/audio/voice.js](Source/audio/voice.js) | 粒子特效、全摊位合成音效与摊主离线配音 |
| [Source/game.css](Source/game.css) | 集市与五个摊位的横竖屏响应式样式 |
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

已安装 Playwright 和 Chrome 时，可用 `node dev/perf.cjs profile` 测试主街行走、套鹅和一次甩 100 圈的渲染开销。加入 `--packed` 可检查单文件版。测试使用固定的模拟时间步长，帧间隔取自浏览器实际时间，结果受显示器刷新率影响。

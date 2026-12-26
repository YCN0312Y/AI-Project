# AI 项目集

渝常念的 AI 辅助创作项目集，收录 5 款游戏、Windows 开发与效率工具，以及短剧、MV 和配乐作品。

## 游戏一览

| 游戏 | 玩法 | 平台与技术 | 游玩入口 |
| --- | --- | --- | --- |
| [指临前线](ZhiLinQianXian/README.md) | 经营根据地、招募部队，沿道路派兵驻防，在遭遇战中实时指挥 | 横屏网页 / 微信小游戏 · JavaScript、Canvas 2D | [在线游玩](https://ycn0312y.github.io/AI-Project/) |
| [鬼新娘](GuiXinNiang/) | 第一人称探索沈府，借红盖头寻找三件信物，躲避追捕并逃离老宅 | 电脑 / 手机网页 · TypeScript、Three.js、Vite | [在线游玩](https://ycn0312y.github.io/AI-Project/GuiXinNiang/) |
| [缅因猫抚摸模拟器](Cat/README.md) | 抚摸、喂食、翻身、踩奶，切换八个视角看猫 | 电脑 / 手机网页 · JavaScript、WebGL 2 | [在线游玩](https://ycn0312y.github.io/AI-Project/Cat/) |
| [扩编战争](KuoBianZhanZheng/README.md) | 拖动部队自动作战，三支同级部队合并升级，从班扩编到方面军，挑战 50 关 | 竖屏网页 / 微信小游戏 · JavaScript、Canvas 2D | [本地预览与微信导入](#扩编战争) |
| [中国象棋](XiangQi/README.md) | 本地双人或三档难度人机对弈，支持悔棋、走法推荐、计时、存档和逐手复盘 | 桌面 · Python、Pygame、NumPy | [本地运行](#中国象棋) |

## 本地运行

各项目独立运行。以下命令均从仓库根目录开始，按需选择一组执行。网页开发使用 Node.js，涉及 npm 的项目需在各自目录安装依赖。

### 指临前线

Windows 可双击 `ZhiLinQianXian/启动游戏.cmd`。使用命令行启动后，访问 <http://localhost:8136/>。

```sh
cd ZhiLinQianXian
npm ci
npm start
```

在 `ZhiLinQianXian/` 下运行 `npm test` 可执行游戏逻辑测试。双击 [启动开发者模式.cmd](ZhiLinQianXian/启动开发者模式.cmd) 可打开[调试面板](ZhiLinQianXian/Developer/)，按 `F2` 调整参数，按 `F3` 触发敌袭。

| 目标 | 命令 | 输出 |
| --- | --- | --- |
| 静态网站 | `npm run build:web` | `Builds/Website/` |
| 手机单文件离线版 | `npm run build:mobile` | `Builds/WebSave/指临前线-手机版.html` |
| 微信小游戏 | `npm run build:minigame` | `Builds/WeChatVersion/`，可导入微信开发者工具 |

### 鬼新娘

```sh
cd GuiXinNiang
npm ci
npm run dev
```

打开终端显示的地址，默认是 <http://localhost:5173/>。电脑端用 `WASD` 移动，`E` 交互，`F` 切换红盖头，`Shift` 屏息。手机端建议横屏，左手移动、右手转向。

运行 `npm run build` 进行类型检查并生成 `dist/`，再用 `npm run preview` 预览发布版。

### 缅因猫抚摸模拟器

用支持 WebGL 2 的浏览器直接打开 [Cat/Source/index.html](Cat/Source/index.html) 即可离线游玩。Windows 也可双击 `Cat/启动猫猫模拟器.cmd`。如需本地服务，运行以下命令后访问 <http://127.0.0.1:8148/>。

```sh
cd Cat
node serve.cjs 8148
```

本地预览和 GitHub Pages 都加载 [Cat/Source/js/](Cat/Source/js/) 中的脚本。[Cat/js/](Cat/js/) 另存了一组布局、物理和渲染脚本，修改它们不会改变当前网页。

### 扩编战争

```sh
cd KuoBianZhanZheng
node dev/serve.js 8124
```

- **开发预览**　打开 <http://localhost:8124/dev/index.html>。游戏逻辑、素材和网页适配层位于 [Source/](KuoBianZhanZheng/Source/)。
- **发布版预览**　在同一项目目录另开终端，运行 `node tools/build-web.cjs`，再访问 <http://localhost:8124/site/index.html>。
- **微信小游戏**　在微信开发者工具中导入 `KuoBianZhanZheng/Source/`。本地 `Package/` 下的 `KuoBianZhanZheng-Development` 保留测试入口，`KuoBianZhanZheng-WeChat-Game` 用于正式上传。

网页版将进度保存在当前浏览器中，清除站点数据会丢失进度。微信版使用微信本地存储。

### 中国象棋

```sh
cd XiangQi
python -m pip install -r requirements.txt
python Source/main.py
```

对局存档保存在 `XiangQi/saves/`。在 `XiangQi/` 下运行 `python -m unittest discover -s Source/tests` 可检查走棋规则、AI 和复盘功能。

## 工具

| 工具 | 用途 | 入口 |
| --- | --- | --- |
| [YCN UE Tools](Tool/UEAutoInclude/) | Visual Studio 2022 插件，为 UE5 C++ 代码补全头文件引用和前向声明 | [构建指南](Tool/UEAutoInclude/PLUGIN_ARCHITECTURE.md) · [安装说明](Tool/UEAutoInclude/安装说明.txt) |
| [YCNTokens](Tool/YCNTokens/README.md) | Windows 桌面看板，读取本机日志，按日期、工具和模型统计 Token 用量与费用，支持导出 CSV | [桌面端源码](Tool/YCNTokens/Desktop/) · [构建脚本](Tool/YCNTokens/Build-Launcher.ps1) |
| 文件批量重命名 | 批量删除文件名中的指定文字，保留扩展名，执行前检查重名冲突 | [PowerShell 脚本](Tool/重命名批处理文本.ps1)，加 `-PreviewOnly` 可仅预览 |

仓库提供工具源码。首次使用时，在 Visual Studio 2022 中以 Release 配置构建 [UEAutoInclude.csproj](Tool/UEAutoInclude/src/UEAutoInclude.csproj) 即可生成 VSIX 安装包。构建 YCNTokens 需要 Windows、.NET 9 SDK、WebView2 和 Node.js 24，在 `Tool/YCNTokens/` 下用 PowerShell 运行 `.\Build-Launcher.ps1`，然后打开 `YCNTokens.exe`。

## 视频与音频

- **[《我乘着风飞过来》MV](Video/MV/WoChengZheFengGuoLai/)**　包含 [MP4 成片](Video/MV/WoChengZheFengGuoLai/WoChengZheFengGuoLai_MV.mp4)、HTML 动画、音乐素材和 [PowerShell 导出脚本](Video/MV/WoChengZheFengGuoLai/Export-MV.ps1)。
- **AI 小短剧《加班后的便利店：老大管不住大肥鱼了》**　`Video/AI小短剧/` 收录剧本、角色素材和参考图。
- **《鬼新娘》预告片**　`GuiXinNiang/` 下的 `GhostBride_Trailer_Rescored.mp4` 为重新配乐版，另有 MP3 和 WAV 格式的配乐。
- **背景音乐**　`Video/AIBGM.m4a`。

> AI 小短剧、AIBGM 和《鬼新娘》重新配乐版预告片及其配乐仅保存在本地工作区，克隆仓库时不包含这些文件。

## GitHub Pages 部署

[默认发布流程](.github/workflows/deploy-zhilinqianxian.yml)将《指临前线》发布到站点首页，同时将缅因猫模拟器和《鬼新娘》分别发布到 `/Cat/` 和 `/GuiXinNiang/` 子目录。向 `main` 推送这三个项目或该工作流的改动会触发部署。仅修改根目录 README 不会触发部署。

[《扩编战争》发布流程](.github/workflows/deploy-kuobianzhanzheng.yml)需手动触发。它与默认流程共用同一个站点，**发布后会将首页切换为《扩编战争》**，两个子目录仍会保留。

## 作者

渝常念 · [ycn2182651251@gmail.com](mailto:ycn2182651251@gmail.com)

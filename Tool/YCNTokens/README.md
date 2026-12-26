# YCNTokens 本机用量看板

在 Windows 桌面双击 **YCNTokens**，即可启动独立的 Windows 窗口。再次双击会激活已打开的窗口。退出时会保存窗口位置与大小。桌面程序使用 .NET 9 Windows Desktop 和系统 WebView2 控件显示本地界面，启动和刷新时直接调用 Node.js 读取日志，无需打开浏览器或启动 HTTP 服务。

历史用量直接复用本地日志。若旧网页版中有手动填写的单价和账单，可以运行一次 **legacy\旧网页版设置迁移.cmd**，在原浏览器及原用户配置下打开旧版，点击“单价设置 → 备份设置”。再回到桌面程序，点击“单价设置 → 导入设置”，选择刚保存的 JSON 并确认。完成后关闭旧版命令窗口即可。此迁移工具会启动本机网页服务，仅迁移时需要。

## 日常使用

首次打开默认使用暗色模式。点击右上角的太阳或月亮按钮切换主题。桌面版与离线快照分别保存设置。

- 选“今天”看当日工具和模型，或切换到近 7 天、近 30 天、本月、全部。日期按电脑当地时间归类。“今日 Token”跟随工具筛选，独立于所选时段。
- 点击趋势图的一天查看明细。最下方切换“按日期”或“按模型”汇总，模型按工具分别统计。同一模型的自定义价格跨工具生效。CSV 总是导出当前筛选后的每日工具和模型明细，含双币金额。
- 在“单价设置”填写每百万 Token 的美元单价和参考汇率。默认 1 美元按 7 元换算，非实时行情。四个价格可以填 0，全部清空恢复参考值。单价改动用于全部历史日期。
- 在“每日 × 模型”的“实付”列填入当天该模型的实付合计。重复保存会覆盖该项，清空并保存撤销。未记录金额显示横线。请勿将同一笔订阅费重复录入多个模型。
- 实时页面可见时每分钟更新，手动刷新最短间隔约 4 秒。重新启动会重扫有变化的文件。查看静态快照请打开 [.local/用量看板.html](.local/用量看板.html)。该快照只含生成时的日志统计，快照内的刷新仅重新载入文件。
- 桌面端设置与实付记录保存在 .local/WebView2 的独立配置中。请保留此目录，移动项目或重装前先用“备份设置”保存 JSON。CSV 用于查阅统计。

## 订阅额度

首页并列展示 Codex 和 Antigravity 的 5 小时、每周剩余百分比、重置时间和倒计时。时间按这台电脑的本地时区显示。额度独立于历史统计筛选，币种与汇率跟随看板。两个周期互相重叠，金额不可相加。

- Codex 从本机最新的 `token_count.rate_limits` 读取套餐与额度，按 300 分钟和 10080 分钟识别窗口。没有新请求时保留记录时间，重置时间过后等待新数据。
- Antigravity 桌面面板通过 Google 官方 [agy usage --json](https://antigravity.google/docs/cli/commands/usage/) 查询当前 CLI 登录账号。下拉框可选择 Gemini 或 Claude 和 GPT 模型组。官方没有给出重置时间时，面板会注明。桌面应用启动先读上次结果，窗口可见时随看板刷新，成功后缓存约 3 分钟，失败保留上次数据并提示。离线快照和旧网页只读缓存。
- 本机查询程序位于 `.local/antigravity-cli/agy.exe`，本次使用 Google 签名的 1.6.4 版。迁移电脑时请使用 Google 官方 CLI 1.5.22 或更高版本，并确认其登录账号与桌面端一致。CLI 需要联网查询 Google。YCNTokens 不读取登录凭据，不把对话或用量日志传给 CLI，只保留模型组名称、额度百分比、重置时间和同步状态。
- 预计剩余金额按该周期内截至额度记录时刻的本机已定价 API 费用 × 剩余比例 ÷ 已用比例计算，按模型组匹配。缺少周期起点、可计价记录或已用不足 5% 时显示“待估算”。其他设备、账号切换、共享额度、未知模型、计费模式的差异都会影响结果。
- “额度详情与设置”可查看未定价用量、按周期填写满额美元参考价，或录入剩余比例和本地重置时间。填写满额价后用它乘以剩余比例，清空恢复自动推算。更新的服务方记录优先。额度设置单独保存在本机 WebView 的 `ycn-quotas-v1` 中，不包含在单价与账单备份里。

## 数据口径

总 Token = 普通输入 + 缓存读 + 缓存写 + 输出。输出包含模型推理，未重复叠加。缓存读取是重复利用的上下文，因此总量可能显著高于手动输入的字数。只统计本机仍有用量记录的请求，删除日志会影响历史统计。工具中的“记录条数”可能包含压缩、后台请求及自动审查。无单价的行保留 Token，估算显示未定价，部分合计以星号提示。实付、工具记录、API 估算和 WorkBuddy 积分分开处理。

| 来源 | 用户主目录下的读取位置 | 处理方式 |
| --- | --- | --- |
| Codex | .codex/sessions 及 archived_sessions | 优先逐次 token_usage_record，兼容旧 token_count。排除压缩后新文件开头继承的计数快照。保留有独立用量的自动审查和上下文压缩。累计会话计数可能重置或缺少这些请求 |
| Claude Code | .claude/projects | 按消息 ID 和可用的请求 ID 去重，取完整输出，包含子代理 |
| Antigravity | .gemini/antigravity 和 antigravity-cli 的 conversations/*.db | 只读 gen_metadata 和 steps 的二进制元数据，按生成步骤时间归日。应用内部格式可能变化，参见 [格式参考](https://github.com/getagentseal/codeburn/blob/main/docs/providers/antigravity.md) |
| DeepSeek Harness | .dsh/sessions | 解压多段 .jsonl.zstd，读取 request/context 和 assistant/message，缓存独立计数 |
| OpenCode | .local/share/opencode/opencode.db | 新旧 message、session_message 中含用量的消息，包括压缩。来源窗口核对会话总量。仅工具明确记录为零的 -free 模型按零估算 |
| WorkBuddy | .workbuddy/projects 及 workbuddy.db | 按消息的 rawUsage 统计。积分按明细汇总，来源窗口另外展示 session_usage 会话积分和差额 |

支持 CODEX_HOME、CLAUDE_CONFIG_DIR、DSH_HOME、XDG_DATA_HOME 及 OPENCODE_DB。

## 费用与隐私

内置单价可在 rates.cjs 查看。按当前参考价统一回算历史，不自动获取发票、订阅额度、促销、服务商折扣、税费、图片和搜索等工具费用。GPT-5.6 和 GPT-6 系列按单次输入超过 272,000 的 API 长上下文倍率估算，输入和缓存乘 2，输出乘 1.5，使用 30 分钟缓存写入价格。DeepSeek 采用峰时参考价。个别模型使用本机 CC Switch 的 model_pricing 表匹配。订阅用户的实付可能与 API 等价费用差别很大。

参考 [OpenAI GPT-6.3 Astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra)、[OpenAI GPT-6.2 Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol)、[Gemini](https://ai.google.dev/gemini-api/docs/pricing)、[Claude](https://platform.claude.com/docs/en/about-claude/pricing)、[DeepSeek](https://api-docs.deepseek.com/quick_start/pricing) 和 [Z.ai](https://docs.z.ai/guides/overview/pricing) 的公开价目。

程序在内存解析本地记录，不上传日志。.local 下保存桌面配置、快照和统计缓存。统计缓存含文件和请求标识的摘要、模型、日期、用量与费用字段，不复制对话正文。目录已被 Git 忽略。快照、设置备份与 CSV 含个人用量，请勿公开。

## 维护

- 双击项目根目录的 `YCNTokens.exe` 即可启动，它是内嵌 `YCNTokens.ico` 图标的单文件启动器，会通过本机 dotnet 启动 `App\YCNTokens.dll`（`App\YCNTokens.exe` 也可直接运行）。窗口图标同样使用 `YCNTokens.ico`。`legacy\YCNTokens.pyw` 保留为备用入口。
- 桌面程序依赖 Windows x64、.NET 9 桌面运行时、WebView2 Runtime 和 Node.js 24.19。关闭软件后用 .NET 9 SDK 执行 `.\Build-Launcher.ps1`，可重新构建头像、App 目录、根目录 exe，并在项目目录生成 `YCNTokens.lnk` 快捷方式；需要恢复桌面入口时把它复制到桌面即可。
- `dotnet App\YCNTokens.dll --verify` 用独立 WebView2 配置测试本地显示和数据刷新，结果在 .local/desktop-test.txt。

- `node src\server.cjs --snapshot` 只更新快照
- `node --test tests\test.cjs` 使用临时模拟日志测试各读取器
- `node tests\verify.cjs` 使用 Playwright 和本机 Chrome 验证界面。需要存在可调价的用量记录，且本机端口空闲

## 目录结构

- `YCNTokens.exe` / `YCNTokens.ico`：根目录启动器与图标
- `App\`：已发布的 .NET 桌面程序
- `Desktop\`：.NET 桌面程序源码；`Launcher\`：根目录 exe 的启动器源码
- `src\`：界面与日志统计源码（Node.js / 静态页面）
- `tests\`：读取器测试与界面验证脚本
- `Assets\`：头像原图与 128px 图标
- `legacy\`：旧网页版迁移脚本与 `YCNTokens.pyw` 备用入口
- `.local\`：运行配置、缓存、快照与离线构建依赖（含个人用量，请勿公开）

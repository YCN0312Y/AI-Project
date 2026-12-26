# YCN UE Tools (`UEAutoInclude`) 插件架构与扩展开发指南

> 本文档面向后续开发者或其他 AI 编程会话，提供该 Visual Studio 2022 VSIX 插件的完整目录结构、核心设计、命令体系、构建发布流程与扩展规范，阅读本文即可直接上手开发新功能，无需依赖历史对话上下文。

---

## 1. 插件定位与基本信息

- **插件显示名**：`YCN UE Tools (Auto Include & Forward Decl)`
- **工程/程序集名**：`UEAutoInclude`（.NET Framework 4.7.2，C#）
- **当前版本**：`1.1.0`
- **VSIX Identity ID**：`UEAutoInclude.9a2e4c1b-8d6e-4f1b-9c4e-5a91d48e4b7f`
- **目标 IDE**：Visual Studio 2022 64-bit (`[17.0, 18.0)`，Community / Pro / Enterprise)
- **核心理念**：专为 Unreal Engine C++ 打造的极轻量 VS 扩展——**不接管 IntelliSense、不驻留重型 AST 数据库**，仅在用户触发命令时通过原生 VS SDK 缓冲区 API 与本地文本索引完成代码辅助操作，避免类似 Visual Assist 的内存膨胀与卡顿。

---

## 2. 目录结构

```text
UEAutoInclude/
├── UEAutoInclude.vsix              # 【发布产物】最新版 VSIX 安装包（Release 编译后自动同步到此）
├── 安装说明.txt                     # 面向终端用户的安装、使用与排错指南
├── PLUGIN_ARCHITECTURE.md          # 本文档（面向开发者/AI 的架构与扩展指南）
└── src/                            # 插件完整源码工程
    ├── UEAutoInclude.csproj        # MSBuild 项目文件（含自动复制到上层 .vsix 的 Post-Build Target）
    ├── source.extension.vsixmanifest # VSIX 清单（版本号、ID、展示名、VS 版本范围）
    ├── UEAutoIncludePackage.cs     # AsyncPackage 入口，持有共享 UEHeaderIndex 并注册所有命令
    ├── UEAutoIncludePackage.vsct   # VS 命令表（定义 YCN 子菜单、按钮、分组、快捷键）
    ├── UEHeaderIndex.cs            # UE 项目与引擎头文件扫描器、评分器、符号类型识别与磁盘缓存(v2)
    ├── EditorTextHelper.cs         # 原生 VS 编辑器文本操作封装（光标取词、插入文本、状态栏、Output 窗口日志）
    ├── AddIncludeCommand.cs        # 命令 0x0100：自动补全 #include（Shift+Alt+I）
    ├── RefreshIndexCommand.cs      # 命令 0x0101：强制重建项目与引擎头文件索引
    ├── AddForwardDeclCommand.cs    # 命令 0x0102：自动补全前向声明 class/struct/enum class（Shift+Alt+F）
    ├── CandidatePickerWindow.cs    # 多候选头文件时的深色 WPF 弹窗选择器
    └── Properties/
        └── AssemblyInfo.cs         # 程序集版本信息（需与 vsixmanifest 同步递增）
```

---

## 3. 核心架构与模块职责

### 3.1 包入口与生命周期 (`src/UEAutoIncludePackage.cs`)
- 继承 `AsyncPackage`，使用 `[ProvideAutoLoad(UIContextGuids80.SolutionExists, PackageAutoLoadFlags.BackgroundLoad)]` 在打开解决方案时后台加载。
- Package GUID：`{7E42B91D-5A8C-4F12-9B3E-81C6E4D2F0A5}`
- 持有单例共享的 `internal UEHeaderIndex HeaderIndex { get; }`，供所有命令共享内存索引（避免重复加载）。
- 在 `InitializeAsync` 中切回主线程依次调用各命令的 `InitializeAsync(this)`。

### 3.2 菜单与快捷键体系 (`src/UEAutoIncludePackage.vsct`)
- CommandSet GUID：`{A3F51C8E-2D94-4B76-8E1A-6C4D9F20B812}`
- 菜单层级设计：所有功能统一收纳在 **`YCN`** 二级子菜单下，同时挂载到 **代码编辑器右键菜单**（`IDM_VS_CTXT_CODEWIN`）和 **顶部工具菜单**（`IDM_VS_MENU_TOOLS`），通过 `<CommandPlacements>` 复用同一套分组避免重复定义。

| 符号名 | ID (Hex) | CommandName | 快捷键 (Text Editor) | 功能 |
| :--- | :--- | :--- | :--- | :--- |
| `ToolsMenuGroup` | `0x1020` | - | - | 挂载在 `IDM_VS_MENU_TOOLS` 的宿主组 |
| `EditorContextMenuGroup` | `0x1021` | - | - | 挂载在 `IDM_VS_CTXT_CODEWIN` 的宿主组 |
| `YcnEditorSubMenu` | `0x1030` | - | - | 右键菜单中的 `YCN` 子菜单 |
| `YcnToolsSubMenu` | `0x1031` | - | - | 顶部 `Tools` 中的 `YCN` 子菜单 |
| `YcnSubMenuPrimaryGroup` | `0x1040` | - | - | `YCN` 子菜单主功能分组 |
| `YcnSubMenuUtilityGroup` | `0x1041` | - | - | `YCN` 子菜单工具/维护分组（分隔线下方） |
| `AddIncludeCommandId` | `0x0100` | `YCN.AddInclude` | `Shift+Alt+I` | 自动插入 `#include` |
| `RefreshIndexCommandId` | `0x0101` | `YCN.RefreshIndex` | 无 | 手动重建头文件索引 |
| `AddForwardDeclCommandId` | `0x0102` | `YCN.AddForwardDeclaration` | `Shift+Alt+F` | 自动插入前向声明 |

> **新增命令 ID 约定**：从 `0x0103` 开始顺延；如需新增子分组，从 `0x1042` 开始顺延。

### 3.3 编辑器公共辅助层 (`src/EditorTextHelper.cs`)
所有与 VS 编辑器交互的逻辑都应优先通过 `EditorTextHelper` 完成，**不要**退回到易失效的 `EnvDTE.TextDocument`：
- `GetDocumentPath(IVsTextLines, DTE2)`：优先使用 `IPersistFileFormat.GetCurFile` 获取当前缓冲区路径，兜底使用 `dte.ActiveDocument.FullName`。
- `GetSymbolUnderCaret(IVsTextView, IVsTextLines)`：若用户选中了合法 C++ 标识符则直接取选区；否则按原生 `GetCaretPos` + `GetLineText` 向左右扩展提取光标下完整标识符。
- `InsertTextAtLine(IVsTextLines, lineCount, insertLine0Based, text, out hr)`：通过 `IVsTextLines.ReplaceLines` 原子插入，原生支持 `Ctrl+Z` 撤销且无需保存文件。
- `ReportInfo(IVsStatusbar, msg)` / `LogToOutput(msg)` / `ShowMessageBox(...)`：统一写入状态栏（前缀 `YCN:`）与 Output Window 独立面板 **`YCN UE Tools`**（Pane GUID：`{E6B5A3C2-4D18-4A9E-9F21-7C3B2D1E5A88}`）。

### 3.4 UE 头文件索引引擎 (`src/UEHeaderIndex.cs`)
- **数据结构**：
  - `HeaderOrigin`：`Project` / `ProjectPlugin` / `EngineRuntime` / `EnginePlugin` / `EngineOther`
  - `SymbolKind`：`Unknown` / `Class` / `Struct` / `EnumClass` / `Namespace`
  - `HeaderCandidate`：`IncludePath`, `Origin`, `ModuleName`, `Kind`, `Score`
- **项目与引擎自动发现**：
  - 向上查找 `.uproject` 确定项目根目录。
  - 解析 `.uproject` 中的 `EngineAssociation`，结合 Windows 注册表（`HKLM\SOFTWARE\EpicGames\Unreal Engine\<ver>`、`HKCU\SOFTWARE\Epic Games\Unreal Engine\Builds`）与 Launcher 配置定位引擎 `Engine/` 目录。
  - 读取各模块 `*.Build.cs`，检测是否包含 `(Public|Private)IncludePaths.Add*(...ModuleDirectory...)` 来决定项目头文件的相对路径是否省略模块名前缀（例如 `AbilitySystem/YCNAttributeSet.h`）。
- **正则解析**：
  - `TypeDeclRegex`：匹配 `class` / `struct` 定义（带 `*_API`、`alignas`、`final`、`{` 或 `:`，自动排除 `;` 结尾的前向声明），并捕获 `kw` 区分 `Class` vs `Struct`。
  - `EnumDeclRegex`：匹配 `enum` / `enum class` / `enum struct`。
  - `NamespaceDeclRegex`：匹配 `namespace Xxx {`。
- **磁盘缓存 (v2)**：
  - 位置：`%LocalAppData%\UEAutoInclude\engine_<12位SHA256哈希>_v2.cache`
  - 行格式（5 字段竖线分隔）：`symbol|includePath|originInt|moduleName|kindInt`
  - 仅缓存引擎头文件（约 3.4 万符号，冷扫 ~1.7s，读缓存 ~40ms）；项目自身 `Source/` 每次按需实时扫描（几十毫秒），确保新加的类立刻可查。
- **核心查询接口**：
  - `EnsureIndexed(documentPath, forceRebuild)`
  - `RefreshProjectOnly(documentPath)`
  - `Lookup(symbol, currentDocPath)`（带多维度打分排序）
  - `LookupPrefixFallback(prefix, currentDocPath)`（输入不完整时的前缀联想候选）
  - `TryGetSymbolKind(symbol)`（供前向声明等命令快速查询符号是 `Class` / `Struct` / `EnumClass`）

### 3.5 已实现命令逻辑摘要
1. **`AddIncludeCommand` (`0x0100`)**：
   - 未命中时自动触发 `RefreshProjectOnly` 重扫项目；仍未命中时走 `LookupPrefixFallback` 弹出候选框。
   - 多候选且最高分领先不足 `180` 分时，弹出 `CandidatePickerWindow`。
   - `.h` 文件严格插入到 `*.generated.h` **之前**（满足 UHT 规则）；`.cpp` 文件插在最后一个 `#include` 之后；自动去重。
2. **`AddForwardDeclCommand` (`0x0102`)**：
   - 优先调用 `UEHeaderIndex.TryGetSymbolKind(symbol)`（索引未加载时零阻塞降级到 UE 命名前缀推断：`F*`→`struct`、`E*`→`enum class ... : uint8;`、其余→`class`）。
   - 自动检测当前文件是否已有同名声明或定义（去重）。
   - 自动插入到 `#include`（含 `*.generated.h`）之后、`UCLASS/USTRUCT/UENUM/class/struct` 主体之前，并按同类声明自动归组与维护空行。
3. **`RefreshIndexCommand` (`0x0101`)**：
   - 在后台线程调用 `EnsureIndexed(probePath, forceRebuild: true)` 重建引擎与项目索引并更新 `_v2.cache`。

---

## 4. 本地编译、测试与发布流程

### 4.1 构建依赖（NuGet）
`src/UEAutoInclude.csproj` 使用 PackageReference（无需在 VS 中手工装 VSSDK 工作负载，纯 MSBuild 命令行即可构建）：
- `Microsoft.VisualStudio.SDK` (`17.0.32112.339`)
- `Microsoft.VSSDK.BuildTools` (`17.12.2069`)
- `Microsoft.NETFramework.ReferenceAssemblies.net472` (`1.0.3`)

### 4.2 编译命令（PowerShell）
```powershell
# 首次在新机器编译如缺少 NuGet 缓存，先加 /t:Restore
& "<VS2022安装路径>\MSBuild\Current\Bin\MSBuild.exe" "src\UEAutoInclude.csproj" /t:Rebuild /p:Configuration=Release /v:minimal
```
> 本机 VS 2022 MSBuild 路径参考：`F:\YU\Software\Visual Studio\2022\Community\MSBuild\Current\Bin\MSBuild.exe`

**自动同步产物**：Release 构建成功后，`UEAutoInclude.csproj` 中的 `CopyVsixToDistRoot` Target 会自动将 `src\bin\Release\UEAutoInclude.vsix` 复制覆盖到最外层的 `UEAutoInclude.vsix`。

### 4.3 离线单元测试（无需启动 VS）
可在 PowerShell 中直接反射加载 `src\bin\Release\UEAutoInclude.dll` 测试 `UEHeaderIndex`（注意不要用 `Add-Type -Path`，因为 VS SDK 程序集不在 PowerShell 默认 probing 路径中）：
```powershell
$asm = [System.Reflection.Assembly]::LoadFrom("e:\YU\UE\GASProject\Tools\UEAutoInclude\src\bin\Release\UEAutoInclude.dll")
$idx = [Activator]::CreateInstance($asm.GetType("UEAutoInclude.UEHeaderIndex"))
$idx.EnsureIndexed("e:\YU\UE\GASProject\Source\GASProject\GASProject.cpp", $false)
$idx.TryGetSymbolKind("FGameplayTag")
$idx.Lookup("UYCNAttributeSet", "e:\YU\UE\GASProject\Source\GASProject\GASProject.cpp")
```

### 4.4 发版检查清单
每次新增功能发布新版本时：
1. 同步递增 `src/source.extension.vsixmanifest` 的 `Version="x.y.z"` 和 `src/Properties/AssemblyInfo.cs` 的 `AssemblyVersion` / `AssemblyFileVersion`。
2. 如修改了缓存字段结构，递增 `UEHeaderIndex.cs` 中的缓存文件名后缀（例如 `_v2.cache` → `_v3.cache`）。
3. Release 重新编译，确认 0 Error / 0 Warning，并检查最外层 `UEAutoInclude.vsix` 时间戳已更新。
4. 若新增了命令/快捷键，同步更新最外层 `安装说明.txt` 和本文档的命令表。

---

## 5. 如何扩展新功能（推荐开发步骤）

假设要给 `YCN` 菜单新增一个功能（例如“一键生成 Getter/Setter”、“一键在 .h/.cpp 之间生成函数实现”、“自动补 `UPROPERTY` / `UFUNCTION` 模板”等）：

1. **在 `src/UEAutoIncludePackage.vsct` 中注册命令**：
   - 在 `<GuidSymbol name="guidUEAutoIncludePackageCmdSet">` 下新增 `<IDSymbol name="MyNewCommandId" value="0x0103" />`。
   - 在 `<Buttons>` 下新增 `<Button>`，`<Parent>` 指向 `YcnSubMenuPrimaryGroup`（核心编辑功能）或 `YcnSubMenuUtilityGroup`（工具类功能）。因为这两个组已通过 `<CommandPlacements>` 映射到右键和 `Tools`，**无需再配两份**。
   - 如需快捷键，在 `<KeyBindings>` 中追加绑定（`editor="guidTextEditor"`）。
2. **新建 `src/MyNewCommand.cs`**：
   - 参考 `AddForwardDeclCommand.cs` 模板：`Execute` 内必须用 `_package.JoinableTaskFactory.RunAsync` + `try/catch`，异常写入 `EditorTextHelper.LogToOutput` 并弹窗，**绝不能静默吞异常**。
   - 所有文本读取/编辑走 `IVsTextView` / `IVsTextLines` + `EditorTextHelper`。
   - 耗时 IO（如磁盘扫描）必须放到 `await Task.Run(...)` 后台执行，写回编辑器前切回主线程 `await ThreadHelper.JoinableTaskFactory.SwitchToMainThreadAsync()`。
3. **注册到包与工程**：
   - 在 `src/UEAutoIncludePackage.cs` 的 `InitializeAsync` 中调用 `await MyNewCommand.InitializeAsync(this);`。
   - 在 `src/UEAutoInclude.csproj` 的 `<ItemGroup>` 中加入 `<Compile Include="MyNewCommand.cs" />`。

---

## 6. 已知坑点与避坑指南（实战总结）

1. **VSIX Manifest XML 命名空间**：必须是 `xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011"`，不要写成旧版 msbuild 2003 命名空间（否则触发 `VSSDK1063`）。
2. **避免 `VSSDK006` 分析器警告**：访问 `dte.ActiveDocument` / `dte.Solution` 前使用显式 `if (dte != null && dte.ActiveDocument != null)` 判断，避免在 COM 对象上滥用 `?.` 触发静态分析警告。
3. **不要依赖 `EnvDTE.TextDocument` 读写 C++ 缓冲区**：在 VS 2022 的 C++ 未保存缓冲区或特定视图中容易拿不到文本或行为异常，统一使用 `SVsTextManager -> IVsTextView -> IVsTextLines`。
4. **后台加载与主线程切换**：任何访问 `IVsTextLines`、`IVsStatusbar`、`IVsOutputWindow`、`VsShellUtilities` 的方法开头应加 `ThreadHelper.ThrowIfNotOnUIThread()` 或 `await SwitchToMainThreadAsync()`。
5. **缓存路径兼容性**：如扩展了 `UEHeaderIndex` 解析的新元数据并写入缓存文件，请务必升级缓存版本号（`_v2.cache` -> `_v3.cache`），防止读取旧格式缓存出错。

using System;
using System.ComponentModel.Design;
using System.IO;
using System.Text.RegularExpressions;
using EnvDTE80;
using Microsoft.VisualStudio;
using Microsoft.VisualStudio.Shell;
using Microsoft.VisualStudio.Shell.Interop;
using Microsoft.VisualStudio.TextManager.Interop;
using Task = System.Threading.Tasks.Task;

namespace UEAutoInclude
{
    internal sealed class AddForwardDeclCommand
    {
        public const int CommandId = 0x0102;
        public static readonly Guid CommandSet = new Guid("A3F51C8E-2D94-4B76-8E1A-6C4D9F20B812");

        private readonly UEAutoIncludePackage _package;

        private static readonly Regex IncludeLineRegex = new Regex(
            @"^\s*#\s*include\s+[""<](?<path>[^"">]+)["">]",
            RegexOptions.Compiled);

        private static readonly Regex ForwardDeclRegex = new Regex(
            @"^\s*(?<kind>class|struct|enum\s+class|enum)\s+(?<name>[A-Za-z_][A-Za-z0-9_]*)\s*(?::\s*[A-Za-z0-9_]+)?\s*;\s*(?://.*)?$",
            RegexOptions.Compiled);

        private static readonly Regex MainTypeBoundaryRegex = new Regex(
            @"^\s*(?:UCLASS|USTRUCT|UENUM|UINTERFACE|DECLARE_|namespace\b|(?:class|struct)\s+(?:[A-Z0-9_]+_API\s+)?[A-Za-z_][A-Za-z0-9_]*\s*(?:final\s*)?(?::|\{))",
            RegexOptions.Compiled);

        private AddForwardDeclCommand(UEAutoIncludePackage package, OleMenuCommandService commandService)
        {
            _package = package ?? throw new ArgumentNullException(nameof(package));
            var menuCommandID = new CommandID(CommandSet, CommandId);
            var menuItem = new MenuCommand(Execute, menuCommandID);
            commandService.AddCommand(menuItem);
        }

        public static AddForwardDeclCommand Instance { get; private set; }

        public static async Task InitializeAsync(UEAutoIncludePackage package)
        {
            await ThreadHelper.JoinableTaskFactory.SwitchToMainThreadAsync(package.DisposalToken);
            var commandService = await package.GetServiceAsync(typeof(IMenuCommandService)) as OleMenuCommandService;
            if (commandService != null)
            {
                Instance = new AddForwardDeclCommand(package, commandService);
            }
        }

        private void Execute(object sender, EventArgs e)
        {
            _ = _package.JoinableTaskFactory.RunAsync(async () =>
            {
                try
                {
                    await ExecuteAsync();
                }
                catch (Exception ex)
                {
                    await ThreadHelper.JoinableTaskFactory.SwitchToMainThreadAsync();
                    EditorTextHelper.LogToOutput($"[ForwardDecl Error] {ex}");
                    EditorTextHelper.ShowMessageBox(_package, $"添加前向声明异常：\n{ex.Message}", OLEMSGICON.OLEMSGICON_CRITICAL);
                }
            });
        }

        private async Task ExecuteAsync()
        {
            await ThreadHelper.JoinableTaskFactory.SwitchToMainThreadAsync();

            var statusBar = await _package.GetServiceAsync(typeof(SVsStatusbar)) as IVsStatusbar;
            var textManager = await _package.GetServiceAsync(typeof(SVsTextManager)) as IVsTextManager;
            var dte = await _package.GetServiceAsync(typeof(SDTE)) as DTE2;

            if (textManager == null || textManager.GetActiveView(1, null, out IVsTextView textView) != VSConstants.S_OK || textView == null)
            {
                EditorTextHelper.ReportInfo(statusBar, "没有找到活动的文本编辑器视图");
                return;
            }

            if (textView.GetBuffer(out IVsTextLines textLines) != VSConstants.S_OK || textLines == null)
            {
                EditorTextHelper.ReportInfo(statusBar, "无法读取当前编辑器缓冲区");
                return;
            }

            string docPath = EditorTextHelper.GetDocumentPath(textLines, dte);
            if (!EditorTextHelper.IsCppFile(docPath))
            {
                EditorTextHelper.ReportInfo(statusBar, $"当前文件不是 C++ 头文件或源码: {Path.GetFileName(docPath ?? string.Empty)}");
                return;
            }

            string symbol = EditorTextHelper.GetSymbolUnderCaret(textView, textLines);
            if (string.IsNullOrEmpty(symbol))
            {
                EditorTextHelper.ReportInfo(statusBar, "请将光标放在类名、结构体名或枚举名上");
                return;
            }

            // Determine keyword (class / struct / enum class) from index if loaded, or UE naming convention
            SymbolKind kind = ResolveSymbolKind(symbol, docPath);
            string declStatement = FormatForwardDeclaration(kind, symbol);

            InsertForwardDeclaration(textLines, kind, symbol, declStatement, out string resultMsg);
            EditorTextHelper.ReportInfo(statusBar, resultMsg);
        }

        private SymbolKind ResolveSymbolKind(string symbol, string docPath)
        {
            // 1. Check loaded index first (instant, zero blocking)
            if (_package.HeaderIndex.IsReadyForDocument(docPath))
            {
                var known = _package.HeaderIndex.TryGetSymbolKind(symbol);
                if (known != SymbolKind.Unknown && known != SymbolKind.Namespace)
                {
                    return known;
                }
            }

            // 2. Fallback to Unreal Engine naming conventions
            if (symbol.Length > 2 && char.IsUpper(symbol[1]))
            {
                if (symbol[0] == 'F') return SymbolKind.Struct;
                if (symbol[0] == 'E') return SymbolKind.EnumClass;
            }

            return SymbolKind.Class;
        }

        private static string FormatForwardDeclaration(SymbolKind kind, string symbol)
        {
            switch (kind)
            {
                case SymbolKind.Struct:
                    return $"struct {symbol};";
                case SymbolKind.EnumClass:
                    return $"enum class {symbol} : uint8;";
                default:
                    return $"class {symbol};";
            }
        }

        private static bool InsertForwardDeclaration(
            IVsTextLines textLines,
            SymbolKind targetKind,
            string symbol,
            string declStatement,
            out string statusMessage)
        {
            ThreadHelper.ThrowIfNotOnUIThread();

            if (textLines.GetLineCount(out int lineCount) != VSConstants.S_OK || lineCount <= 0)
            {
                statusMessage = "无法读取文件行数";
                return false;
            }

            int lastIncludeLine = -1;
            int pragmaOnceLine = -1;
            int firstTypeBoundaryLine = -1;

            int lastAnyForwardDeclLine = -1;
            int lastSameKindForwardDeclLine = -1;

            string targetKindPrefix = targetKind == SymbolKind.Struct ? "struct"
                : (targetKind == SymbolKind.EnumClass ? "enum" : "class");

            for (int i = 0; i < lineCount; i++)
            {
                if (textLines.GetLengthOfLine(i, out int len) != VSConstants.S_OK || len == 0)
                {
                    continue;
                }

                if (textLines.GetLineText(i, 0, i, len, out string line) != VSConstants.S_OK || string.IsNullOrEmpty(line))
                {
                    continue;
                }

                // Check for existing forward declaration anywhere before main type (or anywhere in file)
                Match fwdMatch = ForwardDeclRegex.Match(line);
                if (fwdMatch.Success)
                {
                    string existingName = fwdMatch.Groups["name"].Value;
                    if (string.Equals(existingName, symbol, StringComparison.Ordinal))
                    {
                        statusMessage = $"已存在前向声明: {line.Trim()}";
                        return false;
                    }

                    if (firstTypeBoundaryLine == -1)
                    {
                        lastAnyForwardDeclLine = i;
                        string existingKind = fwdMatch.Groups["kind"].Value;
                        if (existingKind.StartsWith(targetKindPrefix, StringComparison.Ordinal))
                        {
                            lastSameKindForwardDeclLine = i;
                        }
                    }
                    continue;
                }

                // Also skip if the symbol is defined in this very file
                if (Regex.IsMatch(line, $@"^\s*(?:class|struct|enum(?:\s+class)?)\s+(?:[A-Z0-9_]+_API\s+)?{Regex.Escape(symbol)}\b\s*(?:final\s*)?(?::|\{{)"))
                {
                    statusMessage = $"\"{symbol}\" 已在当前文件中定义，无需前向声明";
                    return false;
                }

                if (firstTypeBoundaryLine == -1)
                {
                    if (pragmaOnceLine == -1 && Regex.IsMatch(line, @"^\s*#\s*pragma\s+once\b"))
                    {
                        pragmaOnceLine = i;
                    }
                    else if (IncludeLineRegex.IsMatch(line))
                    {
                        lastIncludeLine = i;
                    }
                    else if (MainTypeBoundaryRegex.IsMatch(line))
                    {
                        firstTypeBoundaryLine = i;
                    }
                }
            }

            // Pick clean insertion line matching UE header conventions
            int insertLine;
            string textToInsert;

            if (lastSameKindForwardDeclLine >= 0)
            {
                insertLine = lastSameKindForwardDeclLine + 1;
                textToInsert = $"{declStatement}\r\n";
            }
            else if (lastAnyForwardDeclLine >= 0)
            {
                insertLine = lastAnyForwardDeclLine + 1;
                textToInsert = $"\r\n{declStatement}\r\n";
            }
            else if (lastIncludeLine >= 0)
            {
                insertLine = lastIncludeLine + 1;
                // Keep a blank line between #include block and forward declarations
                bool nextLineIsBlank = IsLineBlank(textLines, lineCount, insertLine);
                textToInsert = nextLineIsBlank ? $"\r\n{declStatement}\r\n" : $"\r\n{declStatement}\r\n\r\n";
            }
            else if (pragmaOnceLine >= 0)
            {
                insertLine = pragmaOnceLine + 1;
                textToInsert = $"\r\n{declStatement}\r\n";
            }
            else
            {
                insertLine = 0;
                textToInsert = $"{declStatement}\r\n";
            }

            if (!EditorTextHelper.InsertTextAtLine(textLines, lineCount, insertLine, textToInsert, out int hr))
            {
                statusMessage = $"插入前向声明失败 (HRESULT=0x{hr:X8})";
                return false;
            }

            statusMessage = $"已添加前向声明: {declStatement}";
            return true;
        }

        private static bool IsLineBlank(IVsTextLines textLines, int lineCount, int lineIndex)
        {
            ThreadHelper.ThrowIfNotOnUIThread();
            if (lineIndex < 0 || lineIndex >= lineCount) return false;
            if (textLines.GetLengthOfLine(lineIndex, out int len) != VSConstants.S_OK) return false;
            if (len == 0) return true;
            if (textLines.GetLineText(lineIndex, 0, lineIndex, len, out string text) != VSConstants.S_OK) return false;
            return string.IsNullOrWhiteSpace(text);
        }
    }
}

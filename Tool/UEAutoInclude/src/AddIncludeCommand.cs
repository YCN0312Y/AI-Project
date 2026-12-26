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
    internal sealed class AddIncludeCommand
    {
        public const int CommandId = 0x0100;
        public static readonly Guid CommandSet = new Guid("A3F51C8E-2D94-4B76-8E1A-6C4D9F20B812");

        private readonly UEAutoIncludePackage _package;

        private static readonly Regex IncludeLineRegex = new Regex(
            @"^\s*#\s*include\s+[""<](?<path>[^"">]+)["">]",
            RegexOptions.Compiled);

        private AddIncludeCommand(UEAutoIncludePackage package, OleMenuCommandService commandService)
        {
            _package = package ?? throw new ArgumentNullException(nameof(package));
            var menuCommandID = new CommandID(CommandSet, CommandId);
            var menuItem = new MenuCommand(Execute, menuCommandID);
            commandService.AddCommand(menuItem);
        }

        public static AddIncludeCommand Instance { get; private set; }

        public static async Task InitializeAsync(UEAutoIncludePackage package)
        {
            await ThreadHelper.JoinableTaskFactory.SwitchToMainThreadAsync(package.DisposalToken);
            var commandService = await package.GetServiceAsync(typeof(IMenuCommandService)) as OleMenuCommandService;
            if (commandService != null)
            {
                Instance = new AddIncludeCommand(package, commandService);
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
                    EditorTextHelper.LogToOutput($"[AddInclude Error] {ex}");
                    EditorTextHelper.ShowMessageBox(_package, $"添加头文件异常：\n{ex.Message}", OLEMSGICON.OLEMSGICON_CRITICAL);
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
                EditorTextHelper.ReportInfo(statusBar, $"当前文件不是 C++ 源码或头文件: {Path.GetFileName(docPath ?? string.Empty)}");
                return;
            }

            string symbol = EditorTextHelper.GetSymbolUnderCaret(textView, textLines);
            if (string.IsNullOrEmpty(symbol))
            {
                EditorTextHelper.ReportInfo(statusBar, "请将光标放在类名、结构体名或枚举名上");
                return;
            }

            if (!_package.HeaderIndex.IsReadyForDocument(docPath))
            {
                EditorTextHelper.SetStatus(statusBar, "YCN: 首次建立头文件索引中（仅需几秒，之后秒开）...");
                EditorTextHelper.LogToOutput($"开始建立索引: {docPath}");
                await Task.Run(() => _package.HeaderIndex.EnsureIndexed(docPath, false));
                EditorTextHelper.LogToOutput($"索引就绪，共 {_package.HeaderIndex.TotalSymbolCount} 个符号 (Engine={_package.HeaderIndex.CurrentEngineRoot ?? "未找到"})");
            }

            var candidates = _package.HeaderIndex.Lookup(symbol, docPath);

            if (candidates.Count == 0)
            {
                EditorTextHelper.SetStatus(statusBar, $"YCN: 正在重新扫描项目头文件以查找 {symbol}...");
                await Task.Run(() => _package.HeaderIndex.RefreshProjectOnly(docPath));
                candidates = _package.HeaderIndex.Lookup(symbol, docPath);
            }

            bool isPrefixFallback = false;
            if (candidates.Count == 0)
            {
                candidates = _package.HeaderIndex.LookupPrefixFallback(symbol, docPath);
                isPrefixFallback = candidates.Count > 0;
            }

            await ThreadHelper.JoinableTaskFactory.SwitchToMainThreadAsync();

            if (candidates.Count == 0)
            {
                string msg = $"未找到 \"{symbol}\" 对应的头文件（可尝试 YCN -> Refresh Header Index）";
                EditorTextHelper.ReportInfo(statusBar, msg);
                EditorTextHelper.ShowMessageBox(_package, msg, OLEMSGICON.OLEMSGICON_INFO);
                return;
            }

            HeaderCandidate chosen;
            if (!isPrefixFallback && (candidates.Count == 1 || (candidates.Count > 1 && candidates[0].Score - candidates[1].Score >= 180)))
            {
                chosen = candidates[0];
            }
            else
            {
                var picker = new CandidatePickerWindow(symbol, candidates);
                if (picker.ShowDialog() != true || picker.SelectedCandidate == null)
                {
                    EditorTextHelper.SetStatus(statusBar, "YCN: 已取消");
                    return;
                }
                chosen = picker.SelectedCandidate;
            }

            InsertIncludeDirective(textLines, docPath, chosen.IncludePath, out string resultMsg);
            EditorTextHelper.ReportInfo(statusBar, resultMsg);
        }

        private static bool InsertIncludeDirective(
            IVsTextLines textLines,
            string docPath,
            string includePath,
            out string statusMessage)
        {
            ThreadHelper.ThrowIfNotOnUIThread();

            if (textLines.GetLineCount(out int lineCount) != VSConstants.S_OK || lineCount <= 0)
            {
                statusMessage = "无法读取文件行数";
                return false;
            }

            bool isHeader = EditorTextHelper.IsHeaderFile(docPath);

            int lastIncludeLine = -1;
            int generatedIncludeLine = -1;
            int pragmaOnceLine = -1;

            string normalizedTarget = includePath.Replace('\\', '/');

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

                if (pragmaOnceLine == -1 && Regex.IsMatch(line, @"^\s*#\s*pragma\s+once\b"))
                {
                    pragmaOnceLine = i;
                }

                Match m = IncludeLineRegex.Match(line);
                if (m.Success)
                {
                    string existing = m.Groups["path"].Value.Replace('\\', '/');
                    if (string.Equals(existing, normalizedTarget, StringComparison.OrdinalIgnoreCase))
                    {
                        statusMessage = $"已包含 #include \"{normalizedTarget}\"";
                        return false;
                    }

                    if (existing.EndsWith(".generated.h", StringComparison.OrdinalIgnoreCase))
                    {
                        generatedIncludeLine = i;
                    }
                    else
                    {
                        lastIncludeLine = i;
                    }
                }
            }

            int insertLine;
            if (isHeader && generatedIncludeLine >= 0)
            {
                insertLine = generatedIncludeLine;
            }
            else if (lastIncludeLine >= 0)
            {
                insertLine = lastIncludeLine + 1;
            }
            else if (pragmaOnceLine >= 0)
            {
                insertLine = pragmaOnceLine + 1;
            }
            else
            {
                insertLine = 0;
            }

            string directive = $"#include \"{normalizedTarget}\"\r\n";
            if (!EditorTextHelper.InsertTextAtLine(textLines, lineCount, insertLine, directive, out int hr))
            {
                statusMessage = $"插入失败 (HRESULT=0x{hr:X8})";
                return false;
            }

            statusMessage = $"已添加 #include \"{normalizedTarget}\"";
            return true;
        }
    }
}

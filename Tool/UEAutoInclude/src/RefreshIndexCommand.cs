using System;
using System.ComponentModel.Design;
using System.Diagnostics;
using EnvDTE;
using EnvDTE80;
using Microsoft.VisualStudio.Shell;
using Microsoft.VisualStudio.Shell.Interop;
using Task = System.Threading.Tasks.Task;

namespace UEAutoInclude
{
    internal sealed class RefreshIndexCommand
    {
        public const int CommandId = 0x0101;
        public static readonly Guid CommandSet = new Guid("A3F51C8E-2D94-4B76-8E1A-6C4D9F20B812");

        private readonly UEAutoIncludePackage _package;

        private RefreshIndexCommand(UEAutoIncludePackage package, OleMenuCommandService commandService)
        {
            _package = package ?? throw new ArgumentNullException(nameof(package));
            var menuCommandID = new CommandID(CommandSet, CommandId);
            var menuItem = new MenuCommand(Execute, menuCommandID);
            commandService.AddCommand(menuItem);
        }

        public static RefreshIndexCommand Instance { get; private set; }

        public static async Task InitializeAsync(UEAutoIncludePackage package)
        {
            await ThreadHelper.JoinableTaskFactory.SwitchToMainThreadAsync(package.DisposalToken);
            var commandService = await package.GetServiceAsync(typeof(IMenuCommandService)) as OleMenuCommandService;
            if (commandService != null)
            {
                Instance = new RefreshIndexCommand(package, commandService);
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
                    EditorTextHelper.LogToOutput($"刷新索引异常: {ex}");
                    EditorTextHelper.ShowMessageBox(
                        _package,
                        $"YCN UE Tools 刷新索引失败：\n{ex.Message}",
                        OLEMSGICON.OLEMSGICON_CRITICAL);
                }
            });
        }

        private async Task ExecuteAsync()
        {
            await ThreadHelper.JoinableTaskFactory.SwitchToMainThreadAsync();

            var dte = await _package.GetServiceAsync(typeof(SDTE)) as DTE2;
            var statusBar = await _package.GetServiceAsync(typeof(SVsStatusbar)) as IVsStatusbar;

            string probePath = null;
            if (dte != null && dte.ActiveDocument != null)
            {
                probePath = dte.ActiveDocument.FullName;
            }
            if (string.IsNullOrEmpty(probePath) && dte != null && dte.Solution != null)
            {
                probePath = dte.Solution.FullName;
            }

            if (string.IsNullOrEmpty(probePath))
            {
                EditorTextHelper.ReportInfo(statusBar, "请先打开 UE 解决方案或源码文件");
                return;
            }

            EditorTextHelper.ReportInfo(statusBar, "正在重建项目与引擎头文件索引...");
            var sw = Stopwatch.StartNew();

            await Task.Run(() => _package.HeaderIndex.EnsureIndexed(probePath, forceRebuild: true));

            sw.Stop();
            await ThreadHelper.JoinableTaskFactory.SwitchToMainThreadAsync();
            EditorTextHelper.ReportInfo(statusBar, $"索引刷新完成，共 {_package.HeaderIndex.TotalSymbolCount} 个符号（耗时 {sw.ElapsedMilliseconds} ms）");
        }
    }
}

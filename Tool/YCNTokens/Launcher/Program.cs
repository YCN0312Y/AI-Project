using System.Diagnostics;

namespace YCNTokensLauncher;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        try
        {
            var root = AppContext.BaseDirectory;
            var app = Path.Combine(root, "App", "YCNTokens.dll");
            if (!File.Exists(app)) throw new FileNotFoundException("未找到 App\\YCNTokens.dll，请先运行 Build-Launcher.ps1 构建。", app);
            var dotnet = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "dotnet", "dotnet.exe");
            if (!File.Exists(dotnet)) throw new FileNotFoundException("未找到 .NET 9 桌面运行环境，请先安装 .NET 9 Desktop Runtime。", dotnet);
            Process.Start(new ProcessStartInfo
            {
                FileName = dotnet,
                WorkingDirectory = root,
                UseShellExecute = false,
                CreateNoWindow = true,
                ArgumentList = { app },
            });
        }
        catch (Exception ex)
        {
            MessageBox.Show(ex.Message, "YCNTokens", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}

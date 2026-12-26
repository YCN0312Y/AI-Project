using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace YCNTokens;

internal static class Program
{
    internal const string Title = "YCNTokens";
    internal static readonly string Root = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, ".."));
    internal static readonly string Local = Path.Combine(Root, ".local");
    internal static readonly bool Test = Environment.GetCommandLineArgs().Contains("--verify");

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    private static extern int SetCurrentProcessExplicitAppUserModelID(string id);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindow(string? className, string windowName);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hwnd, int cmd);

    [STAThread]
    static void Main()
    {
        using var instance = new Mutex(true, @"Local\YCNTokens.Desktop.v1" + (Test ? ".test" : ""), out bool first);
        if (!first)
        {
            for (var n = 0; n < 30; n++)
            {
                var hwnd = FindWindow(null, Title);
                if (hwnd != IntPtr.Zero)
                {
                    if (IsIconic(hwnd)) ShowWindow(hwnd, 9);
                    SetForegroundWindow(hwnd);
                    break;
                }
                Thread.Sleep(100);
            }
            return;
        }
        try
        {
            SetCurrentProcessExplicitAppUserModelID("YCNTokens.Desktop");
            ApplicationConfiguration.Initialize();
            Directory.CreateDirectory(Local);
            Application.Run(new Dashboard());
        }
        catch (Exception ex)
        {
            if (Test) { File.WriteAllText(Path.Combine(Local,"desktop-test.txt"),ex.ToString()); Environment.ExitCode=1; return; }
            MessageBox.Show(ex.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}

internal sealed class Dashboard : Form
{
    private readonly WebView2 view = new() { Dock = DockStyle.Fill, Visible = false };
    private readonly Label loading = new() {
        Text = "YCNTokens    正在读取本机用量…", TextAlign = ContentAlignment.MiddleCenter,
        Dock = DockStyle.Fill, ForeColor = Color.FromArgb(135,190,255),
        Font = new Font("Microsoft YaHei UI", 13, FontStyle.Bold)
    };
    private readonly Uri page = new(Path.Combine(Program.Local,"window","index.html"));
    private readonly CancellationTokenSource closing = new();
    private bool collecting;
    private readonly string boundsFile = Path.Combine(Program.Local,"window-state.json");
    private record SavedBounds(int X, int Y, int W, int H, bool Max);

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int key, ref int value, int size);

    public Dashboard()
    {
        Text = Program.Title;
        Icon = new Icon(Path.Combine(Program.Root, "YCNTokens.ico"));
        BackColor = view.DefaultBackgroundColor = Color.FromArgb(8,17,34);
        var area = Screen.PrimaryScreen!.WorkingArea;
        MinimumSize = new Size(760,520);
        Size = new Size(Math.Min(1460, area.Width-48), Math.Min(1010, area.Height-48));
        StartPosition = FormStartPosition.CenterScreen;
        try
        {
            if (File.Exists(boundsFile) && JsonSerializer.Deserialize<SavedBounds>(File.ReadAllText(boundsFile)) is { } state)
            {
                var saved = new Rectangle(state.X,state.Y,state.W,state.H);
                var overlap = Rectangle.Intersect(Screen.FromRectangle(saved).WorkingArea, saved);
                if (overlap.Width >= 360 && overlap.Height >= 250 && overlap.Top == saved.Top)
                {
                    StartPosition = FormStartPosition.Manual;
                    Bounds = saved;
                    if (state.Max) WindowState = FormWindowState.Maximized;
                }
            }
        }
        catch (Exception ex) when (ex is IOException or JsonException) { }
        Controls.Add(loading);
        Controls.Add(view);
    }

    private void TitleTheme(bool dark)
    {
        int on = dark ? 1 : 0;
        DwmSetWindowAttribute(Handle,20,ref on,sizeof(int));
        if (OperatingSystem.IsWindowsVersionAtLeast(10,0,22000))
        {
            int caption = ColorTranslator.ToWin32(dark ? Color.FromArgb(16,29,52) : Color.FromArgb(236,243,255));
            DwmSetWindowAttribute(Handle,35,ref caption,sizeof(int));
        }
    }

    protected override async void OnShown(EventArgs e)
    {
        base.OnShown(e);
        TitleTheme(true);
        try
        {
            var prepare = Collect("--window");
            var env = await CoreWebView2Environment.CreateAsync(null,Path.Combine(Program.Local,Program.Test?"WebView-test":"WebView2"));
            if (closing.IsCancellationRequested) return;
            await view.EnsureCoreWebView2Async(env);
            if (closing.IsCancellationRequested) return;
            var core = view.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            core.NewWindowRequested += (_,args) => args.Handled = true;
            core.NavigationStarting += (_,args) => args.Cancel = args.Uri != page.AbsoluteUri;
            core.PermissionRequested += (_,args) => args.State = CoreWebView2PermissionState.Deny;
            core.WebMessageReceived += OnMessage;
            core.NavigationCompleted += async (_,args) => {
                if (!args.IsSuccess) { loading.Text = "界面加载失败，请重新打开 YCNTokens。"; if(Program.Test) TestDone(args.WebErrorStatus.ToString()); return; }
                loading.Visible = false;
                view.Visible = true;
                view.Focus();
                if(Program.Test) await Verify(core);
            };
            await prepare;
            if (!closing.IsCancellationRequested) core.Navigate(page.AbsoluteUri);
        }
        catch (Exception ex)
        {
            if (closing.IsCancellationRequested) return;
            if (Program.Test) { TestDone(ex.ToString()); return; }
            MessageBox.Show(this,ex.Message,Text,MessageBoxButtons.OK,MessageBoxIcon.Error);
            Close();
        }
    }

    private void TestDone(string message)
    {
        File.WriteAllText(Path.Combine(Program.Local,"desktop-test.txt"),message);
        Environment.ExitCode = message=="PASS"?0:1;
        BeginInvoke(Close);
    }

    private async Task Verify(CoreWebView2 core)
    {
        try
        {
            async Task Check(string expr)
            {
                var result = await core.ExecuteScriptAsync(expr);
                if (result != "true") throw new Exception(expr+" => "+result);
            }
            await Check("initial.native && !initial.desktop && data.rows.length>0 && document.querySelectorAll('.metric').length===4");
            await Check("document.querySelector('.brand img').naturalWidth===128");
            await Check("$('theme').click();$('theme').click();$('prices').click();$('dialog').open");
            await Check("$('close').click();window.lastStamp=data.updated;$('update').click();$('update').disabled");
            for(var i=0;i<80 && await core.ExecuteScriptAsync("$('update').disabled")=="true";i++) await Task.Delay(250);
            await Check("!$('update').disabled && data.updated!==window.lastStamp && !$('sync').textContent.includes('失败')");
            await Check("readBackup({app:'YCNTokens',version:1,theme:'light',pref:{bills:{},rates:{demo:[1,2,3,4]},fx:7}}).pref.rates.demo[2]===3");
            foreach (string theme in new[] { "light","dark" })
            {
                await Check($"applyTheme('{theme}');document.documentElement.dataset.theme==='{theme}'");
                await Task.Delay(240);
                var name = theme == "dark" ? "desktop-window.png" : "desktop-light.png";
                using var output = File.Create(Path.Combine(Program.Local,name));
                await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,output);
            }
            TestDone("PASS");
        }
        catch (Exception ex) { TestDone(ex.ToString()); }
    }

    private async Task<string> Collect(string mode)
    {
        var start = new ProcessStartInfo {
            FileName = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe"),
            WorkingDirectory = Program.Root, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true, RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8
        };
        start.ArgumentList.Add("--disable-warning=ExperimentalWarning");
        start.ArgumentList.Add(Path.Combine(Program.Root,"src","server.cjs"));
        start.ArgumentList.Add(mode);
        using var worker = Process.Start(start) ?? throw new IOException("无法启动本机统计程序。");
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(closing.Token);
        timeout.CancelAfter(TimeSpan.FromSeconds(90));
        var output = worker.StandardOutput.ReadToEndAsync();
        var error = worker.StandardError.ReadToEndAsync();
        try { await worker.WaitForExitAsync(timeout.Token); }
        catch (OperationCanceledException)
        {
            if (!worker.HasExited) worker.Kill();
            throw new IOException("读取超时，请重新打开 YCNTokens。");
        }
        if (worker.ExitCode != 0) throw new IOException("用量读取失败。\n"+await error);
        return await output;
    }

    private async void OnMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (e.Source != page.AbsoluteUri || closing.IsCancellationRequested) return;
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var msg = doc.RootElement;
            switch (msg.GetProperty("type").GetString())
            {
                case "theme":
                    TitleTheme(msg.GetProperty("dark").GetBoolean());
                    break;
                case "refresh" when !collecting:
                    collecting = true;
                    try
                    {
                        string data = await Collect("--json");
                        if (!closing.IsCancellationRequested) view.CoreWebView2.PostWebMessageAsJson(data);
                    }
                    catch
                    {
                        if (!closing.IsCancellationRequested) view.CoreWebView2.PostWebMessageAsJson("{\"failed\":true}");
                    }
                    finally { collecting = false; }
                    break;
                case "save":
                    var settings = msg.GetProperty("settings").GetBoolean();
                    var content = msg.GetProperty("content").GetString();
                    var name = Path.GetFileNameWithoutExtension(msg.GetProperty("name").GetString());
                    BeginInvoke(() => SaveFile(settings,name,content));
                    break;
            }
        }
        catch (Exception ex)
        {
            if (!closing.IsCancellationRequested) MessageBox.Show(this,ex.Message,Text);
        }
    }

    private void SaveFile(bool settings,string? name,string? content)
    {
        using var dialog = new SaveFileDialog {
            FileName = name, Title = settings ? "备份设置与实付记录" : "导出用量明细",
            Filter = settings ? "JSON 文件 (*.json)|*.json" : "CSV 表格 (*.csv)|*.csv",
            DefaultExt = settings ? "json" : "csv", AddExtension = true, OverwritePrompt = true
        };
        if (dialog.ShowDialog(this) != DialogResult.OK || string.IsNullOrWhiteSpace(dialog.FileName)) return;
        try { File.WriteAllText(dialog.FileName,content,new UTF8Encoding(!settings)); }
        catch (Exception ex) { MessageBox.Show(this,ex.Message,Text); }
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        closing.Cancel();
        var rect = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
        var state = new SavedBounds(rect.X,rect.Y,rect.Width,rect.Height,WindowState == FormWindowState.Maximized);
        try { if(!Program.Test) File.WriteAllText(boundsFile,JsonSerializer.Serialize(state)); }
        catch (IOException) { }
        base.OnFormClosing(e);
    }
}

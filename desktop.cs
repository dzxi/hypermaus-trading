using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("HyperMaus Trading")]
[assembly: AssemblyProduct("HyperMaus Trading")]
[assembly: AssemblyVersion("1.1.0.0")]

static class Desktop {
    internal static readonly string Home = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "HyperMaus Trading");
    internal static readonly string Runtime = Path.Combine(Home, "runtime");
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

    [STAThread]
    static void Main() {
        bool first;
        using (var instance = new System.Threading.Mutex(true, @"Local\HyperMausTrading", out first)) {
            if (!first) {
                MessageBox.Show("The trading desk is already open.", "HyperMaus Trading");
                return;
            }
            try {
                SetProcessDPIAware();
                Application.EnableVisualStyles();
                Directory.CreateDirectory(Runtime);
                var exe = Assembly.GetExecutingAssembly();
                foreach (string file in exe.GetManifestResourceNames()) {
                    string target = Path.Combine(Runtime, file);
                    using (var src = exe.GetManifestResourceStream(file))
                    using (var dst = File.Create(target)) src.CopyTo(dst);
                }
                AppDomain.CurrentDomain.AssemblyResolve += (sender, e) => {
                    var name = new AssemblyName(e.Name).Name;
                    if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms") return null;
                    return Assembly.LoadFrom(Path.Combine(Runtime, name + ".dll"));
                };
                Application.Run(new TradingWindow());
            } catch (Exception e) {
                MessageBox.Show(e.Message, "HyperMaus Trading", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
    }
}

sealed class TradingWindow : Form {
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr hwnd, int key, ref int value, int size);
    readonly Process service = new Process();
    readonly WebView2 view = new WebView2();
    bool started;

    public TradingWindow() {
        Text = "HyperMaus Trading";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.FromArgb(14, 14, 14);
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(820, 560);
        Size = new Size(Math.Min(1540, Screen.PrimaryScreen.WorkingArea.Width),
                        Math.Min(980, Screen.PrimaryScreen.WorkingArea.Height));
        view.Dock = DockStyle.Fill;
        view.DefaultBackgroundColor = BackColor;
        Controls.Add(view);
    }

    protected override async void OnShown(EventArgs args) {
        base.OnShown(args);
        int dark = 1;
        DwmSetWindowAttribute(Handle, 20, ref dark, 4);
        try {
            service.StartInfo = new ProcessStartInfo(Path.Combine(Desktop.Runtime, "desk.exe"), "--desktop --no-open") {
                UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true,
                RedirectStandardOutput = true, RedirectStandardError = true, WorkingDirectory = Desktop.Runtime
            };
            service.Start();
            started = true;
            service.BeginErrorReadLine();
            string line = await service.StandardOutput.ReadLineAsync();
            if (line == null || !line.StartsWith("HyperMaus Trading   http://127.0.0.1:"))
                throw new Exception("Could not start the local desk. Close other HyperMaus instances and retry.");
            var origin = line.Substring(line.IndexOf("http", StringComparison.Ordinal));
            var code = (await service.StandardOutput.ReadLineAsync()).Split(' ');
            if (IsDisposed) return;
            CoreWebView2Environment.SetLoaderDllFolderPath(Desktop.Runtime);
            var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Desktop.Home, "profile"));
            if (IsDisposed) return;
            await view.EnsureCoreWebView2Async(environment);
            var core = view.CoreWebView2;
            core.Profile.PreferredColorScheme = CoreWebView2PreferredColorScheme.Dark;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.AddWebResourceRequestedFilter(origin + "/api/*", CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += (sender, e) => {
                if (new Uri(e.Request.Uri).GetLeftPart(UriPartial.Path) == origin + "/api/chat" || e.Request.Uri == origin + "/api/pilot" || e.Request.Uri == origin + "/api/messages" || e.Request.Uri == origin + "/api/setup")
                    e.Request.Headers.SetHeader("X-Desk-Code", code[code.Length - 1]);
            };
            core.NavigationStarting += (sender, e) => { e.Cancel = e.Uri != origin + "/"; };
            core.NewWindowRequested += (sender, e) => {
                e.Handled = true;
                Uri url;
                if (Uri.TryCreate(e.Uri, UriKind.Absolute, out url) && url.Scheme == "https") {
                    try { Process.Start(new ProcessStartInfo(url.AbsoluteUri) { UseShellExecute = true }); }
                    catch (Exception error) { MessageBox.Show(error.Message, Text); }
                }
            };
            core.Navigate(origin + "/");
        } catch (Exception e) {
            if (IsDisposed) return;
            MessageBox.Show(e.Message + "\nCheck that the Microsoft Edge WebView2 Runtime is installed.", Text);
            Close();
        }
    }

    protected override void OnFormClosed(FormClosedEventArgs args) {
        if (started && !service.HasExited) {
            service.StandardInput.Close();
            if (!service.WaitForExit(1500)) service.Kill();
        }
        service.Dispose();
        base.OnFormClosed(args);
    }
}

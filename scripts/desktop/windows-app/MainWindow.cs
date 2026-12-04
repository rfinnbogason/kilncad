using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Kiln
{
    /// <summary>The Kiln window: Kiln's logo while the server starts, then Kiln itself in WebView2.</summary>
    internal sealed class MainWindow : Form
    {
        private static readonly Color Ground = Color.FromArgb(0x0b, 0x10, 0x15);
        private static readonly Color Muted = Color.FromArgb(0x9a, 0xa7, 0xb3);

        private readonly KilnServer server = new KilnServer();
        private readonly Panel splash = new Panel();
        private readonly Label status = new Label();
        private readonly WebView2 web = new WebView2();
        private readonly string firstUrl;
        private bool shown;
        private Thread pipeThread;
        private volatile bool closing;

        internal MainWindow(string openUrl)
        {
            firstUrl = IsLocal(openUrl) ? openUrl : KilnServer.BaseUrl;
            Text = "Kiln";
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            BackColor = Ground;
            MinimumSize = new Size(900, 600);
            StartPosition = FormStartPosition.Manual;
            LoadBounds();

            var logo = new PictureBox
            {
                Image = LoadSplash(),
                SizeMode = PictureBoxSizeMode.CenterImage,
                Size = new Size(200, 200),
                BackColor = Ground,
            };
            status.Text = "Starting Kiln…";
            status.ForeColor = Muted;
            status.BackColor = Ground;
            status.Font = new Font("Segoe UI", 11f);
            status.TextAlign = ContentAlignment.MiddleCenter;
            status.Size = new Size(520, 60);
            splash.Dock = DockStyle.Fill;
            splash.BackColor = Ground;
            splash.Controls.Add(logo);
            splash.Controls.Add(status);
            splash.Resize += (sender, e) =>
            {
                logo.Location = new Point((splash.Width - logo.Width) / 2, splash.Height / 2 - logo.Height + 20);
                status.Location = new Point((splash.Width - status.Width) / 2, logo.Bottom + 4);
            };

            web.Dock = DockStyle.Fill;
            web.DefaultBackgroundColor = Ground;
            web.Visible = false;
            Controls.Add(web);
            Controls.Add(splash);
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            // Dark title bar, to match Kiln (Windows 10 20H1 and later; ignored elsewhere).
            int dark = 1;
            DwmSetWindowAttribute(Handle, 20, ref dark, sizeof(int));
            // "Check for updates…" and "About Kiln" in the title bar's menu (right-click the title bar or Alt+Space).
            IntPtr menu = GetSystemMenu(Handle, false);
            AppendMenu(menu, 0x800 /* MF_SEPARATOR */, 0, null);
            AppendMenu(menu, 0, MenuCheckUpdates, "Check for updates…");
            AppendMenu(menu, 0, MenuAbout, "About Kiln");
        }

        private const int MenuCheckUpdates = 0x1001;
        private const int MenuAbout = 0x1002;

        protected override void WndProc(ref Message m)
        {
            const int WM_SYSCOMMAND = 0x112;
            if (m.Msg == WM_SYSCOMMAND)
            {
                int id = m.WParam.ToInt32() & 0xFFFF;
                if (id == MenuCheckUpdates) { _ = CheckForUpdates(true); return; }
                if (id == MenuAbout)
                {
                    MessageBox.Show(this, "Kiln " + Updater.Format(Updater.Current) + "\n\n3D design for 3D printing.\nhttps://kilncad.com\n\nFree software under the GNU AGPL 3.0.", "About Kiln", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
            }
            base.WndProc(ref m);
        }

        // Updates: once soon after Kiln opens, then once a day while it stays open.
        private System.Windows.Forms.Timer updateTimer;
        private bool checkingUpdates;

        private void ScheduleUpdateChecks()
        {
            Updater.CleanUp();
            updateTimer = new System.Windows.Forms.Timer { Interval = 20 * 1000 };
            updateTimer.Tick += async (sender, e) =>
            {
                updateTimer.Interval = 24 * 60 * 60 * 1000;
                await CheckForUpdates(false);
            };
            updateTimer.Start();
        }

        private async Task CheckForUpdates(bool userAsked)
        {
            if (checkingUpdates || closing) return;
            checkingUpdates = true;
            try
            {
                Updater.Release release = null;
                try { release = await Updater.FindNewer(); }
                catch (Exception)
                {
                    // Offline or GitHub unreachable: try again next time, and only say so when asked.
                    if (userAsked) MessageBox.Show(this, "Kiln couldn't check for updates. Check your internet connection and try again.", "Kiln", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                if (release == null)
                {
                    if (userAsked) MessageBox.Show(this, "Kiln " + Updater.Format(Updater.Current) + " is the newest version.", "Kiln", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                if (!userAsked && Updater.Skipped == Updater.Format(release.Version)) return;
                using (var dialog = new UpdateDialog(release))
                {
                    if (dialog.ShowDialog(this) == DialogResult.OK && dialog.Installer != null)
                    {
                        Updater.Install(dialog.Installer);
                        Close();
                    }
                }
            }
            finally
            {
                checkingUpdates = false;
            }
        }

        protected override async void OnShown(EventArgs e)
        {
            base.OnShown(e);
            if (shown) return;
            shown = true;
            StartListening();
            try
            {
                await StartServer();
                await StartBrowser();
                server.Exited += () => { if (!closing) BeginInvoke((Action)(async () => await RestartEngine())); };
                ScheduleUpdateChecks();
            }
            catch (UserFacingException problem)
            {
                Fail(problem.Message, problem.HelpUrl);
            }
            catch (Exception problem)
            {
                Fail("Kiln couldn't start: " + problem.Message, null);
            }
        }

        private async Task StartServer()
        {
            switch (KilnServer.CheckPort())
            {
                case KilnServer.PortState.Kiln:
                    return; // This installation's own engine is still running (from a moment ago): use it.
                case KilnServer.PortState.OtherKiln:
                    throw new UserFacingException(
                        "Another copy of Kiln is already running on this computer (perhaps the zip version, or one started from another folder).\n\nClose it, then open Kiln again.",
                        null);
                case KilnServer.PortState.OtherProgram:
                    throw new UserFacingException(
                        "Another program on this computer is using port 3000, which Kiln needs.\n\nClose that program (often a development server), then open Kiln again.",
                        null);
            }
            server.Start();
            if (!await server.WaitUntilReady())
            {
                throw new UserFacingException(
                    "Kiln's engine didn't start.\n\nTry opening Kiln again. If it keeps happening, email support@kilncad.com and attach this file:\n" + server.LogFile,
                    null);
            }
        }

        private async Task StartBrowser()
        {
            try
            {
                CoreWebView2Environment.GetAvailableBrowserVersionString();
            }
            catch (WebView2RuntimeNotFoundException)
            {
                throw new UserFacingException(
                    "Kiln needs Microsoft Edge WebView2, a free part of Windows that is missing on this computer.\n\nClick OK to open Microsoft's download page. Install the \"Evergreen Bootstrapper\", then open Kiln again.",
                    "https://developer.microsoft.com/microsoft-edge/webview2/");
            }

            var options = new CoreWebView2EnvironmentOptions();
            var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.DataFolder, "WebView2"), options);
            await web.EnsureCoreWebView2Async(environment);
            var core = web.CoreWebView2;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDevToolsEnabled = Environment.GetEnvironmentVariable("KILN_DEVTOOLS") == "1";
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.Settings.IsGeneralAutofillEnabled = false;
            core.DocumentTitleChanged += (sender, e) => Text = string.IsNullOrWhiteSpace(core.DocumentTitle) ? "Kiln" : core.DocumentTitle;
            core.NavigationStarting += (sender, e) =>
            {
                // Kiln's own pages stay in the window; links to other websites open in the default browser.
                if (IsLocal(e.Uri) || e.Uri.StartsWith("about:", StringComparison.OrdinalIgnoreCase) || e.Uri.StartsWith("data:", StringComparison.OrdinalIgnoreCase)) return;
                e.Cancel = true;
                OpenOutside(e.Uri);
            };
            core.NewWindowRequested += (sender, e) =>
            {
                if (IsLocal(e.Uri)) return; // Kiln's own pop-ups (printing, previews) open as Kiln windows.
                e.Handled = true;
                OpenOutside(e.Uri);
            };
            core.NavigationCompleted += (sender, e) =>
            {
                web.Visible = true;
                splash.Visible = false;
            };
            core.ProcessFailed += (sender, e) =>
            {
                if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited ||
                    e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessUnresponsive)
                {
                    core.Reload();
                }
            };
            core.Navigate(firstUrl);
        }

        // Kiln's engine stopped while the window is open (a crash, or ended from Task Manager): start it again
        // and reload, up to three times in ten minutes, rather than leaving a broken window.
        private readonly System.Collections.Generic.List<DateTime> restarts = new System.Collections.Generic.List<DateTime>();

        private async Task RestartEngine()
        {
            if (closing || !server.OwnsServer) return;
            restarts.RemoveAll(t => DateTime.Now - t > TimeSpan.FromMinutes(10));
            if (restarts.Count >= 3)
            {
                Fail("Kiln's engine keeps stopping.\n\nOpen Kiln again. If it keeps happening, email support@kilncad.com and attach this file:\n" + server.LogFile, null);
                return;
            }
            restarts.Add(DateTime.Now);
            status.Text = "Restarting Kiln…";
            splash.Visible = true;
            splash.BringToFront();
            try
            {
                server.Start();
                if (!await server.WaitUntilReady()) throw new InvalidOperationException();
                web.CoreWebView2?.Reload();
                splash.Visible = false;
            }
            catch (Exception)
            {
                Fail("Kiln's engine stopped and couldn't restart. Open Kiln again.", null);
            }
        }

        private void Fail(string message, string helpUrl)
        {
            MessageBox.Show(this, message, "Kiln", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            if (helpUrl != null) OpenOutside(helpUrl);
            Close();
        }

        // Another Kiln.exe asked this window to come forward, possibly at a page (from Kiln's MCP server).
        private void StartListening()
        {
            pipeThread = new Thread(() =>
            {
                while (!closing)
                {
                    try
                    {
                        // Only this Windows user may talk to the window (another account on the PC can't steer it).
                        var security = new System.IO.Pipes.PipeSecurity();
                        security.AddAccessRule(new System.IO.Pipes.PipeAccessRule(
                            System.Security.Principal.WindowsIdentity.GetCurrent().User,
                            System.IO.Pipes.PipeAccessRights.ReadWrite | System.IO.Pipes.PipeAccessRights.CreateNewInstance,
                            System.Security.AccessControl.AccessControlType.Allow));
                        using (var pipe = new NamedPipeServerStream(Program.PipeName, PipeDirection.In, 1, PipeTransmissionMode.Byte, PipeOptions.None, 0, 0, security))
                        {
                            pipe.WaitForConnection();
                            var reader = new StreamReader(pipe, Encoding.UTF8);
                            string url = reader.ReadToEnd().Trim();
                            if (!closing) BeginInvoke((Action)(() => BringForward(url)));
                        }
                    }
                    catch (Exception)
                    {
                        Thread.Sleep(200);
                    }
                }
            })
            { IsBackground = true, Name = "Kiln open requests" };
            pipeThread.Start();
        }

        private void BringForward(string url)
        {
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            Activate();
            SetForegroundWindow(Handle);
            if (IsLocal(url) && web.CoreWebView2 != null) web.CoreWebView2.Navigate(url);
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            closing = true;
            SaveBounds();
            base.OnFormClosing(e);
        }

        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            base.OnFormClosed(e);
            try { web.Dispose(); } catch (Exception) { }
            server.Dispose();
        }

        internal static bool IsLocal(string url)
        {
            if (string.IsNullOrEmpty(url)) return false;
            if (!Uri.TryCreate(url, UriKind.Absolute, out Uri uri)) return false;
            return (uri.Scheme == "http" || uri.Scheme == "https") &&
                   (uri.Host == "127.0.0.1" || uri.Host == "localhost") && uri.Port == KilnServer.Port;
        }

        private static void OpenOutside(string url)
        {
            if (!Uri.TryCreate(url, UriKind.Absolute, out Uri uri)) return;
            if (uri.Scheme != "http" && uri.Scheme != "https" && uri.Scheme != "mailto") return;
            try { Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true }); } catch (Exception) { }
        }

        private static Image LoadSplash()
        {
            using (var stream = typeof(MainWindow).Assembly.GetManifestResourceStream("Kiln.splash.png"))
            {
                return stream == null ? null : Image.FromStream(stream);
            }
        }

        // Window size and position, kept in %LOCALAPPDATA%\Kiln\window.txt as "x y width height maximized".
        private static string BoundsFile => Path.Combine(Program.DataFolder, "window.txt");

        private void LoadBounds()
        {
            Rectangle area = Screen.PrimaryScreen.WorkingArea;
            var size = new Size(Math.Min(1440, area.Width - 80), Math.Min(920, area.Height - 60));
            Bounds = new Rectangle(area.Left + (area.Width - size.Width) / 2, area.Top + (area.Height - size.Height) / 2, size.Width, size.Height);
            try
            {
                string[] parts = File.ReadAllText(BoundsFile).Split(' ');
                var saved = new Rectangle(int.Parse(parts[0]), int.Parse(parts[1]), int.Parse(parts[2]), int.Parse(parts[3]));
                // Only if it is still on a screen (a monitor may have been unplugged since).
                foreach (Screen screen in Screen.AllScreens)
                {
                    if (screen.WorkingArea.IntersectsWith(saved) && saved.Width >= MinimumSize.Width && saved.Height >= MinimumSize.Height)
                    {
                        Bounds = saved;
                        break;
                    }
                }
                if (parts.Length > 4 && parts[4] == "1") WindowState = FormWindowState.Maximized;
            }
            catch (Exception)
            {
                // First start, or an unreadable file: use the default size.
            }
        }

        private void SaveBounds()
        {
            try
            {
                Rectangle r = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
                File.WriteAllText(BoundsFile, $"{r.X} {r.Y} {r.Width} {r.Height} {(WindowState == FormWindowState.Maximized ? 1 : 0)}");
            }
            catch (Exception) { }
        }

        [DllImport("dwmapi.dll")]
        private static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);

        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr window);

        [DllImport("user32.dll")]
        private static extern IntPtr GetSystemMenu(IntPtr window, bool revert);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern bool AppendMenu(IntPtr menu, int flags, int id, string text);
    }

    /// <summary>A problem the user can act on, with an optional page that helps.</summary>
    internal sealed class UserFacingException : Exception
    {
        internal UserFacingException(string message, string helpUrl) : base(message) { HelpUrl = helpUrl; }
        internal string HelpUrl { get; }
    }
}

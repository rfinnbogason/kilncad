using System;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace Kiln
{
    /// <summary>
    /// Kiln.exe: one Kiln window per Windows user. Starting it again (from the Start menu, or from Kiln's MCP
    /// server when an AI app needs an editor) brings the open window forward instead of starting a second Kiln.
    ///
    ///   Kiln.exe                    open Kiln
    ///   Kiln.exe --open &lt;url&gt;      open Kiln at this page of the local Kiln (http://127.0.0.1:3000/...)
    /// </summary>
    internal static class Program
    {
        internal const string AppId = "Kiln.App";
        private const string MutexName = "Local\\Kiln.App.Window";
        internal static readonly string PipeName = "Kiln.App.Open." + Environment.UserName;

        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        private static extern int SetCurrentProcessExplicitAppUserModelID(string appId);

        [STAThread]
        private static int Main(string[] args)
        {
            // Release check (scripts/release.mjs): does this Kiln accept that installer's signature? No window.
            if (args.Length == 4 && args[0] == "--verify-update")
            {
                string signature = File.ReadAllText(args[3]);
                return Updater.SignatureMatches(args[1], args[2], signature) ? 0 : 1;
            }

            string openUrl = null;
            for (int i = 0; i < args.Length - 1; i++)
            {
                if (args[i] == "--open") openUrl = args[i + 1];
            }

            using (var mutex = new Mutex(true, MutexName, out bool first))
            {
                if (!first)
                {
                    // Kiln is already open: ask that window to come forward (and open the page, if any).
                    return Forward(openUrl ?? "") ? 0 : 1;
                }

                // Groups the window with the Start menu shortcut, so pinning Kiln to the taskbar works.
                SetCurrentProcessExplicitAppUserModelID(AppId);
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new MainWindow(openUrl));
                return 0;
            }
        }

        [DllImport("user32.dll")]
        private static extern bool AllowSetForegroundWindow(int processId);

        private static bool Forward(string url)
        {
            // This process was just started by the user, so it may hand the foreground to the open window.
            AllowSetForegroundWindow(-1);
            for (int attempt = 0; attempt < 20; attempt++)
            {
                try
                {
                    using (var pipe = new NamedPipeClientStream(".", PipeName, PipeDirection.Out))
                    {
                        pipe.Connect(500);
                        byte[] bytes = Encoding.UTF8.GetBytes(url);
                        pipe.Write(bytes, 0, bytes.Length);
                        return true;
                    }
                }
                catch (Exception)
                {
                    // The first window may still be starting; try again shortly.
                    Thread.Sleep(250);
                }
            }
            return false;
        }

        /// <summary>Kiln's folder for this user: %LOCALAPPDATA%\Kiln.</summary>
        internal static string DataFolder
        {
            get
            {
                string folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Kiln");
                Directory.CreateDirectory(folder);
                return folder;
            }
        }
    }
}

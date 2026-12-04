using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Threading.Tasks;

namespace Kiln
{
    /// <summary>
    /// Kiln's server: runtime\node.exe app\apps\web\server.js on 127.0.0.1:3000, started without a console window.
    /// It is tied to this process with a Windows job object, so it also stops if Kiln.exe ends unexpectedly.
    /// Its output goes to %LOCALAPPDATA%\Kiln\logs\server.log for support.
    /// </summary>
    internal sealed class KilnServer : IDisposable
    {
        internal const int Port = 3000;
        internal static readonly string BaseUrl = "http://127.0.0.1:" + Port + "/";

        private Process process;
        private IntPtr job = IntPtr.Zero;
        private StreamWriter log;

        internal string LogFile { get; private set; }

        /// <summary>Raised (on a worker thread) when the server process ends.</summary>
        internal event Action Exited;
        internal bool OwnsServer => process != null;

        internal enum PortState { Free, Kiln, OtherProgram }

        /// <summary>Whether port 3000 is free, already serves Kiln (another Kiln is running), or is held by another program.</summary>
        internal static PortState CheckPort()
        {
            if (!PortOpen(300)) return PortState.Free;
            try
            {
                using (var client = new WebClient())
                {
                    string manifest = client.DownloadString(BaseUrl + "manifest.webmanifest");
                    return manifest.IndexOf("kiln", StringComparison.OrdinalIgnoreCase) >= 0 ? PortState.Kiln : PortState.OtherProgram;
                }
            }
            catch (Exception)
            {
                return PortState.OtherProgram;
            }
        }

        internal static bool PortOpen(int timeoutMs)
        {
            try
            {
                using (var client = new TcpClient())
                {
                    var connect = client.BeginConnect(IPAddress.Loopback, Port, null, null);
                    bool done = connect.AsyncWaitHandle.WaitOne(timeoutMs);
                    if (!done) return false;
                    client.EndConnect(connect);
                    return true;
                }
            }
            catch (Exception)
            {
                return false;
            }
        }

        /// <summary>Starts the server. Throws with a message for the user when Kiln's files are missing.</summary>
        internal void Start()
        {
            string folder = AppDomain.CurrentDomain.BaseDirectory;
            string node = Path.Combine(folder, "runtime", "node.exe");
            string server = Path.Combine(folder, "app", "apps", "web", "server.js");
            if (!File.Exists(node) || !File.Exists(server))
            {
                throw new InvalidOperationException("Some of Kiln's files are missing. Reinstall Kiln from kilncad.com/download.");
            }

            if (log == null)
            {
                string logs = Path.Combine(Program.DataFolder, "logs");
                Directory.CreateDirectory(logs);
                LogFile = Path.Combine(logs, "server.log");
                // Keep the log small: start a fresh one when the last grew past 2 MB.
                if (File.Exists(LogFile) && new FileInfo(LogFile).Length > 2 * 1024 * 1024) File.Delete(LogFile);
                log = new StreamWriter(LogFile, true) { AutoFlush = true };
            }
            log.WriteLine();
            log.WriteLine("==== Kiln started " + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " ====");

            var info = new ProcessStartInfo(node, Quote(server))
            {
                WorkingDirectory = Path.GetDirectoryName(server),
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardOutputEncoding = System.Text.Encoding.UTF8,
                StandardErrorEncoding = System.Text.Encoding.UTF8,
            };
            // As in Start Kiln.cmd: KILN_DESKTOP with HOSTNAME on the loopback address is what lets the AI
            // connection and the chat run in this production build; on any other address they stay off.
            var environment = new Dictionary<string, string>
            {
                ["NODE_ENV"] = "production",
                ["KILN_DESKTOP"] = "1",
                ["KILN_APP_EXE"] = Path.Combine(folder, "Kiln.exe"),
                ["HOSTNAME"] = "127.0.0.1",
                ["PORT"] = Port.ToString(),
                ["NEXT_TELEMETRY_DISABLED"] = "1",
            };
            foreach (var pair in environment) info.EnvironmentVariables[pair.Key] = pair.Value;

            if (job != IntPtr.Zero) { CloseHandle(job); job = IntPtr.Zero; }
            process = new Process { StartInfo = info, EnableRaisingEvents = true };
            process.Exited += (sender, e) => Exited?.Invoke();
            process.OutputDataReceived += (sender, e) => Write(e.Data);
            process.ErrorDataReceived += (sender, e) => Write(e.Data);
            process.Start();
            process.BeginOutputReadLine();
            process.BeginErrorReadLine();
            TieToThisProcess(process);
        }

        /// <summary>Waits until the server answers, up to a minute. False when it ended or never answered.</summary>
        internal async Task<bool> WaitUntilReady()
        {
            for (int i = 0; i < 120; i++)
            {
                if (process != null && process.HasExited) return false;
                if (PortOpen(250)) return true;
                await Task.Delay(500);
            }
            return false;
        }

        private void Write(string line)
        {
            if (line == null) return;
            try { lock (this) log?.WriteLine(line); } catch (Exception) { }
        }

        private static string Quote(string path) => "\"" + path + "\"";

        public void Dispose()
        {
            try
            {
                if (process != null && !process.HasExited) process.Kill();
            }
            catch (Exception) { }
            if (job != IntPtr.Zero) CloseHandle(job);
            job = IntPtr.Zero;
            try { lock (this) { log?.Dispose(); log = null; } } catch (Exception) { }
        }

        // A job object that ends its processes when its last handle closes, which Windows does when Kiln.exe ends.
        private void TieToThisProcess(Process child)
        {
            job = CreateJobObject(IntPtr.Zero, null);
            if (job == IntPtr.Zero) return;
            var limits = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
            limits.BasicLimitInformation.LimitFlags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
            int size = Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION));
            IntPtr buffer = Marshal.AllocHGlobal(size);
            try
            {
                Marshal.StructureToPtr(limits, buffer, false);
                if (SetInformationJobObject(job, 9 /* JobObjectExtendedLimitInformation */, buffer, (uint)size))
                {
                    AssignProcessToJobObject(job, child.Handle);
                }
            }
            finally
            {
                Marshal.FreeHGlobal(buffer);
            }
        }

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr CreateJobObject(IntPtr attributes, string name);

        [DllImport("kernel32.dll")]
        private static extern bool SetInformationJobObject(IntPtr job, int infoClass, IntPtr info, uint length);

        [DllImport("kernel32.dll")]
        private static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);

        [DllImport("kernel32.dll")]
        private static extern bool CloseHandle(IntPtr handle);

        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_BASIC_LIMIT_INFORMATION
        {
            public long PerProcessUserTimeLimit;
            public long PerJobUserTimeLimit;
            public uint LimitFlags;
            public UIntPtr MinimumWorkingSetSize;
            public UIntPtr MaximumWorkingSetSize;
            public uint ActiveProcessLimit;
            public UIntPtr Affinity;
            public uint PriorityClass;
            public uint SchedulingClass;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct IO_COUNTERS
        {
            public ulong ReadOperationCount;
            public ulong WriteOperationCount;
            public ulong OtherOperationCount;
            public ulong ReadTransferCount;
            public ulong WriteTransferCount;
            public ulong OtherTransferCount;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION
        {
            public JOBOBJECT_BASIC_LIMIT_INFORMATION BasicLimitInformation;
            public IO_COUNTERS IoInfo;
            public UIntPtr ProcessMemoryLimit;
            public UIntPtr JobMemoryLimit;
            public UIntPtr PeakProcessMemoryUsed;
            public UIntPtr PeakJobMemoryUsed;
        }
    }
}

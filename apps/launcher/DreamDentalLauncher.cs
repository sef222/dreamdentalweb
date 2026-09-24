using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Threading;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.Management;
using System.Text.RegularExpressions;
using System.Text.Json;

namespace DreamDentalLauncher
{
    internal static class Program
    {
        private const string AppUrl = "http://localhost:4000";
        private const string HealthUrl = "http://127.0.0.1:4000/api/health";
        private const int JobObjectExtendedLimitInformation = 9;
        private const uint JobObjectLimitKillOnJobClose = 0x00002000;
        private const uint JobObjectLimitBreakawayOk = 0x00000800;
        private const uint JobObjectLimitSilentBreakawayOk = 0x00001000;

        // Console control handler imports
        [DllImport("Kernel32")]
        private static extern bool SetConsoleCtrlHandler(HandlerRoutine handler, bool add);

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr CreateJobObject(IntPtr lpJobAttributes, string lpName);

        [DllImport("kernel32.dll")]
        private static extern bool SetInformationJobObject(
            IntPtr hJob,
            int jobObjectInfoClass,
            IntPtr lpJobObjectInfo,
            uint cbJobObjectInfoLength);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool AssignProcessToJobObject(IntPtr hJob, IntPtr hProcess);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool CloseHandle(IntPtr hObject);

        private delegate bool HandlerRoutine(CtrlTypes ctrlType);

        private enum CtrlTypes
        {
            CTRL_C_EVENT = 0,
            CTRL_BREAK_EVENT = 1,
            CTRL_CLOSE_EVENT = 2,
            CTRL_LOGOFF_EVENT = 5,
            CTRL_SHUTDOWN_EVENT = 6
        }

        private static HandlerRoutine consoleHandler;
        private static readonly object ShutdownLock = new object();
        private static bool shutdownStarted;
        private static Process webServerProcess;
        private static IntPtr jobHandle = IntPtr.Zero;

        private static string ExeDir =>
            Path.GetDirectoryName(Process.GetCurrentProcess().MainModule.FileName)
                ?? AppDomain.CurrentDomain.BaseDirectory;

        private static bool ConsoleCtrlCheck(CtrlTypes ctrlType)
        {
            Shutdown();
            return true;
        }

        [STAThread]
        private static void Main()
        {
            try
            {
                // Register the handler
                consoleHandler = new HandlerRoutine(ConsoleCtrlCheck);
                SetConsoleCtrlHandler(consoleHandler, true);
                CreateProcessJob();
                Console.CancelKeyPress += (sender, e) =>
                {
                    e.Cancel = true;
                    Shutdown();
                    Environment.Exit(0);
                };
                AppDomain.CurrentDomain.ProcessExit += (sender, e) => Shutdown();

                string baseDir = ExeDir;
                string webDir = Path.Combine(baseDir, "web");
                if (!File.Exists(Path.Combine(webDir, "package.json")))
                {
                    webDir = baseDir.TrimEnd(Path.DirectorySeparatorChar);
                }

                if (!File.Exists(Path.Combine(webDir, "package.json")))
                {
                    Fail("Could not find the web app folder.");
                    return;
                }

                string bun = FindBun();
                if (bun == null)
                {
                    Fail("Bun is not installed or could not be found.");
                    return;
                }

                Console.WriteLine("Checking for pending staged updates...");
                CheckAndApplyPendingStagedUpdate(baseDir, webDir);

                Console.WriteLine("Cleaning up any existing processes on port 4000...");
                KillServers();
                Thread.Sleep(1500);

                Console.WriteLine("Starting the Web Server in the background...");
                StartWebServer(bun, webDir);
                WaitForServer();

                // Open web app in browser
                Open(AppUrl);
                Console.WriteLine("Dream Dental is running.");
                Console.WriteLine("Press Ctrl+C or close this window to stop the server.");

                // Keep process running until closed
                Thread.Sleep(Timeout.Infinite);
            }
            catch (Exception ex)
            {
                Fail(ex.Message);
                Console.WriteLine(ex.Message);
                Shutdown();
            }
        }

        private static void Shutdown()
        {
            lock (ShutdownLock)
            {
                if (shutdownStarted) return;
                shutdownStarted = true;
            }

            try
            {
                Console.WriteLine("Stopping Dream Dental...");
            }
            catch { }

            KillServers();

            if (jobHandle != IntPtr.Zero)
            {
                try
                {
                    CloseHandle(jobHandle);
                    jobHandle = IntPtr.Zero;
                }
                catch { }
            }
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
        private struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION
        {
            public JOBOBJECT_BASIC_LIMIT_INFORMATION BasicLimitInformation;
            public IO_COUNTERS IoInfo;
            public UIntPtr ProcessMemoryLimit;
            public UIntPtr JobMemoryLimit;
            public UIntPtr PeakProcessMemoryUsed;
            public UIntPtr PeakJobMemoryUsed;
        }

        private static void CreateProcessJob()
        {
            jobHandle = CreateJobObject(IntPtr.Zero, null);
            if (jobHandle == IntPtr.Zero) return;

            var info = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
            info.BasicLimitInformation.LimitFlags = JobObjectLimitKillOnJobClose | JobObjectLimitBreakawayOk | JobObjectLimitSilentBreakawayOk;

            int length = Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION));
            IntPtr infoPtr = Marshal.AllocHGlobal(length);
            try
            {
                Marshal.StructureToPtr(info, infoPtr, false);
                SetInformationJobObject(
                    jobHandle,
                    JobObjectExtendedLimitInformation,
                    infoPtr,
                    (uint)length);
            }
            finally
            {
                Marshal.FreeHGlobal(infoPtr);
            }
        }

        private static void KillServers()
        {
            if (webServerProcess != null && !webServerProcess.HasExited)
            {
                KillProcessTree(webServerProcess.Id, 2000);
            }

            try
            {
                using (var searcher = new ManagementObjectSearcher(
                    "SELECT ProcessId, CommandLine, Name FROM Win32_Process WHERE Name = 'bun.exe' OR Name = 'node.exe' OR Name = 'cmd.exe'"))
                {
                    foreach (ManagementObject process in searcher.Get())
                    {
                        string commandLine = (process["CommandLine"] ?? "").ToString();
                        bool isDreamDental =
                            commandLine.IndexOf("apps\\web", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            commandLine.IndexOf("apps/web", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            commandLine.IndexOf("apps\\mobile", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            commandLine.IndexOf("apps/mobile", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            commandLine.IndexOf("react-router dev", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            commandLine.IndexOf("build\\server", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            commandLine.IndexOf("build/server", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            commandLine.IndexOf("expo start", StringComparison.OrdinalIgnoreCase) >= 0;

                        if (!isDreamDental)
                        {
                            continue;
                        }

                        int pid = Convert.ToInt32(process["ProcessId"]);
                        KillProcessTree(pid, 1000);
                    }
                }
            }
            catch { }

            KillPort4000Owner();
        }

        private static void KillProcessTree(int pid, int waitMs)
        {
            try
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = "taskkill",
                    Arguments = $"/F /T /PID {pid}",
                    CreateNoWindow = true,
                    UseShellExecute = false
                })?.WaitForExit(waitMs);
            }
            catch { }
        }

        private static void KillPort4000Owner()
        {
            try
            {
                var startInfo = new ProcessStartInfo
                {
                    FileName = "netstat",
                    Arguments = "-ano -p tcp",
                    RedirectStandardOutput = true,
                    UseShellExecute = false,
                    CreateNoWindow = true
                };

                using (var p = Process.Start(startInfo))
                {
                    string output = p?.StandardOutput.ReadToEnd() ?? "";
                    p?.WaitForExit(2000);

                    string pattern = @":4000\s+.*\s+(\d+)";
                    var matches = Regex.Matches(output, pattern, RegexOptions.IgnoreCase);
                    foreach (Match m in matches)
                    {
                        if (m.Groups.Count > 1 && int.TryParse(m.Groups[1].Value, out int pid))
                        {
                            if (pid > 0 && pid != Process.GetCurrentProcess().Id)
                            {
                                KillProcessTree(pid, 1000);
                            }
                        }
                    }
                }
            }
            catch { }
        }

        private static void Pause()
        {
            Console.WriteLine("\nPress Enter to close this window...");
            Console.ReadLine();
        }

        private static string FindBun()
        {
            string baseBun = Path.Combine(ExeDir, "bun.exe");
            if (File.Exists(baseBun)) return baseBun;

            string machinePath = Environment.GetEnvironmentVariable("Path", EnvironmentVariableTarget.Machine) ?? "";
            string userPath = Environment.GetEnvironmentVariable("Path", EnvironmentVariableTarget.User) ?? "";
            foreach (string dir in (machinePath + ";" + userPath).Split(';'))
            {
                try
                {
                    if (string.IsNullOrWhiteSpace(dir)) continue;
                    string candidate = Path.Combine(dir.Trim(), "bun.exe");
                    if (File.Exists(candidate)) return candidate;
                }
                catch { }
            }

            string userProfile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            string profileBun = Path.Combine(userProfile, ".bun", "bin", "bun.exe");
            if (File.Exists(profileBun)) return profileBun;

            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string userBun = Path.Combine(local, "bun", "bun.exe");
            if (File.Exists(userBun)) return userBun;

            string packages = Path.Combine(local, "Microsoft", "WinGet", "Packages");
            if (Directory.Exists(packages))
            {
                try
                {
                    return Directory.GetFiles(packages, "bun.exe", SearchOption.AllDirectories)
                        .FirstOrDefault();
                }
                catch { }
            }

            return null;
        }

        private static void StartWebServer(string bun, string webDir)
        {
            string prodIndex = Path.Combine(webDir, "build", "server", "index.js");
            bool isProduction = File.Exists(prodIndex);

            string bunPath = bun;
            if (isProduction)
            {
                string bundledBun = Path.Combine(ExeDir, "bun.exe");
                if (File.Exists(bundledBun))
                {
                    bunPath = bundledBun;
                }
                Console.WriteLine("Starting in production mode...");
            }
            else
            {
                Console.WriteLine("Starting in development mode...");
            }

            var info = new ProcessStartInfo
            {
                FileName = bunPath,
                Arguments = isProduction ? "run build/server/index.js" : "run dev",
                WorkingDirectory = webDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden
            };

            if (isProduction)
            {
                info.EnvironmentVariables["NODE_ENV"] = "production";
            }
            
            string machinePath = Environment.GetEnvironmentVariable("Path", EnvironmentVariableTarget.Machine) ?? "";
            string userPath = Environment.GetEnvironmentVariable("Path", EnvironmentVariableTarget.User) ?? "";
            info.EnvironmentVariables["Path"] = machinePath + ";" + userPath;

            webServerProcess = Process.Start(info);
            if (jobHandle != IntPtr.Zero && webServerProcess != null)
            {
                try
                {
                    AssignProcessToJobObject(jobHandle, webServerProcess.Handle);
                }
                catch { }
            }
        }

        private static void StartMobileServer(string bun, string mobileDir)
        {
            var info = new ProcessStartInfo
            {
                FileName = "cmd.exe",
                Arguments = "/c \"\"" + bun + "\" x expo start --clear\"",
                WorkingDirectory = mobileDir,
                UseShellExecute = false
            };
            
            string machinePath = Environment.GetEnvironmentVariable("Path", EnvironmentVariableTarget.Machine) ?? "";
            string userPath = Environment.GetEnvironmentVariable("Path", EnvironmentVariableTarget.User) ?? "";
            info.EnvironmentVariables["Path"] = machinePath + ";" + userPath;

            using (var process = Process.Start(info))
            {
                process.WaitForExit();
            }
        }

        private static void WaitForServer()
        {            for (int i = 0; i < 90; i++)
            {
                if (IsReady()) return;
                Thread.Sleep(1000);
            }

            Fail("The app was started, but it did not respond on http://localhost:4000 yet. Try again in a few seconds.");
        }

        private static bool IsReady()
        {
            try
            {
                var request = (HttpWebRequest)WebRequest.Create(HealthUrl);
                request.Method = "GET";
                request.Timeout = 3000;
                using (var response = (HttpWebResponse)request.GetResponse())
                {
                    return (int)response.StatusCode >= 200 && (int)response.StatusCode < 500;
                }
            }
            catch
            {
                return false;
            }
        }

        private static void Open(string url)
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = url,
                UseShellExecute = true
            });
        }

        private static string GetLocalIpAddress()
        {
            try
            {
                var host = Dns.GetHostEntry(Dns.GetHostName());
                foreach (var ip in host.AddressList)
                {
                    if (ip.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork && 
                        !ip.ToString().EndsWith(".1")) // Skip WSL/VirtualBox adapters typically ending in .1
                    {
                        return ip.ToString();
                    }
                }
            }
            catch { }
            return "127.0.0.1";
        }

        private static void CheckAndApplyPendingStagedUpdate(string baseDir, string webDir)
        {
            try
            {
                string configPath = Path.Combine(webDir, "data", "updater-config.json");
                if (!File.Exists(configPath))
                {
                    configPath = Path.Combine(baseDir, "data", "updater-config.json");
                }

                if (!File.Exists(configPath))
                {
                    return;
                }

                string json = File.ReadAllText(configPath);
                using (var doc = JsonDocument.Parse(json))
                {
                    if (doc.RootElement.TryGetProperty("stagedUpdate", out var staged) &&
                        staged.ValueKind == JsonValueKind.Object)
                    {
                        bool installOnRestart = false;
                        if (staged.TryGetProperty("installOnRestart", out var prop) &&
                            prop.ValueKind == JsonValueKind.True)
                        {
                            installOnRestart = true;
                        }

                        if (!installOnRestart)
                        {
                            return;
                        }

                        string packagePath = staged.TryGetProperty("packagePath", out var pkgProp) ? pkgProp.GetString() : null;
                        string version = staged.TryGetProperty("version", out var verProp) ? verProp.GetString() : null;

                        if (string.IsNullOrEmpty(packagePath) || !File.Exists(packagePath))
                        {
                            Console.WriteLine("Pending update package was not found on disk. Skipping install.");
                            return;
                        }

                        Console.WriteLine($"Applying staged update v{version ?? "latest"} before startup...");

                        // Locate DreamDentalUpdater.exe
                        string updaterExe = null;
                        string[] candidateUpdaters = new[]
                        {
                            Path.Combine(baseDir, "DreamDentalUpdater.exe"),
                            Path.Combine(baseDir, "apps", "DreamDentalUpdater.exe"),
                            Path.Combine(baseDir, "..", "DreamDentalUpdater.exe"),
                            Path.Combine(baseDir, "..", "apps", "DreamDentalUpdater.exe"),
                            Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "DreamDentalUpdater.exe"),
                            Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", "DreamDentalUpdater.exe"),
                        };

                        foreach (var path in candidateUpdaters)
                        {
                            if (File.Exists(path))
                            {
                                updaterExe = Path.GetFullPath(path);
                                break;
                            }
                        }

                        if (updaterExe == null)
                        {
                            Console.WriteLine("DreamDentalUpdater.exe not found. Proceeding with regular launch.");
                            return;
                        }

                        string targetDir = baseDir;

                        var updaterProcess = new Process
                        {
                            StartInfo = new ProcessStartInfo
                            {
                                FileName = updaterExe,
                                Arguments = $"--package \"{packagePath}\" --target-dir \"{targetDir}\" --expected-version \"{version ?? ""}\" --no-launch --silent",
                                UseShellExecute = false,
                                CreateNoWindow = true,
                            }
                        };

                        updaterProcess.Start();
                        bool finished = updaterProcess.WaitForExit(90000); // 90 seconds timeout
                        if (finished && updaterProcess.ExitCode == 0)
                        {
                            Console.WriteLine($"Staged update v{version} installed successfully.");
                        }
                        else
                        {
                            Console.WriteLine($"Staged update exited with code {(finished ? updaterProcess.ExitCode.ToString() : "timed out")}.");
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine("Note: Unable to process pending staged update: " + ex.Message);
            }
        }

        private static void Fail(string message)
        {
            MessageBox.Show(message, "Dream Dental Launcher", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}

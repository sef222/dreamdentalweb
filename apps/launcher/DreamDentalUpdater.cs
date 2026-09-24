using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Management;
using System.Net.Http;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace DreamDentalUpdater
{
    internal static class Program
    {
        private static string packagePath;
        private static string targetDir;
        private static string backupDir;
        private static string expectedVersion;
        private static string healthUrl = "http://127.0.0.1:4000/api/health";
        private static bool isSilent = false;
        private static bool noLaunch = false;
        private static bool isTestBreakaway = false;
        private static string breakawayTokenFile;
        private static string logFilePath;

        private static readonly string[] ProtectedPatterns = new[]
        {
            "dreamdentaldata",
            "database.json",
            ".env",
            "license.txt",
            "license_cache.json",
            "patients",
            "xrays"
        };

        [STAThread]
        private static int Main(string[] args)
        {
            ParseArguments(args);

            // 1. Special Test Mode for Breakaway Architecture Verification
            if (isTestBreakaway)
            {
                Log("Executing in test-breakaway mode...");
                // Wait for parent process to exit
                Thread.Sleep(2000);
                if (!string.IsNullOrEmpty(breakawayTokenFile))
                {
                    File.WriteAllText(breakawayTokenFile, $"BREAKAWAY_SUCCESS_PID_{Process.GetCurrentProcess().Id}");
                    Log($"Breakaway verification token written to {breakawayTokenFile}");
                }
                return 0;
            }

            bool createdNew;
            using (var mutex = new Mutex(true, "Global\\DreamDentalUpdater_SingleInstance_Mutex", out createdNew))
            {
                if (!createdNew)
                {
                    Log("Another instance of DreamDentalUpdater is already active. Exiting to prevent concurrent update corruption.");
                    return 0;
                }

                return RunUpdate();
            }
        }

        private static int RunUpdate()
        {
            if (string.IsNullOrEmpty(targetDir))
            {
                targetDir = Path.GetDirectoryName(Process.GetCurrentProcess().MainModule?.FileName)
                    ?? AppDomain.CurrentDomain.BaseDirectory;
            }

            logFilePath = Path.Combine(targetDir, "updater.log");
            Log("=================================================");
            Log($"DreamDental Updater started at {DateTime.Now:yyyy-MM-dd HH:mm:ss}");
            Log($"Target directory: {targetDir}");

            if (string.IsNullOrEmpty(packagePath) || !File.Exists(packagePath))
            {
                LogError("Package path not specified or file does not exist: " + packagePath);
                ShowMessage("Package path not found: " + packagePath, MessageBoxIcon.Error);
                return 1;
            }

            if (string.IsNullOrEmpty(backupDir))
            {
                backupDir = Path.Combine(Path.GetDirectoryName(targetDir.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar)) ?? targetDir, "DreamDentalBackup");
            }

            try
            {
                // Step 1: Stop Running Processes
                Log("Step 1: Stopping running DreamDental application and port 4000 processes...");
                StopProcesses();
                Thread.Sleep(2000);

                // Step 2: Backup Current Installation
                Log($"Step 2: Creating application backup at {backupDir} (excluding protected data)...");
                CreateBackup(targetDir, backupDir);

                // Step 3: Install Verified Package
                Log($"Step 3: Extracting verified package {packagePath} to {targetDir}...");
                ExtractPackage(packagePath, targetDir);

                if (!noLaunch)
                {
                    // Step 4: Start DreamDental
                    Log("Step 4: Starting DreamDental application...");
                    StartApplication(targetDir);

                    // Step 5: Perform Health Check
                    Log($"Step 5: Verifying application health on {healthUrl} (expected version: {expectedVersion ?? "any"})...");
                    bool healthy = VerifyHealth(healthUrl, expectedVersion, 45);

                    if (!healthy)
                    {
                        LogError("Health check failed or timed out! Initiating automatic rollback...");
                        ExecuteRollback(backupDir, targetDir);
                        ShowMessage("Update failed health check. Previous version was automatically restored.", MessageBoxIcon.Warning);
                        return 2;
                    }
                }
                else
                {
                    Log("Step 4 & 5: --no-launch specified. Skipping app launch and health check.");
                }

                Log("Update completed successfully!");
                CleanBackup(backupDir);
                ShowMessage("DreamDental was updated successfully.", MessageBoxIcon.Information);
                return 0;
            }
            catch (Exception ex)
            {
                LogError("Fatal update error: " + ex.Message + "\n" + ex.StackTrace);
                try
                {
                    Log("Attempting recovery rollback due to exception...");
                    ExecuteRollback(backupDir, targetDir);
                }
                catch (Exception rollbackEx)
                {
                    LogError("Rollback error: " + rollbackEx.Message);
                }

                ShowMessage("Update failed: " + ex.Message, MessageBoxIcon.Error);
                return 3;
            }
        }

        private static void ParseArguments(string[] args)
        {
            for (int i = 0; i < args.Length; i++)
            {
                string arg = args[i];
                if (arg.Equals("--package", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    packagePath = args[++i];
                }
                else if (arg.Equals("--target-dir", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    targetDir = args[++i];
                }
                else if (arg.Equals("--backup-dir", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    backupDir = args[++i];
                }
                else if (arg.Equals("--expected-version", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    expectedVersion = args[++i];
                }
                else if (arg.Equals("--health-url", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    healthUrl = args[++i];
                }
                else if (arg.Equals("--silent", StringComparison.OrdinalIgnoreCase))
                {
                    isSilent = true;
                }
                else if (arg.Equals("--no-launch", StringComparison.OrdinalIgnoreCase))
                {
                    noLaunch = true;
                }
                else if (arg.Equals("--test-breakaway", StringComparison.OrdinalIgnoreCase))
                {
                    isTestBreakaway = true;
                }
                else if (arg.Equals("--token-file", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    breakawayTokenFile = args[++i];
                }
            }
        }

        private static bool IsProtected(string relativePath)
        {
            string norm = relativePath.Replace('\\', '/').ToLowerInvariant();
            return ProtectedPatterns.Any(p => norm.Contains(p));
        }

        private static void CreateBackup(string source, string destination)
        {
            if (Directory.Exists(destination))
            {
                try
                {
                    Directory.Delete(destination, true);
                }
                catch { }
            }
            Directory.CreateDirectory(destination);

            CopyDirectoryExcludingProtected(source, destination, "");
            Log("Application backup created successfully.");
        }

        private static void CopyDirectoryExcludingProtected(string sourceDir, string destDir, string relPath)
        {
            foreach (string file in Directory.GetFiles(sourceDir))
            {
                string fileName = Path.GetFileName(file);
                string currentRel = Path.Combine(relPath, fileName);
                if (IsProtected(currentRel))
                {
                    Log($"[Protected] Skipping file from backup: {currentRel}");
                    continue;
                }

                string targetFilePath = Path.Combine(destDir, fileName);
                File.Copy(file, targetFilePath, true);
            }

            foreach (string dir in Directory.GetDirectories(sourceDir))
            {
                string dirName = Path.GetFileName(dir);
                string currentRel = Path.Combine(relPath, dirName);
                if (IsProtected(currentRel))
                {
                    Log($"[Protected] Skipping directory from backup: {currentRel}");
                    continue;
                }

                string targetSubDir = Path.Combine(destDir, dirName);
                Directory.CreateDirectory(targetSubDir);
                CopyDirectoryExcludingProtected(dir, targetSubDir, currentRel);
            }
        }

        private static void ExtractPackage(string zipFile, string destination)
        {
            string fullDest = Path.GetFullPath(destination);
            if (!fullDest.EndsWith(Path.DirectorySeparatorChar.ToString()))
            {
                fullDest += Path.DirectorySeparatorChar;
            }

            using (ZipArchive archive = ZipFile.OpenRead(zipFile))
            {
                foreach (ZipArchiveEntry entry in archive.Entries)
                {
                    string norm = entry.FullName.Replace('\\', '/');

                    // Security check: Directory traversal
                    if (norm.StartsWith("/") || norm.Contains("..") || Regex.IsMatch(norm, @"^[a-zA-Z]:"))
                    {
                        LogError($"[Security] Malicious entry rejected: {entry.FullName}");
                        continue;
                    }

                    // Security check: Protected clinic persistent data
                    if (IsProtected(norm))
                    {
                        Log($"[Protected] Refusing to overwrite protected path from package: {entry.FullName}");
                        continue;
                    }

                    string destinationPath = Path.GetFullPath(Path.Combine(destination, entry.FullName));
                    if (!destinationPath.StartsWith(fullDest, StringComparison.OrdinalIgnoreCase))
                    {
                        LogError($"[Security] Path traversal attempt detected: {entry.FullName}");
                        continue;
                    }

                    if (string.IsNullOrEmpty(entry.Name))
                    {
                        Directory.CreateDirectory(destinationPath);
                    }
                    else
                    {
                        Directory.CreateDirectory(Path.GetDirectoryName(destinationPath));
                        entry.ExtractToFile(destinationPath, true);
                    }
                }
            }
            Log("Package extracted successfully with protected paths enforced.");
        }

        private static void ExecuteRollback(string backup, string destination)
        {
            Log("Executing rollback from backup...");
            StopProcesses();
            Thread.Sleep(1500);

            if (!Directory.Exists(backup))
            {
                LogError("Cannot rollback: Backup directory does not exist: " + backup);
                return;
            }

            CopyDirectoryExcludingProtected(backup, destination, "");
            Log("Application restored from backup. Restarting previous version...");
            StartApplication(destination);
        }

        private static void StopProcesses()
        {
            // Kill port 4000 owner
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
                                KillPid(pid);
                            }
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                LogError("Error inspecting port 4000: " + ex.Message);
            }

            // Kill DreamDental.exe and child processes
            try
            {
                using (var searcher = new ManagementObjectSearcher(
                    "SELECT ProcessId, CommandLine, Name FROM Win32_Process WHERE Name = 'DreamDental.exe' OR Name = 'bun.exe' OR Name = 'node.exe'"))
                {
                    foreach (ManagementObject process in searcher.Get())
                    {
                        int pid = Convert.ToInt32(process["ProcessId"]);
                        if (pid == Process.GetCurrentProcess().Id) continue;

                        string name = (process["Name"] ?? "").ToString();
                        string cmd = (process["CommandLine"] ?? "").ToString();

                        bool match = name.Equals("DreamDental.exe", StringComparison.OrdinalIgnoreCase) ||
                                     cmd.IndexOf("apps\\web", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                     cmd.IndexOf("apps/web", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                     cmd.IndexOf("build\\server", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                     cmd.IndexOf("build/server", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                     cmd.IndexOf("DreamDental", StringComparison.OrdinalIgnoreCase) >= 0;

                        if (match)
                        {
                            KillPid(pid);
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                LogError("Error stopping processes: " + ex.Message);
            }
        }

        private static void KillPid(int pid)
        {
            try
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = "taskkill",
                    Arguments = $"/F /T /PID {pid}",
                    CreateNoWindow = true,
                    UseShellExecute = false
                })?.WaitForExit(2000);
            }
            catch { }
        }

        private static void StartApplication(string dir)
        {
            string launcherExe = Path.Combine(dir, "DreamDental.exe");
            if (!File.Exists(launcherExe))
            {
                LogError("DreamDental.exe not found in " + dir);
                return;
            }

            var startInfo = new ProcessStartInfo
            {
                FileName = launcherExe,
                WorkingDirectory = dir,
                UseShellExecute = true
            };

            Process.Start(startInfo);
            Log("Launched " + launcherExe);
        }

        private static bool VerifyHealth(string url, string targetVer, int timeoutSeconds)
        {
            using (var client = new HttpClient())
            {
                client.Timeout = TimeSpan.FromSeconds(3);
                for (int i = 0; i < timeoutSeconds; i++)
                {
                    try
                    {
                        var response = client.GetAsync(url).Result;
                        if (response.IsSuccessStatusCode)
                        {
                            string content = response.Content.ReadAsStringAsync().Result;
                            Log($"Health check response: {content}");
                            bool isOk = Regex.IsMatch(content, @"\""status\""\s*:\s*\""ok\""", RegexOptions.IgnoreCase);
                            if (isOk)
                            {
                                if (!string.IsNullOrEmpty(targetVer))
                                {
                                    bool verMatches = Regex.IsMatch(content, $@"\""version\""\s*:\s*\""{Regex.Escape(targetVer)}\""", RegexOptions.IgnoreCase);
                                    if (verMatches)
                                    {
                                        Log($"Verified target version {targetVer} is online and healthy.");
                                        return true;
                                    }
                                }
                                else
                                {
                                    return true;
                                }
                            }
                        }
                    }
                    catch
                    {
                        // Retry
                    }
                    Thread.Sleep(1000);
                }
            }
            return false;
        }

        private static void CleanBackup(string dir)
        {
            try
            {
                if (Directory.Exists(dir))
                {
                    Directory.Delete(dir, true);
                    Log("Backup directory cleaned up.");
                }
            }
            catch { }
        }

        private static void Log(string message)
        {
            string formatted = $"[{DateTime.Now:HH:mm:ss}] {message}";
            Console.WriteLine(formatted);
            try
            {
                if (!string.IsNullOrEmpty(logFilePath))
                {
                    File.AppendAllText(logFilePath, formatted + Environment.NewLine);
                }
            }
            catch { }
        }

        private static void LogError(string message)
        {
            Log("[ERROR] " + message);
        }

        private static void ShowMessage(string message, MessageBoxIcon icon)
        {
            if (isSilent) return;
            MessageBox.Show(message, "DreamDental Update", MessageBoxButtons.OK, icon);
        }
    }
}

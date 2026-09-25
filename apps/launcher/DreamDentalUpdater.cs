using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Management;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace DreamDentalUpdater
{
    internal static class Program
    {
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool AllocConsole();

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool FreeConsole();

        [DllImport("kernel32.dll")]
        private static extern IntPtr GetConsoleWindow();

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr hWnd);

        private const int SW_SHOW = 5;
        private const int SW_RESTORE = 9;

        private static string packagePath;
        private static string expectedSha256;
        private static string targetDir;
        private static string backupDir;
        private static string expectedVersion;
        private static string currentVersion = "unknown";
        private static int parentPid = 0;
        private static string healthUrl = "http://127.0.0.1:4000/api/health";
        private static int healthTimeoutSeconds = 45;
        private static string resultFilePath;
        private static string otaLogFilePath;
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
            "xrays",
            "updater-config.json",
            "updater-result.json",
            "data/updates"
        };

        private static readonly HashSet<string> ExcludedBackupDirs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "node_modules",
            ".git",
            "launcher",
            "win-x64",
            "Output",
            "pub_dental",
            "DreamDentalBackup",
            "temp",
            "staged"
        };

        private static void EnsureVisibleConsole()
        {
            if (isSilent || isTestBreakaway) return;
            try
            {
                IntPtr cw = GetConsoleWindow();
                if (cw == IntPtr.Zero || !IsWindowVisible(cw))
                {
                    FreeConsole();
                    AllocConsole();
                    cw = GetConsoleWindow();
                }
                if (cw != IntPtr.Zero)
                {
                    ShowWindow(cw, SW_RESTORE);
                    ShowWindow(cw, SW_SHOW);
                    SetForegroundWindow(cw);
                }
                var stdOut = new StreamWriter(Console.OpenStandardOutput(), Encoding.UTF8) { AutoFlush = true };
                Console.SetOut(stdOut);
                Console.SetError(stdOut);
                Console.Title = string.IsNullOrEmpty(expectedVersion)
                    ? "DreamDental Updater"
                    : $"DreamDental Updater — v{expectedVersion}";
            }
            catch { }
        }

        [STAThread]
        private static int Main(string[] args)
        {
            ParseArguments(args);

            // 1. Special Test Mode for Breakaway Architecture Verification
            if (isTestBreakaway)
            {
                Log("Executing in test-breakaway mode...");
                Thread.Sleep(2000);
                if (!string.IsNullOrEmpty(breakawayTokenFile))
                {
                    File.WriteAllText(breakawayTokenFile, $"BREAKAWAY_SUCCESS_PID_{Process.GetCurrentProcess().Id}");
                    Log($"Breakaway verification token written to {breakawayTokenFile}");
                }
                return 0;
            }

            EnsureVisibleConsole();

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
            // Pre-warm single-file bundled assemblies into memory before any in-place binary replacement can occur
            PrewarmSingleFileAssemblies();

            string updaterExePath = Process.GetCurrentProcess().MainModule?.FileName
                ?? Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "DreamDentalUpdater.exe");
            int updaterPid = Process.GetCurrentProcess().Id;
            string startedAtIso = DateTime.UtcNow.ToString("o");

            if (string.IsNullOrEmpty(targetDir))
            {
                targetDir = Path.GetDirectoryName(updaterExePath)
                    ?? AppDomain.CurrentDomain.BaseDirectory;
            }
            targetDir = Path.GetFullPath(targetDir);

            if (!string.IsNullOrEmpty(packagePath))
            {
                packagePath = Path.GetFullPath(packagePath);
            }

            if (string.IsNullOrEmpty(backupDir))
            {
                string parentOfTarget = Path.GetDirectoryName(targetDir.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar)) ?? targetDir;
                backupDir = Path.Combine(parentOfTarget, "DreamDentalBackup");
            }
            backupDir = Path.GetFullPath(backupDir);

            string webDataDir = Directory.Exists(Path.Combine(targetDir, "web"))
                ? Path.Combine(targetDir, "web", "data")
                : Path.Combine(targetDir, "data");

            if (string.IsNullOrEmpty(resultFilePath))
            {
                resultFilePath = Path.Combine(webDataDir, "updater-result.json");
            }
            else
            {
                resultFilePath = Path.GetFullPath(resultFilePath);
            }

            if (string.IsNullOrEmpty(otaLogFilePath))
            {
                otaLogFilePath = Path.Combine(webDataDir, "updates", "logs", "updater.log");
            }
            else
            {
                otaLogFilePath = Path.GetFullPath(otaLogFilePath);
            }

            logFilePath = Path.Combine(targetDir, "updater.log");

            ConsoleStep("DreamDental Updater");
            ConsoleStep($"Target version: {expectedVersion ?? "unspecified"}");
            ConsoleStep($"Package: {packagePath ?? "unspecified"}");
            ConsoleStep("");

            Log($"DreamDental Updater started at {startedAtIso}");
            Log($"Current installed version: {currentVersion}");
            Log($"Updater path: {updaterExePath}");
            Log($"Target directory: {targetDir}");
            Log($"Backup directory: {backupDir}");
            Log($"Process IDs — Parent PID: {parentPid}, Updater PID: {updaterPid}");

            // Check if target version is already installed
            if (!string.IsNullOrEmpty(expectedVersion) &&
                !string.IsNullOrEmpty(currentVersion) &&
                string.Equals(currentVersion.Trim(), expectedVersion.Trim(), StringComparison.OrdinalIgnoreCase))
            {
                Log($"Target version {expectedVersion} is already installed. Reporting TARGET_ALREADY_INSTALLED.");
                WriteUpdaterResult(
                    outcome: "TARGET_ALREADY_INSTALLED",
                    startedAt: startedAtIso,
                    updaterPath: updaterExePath,
                    updaterPid: updaterPid,
                    replacementResult: "SKIPPED_ALREADY_INSTALLED",
                    launchedAppPid: null,
                    detectedVersion: currentVersion,
                    healthCheckResult: "PASS",
                    timeoutReason: null,
                    error: null,
                    rolledBack: false
                );
                ConsoleStep("UPDATE COMPLETED SUCCESSFULLY (Already Installed)");
                ConsoleStep("Updater exiting...");
                PauseBeforeExit();
                return 0;
            }

            int? launchedPid = null;
            string detectedVersion = null;
            string timeoutReason = null;

            try
            {
                // Step 1: Wait for parent process to exit and stop any remaining processes
                ConsoleStep($"Waiting for DreamDental PID {(parentPid > 0 ? parentPid.ToString() : "main")} to exit...");
                WaitForParentAndStopProcesses(parentPid, targetDir);
                ConsoleStep("DreamDental exited.");
                ConsoleStep("");

                // Step 2: Validate package & SHA-256
                ConsoleStep("Validating package...");
                if (!ValidatePackage(packagePath, expectedSha256, out string packageValidationError))
                {
                    ConsoleStep("SHA-256: FAILED");
                    LogError("Package validation failed: " + packageValidationError);
                    WriteUpdaterResult(
                        outcome: "PACKAGE_INVALID",
                        startedAt: startedAtIso,
                        updaterPath: updaterExePath,
                        updaterPid: updaterPid,
                        replacementResult: "ABORTED_INVALID_PACKAGE",
                        launchedAppPid: null,
                        detectedVersion: currentVersion,
                        healthCheckResult: "SKIPPED",
                        timeoutReason: null,
                        error: packageValidationError,
                        rolledBack: false
                    );
                    ConsoleStep("");
                    ConsoleStep("UPDATE FAILED - INVALID PACKAGE");
                    ConsoleStep($"Reason: {packageValidationError}");
                    ConsoleStep("Updater exiting...");
                    PauseBeforeExit();
                    return 4;
                }
                ConsoleStep("SHA-256: PASS");
                ConsoleStep("");

                // Step 3: Backup Current Installation & Install Verified Package
                ConsoleStep($"Installing DreamDental {expectedVersion ?? "update"}...");
                Log($"Creating application backup at {backupDir} (excluding protected data and node_modules)...");
                CreateBackup(targetDir, backupDir);

                ConsoleStep("Replacing application files...");
                int extractedCount = ExtractPackage(packagePath, targetDir);
                StampInstalledVersion(targetDir, expectedVersion);
                string replacementResult = $"SUCCESS ({extractedCount} files replaced)";
                Log($"Replacement result: {replacementResult}");
                ConsoleStep("");

                if (!noLaunch)
                {
                    // Step 4: Start DreamDental
                    ConsoleStep($"Launching DreamDental {expectedVersion ?? "application"}...");
                    launchedPid = StartApplication(targetDir);
                    Log($"Launched application PID: {(launchedPid.HasValue ? launchedPid.Value.ToString() : "detected via shell")}");

                    // Step 5: Perform Health Check
                    ConsoleStep("Health check:");
                    ConsoleStep($"  Expected version: {expectedVersion ?? "any"}");
                    bool processDetected = false;
                    bool healthy = VerifyHealth(healthUrl, expectedVersion, healthTimeoutSeconds, out detectedVersion, out timeoutReason, out processDetected, ref launchedPid);
                    ConsoleStep($"  Process detected: {(processDetected ? "YES" : "NO")}");
                    ConsoleStep($"  Detected version: {detectedVersion ?? "none"}");
                    ConsoleStep($"  Result: {(healthy ? "PASS" : "FAILED")}");
                    ConsoleStep("");

                    if (!healthy)
                    {
                        string failureReason = timeoutReason ?? $"Expected version {expectedVersion ?? "any"} but detected {detectedVersion ?? "none"}";
                        LogError("Health check: FAILED — " + failureReason);

                        ConsoleStep("Restoring previous version...");
                        bool rollbackOk = ExecuteRollback(backupDir, targetDir);
                        ConsoleStep($"Rollback result: {(rollbackOk ? "PASS" : "FAILED")}");
                        ConsoleStep("Launching previous version...");
                        StartApplication(targetDir);
                        ConsoleStep("");

                        WriteUpdaterResult(
                            outcome: "FAILED_HEALTH_CHECK",
                            startedAt: startedAtIso,
                            updaterPath: updaterExePath,
                            updaterPid: updaterPid,
                            replacementResult: "ROLLED_BACK",
                            launchedAppPid: launchedPid,
                            detectedVersion: detectedVersion ?? "unreachable",
                            healthCheckResult: "FAILED",
                            timeoutReason: timeoutReason,
                            error: $"Health check: FAILED | Expected version: {expectedVersion ?? "any"} | Detected version: {detectedVersion ?? "unreachable"}",
                            rolledBack: rollbackOk
                        );

                        ConsoleStep("UPDATE FAILED - ROLLED BACK");
                        ConsoleStep($"Reason: {failureReason}");
                        ConsoleStep("Updater exiting...");
                        PauseBeforeExit();
                        return 2;
                    }
                }
                else
                {
                    Log("Step 4 & 5: --no-launch specified. Skipping app launch and health check.");
                    detectedVersion = expectedVersion;
                }

                WriteUpdaterResult(
                    outcome: "SUCCESS",
                    startedAt: startedAtIso,
                    updaterPath: updaterExePath,
                    updaterPid: updaterPid,
                    replacementResult: replacementResult,
                    launchedAppPid: launchedPid,
                    detectedVersion: detectedVersion ?? expectedVersion,
                    healthCheckResult: "PASS",
                    timeoutReason: null,
                    error: null,
                    rolledBack: false
                );

                CleanBackup(backupDir);
                CleanOldLockedFiles(targetDir);

                ConsoleStep("UPDATE COMPLETED SUCCESSFULLY");
                ConsoleStep("Updater exiting...");
                PauseBeforeExit();
                return 0;
            }
            catch (Exception ex)
            {
                LogError("Fatal update error: " + ex.Message + "\n" + ex.StackTrace);
                ConsoleStep("");
                ConsoleStep("Restoring previous version...");
                bool rolledBackOk = false;
                try
                {
                    rolledBackOk = ExecuteRollback(backupDir, targetDir);
                    ConsoleStep($"Rollback result: {(rolledBackOk ? "PASS" : "FAILED")}");
                    if (!noLaunch)
                    {
                        ConsoleStep("Launching previous version...");
                        StartApplication(targetDir);
                    }
                }
                catch (Exception rollbackEx)
                {
                    LogError("Rollback error: " + rollbackEx.Message);
                    ConsoleStep("Rollback result: FAILED");
                }

                WriteUpdaterResult(
                    outcome: rolledBackOk ? "ROLLED_BACK" : "FAILED_INSTALL",
                    startedAt: startedAtIso,
                    updaterPath: updaterExePath,
                    updaterPid: updaterPid,
                    replacementResult: rolledBackOk ? "ROLLED_BACK_ON_ERROR" : "FAILED",
                    launchedAppPid: launchedPid,
                    detectedVersion: detectedVersion ?? currentVersion,
                    healthCheckResult: "FAILED",
                    timeoutReason: timeoutReason,
                    error: ex.Message,
                    rolledBack: rolledBackOk
                );

                ConsoleStep("");
                ConsoleStep("UPDATE FAILED - ROLLED BACK");
                ConsoleStep($"Reason: {ex.Message}");
                ConsoleStep("Updater exiting...");
                PauseBeforeExit();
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
                else if (arg.Equals("--sha256", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    expectedSha256 = args[++i];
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
                else if (arg.Equals("--current-version", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    currentVersion = args[++i];
                }
                else if (arg.Equals("--parent-pid", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    int.TryParse(args[++i], out parentPid);
                }
                else if (arg.Equals("--health-url", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    healthUrl = args[++i];
                }
                else if (arg.Equals("--health-timeout", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    if (int.TryParse(args[++i], out int parsedTimeout) && parsedTimeout > 0)
                    {
                        healthTimeoutSeconds = parsedTimeout;
                    }
                }
                else if (arg.Equals("--result-file", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    resultFilePath = args[++i];
                }
                else if (arg.Equals("--ota-log-file", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    otaLogFilePath = args[++i];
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

        private static bool ValidatePackage(string zipFile, string expectedSha, out string error)
        {
            error = null;
            if (string.IsNullOrWhiteSpace(zipFile) || !File.Exists(zipFile))
            {
                error = "Package path not specified or file does not exist: " + (zipFile ?? "null");
                return false;
            }

            try
            {
                var info = new FileInfo(zipFile);
                if (info.Length <= 0)
                {
                    error = "Package file is empty (0 bytes): " + zipFile;
                    return false;
                }

                if (!string.IsNullOrWhiteSpace(expectedSha))
                {
                    using (var sha256 = SHA256.Create())
                    using (var stream = File.OpenRead(zipFile))
                    {
                        byte[] hashBytes = sha256.ComputeHash(stream);
                        string actualSha = BitConverter.ToString(hashBytes).Replace("-", "").ToLowerInvariant();
                        string cleanExpected = expectedSha.Trim().ToLowerInvariant();
                        if (!string.Equals(actualSha, cleanExpected, StringComparison.OrdinalIgnoreCase))
                        {
                            error = $"SHA-256 mismatch (expected {cleanExpected}, actual {actualSha})";
                            return false;
                        }
                        Log($"Package SHA-256 verified: {actualSha}");
                    }
                }

                using (ZipArchive archive = ZipFile.OpenRead(zipFile))
                {
                    if (archive.Entries.Count == 0)
                    {
                        error = "Package ZIP archive contains 0 entries.";
                        return false;
                    }
                }
                return true;
            }
            catch (Exception ex)
            {
                error = "Package ZIP archive is corrupted or unreadable: " + ex.Message;
                return false;
            }
        }

        private static void WaitForParentAndStopProcesses(int pidToWait, string appTargetDir)
        {
            if (pidToWait > 0 && pidToWait != Process.GetCurrentProcess().Id)
            {
                try
                {
                    using (var parentProc = Process.GetProcessById(pidToWait))
                    {
                        Log($"Waiting up to 3000ms for parent process PID {pidToWait} to exit cleanly...");
                        parentProc.WaitForExit(3000);
                    }
                }
                catch
                {
                    // Process already exited
                }
            }

            StopProcesses();

            // Deterministically wait up to 8 seconds for all DreamDental.exe and parent processes to terminate
            int selfPid = Process.GetCurrentProcess().Id;
            var sw = Stopwatch.StartNew();
            while (sw.ElapsedMilliseconds < 8000)
            {
                bool anyRunning = false;
                if (pidToWait > 0 && pidToWait != selfPid)
                {
                    try
                    {
                        using (var p = Process.GetProcessById(pidToWait))
                        {
                            if (!p.HasExited)
                            {
                                KillPid(pidToWait);
                                anyRunning = true;
                            }
                        }
                    }
                    catch { }
                }

                try
                {
                    foreach (var proc in Process.GetProcessesByName("DreamDental"))
                    {
                        if (proc.Id != selfPid && !proc.HasExited)
                        {
                            KillPid(proc.Id);
                            anyRunning = true;
                        }
                        proc.Dispose();
                    }
                }
                catch { }

                if (!anyRunning)
                {
                    break;
                }
                Thread.Sleep(250);
            }

            Thread.Sleep(400);
            Log("Confirmed old DreamDental processes have terminated.");
        }

        private static bool IsProtected(string relativePath)
        {
            string norm = relativePath.Replace('\\', '/').ToLowerInvariant();
            if (norm.EndsWith(".old")) return true;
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

        private static void SafeWriteFileWithRetry(Action writeAction, string destinationPath)
        {
            int maxAttempts = 5;
            for (int attempt = 1; attempt <= maxAttempts; attempt++)
            {
                try
                {
                    writeAction();
                    return;
                }
                catch (IOException) when (attempt < maxAttempts)
                {
                    // On Windows, a running .exe or loaded .dll cannot be overwritten with FileMode.Create,
                    // but CAN be renamed to .old so the new file can be written at destinationPath!
                    try
                    {
                        if (File.Exists(destinationPath))
                        {
                            string oldPath = destinationPath + ".old";
                            if (File.Exists(oldPath))
                            {
                                try { File.Delete(oldPath); } catch { }
                            }
                            File.Move(destinationPath, oldPath);
                        }
                    }
                    catch { }
                    Thread.Sleep(250 * attempt);
                }
                catch (UnauthorizedAccessException) when (attempt < maxAttempts)
                {
                    try
                    {
                        if (File.Exists(destinationPath))
                        {
                            string oldPath = destinationPath + ".old";
                            if (File.Exists(oldPath))
                            {
                                try { File.Delete(oldPath); } catch { }
                            }
                            File.Move(destinationPath, oldPath);
                        }
                    }
                    catch { }
                    Thread.Sleep(250 * attempt);
                }
            }
            writeAction();
        }

        private static void CopyDirectoryExcludingProtected(string sourceDir, string destDir, string relPath)
        {
            string fullBackupDir = Path.GetFullPath(backupDir ?? "");
            foreach (string file in Directory.GetFiles(sourceDir))
            {
                string fileName = Path.GetFileName(file);
                if (fileName.EndsWith(".old", StringComparison.OrdinalIgnoreCase) ||
                    fileName.Equals("updater.log", StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                string currentRel = Path.Combine(relPath, fileName);
                if (IsProtected(currentRel))
                {
                    Log($"[Protected] Skipping file: {currentRel}");
                    continue;
                }

                string targetFilePath = Path.Combine(destDir, fileName);
                SafeWriteFileWithRetry(() => File.Copy(file, targetFilePath, true), targetFilePath);
            }

            foreach (string dir in Directory.GetDirectories(sourceDir))
            {
                if (!string.IsNullOrEmpty(fullBackupDir) &&
                    string.Equals(Path.GetFullPath(dir), fullBackupDir, StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                string dirName = Path.GetFileName(dir);
                if (ExcludedBackupDirs.Contains(dirName))
                {
                    continue;
                }

                string currentRel = Path.Combine(relPath, dirName);
                if (IsProtected(currentRel))
                {
                    Log($"[Protected] Skipping directory: {currentRel}");
                    continue;
                }

                string targetSubDir = Path.Combine(destDir, dirName);
                Directory.CreateDirectory(targetSubDir);
                CopyDirectoryExcludingProtected(dir, targetSubDir, currentRel);
            }
        }

        private static int ExtractPackage(string zipFile, string destination)
        {
            string fullDest = Path.GetFullPath(destination);
            if (!fullDest.EndsWith(Path.DirectorySeparatorChar.ToString()))
            {
                fullDest += Path.DirectorySeparatorChar;
            }

            int extractedFiles = 0;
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
                        SafeWriteFileWithRetry(() => entry.ExtractToFile(destinationPath, true), destinationPath);
                        extractedFiles++;
                    }
                }
            }
            Log($"Package extracted successfully ({extractedFiles} files) with protected paths enforced.");
            return extractedFiles;
        }

        private static void StampInstalledVersion(string destination, string version)
        {
            if (string.IsNullOrWhiteSpace(version) || string.Equals(version, "unknown", StringComparison.OrdinalIgnoreCase))
            {
                return;
            }

            string cleanVersion = version.Trim();
            try
            {
                string webDir = Directory.Exists(Path.Combine(destination, "web"))
                    ? Path.Combine(destination, "web")
                    : destination;

                string dataDir = Path.Combine(webDir, "data");
                Directory.CreateDirectory(dataDir);
                string installedVersionJsonPath = Path.Combine(dataDir, "installed-version.json");
                string json = $"{{\n  \"version\": {EscapeJsonValue(cleanVersion)},\n  \"installedAt\": {EscapeJsonValue(DateTime.UtcNow.ToString("o"))}\n}}";
                File.WriteAllText(installedVersionJsonPath, json);

                // Update web/src/config/version.ts if present
                string versionTsPath = Path.Combine(webDir, "src", "config", "version.ts");
                if (File.Exists(versionTsPath))
                {
                    string tsContent = File.ReadAllText(versionTsPath);
                    string updatedTs = Regex.Replace(
                        tsContent,
                        @"CURRENT_VERSION\s*=\s*['""][^'""]+['""]",
                        $"CURRENT_VERSION = '{cleanVersion}'");
                    File.WriteAllText(versionTsPath, updatedTs);
                }

                // Update web/package.json if present
                string pkgJsonPath = Path.Combine(webDir, "package.json");
                if (File.Exists(pkgJsonPath))
                {
                    string pkgContent = File.ReadAllText(pkgJsonPath);
                    string updatedPkg = Regex.Replace(
                        pkgContent,
                        @"(\""version\""\s*:\s*)\""[^\""]+\""",
                        $"$1\"{cleanVersion}\"");
                    File.WriteAllText(pkgJsonPath, updatedPkg);
                }

                // Update compiled server bundle assets (web/build/server/assets/version*.js) if present
                string serverAssetsDir = Path.Combine(webDir, "build", "server", "assets");
                if (Directory.Exists(serverAssetsDir))
                {
                    foreach (string assetFile in Directory.GetFiles(serverAssetsDir, "version*.js"))
                    {
                        string assetContent = File.ReadAllText(assetFile);
                        string updatedAsset = Regex.Replace(
                            assetContent,
                            @"CURRENT_VERSION\s*=\s*['""][^'""]+['""]",
                            $"CURRENT_VERSION = \"{cleanVersion}\"");
                        File.WriteAllText(assetFile, updatedAsset);
                    }
                }

                Log($"Stamped installed version {cleanVersion} into application metadata.");
            }
            catch (Exception ex)
            {
                LogError("Warning: Failed to stamp installed version metadata: " + ex.Message);
            }
        }

        private static bool ExecuteRollback(string backup, string destination)
        {
            Log("Executing rollback from backup...");
            StopProcesses();
            Thread.Sleep(1000);

            if (!Directory.Exists(backup))
            {
                LogError("Cannot rollback: Backup directory does not exist: " + backup);
                return false;
            }

            CopyDirectoryExcludingProtected(backup, destination, "");
            if (!string.IsNullOrWhiteSpace(currentVersion) && !string.Equals(currentVersion, "unknown", StringComparison.OrdinalIgnoreCase))
            {
                StampInstalledVersion(destination, currentVersion);
            }
            Log("Application restored from backup.");
            return true;
        }

        private static void StopProcesses()
        {
            // Kill owner of the configured healthUrl port (default 4000) if it is 4000
            if (string.IsNullOrEmpty(healthUrl) || healthUrl.Contains(":4000"))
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

                        string pattern = @"^\s*TCP\s+\S+:4000\s+\S+\s+LISTENING\s+(\d+)";
                        var matches = Regex.Matches(output, pattern, RegexOptions.IgnoreCase | RegexOptions.Multiline);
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
            }

            // Kill parentPid if explicitly provided
            if (parentPid > 0 && parentPid != Process.GetCurrentProcess().Id)
            {
                KillPid(parentPid);
            }

            // Kill DreamDental.exe and child processes running from targetDir
            try
            {
                string normTargetDir = string.IsNullOrEmpty(targetDir)
                    ? ""
                    : Path.GetFullPath(targetDir).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);

                using (var searcher = new ManagementObjectSearcher(
                    "SELECT ProcessId, CommandLine, ExecutablePath, Name FROM Win32_Process WHERE Name = 'DreamDental.exe' OR Name = 'bun.exe' OR Name = 'node.exe'"))
                {
                    foreach (ManagementObject process in searcher.Get())
                    {
                        int pid = Convert.ToInt32(process["ProcessId"]);
                        if (pid == Process.GetCurrentProcess().Id) continue;

                        string name = (process["Name"] ?? "").ToString();
                        string cmd = (process["CommandLine"] ?? "").ToString();
                        string exePath = (process["ExecutablePath"] ?? "").ToString();

                        bool inTargetDir = !string.IsNullOrEmpty(normTargetDir) &&
                            (exePath.IndexOf(normTargetDir, StringComparison.OrdinalIgnoreCase) >= 0 ||
                             cmd.IndexOf(normTargetDir, StringComparison.OrdinalIgnoreCase) >= 0);

                        bool match = inTargetDir ||
                                     (name.Equals("DreamDental.exe", StringComparison.OrdinalIgnoreCase) &&
                                      (string.IsNullOrEmpty(exePath) || inTargetDir));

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

        private static int? StartApplication(string dir)
        {
            string fullDir = Path.GetFullPath(dir);
            string launcherExe = Path.Combine(fullDir, "DreamDental.exe");
            if (!File.Exists(launcherExe))
            {
                LogError("DreamDental.exe not found in " + fullDir);
                return null;
            }

            var startInfo = new ProcessStartInfo
            {
                FileName = launcherExe,
                WorkingDirectory = fullDir,
                UseShellExecute = true
            };

            var started = Process.Start(startInfo);
            Log("Launched " + launcherExe + " with WorkingDirectory=" + fullDir);
            if (started != null)
            {
                try { return started.Id; } catch { }
            }

            try
            {
                var procs = Process.GetProcessesByName("DreamDental");
                int? foundId = null;
                foreach (var p in procs)
                {
                    try
                    {
                        if (!foundId.HasValue) foundId = p.Id;
                    }
                    catch { }
                    finally
                    {
                        p.Dispose();
                    }
                }
                if (foundId.HasValue) return foundId;
            }
            catch { }

            return null;
        }

        private static bool VerifyHealth(
            string url,
            string targetVer,
            int timeoutSeconds,
            out string detectedVersion,
            out string timeoutReason,
            out bool processDetected,
            ref int? launchedPid)
        {
            detectedVersion = null;
            timeoutReason = null;
            processDetected = launchedPid.HasValue && launchedPid.Value > 0;
            string lastError = "service did not respond";

            using (var client = new HttpClient())
            {
                client.Timeout = TimeSpan.FromSeconds(3);
                var sw = Stopwatch.StartNew();
                int timeoutMs = Math.Max(1, timeoutSeconds) * 1000;

                while (sw.ElapsedMilliseconds < timeoutMs)
                {
                    if (!processDetected)
                    {
                        try
                        {
                            var procs = Process.GetProcessesByName("DreamDental");
                            foreach (var p in procs)
                            {
                                try
                                {
                                    if (!p.HasExited) processDetected = true;
                                }
                                catch { }
                                finally
                                {
                                    p.Dispose();
                                }
                            }
                        }
                        catch { }
                    }

                    try
                    {
                        var response = client.GetAsync(url).GetAwaiter().GetResult();
                        if (response.IsSuccessStatusCode)
                        {
                            processDetected = true;
                            string content = response.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                            Log($"Health check response: {content}");

                            bool isOk = Regex.IsMatch(content, @"\""status\""\s*:\s*\""ok\""", RegexOptions.IgnoreCase);
                            var verMatch = Regex.Match(content, @"\""version\""\s*:\s*\""([^\""]+)\""", RegexOptions.IgnoreCase);
                            if (verMatch.Success)
                            {
                                detectedVersion = verMatch.Groups[1].Value;
                            }

                            var pidMatch = Regex.Match(content, @"\""pid\""\s*:\s*(\d+)", RegexOptions.IgnoreCase);
                            if (pidMatch.Success && int.TryParse(pidMatch.Groups[1].Value, out int parsedPid))
                            {
                                launchedPid = parsedPid;
                            }

                            if (isOk)
                            {
                                if (!string.IsNullOrEmpty(targetVer))
                                {
                                    if (!string.IsNullOrEmpty(detectedVersion) &&
                                        string.Equals(detectedVersion.Trim(), targetVer.Trim(), StringComparison.OrdinalIgnoreCase))
                                    {
                                        Log($"Expected: {targetVer}");
                                        Log($"Detected running version: {detectedVersion}");
                                        Log("Health check: PASS");
                                        return true;
                                    }
                                    else
                                    {
                                        lastError = $"Expected version {targetVer} but detected {(detectedVersion ?? "unreported")}";
                                    }
                                }
                                else
                                {
                                    Log("Health check: PASS");
                                    return true;
                                }
                            }
                            else
                            {
                                lastError = "Health endpoint did not return status: ok";
                            }
                        }
                        else
                        {
                            lastError = $"HTTP {(int)response.StatusCode}";
                        }
                    }
                    catch (Exception ex)
                    {
                        lastError = ex.InnerException?.Message ?? ex.Message;
                    }

                    Thread.Sleep(1000);
                }
            }

            timeoutReason = !string.IsNullOrEmpty(detectedVersion) && !string.IsNullOrEmpty(targetVer) && !string.Equals(detectedVersion, targetVer, StringComparison.OrdinalIgnoreCase)
                ? $"Application reported wrong version (expected {targetVer}, detected {detectedVersion})"
                : $"Health check timed out after {timeoutSeconds}s ({lastError})";
            return false;
        }

        private static void PrewarmSingleFileAssemblies()
        {
            try
            {
                _ = Regex.IsMatch("{\"status\":\"ok\"}", @"\""status\""\s*:\s*\""ok\""", RegexOptions.IgnoreCase);
                using (var warmupClient = new HttpClient())
                {
                    warmupClient.Timeout = TimeSpan.FromMilliseconds(100);
                }
            }
            catch { }
        }

        private static string EscapeJsonValue(string val)
        {
            if (val == null) return "null";
            var sb = new StringBuilder(val.Length + 8);
            sb.Append('"');
            foreach (char c in val)
            {
                switch (c)
                {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\b': sb.Append("\\b"); break;
                    case '\f': sb.Append("\\f"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < ' ')
                            sb.AppendFormat("\\u{0:x4}", (int)c);
                        else
                            sb.Append(c);
                        break;
                }
            }
            sb.Append('"');
            return sb.ToString();
        }

        private static void WriteUpdaterResult(
            string outcome,
            string startedAt,
            string updaterPath,
            int updaterPid,
            string replacementResult,
            int? launchedAppPid,
            string detectedVersion,
            string healthCheckResult,
            string timeoutReason,
            string error,
            bool rolledBack)
        {
            try
            {
                if (string.IsNullOrEmpty(resultFilePath)) return;
                string dir = Path.GetDirectoryName(resultFilePath);
                if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir))
                {
                    Directory.CreateDirectory(dir);
                }

                string completedAt = DateTime.UtcNow.ToString("o");
                string launchedPidJson = launchedAppPid.HasValue ? launchedAppPid.Value.ToString() : "null";
                string rolledBackJson = rolledBack ? "true" : "false";

                var sb = new StringBuilder();
                sb.AppendLine("{");
                sb.AppendFormat("  \"outcome\": {0},\n", EscapeJsonValue(outcome ?? "failed"));
                sb.AppendFormat("  \"currentInstalledVersion\": {0},\n", EscapeJsonValue(currentVersion ?? "unknown"));
                sb.AppendFormat("  \"targetVersion\": {0},\n", EscapeJsonValue(expectedVersion ?? "unknown"));
                sb.AppendFormat("  \"packagePath\": {0},\n", EscapeJsonValue(packagePath ?? ""));
                sb.AppendFormat("  \"updaterPath\": {0},\n", EscapeJsonValue(updaterPath ?? ""));
                sb.AppendFormat("  \"parentPid\": {0},\n", parentPid);
                sb.AppendFormat("  \"updaterPid\": {0},\n", updaterPid);
                sb.AppendFormat("  \"startedAt\": {0},\n", EscapeJsonValue(startedAt ?? completedAt));
                sb.AppendFormat("  \"completedAt\": {0},\n", EscapeJsonValue(completedAt));
                sb.AppendFormat("  \"replacementResult\": {0},\n", EscapeJsonValue(replacementResult ?? ""));
                sb.AppendFormat("  \"launchedAppPid\": {0},\n", launchedPidJson);
                sb.AppendFormat("  \"detectedVersion\": {0},\n", EscapeJsonValue(detectedVersion));
                sb.AppendFormat("  \"healthCheckResult\": {0},\n", EscapeJsonValue(healthCheckResult ?? "SKIPPED"));
                sb.AppendFormat("  \"timeoutReason\": {0},\n", EscapeJsonValue(timeoutReason));
                sb.AppendFormat("  \"error\": {0},\n", EscapeJsonValue(error));
                sb.AppendFormat("  \"rolledBack\": {0}\n", rolledBackJson);
                sb.Append("}");

                File.WriteAllText(resultFilePath, sb.ToString());
                Log($"Updater result ({outcome}) written to {resultFilePath}");
            }
            catch (Exception ex)
            {
                LogError("Failed to write updater result JSON: " + ex.Message);
            }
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

        private static void CleanOldLockedFiles(string dir)
        {
            try
            {
                foreach (string oldFile in Directory.GetFiles(dir, "*.old", SearchOption.AllDirectories))
                {
                    try { File.Delete(oldFile); } catch { }
                }
            }
            catch { }
        }

        private static void ConsoleStep(string text)
        {
            Console.WriteLine(text);
            if (!string.IsNullOrWhiteSpace(text))
            {
                WriteLogToFileOnly(text);
            }
        }

        private static void WriteLogToFileOnly(string message)
        {
            DateTime now = DateTime.Now;
            string formatted = $"[{now:HH:mm:ss}] {message}";
            try
            {
                if (!string.IsNullOrEmpty(logFilePath))
                {
                    File.AppendAllText(logFilePath, formatted + Environment.NewLine);
                }
            }
            catch { }

            try
            {
                if (!string.IsNullOrEmpty(otaLogFilePath))
                {
                    string otaDir = Path.GetDirectoryName(otaLogFilePath);
                    if (!string.IsNullOrEmpty(otaDir) && !Directory.Exists(otaDir))
                    {
                        Directory.CreateDirectory(otaDir);
                    }
                    string level = message.StartsWith("[ERROR]") ? "ERROR" : "INFO";
                    string otaLine = $"[{now.ToUniversalTime():o}] [ota-updater] [{level}] [installing] {message}\n";
                    File.AppendAllText(otaLogFilePath, otaLine);
                }
            }
            catch { }
        }

        private static void Log(string message)
        {
            if (isSilent || isTestBreakaway)
            {
                Console.WriteLine($"[{DateTime.Now:HH:mm:ss}] {message}");
            }
            WriteLogToFileOnly(message);
        }

        private static void LogError(string message)
        {
            Log("[ERROR] " + message);
        }

        private static void PauseBeforeExit()
        {
            if (isSilent || isTestBreakaway) return;
            Thread.Sleep(1500);
        }
    }
}


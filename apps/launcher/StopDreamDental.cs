using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Management;
using System.Text.RegularExpressions;
using System.Windows.Forms;

namespace StopDreamDental
{
    internal static class Program
    {
        [STAThread]
        private static void Main()
        {
            int stopped = 0;

            try
            {
                // 1. Kill any process listening or connected on Port 4000
                var pidsOnPort4000 = GetPidsForPort(4000);
                foreach (int pid in pidsOnPort4000)
                {
                    try
                    {
                        var proc = Process.GetProcessById(pid);
                        if (!proc.HasExited)
                        {
                            proc.Kill();
                            stopped++;
                        }
                    }
                    catch { }
                }

                // 2. Also kill any node/bun process matching apps\web
                using (var searcher = new ManagementObjectSearcher(
                    "SELECT ProcessId, CommandLine, Name FROM Win32_Process WHERE Name = 'bun.exe' OR Name = 'node.exe'"))
                {
                    foreach (ManagementObject process in searcher.Get())
                    {
                        string commandLine = (process["CommandLine"] ?? "").ToString();
                        bool isDreamDental =
                            commandLine.IndexOf("apps\\web", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            commandLine.IndexOf("apps/web", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            commandLine.IndexOf("react-router dev", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            commandLine.IndexOf("build\\server\\index.js", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            commandLine.IndexOf("build/server/index.js", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            commandLine.IndexOf("DreamDental", StringComparison.OrdinalIgnoreCase) >= 0;

                        if (!isDreamDental) continue;

                        int pid = Convert.ToInt32(process["ProcessId"]);
                        try
                        {
                            var proc = Process.GetProcessById(pid);
                            if (!proc.HasExited)
                            {
                                proc.Kill();
                                stopped++;
                            }
                        }
                        catch { }
                    }
                }

                MessageBox.Show(
                    stopped > 0 ? "Stopped process(es) running on port 4000 & Dream Dental server." : "No active server found on port 4000.",
                    "Dream Dental",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information
                );
            }
            catch (Exception ex)
            {
                MessageBox.Show(ex.Message, "Dream Dental", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private static List<int> GetPidsForPort(int port)
        {
            var pids = new HashSet<int>();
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
                    string output = p.StandardOutput.ReadToEnd();
                    p.WaitForExit();

                    string pattern = $@"^\s*TCP\s+\S+:{port}\s+\S+\s+LISTENING\s+(\d+)";
                    var matches = Regex.Matches(output, pattern, RegexOptions.IgnoreCase | RegexOptions.Multiline);
                    foreach (Match m in matches)
                    {
                        if (m.Groups.Count > 1 && int.TryParse(m.Groups[1].Value, out int pid))
                        {
                            if (pid > 0 && pid != Process.GetCurrentProcess().Id)
                            {
                                pids.Add(pid);
                            }
                        }
                    }
                }
            }
            catch { }

            return pids.ToList();
        }
    }
}

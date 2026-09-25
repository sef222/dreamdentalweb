using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Text.RegularExpressions;
using System.Windows.Forms;

namespace KillPort4000
{
    internal static class Program
    {
        [STAThread]
        private static void Main()
        {
            int stopped = 0;
            const int port = 4000;

            try
            {
                var pids = GetPidsForPort(port);
                foreach (int pid in pids)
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

                MessageBox.Show(
                    stopped > 0
                        ? $"Successfully terminated {stopped} process(es) running on port {port}."
                        : $"No active processes found running on port {port}.",
                    $"Kill Port {port}",
                    MessageBoxButtons.OK,
                    stopped > 0 ? MessageBoxIcon.Information : MessageBoxIcon.Warning
                );
            }
            catch (Exception ex)
            {
                MessageBox.Show($"Error ending task on port {port}: {ex.Message}", $"Kill Port {port}", MessageBoxButtons.OK, MessageBoxIcon.Error);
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

using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace DreamDentalSetup
{
    public class SetupForm : Form
    {
        private TextBox dbUrlTextBox;
        private TextBox logTextBox;
        private string baseDir;
        private string webDir;

        // All setup files are located beside this executable, so the installer
        // works after being copied to any PC or installation directory.
        private string ExeDir => AppContext.BaseDirectory;

        public SetupForm()
        {
            baseDir = ExeDir;
            webDir = Path.GetFullPath(Path.Combine(baseDir, "web"));

            Text = "Dream Dental Setup";
            Size = new Size(500, 450);
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;

            Label label = new Label
            {
                Text = "Neon Database URL:",
                Location = new Point(12, 15),
                AutoSize = true
            };
            Controls.Add(label);

            dbUrlTextBox = new TextBox
            {
                Location = new Point(12, 35),
                Width = 460
            };
            Controls.Add(dbUrlTextBox);

            Button installDepsButton = new Button
            {
                Text = "Run Full Setup",
                Location = new Point(12, 65),
                Width = 460,
                Height = 30
            };
            installDepsButton.Click += InstallDepsButton_Click;
            Controls.Add(installDepsButton);

            logTextBox = new TextBox
            {
                Location = new Point(12, 105),
                Width = 460,
                Height = 290,
                Multiline = true,
                ScrollBars = ScrollBars.Vertical,
                ReadOnly = true,
                BackColor = Color.White
            };
            Controls.Add(logTextBox);

            // Always start blank so a saved database URL is never exposed or reused automatically.
        }

        private void Log(string message)
        {
            if (InvokeRequired)
            {
                Invoke(new Action(() => Log(message)));
                return;
            }
            logTextBox.AppendText(message + Environment.NewLine);
        }

        private bool SaveDatabaseUrl()
        {
            string url = "";
            if (InvokeRequired)
            {
                Invoke(new Action(() => url = dbUrlTextBox.Text.Trim()));
            }
            else
            {
                url = dbUrlTextBox.Text.Trim();
            }

            if (string.IsNullOrEmpty(url)) return false;

            if (!Directory.Exists(webDir))
                throw new DirectoryNotFoundException(
                    "Could not find the web folder next to DreamDentalSetup.exe. Expected: " + webDir
                );

            string envFile = Path.Combine(webDir, ".env");
            if (File.Exists(envFile))
            {
                var lines = File.ReadAllLines(envFile).ToList();
                lines.RemoveAll(line => line
                    .TrimStart('\uFEFF', ' ', '\t')
                    .StartsWith("DATABASE_URL=", StringComparison.OrdinalIgnoreCase));
                lines.Add("DATABASE_URL=" + url);
                File.WriteAllLines(envFile, lines);
            }
            else
            {
                File.WriteAllText(envFile, "DATABASE_URL=" + url + "\r\n");
            }

            try
            {
                string dataDir = Path.Combine(webDir, "data");
                Directory.CreateDirectory(dataDir);
                string jsonFile = Path.Combine(dataDir, "database.json");
                string escapedUrl = url.Replace("\\", "\\\\").Replace("\"", "\\\"");
                string jsonContent = "{\n  \"databaseUrl\": \"" + escapedUrl + "\",\n  \"updatedAt\": \"" + DateTime.UtcNow.ToString("o") + "\"\n}";
                File.WriteAllText(jsonFile, jsonContent);
            }
            catch (Exception ex)
            {
                Log("Warning: Could not write database.json: " + ex.Message);
            }

            return true;
        }

        private async void InstallDepsButton_Click(object sender, EventArgs e)
        {
            Button btn = sender as Button;
            btn.Enabled = false;
            dbUrlTextBox.Enabled = false;
            logTextBox.Clear();
            
            bool success = await Task.Run(() => PerformInstallDeps());
            
            if (success)
            {
                Log("Setup completed successfully. Closing window...");
                await Task.Delay(2000);
                Close();
            }
            else
            {
                Log("Setup encountered errors. Please resolve the issue and try again.");
                btn.Enabled = true;
                dbUrlTextBox.Enabled = true;
            }
        }

        private bool PerformInstallDeps()
        {
            try
            {
                Log("Saving Database URL to .env...");
                if (!SaveDatabaseUrl())
                {
                    Log("Error: Enter a database URL before running setup.");
                    return false;
                }
                Log("Database URL saved successfully.");

                string bun = FindBun();
                if (bun == null)
                {
                    Log("Bun was not found. Downloading and installing Bun automatically...");
                    int installCode = Run("powershell.exe", "-Command \"irm bun.sh/install.ps1 | iex\"", baseDir);
                    if (installCode != 0)
                    {
                        Log("Error: Failed to install Bun. Please install it manually.");
                        return false;
                    }
                    System.Threading.Thread.Sleep(2000);
                    bun = FindBun();
                    if (bun == null)
                    {
                        Log("Error: Bun was installed but could not be located. You may need to restart the setup.");
                        return false;
                    }
                    Log("Bun installed successfully!");
                }

                string localBun = Path.Combine(baseDir, "bun.exe");
                if (!File.Exists(localBun) && File.Exists(bun))
                {
                    try
                    {
                        File.Copy(bun, localBun, true);
                        bun = localBun;
                        Log("Copied Bun to application directory.");
                    }
                    catch (Exception ex)
                    {
                        Log("Note: Could not copy bun: " + ex.Message);
                    }
                }

                Log("Using Bun: " + bun);

                Log("Installing dependencies in web directory...");
                int webCode = Run(bun, "install", webDir);
                if (webCode != 0)
                {
                    Log("Error: Failed to install web dependencies.");
                    return false;
                }
                else
                {
                    Log("Web dependencies installed successfully.");
                }
                
                string mobileDir = Path.Combine(baseDir, "mobile");
                if (File.Exists(Path.Combine(mobileDir, "package.json")))
                {
                    Log("Installing dependencies in mobile directory...");
                    int mobileCode = Run(bun, "install", mobileDir);
                    if (mobileCode != 0)
                    {
                        Log("Error: Failed to install mobile dependencies.");
                        return false;
                    }
                    else
                    {
                        Log("Mobile dependencies installed successfully.");
                    }
                }

                if (!File.Exists(Path.Combine(webDir, "package.json")))
                {
                    Log("Error: Could not find the web app folder next to this installer.");
                    return false;
                }

                Log("Setting up database tables...");
                int dbCode = Run(bun, "run db:init", webDir);
                if (dbCode != 0)
                {
                    Log("Error: Database setup failed. Check web\\.env has a valid DATABASE_URL.");
                    return false;
                }

                Log("Configuring Local Network Access (mDNS)...");
                Run("sc.exe", "config iphlpsvc start=auto", baseDir);
                Run("net.exe", "start iphlpsvc", baseDir);
                int fwCode = Run("netsh.exe", "advfirewall firewall add rule name=\"Dream Dental (Web & API)\" dir=in action=allow protocol=TCP localport=80,4000", baseDir);
                int proxyCode = Run("netsh.exe", "interface portproxy add v4tov4 listenport=80 listenaddress=0.0.0.0 connectport=4000 connectaddress=127.0.0.1", baseDir);
                if (fwCode != 0 || proxyCode != 0)
                {
                    Log("Warning: Could not configure firewall or port proxy. Ensure you run this as Administrator.");
                }

                Log("Setup successful.");
                Log("Use the DreamDental desktop shortcut to start the app.");
                return true;
            }
            catch (Exception ex)
            {
                Log("Error: " + ex.Message);
                return false;
            }
        }

        private int Run(string fileName, string arguments, string workingDirectory)
        {
            var info = new ProcessStartInfo
            {
                FileName = fileName,
                Arguments = arguments,
                WorkingDirectory = workingDirectory,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };

            string machinePath = Environment.GetEnvironmentVariable("Path", EnvironmentVariableTarget.Machine) ?? "";
            string userPath = Environment.GetEnvironmentVariable("Path", EnvironmentVariableTarget.User) ?? "";
            info.EnvironmentVariables["Path"] = machinePath + ";" + userPath;

            using (var process = Process.Start(info))
            {
                process.OutputDataReceived += (s, e) => { if (e.Data != null) Log(e.Data); };
                process.ErrorDataReceived += (s, e) => { if (e.Data != null) Log("ERR: " + e.Data); };

                process.BeginOutputReadLine();
                process.BeginErrorReadLine();

                process.WaitForExit();
                return process.ExitCode;
            }
        }

        private string FindBun()
        {
            string bundledBun = Path.Combine(baseDir, "bun.exe");
            if (File.Exists(bundledBun)) return bundledBun;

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

            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string packages = Path.Combine(local, "Microsoft", "WinGet", "Packages");
            if (Directory.Exists(packages))
            {
                try
                {
                    return Directory.GetFiles(packages, "bun.exe", SearchOption.AllDirectories).FirstOrDefault();
                }
                catch { }
            }

            string userBun = Path.Combine(local, "bun", "bun.exe");
            return File.Exists(userBun) ? userBun : null;
        }

    }

    internal static class Program
    {
        [STAThread]
        private static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new SetupForm());
        }
    }
}

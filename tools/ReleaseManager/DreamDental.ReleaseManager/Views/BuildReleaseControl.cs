using System.Drawing;
using System.Text;
using System.Windows.Forms;
using DreamDental.ReleaseCore.Models;
using DreamDental.ReleaseCore.Services;

namespace DreamDental.ReleaseManager.Views;

public class BuildReleaseControl : UserControl
{
    private TextBox txtVersion = null!;
    private ComboBox cmbChannel = null!;
    private ComboBox cmbType = null!;
    private TextBox txtMinVersion = null!;
    private TextBox txtNewNotes = null!;
    private TextBox txtImprovedNotes = null!;
    private TextBox txtFixedNotes = null!;
    private TextBox txtSecurityNotes = null!;
    private RichTextBox rtbConsole = null!;
    private Button btnPreflight = null!;
    private Button btnTest = null!;
    private Button btnBuild = null!;
    private Label lblVersionValidation = null!;
    private ProgressBar progressBar = null!;

    public event Action<ReleaseSummary, ReleaseManifest, ChannelIndexManifest>? ReleaseBuilt;

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    public string ProjectDir { get; set; } = string.Empty;

    public BuildReleaseControl()
    {
        InitializeComponent();
    }

    private void InitializeComponent()
    {
        AutoScaleDimensions = new SizeF(96F, 96F);
        AutoScaleMode = AutoScaleMode.Dpi;
        BackColor = UITheme.BgSurface;
        Dock = DockStyle.Fill;

        var splitContainer = new SplitContainer
        {
            Dock = DockStyle.Fill,
            Orientation = Orientation.Vertical,
            Panel1MinSize = 100,
            Panel2MinSize = 100,
            Padding = new Padding(16)
        };

        splitContainer.SizeChanged += (s, e) =>
        {
            if (splitContainer.Width > (splitContainer.Panel1MinSize + splitContainer.Panel2MinSize + 50))
            {
                // Scale proportionally (46% left panel, 54% right terminal) across 720p, 1080p, 1440p, 4K, 5K, and 8K
                int desired = Math.Max(splitContainer.Panel1MinSize, (int)(splitContainer.Width * 0.46));
                int maxAllowed = splitContainer.Width - splitContainer.Panel2MinSize - splitContainer.SplitterWidth;
                if (desired >= splitContainer.Panel1MinSize && desired <= maxAllowed)
                {
                    try
                    {
                        splitContainer.SplitterDistance = desired;
                    }
                    catch
                    {
                        // Ignore transient WinForms resize edge conditions
                    }
                }
            }
        };

        // Left Panel: Form Controls
        var leftPanel = new Panel { Dock = DockStyle.Fill, AutoScroll = true, Padding = new Padding(0, 0, 16, 0) };

        var lblTitle = new Label
        {
            Text = "Build Release",
            Font = UITheme.FontHeading,
            ForeColor = UITheme.TextMain,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 0, 0, 8),
            TextAlign = ContentAlignment.MiddleLeft
        };
        leftPanel.Controls.Add(lblTitle);

        // 1. Version Container
        var pnlVersionSection = new Panel { Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 4, 0, 12) };

        var lblVer = new Label
        {
            Text = "Target Version (SemVer):",
            Font = UITheme.FontBodyBold,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 0, 0, 4),
            TextAlign = ContentAlignment.MiddleLeft
        };

        var verInputTable = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            MinimumSize = new Size(0, 32),
            ColumnCount = 3,
            RowCount = 1
        };
        verInputTable.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        verInputTable.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        verInputTable.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        verInputTable.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        txtVersion = new TextBox { Dock = DockStyle.Fill, Font = UITheme.FontBody };
        txtVersion.TextChanged += (s, e) => ValidateVersionInput();

        var btnPatch = UITheme.CreateSecondaryButton("+ Patch", 66, 26);
        btnPatch.Margin = new Padding(6, 0, 0, 0);
        btnPatch.Anchor = AnchorStyles.Right;
        btnPatch.Click += (s, e) => IncrementVersion(v => v.NextPatch());

        var btnMinor = UITheme.CreateSecondaryButton("+ Minor", 66, 26);
        btnMinor.Margin = new Padding(6, 0, 0, 0);
        btnMinor.Anchor = AnchorStyles.Right;
        btnMinor.Click += (s, e) => IncrementVersion(v => v.NextMinor());

        verInputTable.Controls.Add(txtVersion, 0, 0);
        verInputTable.Controls.Add(btnPatch, 1, 0);
        verInputTable.Controls.Add(btnMinor, 2, 0);

        lblVersionValidation = new Label
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            MinimumSize = new Size(0, 20),
            Font = UITheme.FontSmall,
            TextAlign = ContentAlignment.MiddleLeft,
            AutoEllipsis = true,
            Padding = new Padding(2, 4, 0, 0)
        };

        pnlVersionSection.Controls.Add(lblVersionValidation);
        pnlVersionSection.Controls.Add(verInputTable);
        pnlVersionSection.Controls.Add(lblVer);
        leftPanel.Controls.Add(pnlVersionSection);
        pnlVersionSection.BringToFront();

        // 2. Channel & Type Section
        var pnlChanType = new Panel { Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 0, 0, 12) };

        var chanTypeTable = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            ColumnCount = 2,
            RowCount = 2
        };
        chanTypeTable.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50f));
        chanTypeTable.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50f));
        chanTypeTable.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        chanTypeTable.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        var lblChan = new Label { Text = "Release Channel:", Font = UITheme.FontBodyBold, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 0, 0, 4), TextAlign = ContentAlignment.MiddleLeft };
        var lblType = new Label { Text = "Update Type:", Font = UITheme.FontBodyBold, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 0, 0, 4), TextAlign = ContentAlignment.MiddleLeft };

        cmbChannel = new ComboBox { Dock = DockStyle.Fill, DropDownStyle = ComboBoxStyle.DropDownList, Font = UITheme.FontBody, Margin = new Padding(0, 0, 6, 0) };
        cmbChannel.Items.AddRange(new object[] { "Stable", "Beta" });
        cmbChannel.SelectedIndex = 0;

        cmbType = new ComboBox { Dock = DockStyle.Fill, DropDownStyle = ComboBoxStyle.DropDownList, Font = UITheme.FontBody, Margin = new Padding(6, 0, 0, 0) };
        cmbType.Items.AddRange(new object[] { "Optional", "Mandatory" });
        cmbType.SelectedIndex = 0;

        chanTypeTable.Controls.Add(lblChan, 0, 0);
        chanTypeTable.Controls.Add(lblType, 1, 0);
        chanTypeTable.Controls.Add(cmbChannel, 0, 1);
        chanTypeTable.Controls.Add(cmbType, 1, 1);

        pnlChanType.Controls.Add(chanTypeTable);
        leftPanel.Controls.Add(pnlChanType);
        pnlChanType.BringToFront();

        // 3. Minimum Version Section
        var pnlMinVer = new Panel { Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 0, 0, 12) };
        var lblMinVer = new Label { Text = "Minimum Version Constraint (Optional):", Font = UITheme.FontBodyBold, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 0, 0, 4), TextAlign = ContentAlignment.MiddleLeft };
        txtMinVersion = new TextBox { Dock = DockStyle.Top, Font = UITheme.FontBody };
        pnlMinVer.Controls.Add(txtMinVersion);
        pnlMinVer.Controls.Add(lblMinVer);
        leftPanel.Controls.Add(pnlMinVer);
        pnlMinVer.BringToFront();

        // 4. Release Notes Section
        var pnlNotes = new Panel { Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 0, 0, 12) };
        var lblNotes = new Label { Text = "Release Notes (One item per line):", Font = UITheme.FontBodyBold, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 0, 0, 6), TextAlign = ContentAlignment.MiddleLeft };
        pnlNotes.Controls.Add(lblNotes);

        txtSecurityNotes = CreateNotesItem(pnlNotes, "Security Fixes:");
        txtFixedNotes = CreateNotesItem(pnlNotes, "Bug Fixes:");
        txtImprovedNotes = CreateNotesItem(pnlNotes, "Improvements:");
        txtNewNotes = CreateNotesItem(pnlNotes, "New Features:");

        leftPanel.Controls.Add(pnlNotes);
        pnlNotes.BringToFront();

        // 5. Action Buttons Flow Panel
        var actionFlow = new FlowLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            FlowDirection = FlowDirection.LeftToRight,
            WrapContents = true,
            Padding = new Padding(0, 8, 0, 16)
        };

        btnPreflight = UITheme.CreateSecondaryButton("Run Preflight", 125, 36);
        btnPreflight.Margin = new Padding(0, 0, 8, 8);
        btnPreflight.Click += async (s, e) => await ExecutePreflightAsync();

        btnTest = UITheme.CreateSecondaryButton("Run Tests", 110, 36);
        btnTest.Margin = new Padding(0, 0, 8, 8);
        btnTest.Click += async (s, e) => await ExecuteTestsAsync();

        btnBuild = UITheme.CreatePrimaryButton("Build Release", 150, 36);
        btnBuild.Margin = new Padding(0, 0, 8, 8);
        btnBuild.Click += async (s, e) => await ExecuteBuildReleaseAsync();

        actionFlow.Controls.Add(btnPreflight);
        actionFlow.Controls.Add(btnTest);
        actionFlow.Controls.Add(btnBuild);

        leftPanel.Controls.Add(actionFlow);
        actionFlow.BringToFront();

        splitContainer.Panel1.Controls.Add(leftPanel);

        // Right Panel: Terminal Output & Progress
        var rightPanel = new Panel { Dock = DockStyle.Fill };

        var consoleHeader = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            MinimumSize = new Size(0, 40),
            ColumnCount = 2,
            RowCount = 1,
            Padding = new Padding(0, 0, 0, 4)
        };
        consoleHeader.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        consoleHeader.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        consoleHeader.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        var lblConsoleTitle = new Label
        {
            Text = "TERMINAL LOG OUTPUT",
            Font = UITheme.FontSubheading,
            ForeColor = UITheme.TextMain,
            Dock = DockStyle.Fill,
            AutoSize = true,
            TextAlign = ContentAlignment.MiddleLeft,
            AutoEllipsis = true
        };

        var consoleBtnFlow = new FlowLayoutPanel
        {
            Dock = DockStyle.Fill,
            AutoSize = true,
            FlowDirection = FlowDirection.LeftToRight,
            WrapContents = false,
            Anchor = AnchorStyles.Right
        };

        var btnClearLog = UITheme.CreateSecondaryButton("Clear", 70, 28);
        btnClearLog.Margin = new Padding(0, 2, 6, 2);
        btnClearLog.Click += (s, e) => rtbConsole.Clear();

        var btnCopyLog = UITheme.CreateSecondaryButton("Copy Log", 85, 28);
        btnCopyLog.Margin = new Padding(0, 2, 0, 2);
        btnCopyLog.Click += (s, e) => { if (!string.IsNullOrEmpty(rtbConsole.Text)) Clipboard.SetText(rtbConsole.Text); };

        consoleBtnFlow.Controls.Add(btnClearLog);
        consoleBtnFlow.Controls.Add(btnCopyLog);

        consoleHeader.Controls.Add(lblConsoleTitle, 0, 0);
        consoleHeader.Controls.Add(consoleBtnFlow, 1, 0);
        rightPanel.Controls.Add(consoleHeader);

        progressBar = new ProgressBar
        {
            Dock = DockStyle.Top,
            Height = 8,
            Style = ProgressBarStyle.Continuous,
            Value = 0
        };
        rightPanel.Controls.Add(progressBar);

        rtbConsole = new RichTextBox
        {
            Dock = DockStyle.Fill,
            BackColor = UITheme.BgDark,
            ForeColor = Color.FromArgb(226, 232, 240),
            Font = UITheme.FontCode,
            ReadOnly = true,
            BorderStyle = BorderStyle.None
        };
        rightPanel.Controls.Add(rtbConsole);

        // Z-order in right panel
        consoleHeader.BringToFront();
        progressBar.BringToFront();
        rtbConsole.BringToFront();

        splitContainer.Panel2.Controls.Add(rightPanel);
        Controls.Add(splitContainer);
    }

    private TextBox CreateNotesItem(Panel parent, string title)
    {
        var itemPanel = new Panel { Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 0, 0, 8) };
        var lbl = new Label
        {
            Text = title,
            Font = UITheme.FontSmall,
            ForeColor = UITheme.TextSecondary,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 0, 0, 2),
            TextAlign = ContentAlignment.MiddleLeft
        };
        var tb = new TextBox
        {
            Dock = DockStyle.Top,
            Height = 48,
            MinimumSize = new Size(0, 48),
            Multiline = true,
            ScrollBars = ScrollBars.Vertical,
            Font = UITheme.FontBody
        };
        void ScaleNotesBox()
        {
            int dpi = tb.DeviceDpi > 0 ? tb.DeviceDpi : 96;
            tb.Height = UITheme.Scale(48, dpi);
        }
        tb.HandleCreated += (s, e) => ScaleNotesBox();
        tb.DpiChangedAfterParent += (s, e) => ScaleNotesBox();
        itemPanel.Controls.Add(tb);
        itemPanel.Controls.Add(lbl);
        parent.Controls.Add(itemPanel);
        return tb;
    }

    public void SetProject(ProjectInfo info)
    {
        ProjectDir = info.RootDir;
        if (SemVersion.TryParse(info.CurrentVersion, out var curr))
        {
            txtVersion.Text = curr.NextPatch().ToString();
            txtMinVersion.Text = info.CurrentVersion;
        }
        else
        {
            txtVersion.Text = "1.4.0";
        }

        txtNewNotes.Text = $"DreamDental version {txtVersion.Text} release.";
        txtImprovedNotes.Text = "Application performance and responsiveness improvements.";
        txtFixedNotes.Text = "General bug fixes and UI refinements.";
        txtSecurityNotes.Text = "Enforced data protection invariants and secure update boundaries.";
    }

    private void IncrementVersion(Func<SemVersion, SemVersion> incrementer)
    {
        if (SemVersion.TryParse(txtVersion.Text, out var current))
        {
            txtVersion.Text = incrementer(current).ToString();
        }
    }

    private void ValidateVersionInput()
    {
        if (SemVersion.TryParse(txtVersion.Text, out var ver))
        {
            lblVersionValidation.Text = "[PASS] Valid SemVer";
            lblVersionValidation.ForeColor = UITheme.Success;
        }
        else
        {
            lblVersionValidation.Text = "[FAIL] Invalid SemVer";
            lblVersionValidation.ForeColor = UITheme.Danger;
        }
    }

    private void Log(string message, Color? color = null)
    {
        if (InvokeRequired)
        {
            Invoke(new Action(() => Log(message, color)));
            return;
        }

        rtbConsole.SelectionStart = rtbConsole.TextLength;
        rtbConsole.SelectionLength = 0;
        rtbConsole.SelectionColor = color ?? Color.FromArgb(226, 232, 240);
        rtbConsole.AppendText($"[{DateTime.Now:HH:mm:ss}] {message}{Environment.NewLine}");
        rtbConsole.ScrollToCaret();
    }

    private ReleaseConfig BuildCurrentConfig()
    {
        var channel = cmbChannel.SelectedIndex == 1 ? ReleaseChannel.Beta : ReleaseChannel.Stable;
        var type = cmbType.SelectedIndex == 1 ? ReleaseType.Mandatory : ReleaseType.Optional;

        var notes = new ReleaseNotes
        {
            New = SplitLines(txtNewNotes.Text),
            Improved = SplitLines(txtImprovedNotes.Text),
            Fixed = SplitLines(txtFixedNotes.Text),
            Security = SplitLines(txtSecurityNotes.Text)
        };

        if (notes.IsEmpty)
        {
            notes = ReleaseNotes.CreateDefault(txtVersion.Text);
        }

        string zipName = $"DreamDental-v{txtVersion.Text.Trim()}.zip";
        string downloadUrl = ManifestGenerator.ConstructDownloadUrl("sef222", "dreamdental-releases-ota", txtVersion.Text.Trim(), zipName);

        return new ReleaseConfig
        {
            Version = txtVersion.Text.Trim(),
            Channel = channel,
            Type = type,
            MinimumVersion = string.IsNullOrWhiteSpace(txtMinVersion.Text) ? null : txtMinVersion.Text.Trim(),
            ReleaseNotes = notes,
            ProjectDir = ProjectDir,
            OutputBaseDir = Path.Combine(ProjectDir, "dist", "releases"),
            DownloadUrl = downloadUrl
        };
    }

    private List<string> SplitLines(string text)
    {
        return text.Split(new[] { "\r\n", "\r", "\n" }, StringSplitOptions.RemoveEmptyEntries)
                   .Select(s => s.Trim())
                   .Where(s => !string.IsNullOrEmpty(s))
                   .ToList();
    }

    private async Task<bool> ExecutePreflightAsync()
    {
        Log("==================================================================", Color.Cyan);
        Log("RUNNING PREFLIGHT AUDIT...", Color.Cyan);
        Log("==================================================================", Color.Cyan);

        var config = BuildCurrentConfig();
        var report = await PreflightChecker.RunChecksAsync(config);

        foreach (var item in report.Items)
        {
            Color color = item.Passed ? (item.IsWarning ? UITheme.Warning : UITheme.Success) : UITheme.Danger;
            string prefix = item.Passed ? (item.IsWarning ? "[WARN]" : "[PASS]") : "[FAIL]";
            Log($"{prefix} {item.Name}: {item.Detail}", color);
        }

        Log(report.Summary, report.IsReady ? UITheme.Success : UITheme.Danger);
        return report.IsReady;
    }

    private async Task<bool> ExecuteTestsAsync()
    {
        Log("==================================================================", Color.Cyan);
        Log("RUNNING AUTOMATED TEST SUITE & TYPECHECK...", Color.Cyan);
        Log("==================================================================", Color.Cyan);

        string webDir = Path.Combine(ProjectDir, "apps", "web");

        // 1. Vitest
        Log("Executing: bun run test (Vitest)...", Color.White);
        var testRes = await ProcessRunner.RunAsync("bun", "run test", webDir, line => Log(line));

        if (!testRes.Success)
        {
            Log($"[FAIL] Automated tests failed with exit code {testRes.ExitCode}.", UITheme.Danger);
            return false;
        }
        Log($"[PASS] Automated tests passed in {testRes.DurationMs} ms.", UITheme.Success);

        // 2. Typecheck
        Log("Executing: bun run typecheck...", Color.White);
        var typecheckRes = await ProcessRunner.RunAsync("bun", "run typecheck", webDir, line => Log(line));

        if (!typecheckRes.Success)
        {
            Log($"[FAIL] Typecheck failed with exit code {typecheckRes.ExitCode}.", UITheme.Danger);
            return false;
        }
        Log($"[PASS] Typecheck passed in {typecheckRes.DurationMs} ms.", UITheme.Success);

        return true;
    }

    public async Task ExecuteBuildReleaseAsync()
    {
        SetButtonsEnabled(false);
        progressBar.Value = 0;

        try
        {
            // Step 1: Preflight
            progressBar.Value = 10;
            bool preflightOk = await ExecutePreflightAsync();
            if (!preflightOk)
            {
                Log("[ABORTED] Preflight checks failed. Correct the reported errors before building.", UITheme.Danger);
                return;
            }

            // Step 2: Tests
            progressBar.Value = 25;
            bool testsOk = await ExecuteTestsAsync();
            if (!testsOk)
            {
                Log("[ABORTED] Test or typecheck failures. Cannot package release with failing tests.", UITheme.Danger);
                return;
            }

            var config = BuildCurrentConfig();
            string webDir = Path.Combine(ProjectDir, "apps", "web");

            // Stamp target release version into apps/web/src/config/version.ts and apps/web/package.json before building
            try
            {
                string versionTsPath = Path.Combine(webDir, "src", "config", "version.ts");
                if (File.Exists(versionTsPath))
                {
                    string tsContent = File.ReadAllText(versionTsPath);
                    string updatedTs = System.Text.RegularExpressions.Regex.Replace(
                        tsContent,
                        @"CURRENT_VERSION\s*=\s*['""][^'""]+['""]",
                        $"CURRENT_VERSION = '{config.Version}'");
                    File.WriteAllText(versionTsPath, updatedTs);
                    Log($"[INFO] Stamped CURRENT_VERSION = '{config.Version}' into src/config/version.ts");
                }

                string pkgJsonPath = Path.Combine(webDir, "package.json");
                if (File.Exists(pkgJsonPath))
                {
                    string pkgContent = File.ReadAllText(pkgJsonPath);
                    string updatedPkg = System.Text.RegularExpressions.Regex.Replace(
                        pkgContent,
                        @"(\""version\""\s*:\s*)\""[^\""]+\""",
                        $"$1\"{config.Version}\"");
                    File.WriteAllText(pkgJsonPath, updatedPkg);
                    Log($"[INFO] Stamped version \"{config.Version}\" into package.json");
                }
            }
            catch (Exception stampEx)
            {
                Log($"[WARN] Could not stamp version before build: {stampEx.Message}", UITheme.Warning);
            }

            // Step 3: Web Production Build
            progressBar.Value = 40;
            Log("==================================================================", Color.Cyan);
            Log("STEP 3: COMPILING WEB APPLICATION (bun run build)...", Color.Cyan);
            Log("==================================================================", Color.Cyan);

            var webBuildRes = await ProcessRunner.RunAsync("bun", "run build", webDir, line => Log(line));
            if (!webBuildRes.Success)
            {
                Log($"[FAIL] Web build failed with exit code {webBuildRes.ExitCode}.", UITheme.Danger);
                return;
            }
            Log($"[PASS] Web production build succeeded in {webBuildRes.DurationMs} ms.", UITheme.Success);

            // Step 4: C# Launchers Compilation
            progressBar.Value = 55;
            Log("==================================================================", Color.Cyan);
            Log("STEP 4: COMPILING C# LAUNCHER & UPDATER (dotnet publish)...", Color.Cyan);
            Log("==================================================================", Color.Cyan);

            string[] launcherProjs = new[]
            {
                Path.Combine(ProjectDir, "apps", "launcher", "DreamDental.csproj"),
                Path.Combine(ProjectDir, "apps", "launcher", "DreamDentalUpdater.csproj"),
                Path.Combine(ProjectDir, "apps", "launcher", "StopDreamDental.csproj"),
                Path.Combine(ProjectDir, "apps", "launcher", "KillPort4000.csproj"),
                Path.Combine(ProjectDir, "apps", "launcher", "DreamDentalSetup.csproj")
            };
            string appsOutput = Path.Combine(ProjectDir, "apps");

            foreach (var projPath in launcherProjs)
            {
                if (!File.Exists(projPath)) continue;
                var publishRes = await ProcessRunner.RunAsync("dotnet", $"publish \"{projPath}\" -c Release -r win-x64 --self-contained true -o \"{appsOutput}\"", ProjectDir, line => Log(line));
                if (!publishRes.Success)
                {
                    Log($"[FAIL] Publish of {Path.GetFileName(projPath)} failed with exit code {publishRes.ExitCode}.", UITheme.Danger);
                    return;
                }
            }
            Log("[PASS] C# native binaries published to apps/.", UITheme.Success);

            // Step 5 & 6: Packaging, Staging & Security Audit
            progressBar.Value = 75;
            Log("==================================================================", Color.Cyan);
            Log("STEP 5 & 6: STAGING, SECURITY AUDIT & ZIP COMPRESSION...", Color.Cyan);
            Log("==================================================================", Color.Cyan);

            string workspaceDir = WorkspaceManager.PrepareWorkspace(config.OutputBaseDir, config.ChannelString, config.Version, cleanExisting: true);
            string destinationZip = WorkspaceManager.GetZipFilePath(workspaceDir, config.Version);

            var packageRes = PackagerService.PackageRelease(ProjectDir, config.Version, destinationZip, line => Log(line));
            Log($"[PASS] Package verified and created: {packageRes.ZipFileName} ({packageRes.SizeBytes / (1024.0 * 1024.0):F1} MB, {packageRes.FileCount} files)", UITheme.Success);

            // Step 7: Calculate SHA-256
            progressBar.Value = 85;
            Log("==================================================================", Color.Cyan);
            Log("STEP 7: CALCULATING STREAMING SHA-256 HASH...", Color.Cyan);
            Log("==================================================================", Color.Cyan);

            string sha256 = await HashCalculator.ComputeFileSha256Async(destinationZip);
            Log($"[PASS] Calculated SHA-256: {sha256}", UITheme.Success);

            // Step 8: Manifest and latest.json generation
            progressBar.Value = 95;
            Log("==================================================================", Color.Cyan);
            Log("STEP 8: GENERATING IMMUTABLE MANIFEST & CHANNEL INDEX...", Color.Cyan);
            Log("==================================================================", Color.Cyan);

            var manifest = ManifestGenerator.CreateManifest(
                config.Version,
                config.Channel,
                config.IsMandatory,
                config.MinimumVersion,
                sha256,
                packageRes.SizeBytes,
                config.DownloadUrl,
                config.ReleaseNotes);

            string manifestPath = WorkspaceManager.GetManifestFilePath(workspaceDir, config.Version);
            ManifestGenerator.SaveManifest(manifest, manifestPath);
            Log($"[PASS] Generated version manifest: {manifestPath}", UITheme.Success);

            string latestJsonUrl = ManifestGenerator.ConstructManifestUrl("sef222", "dreamdental-releases-ota", config.ChannelString, config.Version);
            var channelIndex = ManifestGenerator.CreateChannelIndex(config.Version, latestJsonUrl);
            string latestJsonPath = WorkspaceManager.GetLatestJsonFilePath(workspaceDir);
            ManifestGenerator.SaveChannelIndex(channelIndex, latestJsonPath);
            Log($"[PASS] Generated channel index: {latestJsonPath}", UITheme.Success);

            // Step 9: Summary
            progressBar.Value = 100;
            var summary = new ReleaseSummary
            {
                Version = config.Version,
                Channel = config.ChannelString,
                PackageFileName = packageRes.ZipFileName,
                PackageFilePath = destinationZip,
                PackageSizeBytes = packageRes.SizeBytes,
                FileCount = packageRes.FileCount,
                Sha256 = sha256,
                ManifestFilePath = manifestPath,
                LatestJsonFilePath = latestJsonPath,
                DownloadUrl = config.DownloadUrl,
                TestsPassed = true,
                TypecheckPassed = true,
                WebBuildPassed = true,
                LauncherBuildPassed = true,
                PackageValidationPassed = true
            };

            WorkspaceManager.WriteReleaseSummary(workspaceDir, summary);
            Log($"[PASS] Generated release summary: {WorkspaceManager.GetSummaryFilePath(workspaceDir)}", UITheme.Success);

            Log("==================================================================", Color.FromArgb(16, 185, 129));
            Log($"RELEASE v{config.Version} PREPARATION COMPLETED SUCCESSFULLY!", Color.FromArgb(16, 185, 129));
            Log($"Workspace: {workspaceDir}", Color.FromArgb(16, 185, 129));
            Log("==================================================================", Color.FromArgb(16, 185, 129));

            ReleaseBuilt?.Invoke(summary, manifest, channelIndex);
        }
        catch (SecurityViolationException secEx)
        {
            Log($"[CRITICAL SECURITY ABORT]: {secEx.Message}", UITheme.Danger);
            MessageBox.Show(secEx.Message, "Security Violation Detected", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
        catch (Exception ex)
        {
            Log($"[FATAL ERROR]: {ex.Message}{Environment.NewLine}{ex.StackTrace}", UITheme.Danger);
            MessageBox.Show(ex.Message, "Build Release Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
        finally
        {
            SetButtonsEnabled(true);
        }
    }

    private void SetButtonsEnabled(bool enabled)
    {
        btnPreflight.Enabled = enabled;
        btnTest.Enabled = enabled;
        btnBuild.Enabled = enabled;
    }
}

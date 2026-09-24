using System.Drawing;
using System.Windows.Forms;
using DreamDental.ReleaseCore.Models;
using DreamDental.ReleaseCore.Services;

namespace DreamDental.ReleaseManager.Views;

public class OverviewControl : UserControl
{
    private Label lblProjectDir = null!;
    private Label lblCurrentVersion = null!;
    private Label lblGitBranch = null!;
    private Label lblGitCommit = null!;
    private Label lblGitStatus = null!;
    private Label lblBunStatus = null!;
    private Label lblNodeStatus = null!;
    private Label lblDotnetStatus = null!;
    private Label lblGitCliStatus = null!;
    private ListView lvReleases = null!;
    private Button btnRefresh = null!;
    private Button btnBrowse = null!;

    public event Action<string>? ProjectDirChanged;

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    public string ProjectDir { get; private set; } = string.Empty;

    public OverviewControl()
    {
        InitializeComponent();
    }

    private void InitializeComponent()
    {
        AutoScaleDimensions = new SizeF(96F, 96F);
        AutoScaleMode = AutoScaleMode.Dpi;
        BackColor = UITheme.BgSurface;
        Dock = DockStyle.Fill;
        AutoScroll = true;

        var mainLayout = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            ColumnCount = 1,
            RowCount = 5,
            Padding = new Padding(24),
        };
        mainLayout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));

        // Header Title
        var headerTable = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            MinimumSize = new Size(0, 45),
            ColumnCount = 2,
            RowCount = 1
        };
        headerTable.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        headerTable.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        headerTable.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        var lblTitle = new Label
        {
            Text = "Overview",
            Font = UITheme.FontHeading,
            ForeColor = UITheme.TextMain,
            Dock = DockStyle.Fill,
            AutoSize = true,
            TextAlign = ContentAlignment.MiddleLeft,
            AutoEllipsis = true
        };

        btnRefresh = UITheme.CreateSecondaryButton("Refresh", 100, 32);
        btnRefresh.Anchor = AnchorStyles.Right;
        btnRefresh.Click += async (s, e) => await RefreshDataAsync();

        headerTable.Controls.Add(lblTitle, 0, 0);
        headerTable.Controls.Add(btnRefresh, 1, 0);
        mainLayout.Controls.Add(headerTable);

        // Card 1: Project Information
        var cardProject = UITheme.CreateCard();
        cardProject.Dock = DockStyle.Top;
        cardProject.AutoSize = true;
        cardProject.Margin = new Padding(0, 0, 0, 16);

        var projectLayout = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            ColumnCount = 1,
            RowCount = 3
        };
        projectLayout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));

        var lblProjectTitle = new Label
        {
            Text = "DREAMDENTAL PROJECT",
            Font = UITheme.FontSmall,
            ForeColor = UITheme.TextSecondary,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 0, 0, 4)
        };

        var pathTable = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            MinimumSize = new Size(0, 36),
            ColumnCount = 2,
            RowCount = 1
        };
        pathTable.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        pathTable.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        pathTable.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        lblProjectDir = new Label
        {
            Text = "Detecting project directory...",
            Font = UITheme.FontBodyBold,
            ForeColor = UITheme.TextMain,
            Dock = DockStyle.Fill,
            TextAlign = ContentAlignment.MiddleLeft,
            AutoEllipsis = true
        };

        btnBrowse = UITheme.CreateSecondaryButton("Browse...", 90, 28);
        btnBrowse.Anchor = AnchorStyles.Right;
        btnBrowse.Click += OnBrowseClicked;

        pathTable.Controls.Add(lblProjectDir, 0, 0);
        pathTable.Controls.Add(btnBrowse, 1, 0);

        var verFlow = new FlowLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            FlowDirection = FlowDirection.LeftToRight,
            WrapContents = true,
            Padding = new Padding(0, 4, 0, 4)
        };

        var lblVerTitle = new Label
        {
            Text = "Authoritative Version (version.ts):",
            Font = UITheme.FontBody,
            ForeColor = UITheme.TextSecondary,
            AutoSize = true,
            Margin = new Padding(0, 3, 8, 0)
        };

        lblCurrentVersion = new Label
        {
            Text = "-",
            Font = UITheme.FontBodyBold,
            ForeColor = UITheme.Primary,
            AutoSize = true,
            Margin = new Padding(0, 3, 0, 0)
        };

        verFlow.Controls.Add(lblVerTitle);
        verFlow.Controls.Add(lblCurrentVersion);

        projectLayout.Controls.Add(lblProjectTitle, 0, 0);
        projectLayout.Controls.Add(pathTable, 0, 1);
        projectLayout.Controls.Add(verFlow, 0, 2);
        cardProject.Controls.Add(projectLayout);
        mainLayout.Controls.Add(cardProject);

        // Split Row: Git Status (Left) & Build Environment (Right)
        var splitPanel = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            MinimumSize = new Size(0, 175),
            ColumnCount = 2,
            RowCount = 1,
            Margin = new Padding(0, 0, 0, 16)
        };
        splitPanel.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50));
        splitPanel.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50));
        splitPanel.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        // Card 2: Git Status
        var cardGit = UITheme.CreateCard();
        cardGit.Dock = DockStyle.Fill;
        cardGit.AutoSize = true;
        cardGit.Margin = new Padding(0, 0, 8, 0);

        var gitLayout = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            ColumnCount = 1,
            RowCount = 4
        };
        gitLayout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        for (int i = 0; i < 4; i++)
            gitLayout.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        var lblGitHeader = new Label
        {
            Text = "GIT REPOSITORY STATUS",
            Font = UITheme.FontSmall,
            ForeColor = UITheme.TextSecondary,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 0, 0, 6),
            TextAlign = ContentAlignment.MiddleLeft
        };

        lblGitBranch = new Label { Text = "Branch: -", Font = UITheme.FontBody, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 4, 0, 4), TextAlign = ContentAlignment.MiddleLeft, AutoEllipsis = true };
        lblGitCommit = new Label { Text = "Commit: -", Font = UITheme.FontBody, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 4, 0, 4), TextAlign = ContentAlignment.MiddleLeft, AutoEllipsis = true };
        lblGitStatus = new Label { Text = "Working Tree: -", Font = UITheme.FontBodyBold, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 4, 0, 4), TextAlign = ContentAlignment.MiddleLeft, AutoEllipsis = true };

        gitLayout.Controls.Add(lblGitHeader, 0, 0);
        gitLayout.Controls.Add(lblGitBranch, 0, 1);
        gitLayout.Controls.Add(lblGitCommit, 0, 2);
        gitLayout.Controls.Add(lblGitStatus, 0, 3);
        cardGit.Controls.Add(gitLayout);
        splitPanel.Controls.Add(cardGit, 0, 0);

        // Card 3: Build Environment
        var cardEnv = UITheme.CreateCard();
        cardEnv.Dock = DockStyle.Fill;
        cardEnv.AutoSize = true;
        cardEnv.Margin = new Padding(8, 0, 0, 0);

        var envLayout = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            ColumnCount = 1,
            RowCount = 5
        };
        envLayout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        for (int i = 0; i < 5; i++)
            envLayout.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        var lblEnvHeader = new Label
        {
            Text = "BUILD ENVIRONMENT READINESS",
            Font = UITheme.FontSmall,
            ForeColor = UITheme.TextSecondary,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 0, 0, 6),
            TextAlign = ContentAlignment.MiddleLeft
        };

        lblBunStatus = new Label { Text = "Bun: Checking...", Font = UITheme.FontBody, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 3, 0, 3), TextAlign = ContentAlignment.MiddleLeft, AutoEllipsis = true };
        lblNodeStatus = new Label { Text = "Node: Checking...", Font = UITheme.FontBody, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 3, 0, 3), TextAlign = ContentAlignment.MiddleLeft, AutoEllipsis = true };
        lblDotnetStatus = new Label { Text = ".NET SDK: Checking...", Font = UITheme.FontBody, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 3, 0, 3), TextAlign = ContentAlignment.MiddleLeft, AutoEllipsis = true };
        lblGitCliStatus = new Label { Text = "Git CLI: Checking...", Font = UITheme.FontBody, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 3, 0, 3), TextAlign = ContentAlignment.MiddleLeft, AutoEllipsis = true };

        envLayout.Controls.Add(lblEnvHeader, 0, 0);
        envLayout.Controls.Add(lblBunStatus, 0, 1);
        envLayout.Controls.Add(lblNodeStatus, 0, 2);
        envLayout.Controls.Add(lblDotnetStatus, 0, 3);
        envLayout.Controls.Add(lblGitCliStatus, 0, 4);
        cardEnv.Controls.Add(envLayout);
        splitPanel.Controls.Add(cardEnv, 1, 0);

        mainLayout.Controls.Add(splitPanel);

        // Card 4: Latest Prepared Releases
        var cardReleases = UITheme.CreateCard();
        cardReleases.Dock = DockStyle.Top;
        cardReleases.Height = 240;

        var lblRelHeader = new Label
        {
            Text = "LATEST PREPARED RELEASES (dist/releases)",
            Font = UITheme.FontSmall,
            ForeColor = UITheme.TextSecondary,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 0, 0, 6)
        };

        lvReleases = new ListView
        {
            View = View.Details,
            FullRowSelect = true,
            GridLines = true,
            Dock = DockStyle.Fill,
            Font = UITheme.FontBody,
            BorderStyle = BorderStyle.FixedSingle
        };
        lvReleases.Columns.Add("Version", 90);
        lvReleases.Columns.Add("Channel", 80);
        lvReleases.Columns.Add("ZIP Size", 100);
        lvReleases.Columns.Add("Prepared Date", 140);
        lvReleases.Columns.Add("Directory Path", 320);

        cardReleases.Controls.Add(lvReleases);
        cardReleases.Controls.Add(lblRelHeader);
        lblRelHeader.BringToFront();
        mainLayout.Controls.Add(cardReleases);

        Controls.Add(mainLayout);

        void ApplyResponsiveLayout()
        {
            int dpi = DeviceDpi > 0 ? DeviceDpi : 96;
            int minReleaseHeight = UITheme.Scale(240, dpi);
            int availableHeight = ClientSize.Height - cardReleases.Top - UITheme.Scale(36, dpi);
            cardReleases.Height = Math.Max(minReleaseHeight, availableHeight);

            if (lvReleases.Columns.Count == 5 && lvReleases.ClientSize.Width > 200)
            {
                int w = lvReleases.ClientSize.Width - UITheme.Scale(8, dpi);
                lvReleases.Columns[0].Width = Math.Max(UITheme.Scale(90, dpi), (int)(w * 0.12));
                lvReleases.Columns[1].Width = Math.Max(UITheme.Scale(80, dpi), (int)(w * 0.10));
                lvReleases.Columns[2].Width = Math.Max(UITheme.Scale(100, dpi), (int)(w * 0.12));
                lvReleases.Columns[3].Width = Math.Max(UITheme.Scale(140, dpi), (int)(w * 0.18));
                lvReleases.Columns[4].Width = Math.Max(UITheme.Scale(280, dpi), (int)(w * 0.46));
            }
        }

        SizeChanged += (s, e) => ApplyResponsiveLayout();
        DpiChangedAfterParent += (s, e) => ApplyResponsiveLayout();
        lvReleases.SizeChanged += (s, e) => ApplyResponsiveLayout();
    }

    public async Task InitializeAsync(string? startingDir = null)
    {
        ProjectDir = ProjectDetector.FindProjectRoot(startingDir ?? Directory.GetCurrentDirectory());
        await RefreshDataAsync();
    }

    public async Task RefreshDataAsync()
    {
        var info = await ProjectDetector.DetectAsync(ProjectDir);
        lblProjectDir.Text = info.RootDir;
        lblCurrentVersion.Text = string.IsNullOrEmpty(info.CurrentVersion) ? "Not found" : info.CurrentVersion;

        lblGitBranch.Text = $"Branch: {info.GitBranch}";
        lblGitCommit.Text = $"Commit: {info.GitCommit}";
        lblGitStatus.Text = $"Working Tree: {info.GitStatusSummary}";
        lblGitStatus.ForeColor = info.GitIsClean ? UITheme.Success : UITheme.Warning;

        // Environment Check
        var config = new ReleaseConfig { ProjectDir = info.RootDir, Version = "1.0.0" };
        var preflight = await PreflightChecker.RunChecksAsync(config);

        SetStatusLabel(lblBunStatus, "Bun", preflight.Items.FirstOrDefault(i => i.Name == "Bun Runtime"));
        SetStatusLabel(lblNodeStatus, "Node", preflight.Items.FirstOrDefault(i => i.Name == "Node.js Runtime"));
        SetStatusLabel(lblDotnetStatus, ".NET SDK", preflight.Items.FirstOrDefault(i => i.Name == ".NET SDK"));
        SetStatusLabel(lblGitCliStatus, "Git CLI", preflight.Items.FirstOrDefault(i => i.Name == "Git CLI"));

        // Prepared releases
        lvReleases.Items.Clear();
        string distReleases = Path.Combine(info.RootDir, "dist", "releases");
        var prepared = WorkspaceManager.DiscoverPreparedReleases(distReleases);

        foreach (var p in prepared)
        {
            double mb = p.ZipSizeBytes / (1024.0 * 1024.0);
            var item = new ListViewItem(p.Version);
            item.SubItems.Add(p.Channel);
            item.SubItems.Add(p.ZipSizeBytes > 0 ? $"{mb:F1} MB" : "Missing");
            item.SubItems.Add(p.CreatedAt.ToString("yyyy-MM-dd HH:mm"));
            item.SubItems.Add(p.DirectoryPath);
            lvReleases.Items.Add(item);
        }
    }

    private void SetStatusLabel(Label lbl, string name, PreflightCheckItem? item)
    {
        if (item == null)
        {
            lbl.Text = $"{name}: Not checked";
            lbl.ForeColor = UITheme.TextSecondary;
            return;
        }

        lbl.Text = item.Passed ? $"[PASS] {item.Detail}" : $"[FAIL] {item.Detail}";
        lbl.ForeColor = item.Passed ? UITheme.Success : UITheme.Danger;
    }

    private void OnBrowseClicked(object? sender, EventArgs e)
    {
        using var fbd = new FolderBrowserDialog();
        fbd.Description = "Select DreamDental Repository Root Directory";
        fbd.SelectedPath = ProjectDir;
        if (fbd.ShowDialog() == DialogResult.OK)
        {
            ProjectDir = fbd.SelectedPath;
            ProjectDirChanged?.Invoke(ProjectDir);
            _ = RefreshDataAsync();
        }
    }
}

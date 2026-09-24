using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;
using DreamDental.ReleaseCore.Models;
using DreamDental.ReleaseCore.Services;
using DreamDental.ReleaseManager.Views;

namespace DreamDental.ReleaseManager;

public class MainForm : Form
{
    private Panel pnlSidebar = null!;
    private Panel pnlHeader = null!;
    private Panel pnlContent = null!;
    private Label lblHeaderTitle = null!;
    private Label lblHeaderVersion = null!;

    private Button btnNavOverview = null!;
    private Button btnNavBuild = null!;
    private Button btnNavManifest = null!;
    private Button btnNavGuide = null!;
    private Button btnNavChecklist = null!;
    private Button btnNavSettings = null!;

    private readonly List<Button> navButtons = new();

    private OverviewControl overviewView = null!;
    private BuildReleaseControl buildView = null!;
    private ManifestControl manifestView = null!;
    private ReleaseGuideControl guideView = null!;
    private ChecklistSummaryControl checklistView = null!;
    private SettingsControl settingsView = null!;

    private string projectDir = string.Empty;
    private ProjectInfo? currentProjectInfo;

    public MainForm()
    {
        InitializeComponent();
    }

    private void InitializeComponent()
    {
        AutoScaleDimensions = new SizeF(96F, 96F);
        AutoScaleMode = AutoScaleMode.Dpi;
        Text = "DreamDental Release Manager";
        Size = new Size(1280, 800);
        MinimumSize = new Size(1024, 700);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = UITheme.BgSurface;

        // Try load application icon
        try
        {
            string iconPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", "..", "..", "apps", "icon.ico");
            if (File.Exists(iconPath))
            {
                Icon = new Icon(iconPath);
            }
        }
        catch
        {
            // Ignore icon failure
        }

        // 1. Sidebar Panel
        pnlSidebar = new Panel
        {
            Dock = DockStyle.Left,
            Width = 220,
            BackColor = UITheme.BgDarkSidebar,
            AutoScroll = true
        };

        // Sidebar Branding (TableLayoutPanel so labels never collide at 200%-300% DPI)
        var pnlBrand = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            ColumnCount = 1,
            RowCount = 3,
            Padding = new Padding(18, 18, 18, 12),
            BackColor = Color.Transparent
        };
        pnlBrand.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        pnlBrand.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        pnlBrand.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        pnlBrand.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        var lblBrandTitle = new Label
        {
            Text = "DreamDental",
            Font = new Font("Segoe UI", 13f, FontStyle.Bold),
            ForeColor = Color.White,
            AutoSize = true,
            Margin = new Padding(0, 0, 0, 2)
        };

        var lblBrandSub = new Label
        {
            Text = "RELEASE MANAGER",
            Font = new Font("Segoe UI", 8f, FontStyle.Bold),
            ForeColor = Color.FromArgb(45, 212, 191), // Teal-400
            AutoSize = true,
            Margin = new Padding(0, 0, 0, 2)
        };

        var lblPipelineTag = new Label
        {
            Text = "[LOCAL PIPELINE]",
            Font = new Font("Segoe UI", 7.5f, FontStyle.Regular),
            ForeColor = Color.FromArgb(148, 163, 184),
            AutoSize = true,
            Margin = new Padding(0, 0, 0, 0)
        };

        pnlBrand.Controls.Add(lblBrandTitle, 0, 0);
        pnlBrand.Controls.Add(lblBrandSub, 0, 1);
        pnlBrand.Controls.Add(lblPipelineTag, 0, 2);
        pnlSidebar.Controls.Add(pnlBrand);

        // Sidebar Nav Buttons
        var pnlNav = new Panel { Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(8, 12, 8, 12) };

        btnNavOverview = CreateNavButton("Overview", 0);
        btnNavBuild = CreateNavButton("Build Release", 1);
        btnNavManifest = CreateNavButton("Manifest Viewer", 2);
        btnNavGuide = CreateNavButton("Release Guide", 3);
        btnNavChecklist = CreateNavButton("Checklist & Summary", 4);
        btnNavSettings = CreateNavButton("Settings", 5);

        pnlNav.Controls.Add(btnNavSettings);
        pnlNav.Controls.Add(btnNavChecklist);
        pnlNav.Controls.Add(btnNavGuide);
        pnlNav.Controls.Add(btnNavManifest);
        pnlNav.Controls.Add(btnNavBuild);
        pnlNav.Controls.Add(btnNavOverview);

        pnlSidebar.Controls.Add(pnlNav);
        pnlBrand.SendToBack();

        // Sidebar Footer
        var pnlSideFooter = new Panel { Dock = DockStyle.Bottom, AutoSize = true, Padding = new Padding(16, 10, 16, 10) };
        var lblSideFooter = new Label
        {
            Text = "No cloud publishing\nLocal preparation only",
            Font = UITheme.FontSmall,
            ForeColor = UITheme.TextMuted,
            Dock = DockStyle.Top,
            AutoSize = true
        };
        pnlSideFooter.Controls.Add(lblSideFooter);
        pnlSidebar.Controls.Add(pnlSideFooter);

        Controls.Add(pnlSidebar);

        // 2. Top Header Bar
        pnlHeader = new Panel
        {
            Dock = DockStyle.Top,
            Height = 56,
            MinimumSize = new Size(0, 56),
            BackColor = Color.White,
            Padding = new Padding(24, 8, 24, 8)
        };
        pnlHeader.Paint += (s, e) =>
        {
            using var pen = new Pen(UITheme.BorderColor, 1);
            e.Graphics.DrawLine(pen, 0, pnlHeader.Height - 1, pnlHeader.Width, pnlHeader.Height - 1);
        };

        var headerTable = new TableLayoutPanel
        {
            Dock = DockStyle.Fill,
            ColumnCount = 2,
            RowCount = 1,
            BackColor = Color.Transparent
        };
        headerTable.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 55f));
        headerTable.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 45f));

        lblHeaderTitle = new Label
        {
            Text = "Overview",
            Font = UITheme.FontHeading,
            ForeColor = UITheme.TextMain,
            Dock = DockStyle.Fill,
            TextAlign = ContentAlignment.MiddleLeft,
            AutoEllipsis = true
        };

        lblHeaderVersion = new Label
        {
            Text = "Version: Checking...",
            Font = UITheme.FontBodyBold,
            ForeColor = UITheme.Primary,
            Dock = DockStyle.Fill,
            TextAlign = ContentAlignment.MiddleRight,
            AutoEllipsis = true
        };

        headerTable.Controls.Add(lblHeaderTitle, 0, 0);
        headerTable.Controls.Add(lblHeaderVersion, 1, 0);
        pnlHeader.Controls.Add(headerTable);
        Controls.Add(pnlHeader);

        // 3. Content Panel
        pnlContent = new Panel
        {
            Dock = DockStyle.Fill,
            BackColor = UITheme.BgSurface
        };
        Controls.Add(pnlContent);

        // Bring layout components to proper z-order
        pnlSidebar.BringToFront();
        pnlHeader.BringToFront();
        pnlContent.BringToFront();

        // 4. Instantiate Views
        overviewView = new OverviewControl();
        buildView = new BuildReleaseControl();
        manifestView = new ManifestControl();
        guideView = new ReleaseGuideControl();
        checklistView = new ChecklistSummaryControl();
        settingsView = new SettingsControl();

        // Wire View Events
        overviewView.ProjectDirChanged += OnProjectDirChanged;
        settingsView.SettingsChanged += OnSettingsChanged;
        buildView.ReleaseBuilt += OnReleaseBuilt;

        SizeChanged += (s, e) => ApplyResponsiveScaling();
        DpiChanged += (s, e) => ApplyResponsiveScaling();

        // Form Load Event
        Load += async (s, e) =>
        {
            ApplyAdaptiveInitialWindowSize();
            ApplyResponsiveScaling();
            await InitializeApplicationAsync();
        };
    }

    private void ApplyAdaptiveInitialWindowSize()
    {
        try
        {
            var screen = Screen.FromControl(this);
            var area = screen.WorkingArea;
            int dpi = DeviceDpi > 0 ? DeviceDpi : 96;

            int minW = Math.Min(UITheme.Scale(1024, dpi), (int)(area.Width * 0.90));
            int minH = Math.Min(UITheme.Scale(700, dpi), (int)(area.Height * 0.90));
            MinimumSize = new Size(Math.Max(1024, minW), Math.Max(700, minH));

            // Scale default window dimensions proportionally for 1440p, 4K (3840x2160), 5K (5120x2880), and 8K
            int targetW = Math.Clamp((int)(area.Width * 0.75), MinimumSize.Width, Math.Max(UITheme.Scale(1600, dpi), (int)(area.Width * 0.78)));
            int targetH = Math.Clamp((int)(area.Height * 0.78), MinimumSize.Height, Math.Max(UITheme.Scale(1000, dpi), (int)(area.Height * 0.82)));

            Size = new Size(targetW, targetH);
            Location = new Point(
                area.Left + Math.Max(0, (area.Width - Width) / 2),
                area.Top + Math.Max(0, (area.Height - Height) / 2)
            );
        }
        catch
        {
            // Fallback to default size if screen metrics unavailable
        }
    }

    public void ApplyResponsiveScaling()
    {
        int dpi = DeviceDpi > 0 ? DeviceDpi : 96;

        // Scale sidebar width proportionally on 4K/5K/8K displays and High-DPI
        int minSidebarW = UITheme.Scale(220, dpi);
        int maxSidebarW = UITheme.Scale(360, dpi);
        int proportionalSidebarW = (int)(Width * 0.16);
        pnlSidebar.Width = Math.Clamp(proportionalSidebarW, minSidebarW, maxSidebarW);

        // Scale header height with DPI and resolution
        int minHeaderH = UITheme.Scale(56, dpi);
        int proportionalHeaderH = Math.Clamp((int)(Height * 0.055), minHeaderH, UITheme.Scale(80, dpi));
        pnlHeader.Height = proportionalHeaderH;
        pnlHeader.Padding = new Padding(UITheme.Scale(24, dpi), UITheme.Scale(8, dpi), UITheme.Scale(24, dpi), UITheme.Scale(8, dpi));

        // Scale navigation button heights and padding with DPI
        int navBtnH = UITheme.Scale(44, dpi);
        foreach (var btn in navButtons)
        {
            btn.Height = navBtnH;
            btn.Padding = new Padding(UITheme.Scale(16, dpi), 0, 0, 0);
        }
    }

    private Button CreateNavButton(string text, int index)
    {
        var btn = new Button
        {
            Text = text,
            Dock = DockStyle.Top,
            Height = 44,
            MinimumSize = new Size(0, 44),
            FlatStyle = FlatStyle.Flat,
            Font = UITheme.FontBodyBold,
            ForeColor = Color.FromArgb(203, 213, 225), // Slate-300
            BackColor = UITheme.BgDarkSidebar,
            TextAlign = ContentAlignment.MiddleLeft,
            Padding = new Padding(16, 0, 0, 0),
            Cursor = Cursors.Hand
        };
        btn.FlatAppearance.BorderSize = 0;

        btn.MouseEnter += (s, e) =>
        {
            if (btn.BackColor != UITheme.BgActiveNav)
                btn.BackColor = UITheme.BgSidebarHover;
        };
        btn.MouseLeave += (s, e) =>
        {
            if (btn.BackColor != UITheme.BgActiveNav)
                btn.BackColor = UITheme.BgDarkSidebar;
        };

        btn.Click += (s, e) => NavigateTo(index);

        navButtons.Add(btn);
        return btn;
    }

    private void NavigateTo(int index)
    {
        for (int i = 0; i < navButtons.Count; i++)
        {
            bool isActive = i == index;
            navButtons[i].BackColor = isActive ? UITheme.BgActiveNav : UITheme.BgDarkSidebar;
            navButtons[i].ForeColor = isActive ? Color.White : Color.FromArgb(203, 213, 225);
        }

        pnlContent.Controls.Clear();

        UserControl activeControl = index switch
        {
            0 => overviewView,
            1 => buildView,
            2 => manifestView,
            3 => guideView,
            4 => checklistView,
            5 => settingsView,
            _ => overviewView
        };

        string title = index switch
        {
            0 => "Project Overview & Environment Readiness",
            1 => "Build Release & Execute Pipeline",
            2 => "Manifest Viewer & Schema Validator",
            3 => "Manual Publication Release Guide",
            4 => "Pre-Publication Checklist & Summary",
            5 => "Settings & Configuration",
            _ => "Overview"
        };

        lblHeaderTitle.Text = title;
        activeControl.Dock = DockStyle.Fill;
        pnlContent.Controls.Add(activeControl);
    }

    private async Task InitializeApplicationAsync()
    {
        projectDir = ProjectDetector.FindProjectRoot(Directory.GetCurrentDirectory());

        await overviewView.InitializeAsync(projectDir);
        currentProjectInfo = await ProjectDetector.DetectAsync(projectDir);

        lblHeaderVersion.Text = $"Repo Version: {currentProjectInfo.CurrentVersion} ({currentProjectInfo.GitBranch})";

        buildView.SetProject(currentProjectInfo);
        settingsView.LoadSettings(projectDir);

        NavigateTo(0);
    }

    private void OnProjectDirChanged(string newDir)
    {
        projectDir = newDir;
        _ = RefreshProjectStateAsync();
    }

    private void OnSettingsChanged(AppSettings settings)
    {
        if (settings.ProjectDir != projectDir)
        {
            projectDir = settings.ProjectDir;
            _ = RefreshProjectStateAsync();
        }
    }

    private async Task RefreshProjectStateAsync()
    {
        currentProjectInfo = await ProjectDetector.DetectAsync(projectDir);
        lblHeaderVersion.Text = $"Repo Version: {currentProjectInfo.CurrentVersion} ({currentProjectInfo.GitBranch})";
        buildView.SetProject(currentProjectInfo);
    }

    private void OnReleaseBuilt(ReleaseSummary summary, ReleaseManifest manifest, ChannelIndexManifest channelIndex)
    {
        manifestView.DisplayManifests(
            manifest,
            channelIndex,
            summary.ManifestFilePath,
            summary.LatestJsonFilePath,
            Path.GetDirectoryName(summary.PackageFilePath) ?? string.Empty);

        guideView.UpdateRelease(summary);
        checklistView.UpdateSummary(summary);

        var dr = MessageBox.Show(
            $"Release v{summary.Version} ({summary.Channel}) preparation succeeded!\n\n" +
            $"SHA-256: {summary.Sha256}\n\n" +
            "Would you like to view the Pre-Publication Checklist & Summary now?",
            "Release Prepared Successfully",
            MessageBoxButtons.YesNo,
            MessageBoxIcon.Information);

        if (dr == DialogResult.Yes)
        {
            NavigateTo(4); // Switch to Checklist & Summary
        }
    }
}

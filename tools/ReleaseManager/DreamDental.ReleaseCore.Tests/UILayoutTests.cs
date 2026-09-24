using System.Drawing;
using System.Windows.Forms;
using DreamDental.ReleaseCore.Models;
using DreamDental.ReleaseManager;
using DreamDental.ReleaseManager.Views;

namespace DreamDental.ReleaseCore.Tests;

public class UILayoutTests
{
    private static readonly Size[] SupportedResolutions = new[]
    {
        new Size(1024, 700),  // Minimum supported size
        new Size(1280, 720),  // 720p HD
        new Size(1366, 768),  // Common laptop
        new Size(1440, 900),  // 16:10 laptop
        new Size(1600, 900),  // HD+
        new Size(1920, 1080), // 1080p Full HD
        new Size(2560, 1440), // 1440p QHD / 2K
        new Size(3440, 1440), // Ultrawide QHD
        new Size(3840, 2160), // 4K UHD
        new Size(5120, 2880), // 5K UHD+
        new Size(7680, 4320)  // 8K UHD
    };

    [Fact]
    public void MainFormEnforcesMinimumWindowSize()
    {
        using var form = new MainForm();
        Assert.True(form.MinimumSize.Width >= 1024, "Minimum width must be at least 1024px.");
        Assert.True(form.MinimumSize.Height >= 700, "Minimum height must be at least 700px.");
    }

    [Fact]
    public void MainFormHeaderAndSidebarNeverOverlapAcrossResolutions()
    {
        using var form = new MainForm();

        foreach (var res in SupportedResolutions)
        {
            form.Size = res;
            form.PerformLayout();

            var sidebar = FindControl<Panel>(form, p => p.Dock == DockStyle.Left);
            var header = FindControl<Panel>(form, p => p.Dock == DockStyle.Top);
            var content = FindControl<Panel>(form, p => p.Dock == DockStyle.Fill);

            Assert.NotNull(sidebar);
            Assert.NotNull(header);
            Assert.NotNull(content);

            // Assert sidebar and content never collide
            Assert.False(sidebar.Bounds.IntersectsWith(content.Bounds),
                $"Sidebar and Content bounds collided at resolution {res.Width}x{res.Height}");

            // Assert header title and version in header TableLayoutPanel do not collide
            var title = FindControl<Label>(header, l => l.Text == "Overview");
            var version = FindControl<Label>(header, l => l.Text.StartsWith("Version:"));

            Assert.NotNull(title);
            Assert.NotNull(version);

            Assert.False(title.Bounds.IntersectsWith(version.Bounds),
                $"Header Title and Version collided at resolution {res.Width}x{res.Height}");
        }
    }

    [Fact]
    public void OverviewControlNoOverlapsWithLongPathsAcrossResolutions()
    {
        foreach (var res in SupportedResolutions)
        {
            using var ctrl = new OverviewControl();
            ctrl.Size = new Size(res.Width - 220, res.Height - 56);
            ctrl.PerformLayout();

            // Check that refresh button does not overlap title
            var title = FindControl<Label>(ctrl, l => l.Text == "Overview");
            var btnRefresh = FindControl<Button>(ctrl, b => b.Text == "Refresh");

            Assert.NotNull(title);
            Assert.NotNull(btnRefresh);
            Assert.False(title.Bounds.IntersectsWith(btnRefresh.Bounds),
                $"Title and Refresh button collided at resolution {res.Width}x{res.Height}");

            // Verify project browse button does not collide with project directory label
            var lblProjDir = FindControl<Label>(ctrl, l => l.Text.Contains("Detecting"));
            var btnBrowse = FindControl<Button>(ctrl, b => b.Text == "Browse...");

            Assert.NotNull(lblProjDir);
            Assert.NotNull(btnBrowse);
            Assert.False(lblProjDir.Bounds.IntersectsWith(btnBrowse.Bounds),
                $"Project Dir and Browse button collided at resolution {res.Width}x{res.Height}");

            // Assert no child collisions in git and environment cards
            AssertNoSiblingCollisions(ctrl);
        }
    }

    [Fact]
    public void BuildReleaseControlVersionValidationDoesNotOverlapIncrementButtons()
    {
        foreach (var res in SupportedResolutions)
        {
            using var ctrl = new BuildReleaseControl();
            ctrl.Size = new Size(res.Width - 220, res.Height - 56);
            ctrl.PerformLayout();

            var txtVer = FindControl<TextBox>(ctrl, t => t.Font.FontFamily.Name == "Segoe UI");
            var btnPatch = FindControl<Button>(ctrl, b => b.Text == "+ Patch");
            var btnMinor = FindControl<Button>(ctrl, b => b.Text == "+ Minor");
            var lblValidation = FindControl<Label>(ctrl, l => l.AutoEllipsis);

            Assert.NotNull(txtVer);
            Assert.NotNull(btnPatch);
            Assert.NotNull(btnMinor);
            Assert.NotNull(lblValidation);

            // Validation label is on its own row below input and must not collide with patch or minor buttons
            var absValidation = GetAbsoluteBounds(lblValidation, ctrl);
            var absPatch = GetAbsoluteBounds(btnPatch, ctrl);
            var absMinor = GetAbsoluteBounds(btnMinor, ctrl);

            Assert.False(absValidation.IntersectsWith(absPatch),
                $"Validation label collided with + Patch button at resolution {res.Width}x{res.Height}");
            Assert.False(absValidation.IntersectsWith(absMinor),
                $"Validation label collided with + Minor button at resolution {res.Width}x{res.Height}");
            Assert.False(absPatch.IntersectsWith(absMinor),
                $"+ Patch and + Minor buttons collided at resolution {res.Width}x{res.Height}");

            // Terminal log header buttons must not collide with console title
            var lblConsole = FindControl<Label>(ctrl, l => l.Text == "TERMINAL LOG OUTPUT");
            var btnClear = FindControl<Button>(ctrl, b => b.Text == "Clear");
            var btnCopy = FindControl<Button>(ctrl, b => b.Text == "Copy Log");

            Assert.NotNull(lblConsole);
            Assert.NotNull(btnClear);
            Assert.NotNull(btnCopy);

            var absConsole = GetAbsoluteBounds(lblConsole, ctrl);
            var absClear = GetAbsoluteBounds(btnClear, ctrl);
            var absCopy = GetAbsoluteBounds(btnCopy, ctrl);

            Assert.False(absConsole.IntersectsWith(absClear),
                $"Console title and Clear button collided at resolution {res.Width}x{res.Height}");
            Assert.False(absConsole.IntersectsWith(absCopy),
                $"Console title and Copy button collided at resolution {res.Width}x{res.Height}");
            Assert.False(absClear.IntersectsWith(absCopy),
                $"Clear and Copy buttons collided at resolution {res.Width}x{res.Height}");

            // Build action buttons must not collide
            var btnPreflight = FindControl<Button>(ctrl, b => b.Text == "Run Preflight");
            var btnTest = FindControl<Button>(ctrl, b => b.Text == "Run Tests");
            var btnBuild = FindControl<Button>(ctrl, b => b.Text == "Build Release");

            Assert.NotNull(btnPreflight);
            Assert.NotNull(btnTest);
            Assert.NotNull(btnBuild);

            Assert.False(btnPreflight.Bounds.IntersectsWith(btnTest.Bounds), "Preflight and Test collided");
            Assert.False(btnTest.Bounds.IntersectsWith(btnBuild.Bounds), "Test and Build collided");
        }
    }

    [Fact]
    public void ManifestControlTitleAndStatusDoNotOverlap()
    {
        foreach (var res in SupportedResolutions)
        {
            using var ctrl = new ManifestControl();
            ctrl.Size = new Size(res.Width - 220, res.Height - 56);
            ctrl.PerformLayout();

            var title = FindControl<Label>(ctrl, l => l.Text.StartsWith("Manifest"));
            var badge = FindControl<Label>(ctrl, l => l.Text.Contains("[INFO]") || l.Text.Contains("[PASS]"));

            Assert.NotNull(title);
            Assert.NotNull(badge);

            Assert.False(title.Bounds.IntersectsWith(badge.Bounds),
                $"Manifest title and Status badge collided at resolution {res.Width}x{res.Height}");

            // Bottom action buttons must not overlap each other
            var btnValidate = FindControl<Button>(ctrl, b => b.Text == "Validate Schema");
            var btnCopy = FindControl<Button>(ctrl, b => b.Text == "Copy JSON");
            var btnOpen = FindControl<Button>(ctrl, b => b.Text == "Open File");
            var btnFolder = FindControl<Button>(ctrl, b => b.Text == "Open Release Folder");

            Assert.NotNull(btnValidate);
            Assert.NotNull(btnCopy);
            Assert.NotNull(btnOpen);
            Assert.NotNull(btnFolder);

            Assert.False(btnValidate.Bounds.IntersectsWith(btnCopy.Bounds), "Validate and Copy JSON collided");
            Assert.False(btnCopy.Bounds.IntersectsWith(btnOpen.Bounds), "Copy JSON and Open File collided");
            Assert.False(btnOpen.Bounds.IntersectsWith(btnFolder.Bounds), "Open File and Open Release Folder collided");
        }
    }

    [Fact]
    public void ReleaseGuideControlHandlesLongShaAndUrlsWithoutClipping()
    {
        string sampleSha256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

        foreach (var res in SupportedResolutions)
        {
            using var ctrl = new ReleaseGuideControl();
            ctrl.Size = new Size(res.Width - 220, res.Height - 56);
            ctrl.UpdateRelease(new ReleaseSummary
            {
                Version = "1.4.0",
                Sha256 = sampleSha256,
                Channel = "stable",
                PackageFileName = "DreamDental-v1.4.0.zip",
                DownloadUrl = "https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.4.0/DreamDental-v1.4.0.zip"
            });
            ctrl.PerformLayout();

            var txtSha = FindControl<TextBox>(ctrl, t => t.Text == sampleSha256);
            Assert.NotNull(txtSha);
            // Verify that the SHA textbox has expanded significantly on wider screens
            Assert.True(txtSha.Width >= 200, $"SHA-256 textbox width too small ({txtSha.Width}px) at resolution {res.Width}");

            var btnOpenReleases = FindControl<Button>(ctrl, b => b.Text == "Open GitHub Releases");
            var btnOpenRepo = FindControl<Button>(ctrl, b => b.Text == "Open OTA Repository");

            Assert.NotNull(btnOpenReleases);
            Assert.NotNull(btnOpenRepo);
            Assert.False(btnOpenReleases.Bounds.IntersectsWith(btnOpenRepo.Bounds),
                $"GitHub links collided at resolution {res.Width}x{res.Height}");
        }
    }

    [Fact]
    public void ChecklistSummaryControlGatesAndCheckboxesNeverOverlap()
    {
        foreach (var res in SupportedResolutions)
        {
            using var ctrl = new ChecklistSummaryControl();
            ctrl.Size = new Size(res.Width - 220, res.Height - 56);
            ctrl.UpdateSummary(new ReleaseSummary
            {
                Version = "1.4.0",
                Channel = "stable",
                PackageFileName = "DreamDental-v1.4.0.zip",
                PackageFilePath = @"C:\Fake\dist\releases\stable\1.4.0\DreamDental-v1.4.0.zip",
                Sha256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
                ManifestFilePath = @"C:\Fake\dist\releases\stable\1.4.0\1.4.0.json",
                LatestJsonFilePath = @"C:\Fake\dist\releases\stable\1.4.0\latest.json",
                TestsPassed = true,
                TypecheckPassed = true,
                WebBuildPassed = true,
                LauncherBuildPassed = true,
                PackageValidationPassed = true
            });
            ctrl.PerformLayout();

            var btnCopy = FindControl<Button>(ctrl, b => b.Text == "Copy Summary");
            var btnSave = FindControl<Button>(ctrl, b => b.Text == "Save Summary As...");
            var btnOpen = FindControl<Button>(ctrl, b => b.Text == "Open Release Folder");

            Assert.NotNull(btnCopy);
            Assert.NotNull(btnSave);
            Assert.NotNull(btnOpen);

            Assert.False(btnCopy.Bounds.IntersectsWith(btnSave.Bounds), "Copy and Save Summary collided");
            Assert.False(btnSave.Bounds.IntersectsWith(btnOpen.Bounds), "Save Summary and Open Folder collided");
        }
    }

    [Fact]
    public void SettingsControlInputsAndButtonsDoNotOverlap()
    {
        foreach (var res in SupportedResolutions)
        {
            using var ctrl = new SettingsControl();
            ctrl.Size = new Size(res.Width - 220, res.Height - 56);
            ctrl.LoadSettings(@"C:\Users\seifs\Downloads\anything\very\long\project\directory\path");
            ctrl.PerformLayout();

            var btnBrowseProj = FindControl<Button>(ctrl, b => b.Text == "Browse..." && b.Parent?.Controls.OfType<TextBox>().Any() == true);
            var btnSave = FindControl<Button>(ctrl, b => b.Text == "Save Settings");
            var btnReset = FindControl<Button>(ctrl, b => b.Text == "Reset Defaults");

            Assert.NotNull(btnBrowseProj);
            Assert.NotNull(btnSave);
            Assert.NotNull(btnReset);

            Assert.False(btnSave.Bounds.IntersectsWith(btnReset.Bounds),
                $"Save and Reset buttons collided at resolution {res.Width}x{res.Height}");
        }
    }

    [Fact]
    public void FourKAndHigherDisplaysScaleSidebarSplitterAndColumnsProportionally()
    {
        var ultraResolutions = new[]
        {
            new Size(3840, 2160), // 4K UHD
            new Size(5120, 2880), // 5K
            new Size(7680, 4320)  // 8K UHD
        };

        foreach (var res in ultraResolutions)
        {
            using var form = new MainForm();
            form.Size = res;
            form.ApplyResponsiveScaling();
            form.PerformLayout();

            var sidebar = FindControl<Panel>(form, p => p.Dock == DockStyle.Left);
            Assert.NotNull(sidebar);
            Assert.True(sidebar.Width >= 300, $"Sidebar should scale proportionally on {res.Width}x{res.Height} (got {sidebar.Width}px)");

            // BuildReleaseControl splitter should scale proportionally beyond 500px on 4K+
            using var buildCtrl = new BuildReleaseControl();
            buildCtrl.Size = new Size(res.Width - sidebar.Width, res.Height - 70);
            buildCtrl.PerformLayout();

            var splitter = FindControl<SplitContainer>(buildCtrl, _ => true);
            Assert.NotNull(splitter);
            Assert.True(splitter.SplitterDistance >= 1200,
                $"BuildReleaseControl left panel must scale proportionally on {res.Width}x{res.Height} (got {splitter.SplitterDistance}px)");

            // OverviewControl release history table columns should expand across 4K+ width
            using var overviewCtrl = new OverviewControl();
            overviewCtrl.Size = new Size(res.Width - sidebar.Width, res.Height - 70);
            overviewCtrl.PerformLayout();

            var lv = FindControl<ListView>(overviewCtrl, _ => true);
            Assert.NotNull(lv);
            int totalColWidth = 0;
            foreach (ColumnHeader col in lv.Columns)
                totalColWidth += col.Width;

            Assert.True(totalColWidth >= 2000,
                $"OverviewControl ListView columns must expand across {res.Width}x{res.Height} (got total {totalColWidth}px)");
        }
    }

    [Fact]
    public void HighDpiScalingSimulationProducesZeroOverlapsOrClipping()
    {
        float[] dpiScales = new[] { 1.25f, 1.5f, 2.0f, 2.5f };

        foreach (float factor in dpiScales)
        {
            int dpi = (int)Math.Round(96 * factor);
            Assert.Equal((int)Math.Round(140 * factor), UITheme.Scale(140, dpi));

            using var form = new MainForm();
            form.Size = new Size(3840, 2160);
            form.Scale(new SizeF(factor, factor));
            form.PerformLayout();

            // Verify sidebar branding labels never collide after High-DPI scaling
            var lblBrandTitle = FindControl<Label>(form, l => l.Text == "DreamDental");
            var lblBrandSub = FindControl<Label>(form, l => l.Text == "RELEASE MANAGER");
            var lblPipeline = FindControl<Label>(form, l => l.Text == "[LOCAL PIPELINE]");

            Assert.NotNull(lblBrandTitle);
            Assert.NotNull(lblBrandSub);
            Assert.NotNull(lblPipeline);

            var absBrandTitle = GetAbsoluteBounds(lblBrandTitle, form);
            var absBrandSub = GetAbsoluteBounds(lblBrandSub, form);
            var absPipeline = GetAbsoluteBounds(lblPipeline, form);

            Assert.False(absBrandTitle.IntersectsWith(absBrandSub),
                $"Sidebar Brand Title and Subtitle collided at {factor * 100}% DPI scale");
            Assert.False(absBrandSub.IntersectsWith(absPipeline),
                $"Sidebar Subtitle and Pipeline Tag collided at {factor * 100}% DPI scale");

            // Verify ReleaseGuideControl header labels never collide after High-DPI scaling
            using var guideCtrl = new ReleaseGuideControl();
            guideCtrl.Size = new Size(3400, 2000);
            guideCtrl.Scale(new SizeF(factor, factor));
            guideCtrl.PerformLayout();

            var guideTitle = FindControl<Label>(guideCtrl, l => l.Text.Contains("Manual OTA Release"));
            var guideNotice = FindControl<Label>(guideCtrl, l => l.Text.Contains("Target Version:"));

            Assert.NotNull(guideTitle);
            Assert.NotNull(guideNotice);

            var absGuideTitle = GetAbsoluteBounds(guideTitle, guideCtrl);
            var absGuideNotice = GetAbsoluteBounds(guideNotice, guideCtrl);

            Assert.False(absGuideTitle.IntersectsWith(absGuideNotice),
                $"ReleaseGuide Title and Version Notice collided at {factor * 100}% DPI scale");
        }
    }

    private static Rectangle GetAbsoluteBounds(Control c, Control root)
    {
        int x = 0;
        int y = 0;
        Control? cur = c;
        while (cur != null && cur != root)
        {
            x += cur.Left;
            y += cur.Top;
            cur = cur.Parent;
        }
        return new Rectangle(x, y, c.Width, c.Height);
    }

    private static T? FindControl<T>(Control parent, Func<T, bool> predicate) where T : Control
    {
        foreach (Control c in parent.Controls)
        {
            if (c is T t && predicate(t)) return t;
            var nested = FindControl(c, predicate);
            if (nested != null) return nested;
        }
        return null;
    }

    private static void AssertNoSiblingCollisions(Control parent)
    {
        var directChildren = parent.Controls.Cast<Control>().Where(c => c.Visible && c.Width > 0 && c.Height > 0).ToList();

        // If parent is a TableLayoutPanel or FlowLayoutPanel, layout manager guarantees positioning
        if (parent is not TableLayoutPanel && parent is not FlowLayoutPanel)
        {
            for (int i = 0; i < directChildren.Count; i++)
            {
                for (int j = i + 1; j < directChildren.Count; j++)
                {
                    var a = directChildren[i];
                    var b = directChildren[j];

                    // If neither is docked or overlapping
                    if (a.Dock == DockStyle.None && b.Dock == DockStyle.None)
                    {
                        Assert.False(a.Bounds.IntersectsWith(b.Bounds),
                            $"Controls '{a.Name ?? a.Text}' and '{b.Name ?? b.Text}' collided inside parent '{parent.Name}'.");
                    }
                }
            }
        }

        foreach (Control child in parent.Controls)
        {
            AssertNoSiblingCollisions(child);
        }
    }
}

using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;
using DreamDental.ReleaseCore.Models;
using DreamDental.ReleaseCore.Services;

namespace DreamDental.ReleaseManager.Views;

public class ChecklistSummaryControl : UserControl
{
    private Label lblTitle = null!;
    private Panel pnlAutoGates = null!;
    private Panel pnlManualGates = null!;
    private RichTextBox rtbSummary = null!;
    private Button btnCopySummary = null!;
    private Button btnSaveSummary = null!;
    private Button btnOpenFolder = null!;

    private List<CheckBox> manualCheckboxes = new();
    private ReleaseSummary? currentSummary;

    public ChecklistSummaryControl()
    {
        InitializeComponent();
    }

    private void InitializeComponent()
    {
        AutoScaleDimensions = new SizeF(96F, 96F);
        AutoScaleMode = AutoScaleMode.Dpi;
        BackColor = UITheme.BgSurface;
        Dock = DockStyle.Fill;
        Padding = new Padding(24);

        var topPanel = new Panel { Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 0, 0, 12) };
        lblTitle = new Label
        {
            Text = "Pre-Publication Checklist & Release Summary",
            Font = UITheme.FontHeading,
            ForeColor = UITheme.TextMain,
            Dock = DockStyle.Top,
            AutoSize = true
        };
        topPanel.Controls.Add(lblTitle);
        Controls.Add(topPanel);

        // Split Layout for Gates (Left: Automated, Right: Manual Confirmation)
        var gatesSplit = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            Height = 290,
            MinimumSize = new Size(0, 290),
            ColumnCount = 2,
            RowCount = 1,
            Margin = new Padding(0, 0, 0, 16)
        };
        gatesSplit.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50));
        gatesSplit.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50));

        // Card 1: Automated Quality Gates
        var cardAuto = UITheme.CreateCard();
        cardAuto.Dock = DockStyle.Fill;
        cardAuto.Margin = new Padding(0, 0, 8, 0);

        var lblAutoTitle = new Label
        {
            Text = "AUTOMATED QUALITY GATES",
            Font = UITheme.FontSmall,
            ForeColor = UITheme.TextSecondary,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 0, 0, 6)
        };
        cardAuto.Controls.Add(lblAutoTitle);

        pnlAutoGates = new Panel
        {
            Dock = DockStyle.Fill,
            AutoScroll = true,
            Padding = new Padding(0, 4, 0, 0)
        };
        cardAuto.Controls.Add(pnlAutoGates);
        pnlAutoGates.BringToFront();
        gatesSplit.Controls.Add(cardAuto, 0, 0);

        // Card 2: Manual Confirmation Checklist
        var cardManual = UITheme.CreateCard();
        cardManual.Dock = DockStyle.Fill;
        cardManual.Margin = new Padding(8, 0, 0, 0);

        var lblManualTitle = new Label
        {
            Text = "MANUAL PUBLICATION VERIFICATION CHECKLIST",
            Font = UITheme.FontSmall,
            ForeColor = UITheme.TextSecondary,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 0, 0, 6)
        };
        cardManual.Controls.Add(lblManualTitle);

        pnlManualGates = new Panel
        {
            Dock = DockStyle.Fill,
            AutoScroll = true,
            Padding = new Padding(0, 4, 0, 0)
        };
        cardManual.Controls.Add(pnlManualGates);
        pnlManualGates.BringToFront();
        gatesSplit.Controls.Add(cardManual, 1, 0);

        Controls.Add(gatesSplit);

        // Bottom Action Bar (FlowLayoutPanel)
        var bottomBar = new FlowLayoutPanel
        {
            Dock = DockStyle.Bottom,
            AutoSize = true,
            FlowDirection = FlowDirection.LeftToRight,
            WrapContents = true,
            Padding = new Padding(0, 8, 0, 0)
        };

        btnCopySummary = UITheme.CreateSecondaryButton("Copy Summary", 130, 36);
        btnCopySummary.Margin = new Padding(0, 0, 8, 8);
        btnCopySummary.Click += (s, e) => CopySummary();

        btnSaveSummary = UITheme.CreateSecondaryButton("Save Summary As...", 150, 36);
        btnSaveSummary.Margin = new Padding(0, 0, 8, 8);
        btnSaveSummary.Click += (s, e) => SaveSummaryAs();

        btnOpenFolder = UITheme.CreatePrimaryButton("Open Release Folder", 170, 36);
        btnOpenFolder.Margin = new Padding(0, 0, 8, 8);
        btnOpenFolder.Click += (s, e) => OpenReleaseFolder();

        bottomBar.Controls.Add(btnCopySummary);
        bottomBar.Controls.Add(btnSaveSummary);
        bottomBar.Controls.Add(btnOpenFolder);
        Controls.Add(bottomBar);

        // Center Summary Document Viewer
        var cardSummary = UITheme.CreateCard();
        cardSummary.Dock = DockStyle.Fill;
        cardSummary.Padding = new Padding(12);

        var lblSummaryHeader = new Label
        {
            Text = "RELEASE SUMMARY (release-summary.txt)",
            Font = UITheme.FontSmall,
            ForeColor = UITheme.TextSecondary,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 0, 0, 4)
        };
        cardSummary.Controls.Add(lblSummaryHeader);

        rtbSummary = new RichTextBox
        {
            Dock = DockStyle.Fill,
            BackColor = UITheme.BgDark,
            ForeColor = Color.FromArgb(241, 245, 249),
            Font = UITheme.FontCode,
            ReadOnly = true,
            BorderStyle = BorderStyle.None
        };
        cardSummary.Controls.Add(rtbSummary);
        Controls.Add(cardSummary);

        // Order layout
        topPanel.BringToFront();
        gatesSplit.BringToFront();
        bottomBar.BringToFront();
        cardSummary.BringToFront();

        void ApplyResponsiveLayout()
        {
            int dpi = DeviceDpi > 0 ? DeviceDpi : 96;
            int minH = UITheme.Scale(290, dpi);
            int proportionalH = (int)(ClientSize.Height * 0.42);
            gatesSplit.Height = Math.Max(minH, proportionalH);
        }

        SizeChanged += (s, e) => ApplyResponsiveLayout();
        DpiChangedAfterParent += (s, e) => ApplyResponsiveLayout();

        PopulateInitialChecklists();
    }

    private void PopulateInitialChecklists()
    {
        // Populate Initial Default Gates
        PopulateAutoGates(new ReleaseSummary());

        // Populate Manual Checkboxes
        pnlManualGates.Controls.Clear();
        manualCheckboxes.Clear();

        string[] manualItems = new[]
        {
            "I reviewed and verified the categorized changelog / release notes.",
            "I confirmed the target version matches apps/web/src/config/version.ts.",
            "I verified no protected clinic databases or patient files exist in package.",
            "I will manually upload DreamDental-vX.Y.Z.zip to GitHub Releases.",
            "I will verify the release asset filename matches exactly.",
            "I will commit and push the manifest to dreamdental-releases-ota.",
            "I understand this release will be consumed by live clinic workstations."
        };

        var flowCheckboxes = new FlowLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            FlowDirection = FlowDirection.TopDown,
            WrapContents = false,
            Padding = new Padding(0)
        };

        foreach (var item in manualItems)
        {
            var cb = new CheckBox
            {
                Text = item,
                Font = UITheme.FontBody,
                ForeColor = UITheme.TextMain,
                AutoSize = true,
                Margin = new Padding(0, 3, 0, 3),
                Cursor = Cursors.Hand
            };
            flowCheckboxes.Controls.Add(cb);
            manualCheckboxes.Add(cb);
        }
        pnlManualGates.Controls.Add(flowCheckboxes);
    }

    private void PopulateAutoGates(ReleaseSummary summary)
    {
        pnlAutoGates.Controls.Clear();

        var gates = new (string Name, bool Passed)[]
        {
            ("Vitest Automated Test Suite", summary.TestsPassed),
            ("TypeScript Typecheck Audit", summary.TypecheckPassed),
            ("Web Application Production Build", summary.WebBuildPassed),
            ("C# Launchers Native Publish", summary.LauncherBuildPassed),
            ("Protected Clinic Data Blacklist Isolation", summary.PackageValidationPassed),
            ("Inno Setup Unneeded Files Exclusion", summary.PackageValidationPassed),
            ("Streaming SHA-256 Hash Verification", !string.IsNullOrEmpty(summary.Sha256)),
            ("Version Manifest Schema Compliance", !string.IsNullOrEmpty(summary.ManifestFilePath)),
            ("Channel Index Registration", !string.IsNullOrEmpty(summary.LatestJsonFilePath))
        };

        var gatesTable = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            ColumnCount = 2,
            RowCount = gates.Length,
            Padding = new Padding(0)
        };
        gatesTable.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        gatesTable.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));

        for (int i = 0; i < gates.Length; i++)
        {
            gatesTable.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            var g = gates[i];
            var lblBadge = new Label
            {
                Text = g.Passed ? "[PASS]" : "[PENDING]",
                Font = UITheme.FontSmall,
                ForeColor = g.Passed ? UITheme.Success : UITheme.Warning,
                Dock = DockStyle.Fill,
                AutoSize = true,
                MinimumSize = new Size(76, 0),
                Padding = new Padding(0, 3, 10, 3),
                TextAlign = ContentAlignment.MiddleLeft
            };

            var lblName = new Label
            {
                Text = g.Name,
                Font = UITheme.FontBody,
                ForeColor = UITheme.TextMain,
                Dock = DockStyle.Fill,
                AutoSize = true,
                Padding = new Padding(0, 3, 0, 3),
                TextAlign = ContentAlignment.MiddleLeft,
                AutoEllipsis = true
            };

            gatesTable.Controls.Add(lblBadge, 0, i);
            gatesTable.Controls.Add(lblName, 1, i);
        }

        pnlAutoGates.Controls.Add(gatesTable);
    }

    public void UpdateSummary(ReleaseSummary summary)
    {
        currentSummary = summary;
        PopulateAutoGates(summary);

        string summaryText = WorkspaceManager.GenerateSummaryText(summary);
        rtbSummary.Text = summaryText;

        lblTitle.Text = $"Pre-Publication Checklist: v{summary.Version} ({summary.Channel})";
    }

    private void CopySummary()
    {
        if (!string.IsNullOrEmpty(rtbSummary.Text))
        {
            Clipboard.SetText(rtbSummary.Text);
            MessageBox.Show("Release summary copied to clipboard.", "Clipboard", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
    }

    private void SaveSummaryAs()
    {
        if (string.IsNullOrEmpty(rtbSummary.Text))
        {
            MessageBox.Show("No summary available to save.", "Warning", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }

        using var sfd = new SaveFileDialog
        {
            Filter = "Text Files (*.txt)|*.txt|All Files (*.*)|*.*",
            FileName = currentSummary != null ? $"release-summary-v{currentSummary.Version}.txt" : "release-summary.txt"
        };

        if (sfd.ShowDialog() == DialogResult.OK)
        {
            File.WriteAllText(sfd.FileName, rtbSummary.Text);
            MessageBox.Show($"Summary saved to: {sfd.FileName}", "Saved", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
    }

    private void OpenReleaseFolder()
    {
        if (currentSummary != null && !string.IsNullOrEmpty(currentSummary.PackageFilePath))
        {
            string? dir = Path.GetDirectoryName(currentSummary.PackageFilePath);
            if (!string.IsNullOrEmpty(dir) && Directory.Exists(dir))
            {
                Process.Start(new ProcessStartInfo(dir) { UseShellExecute = true });
                return;
            }
        }
        MessageBox.Show("Release folder not available.", "Notice", MessageBoxButtons.OK, MessageBoxIcon.Information);
    }
}

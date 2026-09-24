using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;
using DreamDental.ReleaseCore.Models;

namespace DreamDental.ReleaseManager.Views;

public class ReleaseGuideControl : UserControl
{
    private Label lblTitle = null!;
    private Label lblVersionNotice = null!;
    private TextBox txtTag = null!;
    private TextBox txtTitle = null!;
    private TextBox txtAsset = null!;
    private TextBox txtSha256 = null!;
    private TextBox txtGitCmds = null!;

    private string currentVersion = "1.4.0";
    private string currentSha256 = string.Empty;
    private string currentChannel = "stable";

    public ReleaseGuideControl()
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
            RowCount = 3,
            Padding = new Padding(24)
        };
        mainLayout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));

        // Header Panel (TableLayoutPanel so title and subtitle never collide at 200%-300% DPI)
        var headerPanel = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            ColumnCount = 1,
            RowCount = 2,
            Padding = new Padding(0, 0, 0, 12)
        };
        headerPanel.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        headerPanel.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        headerPanel.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        lblTitle = new Label
        {
            Text = "Manual OTA Release Publication Guide",
            Font = UITheme.FontHeading,
            ForeColor = UITheme.TextMain,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 0, 0, 4)
        };

        lblVersionNotice = new Label
        {
            Text = "Target Version: v1.4.0 (stable) | Public OTA Repository: sef222/dreamdental-releases-ota",
            Font = UITheme.FontBody,
            ForeColor = UITheme.TextSecondary,
            Dock = DockStyle.Top,
            AutoSize = true
        };

        headerPanel.Controls.Add(lblTitle, 0, 0);
        headerPanel.Controls.Add(lblVersionNotice, 0, 1);
        mainLayout.Controls.Add(headerPanel);

        // Card 1: Quick Copy Helpers
        var cardHelpers = UITheme.CreateCard();
        cardHelpers.Dock = DockStyle.Top;
        cardHelpers.AutoSize = true;
        cardHelpers.Margin = new Padding(0, 0, 0, 16);

        var lblHelpersTitle = new Label
        {
            Text = "QUICK RELEASE ATTRIBUTES & CLIPBOARD HELPERS",
            Font = UITheme.FontSmall,
            ForeColor = UITheme.TextSecondary,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 0, 0, 6)
        };
        cardHelpers.Controls.Add(lblHelpersTitle);

        var pnlHelpersRows = new Panel { Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 4, 0, 8) };
        AddCopyRow(pnlHelpersRows, "Release Tag:", ref txtTag, $"v{currentVersion}");
        AddCopyRow(pnlHelpersRows, "Release Title:", ref txtTitle, $"DreamDental v{currentVersion}");
        AddCopyRow(pnlHelpersRows, "Asset Filename:", ref txtAsset, $"DreamDental-v{currentVersion}.zip");
        AddCopyRow(pnlHelpersRows, "SHA-256 Hash:", ref txtSha256, currentSha256);
        cardHelpers.Controls.Add(pnlHelpersRows);
        pnlHelpersRows.BringToFront();

        // Buttons for GitHub links
        var linkFlow = new FlowLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            FlowDirection = FlowDirection.LeftToRight,
            WrapContents = true,
            Padding = new Padding(0, 4, 0, 4)
        };

        var btnOpenReleases = UITheme.CreatePrimaryButton("Open GitHub Releases", 175, 34);
        btnOpenReleases.Margin = new Padding(0, 0, 8, 8);
        btnOpenReleases.Click += (s, e) => OpenUrl("https://github.com/sef222/dreamdental-releases-ota/releases");

        var btnOpenRepo = UITheme.CreateSecondaryButton("Open OTA Repository", 165, 34);
        btnOpenRepo.Margin = new Padding(0, 0, 8, 8);
        btnOpenRepo.Click += (s, e) => OpenUrl("https://github.com/sef222/dreamdental-releases-ota");

        linkFlow.Controls.Add(btnOpenReleases);
        linkFlow.Controls.Add(btnOpenRepo);
        cardHelpers.Controls.Add(linkFlow);
        linkFlow.BringToFront();

        mainLayout.Controls.Add(cardHelpers);

        // Card 2: Step-by-Step Publication Workflow
        var cardWorkflow = UITheme.CreateCard();
        cardWorkflow.Dock = DockStyle.Top;
        cardWorkflow.AutoSize = true;
        cardWorkflow.Margin = new Padding(0, 0, 0, 16);

        var lblWorkflowTitle = new Label
        {
            Text = "LOCKED 13-STEP PUBLICATION WORKFLOW",
            Font = UITheme.FontSmall,
            ForeColor = UITheme.TextSecondary,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 0, 0, 6)
        };
        cardWorkflow.Controls.Add(lblWorkflowTitle);

        var pnlSteps = new Panel { Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 4, 0, 8) };
        AddStepItem(pnlSteps, "[AUTO]", "Step 1: Local Preflight, Tests & Typecheck", "Automated in Release Manager Build tab (Vitest, bun run typecheck).");
        AddStepItem(pnlSteps, "[AUTO]", "Step 2: Local Production Build & Publish", "Automated in Release Manager (bun run build, dotnet publish win-x64 native).");
        AddStepItem(pnlSteps, "[AUTO]", "Step 3: Staging, Security Whitelist & Blacklist Audit", "Automated in Release Manager (guarantees zero clinic data and zero debug files).");
        AddStepItem(pnlSteps, "[AUTO]", "Step 4: Package Compression & SHA-256 Calculation", "Automated in Release Manager (creates DreamDental-vX.Y.Z.zip and computes streaming SHA-256).");
        AddStepItem(pnlSteps, "[AUTO]", "Step 5: Manifest & Channel Index Generation", "Automated in Release Manager (writes <version>.json and latest.json).");

        AddStepItem(pnlSteps, "[MANUAL]", "Step 6: Open OTA Repository on GitHub", "Navigate to https://github.com/sef222/dreamdental-releases-ota in your web browser.");
        AddStepItem(pnlSteps, "[MANUAL]", "Step 7: Draft a New GitHub Release", "Click 'Draft a new release'. Do not commit the zip to git.");
        AddStepItem(pnlSteps, "[MANUAL]", "Step 8: Set Release Tag & Target", "Set tag to vX.Y.Z, create new tag on publish, target: main.");
        AddStepItem(pnlSteps, "[MANUAL]", "Step 9: Set Release Title & Notes", "Title: DreamDental vX.Y.Z. Paste the categorized changelog into the description.");
        AddStepItem(pnlSteps, "[MANUAL]", "Step 10: Attach Binary ZIP Asset", "Drag and drop DreamDental-vX.Y.Z.zip into the asset box. Do NOT attach anything else.");
        AddStepItem(pnlSteps, "[MANUAL]", "Step 11: Publish the Release", "Click 'Publish release'. Verify the asset download link becomes public.");
        AddStepItem(pnlSteps, "[MANUAL]", "Step 12: Copy Manifests to OTA Repo Clone", "Copy <version>.json to <channel>/ and latest.json to <channel>/latest.json in your local dreamdental-releases-ota repo.");
        AddStepItem(pnlSteps, "[MANUAL]", "Step 13: Commit and Push Manifests", "Commit the new JSON manifest and latest.json index, then push to origin main.");
        cardWorkflow.Controls.Add(pnlSteps);
        pnlSteps.BringToFront();

        // Git commands box
        var lblGitTitle = new Label
        {
            Text = "Git commands for Step 13 (in your local dreamdental-releases-ota clone):",
            Font = UITheme.FontBodyBold,
            ForeColor = UITheme.TextMain,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 4, 0, 4)
        };
        cardWorkflow.Controls.Add(lblGitTitle);
        lblGitTitle.BringToFront();

        txtGitCmds = new TextBox
        {
            Dock = DockStyle.Top,
            Height = 76,
            MinimumSize = new Size(0, 76),
            Multiline = true,
            ReadOnly = true,
            Font = UITheme.FontCode,
            BackColor = UITheme.BgSurface
        };
        UpdateGitCommands();
        cardWorkflow.Controls.Add(txtGitCmds);
        txtGitCmds.BringToFront();

        var btnCopyGitFlow = new FlowLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            FlowDirection = FlowDirection.LeftToRight,
            Padding = new Padding(0, 6, 0, 8)
        };
        var btnCopyGit = UITheme.CreateSecondaryButton("Copy Git Commands", 160, 30);
        btnCopyGit.Click += (s, e) => { Clipboard.SetText(txtGitCmds.Text); MessageBox.Show("Git commands copied.", "Clipboard", MessageBoxButtons.OK, MessageBoxIcon.Information); };
        btnCopyGitFlow.Controls.Add(btnCopyGit);
        cardWorkflow.Controls.Add(btnCopyGitFlow);
        btnCopyGitFlow.BringToFront();

        mainLayout.Controls.Add(cardWorkflow);

        Controls.Add(mainLayout);
    }

    private void AddCopyRow(Panel parent, string label, ref TextBox tb, string defaultValue)
    {
        var rowTable = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            MinimumSize = new Size(0, 32),
            ColumnCount = 3,
            RowCount = 1,
            Padding = new Padding(0, 2, 0, 2)
        };
        rowTable.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        rowTable.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        rowTable.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        rowTable.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        var lbl = new Label
        {
            Text = label,
            Font = UITheme.FontBodyBold,
            ForeColor = UITheme.TextMain,
            Dock = DockStyle.Fill,
            AutoSize = true,
            MinimumSize = new Size(135, 0),
            Padding = new Padding(0, 0, 8, 0),
            TextAlign = ContentAlignment.MiddleLeft
        };

        tb = new TextBox
        {
            Text = defaultValue,
            Font = UITheme.FontCode,
            Dock = DockStyle.Fill,
            ReadOnly = true,
            BackColor = Color.White
        };

        var btnCopy = UITheme.CreateSecondaryButton("Copy", 64, 24);
        btnCopy.Margin = new Padding(6, 0, 0, 0);
        btnCopy.Anchor = AnchorStyles.Right;
        string currentLbl = label;
        var currentBox = tb;
        btnCopy.Click += (s, e) =>
        {
            if (!string.IsNullOrEmpty(currentBox.Text))
            {
                Clipboard.SetText(currentBox.Text);
                MessageBox.Show($"{currentLbl} copied to clipboard.", "Clipboard", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
        };

        rowTable.Controls.Add(lbl, 0, 0);
        rowTable.Controls.Add(tb, 1, 0);
        rowTable.Controls.Add(btnCopy, 2, 0);

        parent.Controls.Add(rowTable);
        rowTable.BringToFront();
    }

    private void AddStepItem(Panel parent, string badge, string title, string description)
    {
        bool isAuto = badge == "[AUTO]";
        var stepTable = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            ColumnCount = 2,
            RowCount = 1,
            Padding = new Padding(0, 3, 0, 3)
        };
        stepTable.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        stepTable.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        stepTable.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        var lblBadge = new Label
        {
            Text = badge,
            Font = UITheme.FontSmall,
            ForeColor = isAuto ? UITheme.Success : UITheme.Primary,
            Dock = DockStyle.Top,
            AutoSize = true,
            MinimumSize = new Size(76, 0),
            Padding = new Padding(0, 0, 8, 0),
            TextAlign = ContentAlignment.MiddleLeft
        };

        var textPanel = new Panel { Dock = DockStyle.Top, AutoSize = true };
        var lblStepTitle = new Label
        {
            Text = title,
            Font = UITheme.FontBodyBold,
            ForeColor = UITheme.TextMain,
            Dock = DockStyle.Top,
            AutoSize = true
        };

        var lblStepDesc = new Label
        {
            Text = description,
            Font = UITheme.FontSmall,
            ForeColor = UITheme.TextSecondary,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 2, 0, 4)
        };

        textPanel.Controls.Add(lblStepDesc);
        textPanel.Controls.Add(lblStepTitle);
        lblStepTitle.BringToFront();

        stepTable.Controls.Add(lblBadge, 0, 0);
        stepTable.Controls.Add(textPanel, 1, 0);

        parent.Controls.Add(stepTable);
        stepTable.BringToFront();
    }

    public void UpdateRelease(ReleaseSummary summary)
    {
        currentVersion = summary.Version;
        currentSha256 = summary.Sha256;
        currentChannel = summary.Channel;

        txtTag.Text = $"v{summary.Version}";
        txtTitle.Text = $"DreamDental v{summary.Version}";
        txtAsset.Text = summary.PackageFileName;
        txtSha256.Text = summary.Sha256;

        lblVersionNotice.Text = $"Target Version: v{summary.Version} ({summary.Channel}) | Public OTA Repository: sef222/dreamdental-releases-ota";
        UpdateGitCommands();
    }

    private void UpdateGitCommands()
    {
        txtGitCmds.Text =
            $"git pull origin main{Environment.NewLine}" +
            $"git add {currentChannel}/{currentVersion}.json {currentChannel}/latest.json{Environment.NewLine}" +
            $"git commit -m \"release: v{currentVersion} manifest ({currentChannel})\"{Environment.NewLine}" +
            $"git push origin main";
    }

    private void OpenUrl(string url)
    {
        try
        {
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }
        catch (Exception ex)
        {
            MessageBox.Show($"Failed to open URL: {ex.Message}", "Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}

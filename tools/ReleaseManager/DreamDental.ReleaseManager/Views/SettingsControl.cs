using System.Drawing;
using System.Windows.Forms;
using DreamDental.ReleaseCore.Models;
using DreamDental.ReleaseCore.Services;

namespace DreamDental.ReleaseManager.Views;

public class SettingsControl : UserControl
{
    private TextBox txtProjectDir = null!;
    private TextBox txtOutputDir = null!;
    private TextBox txtOtaUrl = null!;
    private ComboBox cmbDefaultChannel = null!;
    private CheckBox cbCleanStaging = null!;
    private CheckBox cbRequireCleanTree = null!;
    private Button btnSave = null!;
    private Button btnReset = null!;

    public event Action<AppSettings>? SettingsChanged;

    private AppSettings settings = new();

    public SettingsControl()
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
            RowCount = 2,
            Padding = new Padding(24)
        };
        mainLayout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));

        // Header Panel
        var headerPanel = new Panel { Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 0, 0, 12) };
        var lblTitle = new Label
        {
            Text = "Release Manager Settings",
            Font = UITheme.FontHeading,
            ForeColor = UITheme.TextMain,
            Dock = DockStyle.Top,
            AutoSize = true
        };
        headerPanel.Controls.Add(lblTitle);
        mainLayout.Controls.Add(headerPanel);

        // Settings Card
        var card = UITheme.CreateCard();
        card.Dock = DockStyle.Top;
        card.AutoSize = true;
        card.Margin = new Padding(0, 0, 0, 16);

        var settingsLayout = new Panel { Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0) };

        // 1. Project Directory
        var lblProj = new Label { Text = "DreamDental Repository Root Directory:", Font = UITheme.FontBodyBold, ForeColor = UITheme.TextMain, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 0, 0, 4), TextAlign = ContentAlignment.MiddleLeft };
        var projTable = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            MinimumSize = new Size(0, 32),
            ColumnCount = 2,
            RowCount = 1,
            Padding = new Padding(0, 0, 0, 8)
        };
        projTable.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        projTable.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        projTable.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        txtProjectDir = new TextBox { Dock = DockStyle.Fill, Font = UITheme.FontBody };
        var btnBrowseProj = UITheme.CreateSecondaryButton("Browse...", 90, 26);
        btnBrowseProj.Margin = new Padding(6, 0, 0, 0);
        btnBrowseProj.Anchor = AnchorStyles.Right;
        btnBrowseProj.Click += (s, e) => BrowseFolder(txtProjectDir, "Select Repository Root Directory");
        projTable.Controls.Add(txtProjectDir, 0, 0);
        projTable.Controls.Add(btnBrowseProj, 1, 0);

        settingsLayout.Controls.Add(projTable);
        settingsLayout.Controls.Add(lblProj);
        lblProj.BringToFront();
        projTable.BringToFront();

        // 2. Output Base Directory
        var lblOut = new Label { Text = "Release Workspace Output Directory (dist/releases):", Font = UITheme.FontBodyBold, ForeColor = UITheme.TextMain, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 6, 0, 4), TextAlign = ContentAlignment.MiddleLeft };
        var outTable = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            MinimumSize = new Size(0, 32),
            ColumnCount = 2,
            RowCount = 1,
            Padding = new Padding(0, 0, 0, 8)
        };
        outTable.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
        outTable.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        outTable.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        txtOutputDir = new TextBox { Dock = DockStyle.Fill, Font = UITheme.FontBody };
        var btnBrowseOut = UITheme.CreateSecondaryButton("Browse...", 90, 26);
        btnBrowseOut.Margin = new Padding(6, 0, 0, 0);
        btnBrowseOut.Anchor = AnchorStyles.Right;
        btnBrowseOut.Click += (s, e) => BrowseFolder(txtOutputDir, "Select Output Directory");
        outTable.Controls.Add(txtOutputDir, 0, 0);
        outTable.Controls.Add(btnBrowseOut, 1, 0);

        settingsLayout.Controls.Add(outTable);
        settingsLayout.Controls.Add(lblOut);
        lblOut.BringToFront();
        outTable.BringToFront();

        // 3. Public OTA Repository URL
        var lblOta = new Label { Text = "Public OTA GitHub Repository URL:", Font = UITheme.FontBodyBold, ForeColor = UITheme.TextMain, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 6, 0, 4), TextAlign = ContentAlignment.MiddleLeft };
        txtOtaUrl = new TextBox { Dock = DockStyle.Top, Font = UITheme.FontBody };

        settingsLayout.Controls.Add(txtOtaUrl);
        settingsLayout.Controls.Add(lblOta);
        lblOta.BringToFront();
        txtOtaUrl.BringToFront();

        // 4. Default Channel
        var lblChan = new Label { Text = "Default Release Channel:", Font = UITheme.FontBodyBold, ForeColor = UITheme.TextMain, Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 8, 0, 4), TextAlign = ContentAlignment.MiddleLeft };
        var pnlChan = new Panel { Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(0, 0, 0, 6) };
        cmbDefaultChannel = new ComboBox { Dock = DockStyle.Top, Width = 240, DropDownStyle = ComboBoxStyle.DropDownList, Font = UITheme.FontBody };
        cmbDefaultChannel.Items.AddRange(new object[] { "stable", "beta" });
        cmbDefaultChannel.SelectedIndex = 0;
        pnlChan.Controls.Add(cmbDefaultChannel);

        settingsLayout.Controls.Add(pnlChan);
        settingsLayout.Controls.Add(lblChan);
        lblChan.BringToFront();
        pnlChan.BringToFront();

        // 5. Checkboxes
        cbCleanStaging = new CheckBox
        {
            Text = "Clean staging directory before packaging new release",
            Font = UITheme.FontBody,
            ForeColor = UITheme.TextMain,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 4, 0, 4),
            Checked = true
        };

        cbRequireCleanTree = new CheckBox
        {
            Text = "Warn on uncommitted git changes during preflight",
            Font = UITheme.FontBody,
            ForeColor = UITheme.TextMain,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 4, 0, 4),
            Checked = true
        };

        settingsLayout.Controls.Add(cbRequireCleanTree);
        settingsLayout.Controls.Add(cbCleanStaging);
        cbCleanStaging.BringToFront();
        cbRequireCleanTree.BringToFront();

        // 6. Action Buttons Flow
        var actionFlow = new FlowLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            FlowDirection = FlowDirection.LeftToRight,
            Padding = new Padding(0, 14, 0, 8)
        };

        btnSave = UITheme.CreatePrimaryButton("Save Settings", 140, 36);
        btnSave.Margin = new Padding(0, 0, 8, 0);
        btnSave.Click += (s, e) => SaveSettings();

        btnReset = UITheme.CreateSecondaryButton("Reset Defaults", 130, 36);
        btnReset.Click += (s, e) => ResetDefaults();

        actionFlow.Controls.Add(btnSave);
        actionFlow.Controls.Add(btnReset);
        settingsLayout.Controls.Add(actionFlow);
        actionFlow.BringToFront();

        card.Controls.Add(settingsLayout);
        mainLayout.Controls.Add(card);
        Controls.Add(mainLayout);
    }

    public void LoadSettings(string projectDir)
    {
        settings = SettingsService.LoadSettings(projectDir);
        txtProjectDir.Text = settings.ProjectDir;
        txtOutputDir.Text = settings.OutputBaseDir;
        txtOtaUrl.Text = settings.OtaRepositoryUrl;
        cmbDefaultChannel.SelectedItem = settings.DefaultChannel.ToLowerInvariant() == "beta" ? "beta" : "stable";
        cbCleanStaging.Checked = settings.CleanStagingBeforeBuild;
        cbRequireCleanTree.Checked = settings.RequireCleanWorkingTree;
    }

    private void BrowseFolder(TextBox target, string description)
    {
        using var fbd = new FolderBrowserDialog
        {
            Description = description,
            SelectedPath = Directory.Exists(target.Text) ? target.Text : string.Empty
        };

        if (fbd.ShowDialog() == DialogResult.OK)
        {
            target.Text = fbd.SelectedPath;
        }
    }

    private void SaveSettings()
    {
        settings.ProjectDir = txtProjectDir.Text.Trim();
        settings.OutputBaseDir = txtOutputDir.Text.Trim();
        settings.OtaRepositoryUrl = txtOtaUrl.Text.Trim();
        settings.DefaultChannel = cmbDefaultChannel.SelectedItem?.ToString() ?? "stable";
        settings.CleanStagingBeforeBuild = cbCleanStaging.Checked;
        settings.RequireCleanWorkingTree = cbRequireCleanTree.Checked;

        SettingsService.SaveSettings(settings);
        SettingsChanged?.Invoke(settings);

        MessageBox.Show("Settings saved successfully.", "Settings Saved", MessageBoxButtons.OK, MessageBoxIcon.Information);
    }

    private void ResetDefaults()
    {
        string root = ProjectDetector.FindProjectRoot(Directory.GetCurrentDirectory());
        settings = AppSettings.GetDefaults(root);
        txtProjectDir.Text = settings.ProjectDir;
        txtOutputDir.Text = settings.OutputBaseDir;
        txtOtaUrl.Text = settings.OtaRepositoryUrl;
        cmbDefaultChannel.SelectedItem = "stable";
        cbCleanStaging.Checked = true;
        cbRequireCleanTree.Checked = true;
    }
}

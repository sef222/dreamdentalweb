using System.Diagnostics;
using System.Drawing;
using System.Text.Json;
using System.Windows.Forms;
using DreamDental.ReleaseCore.Models;
using DreamDental.ReleaseCore.Services;

namespace DreamDental.ReleaseManager.Views;

public class ManifestControl : UserControl
{
    private Label lblManifestTitle = null!;
    private Label lblStatusBadge = null!;
    private RadioButton rbVersionManifest = null!;
    private RadioButton rbLatestJson = null!;
    private RichTextBox rtbJsonViewer = null!;
    private Label lblFilePath = null!;
    private Button btnValidate = null!;
    private Button btnCopyJson = null!;
    private Button btnOpenFile = null!;
    private Button btnOpenFolder = null!;

    private ReleaseManifest? currentManifest;
    private ChannelIndexManifest? currentChannelIndex;
    private string currentManifestPath = string.Empty;
    private string currentLatestJsonPath = string.Empty;
    private string currentReleaseFolder = string.Empty;

    public ManifestControl()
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

        var titleTable = new TableLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            MinimumSize = new Size(0, 36),
            ColumnCount = 2,
            RowCount = 1
        };
        titleTable.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 60f));
        titleTable.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 40f));
        titleTable.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        lblManifestTitle = new Label
        {
            Text = "Manifest Viewer & Validator",
            Font = UITheme.FontHeading,
            ForeColor = UITheme.TextMain,
            Dock = DockStyle.Fill,
            AutoSize = true,
            TextAlign = ContentAlignment.MiddleLeft,
            AutoEllipsis = true
        };

        lblStatusBadge = new Label
        {
            Text = "[INFO] No manifest loaded",
            Font = UITheme.FontBodyBold,
            ForeColor = UITheme.TextSecondary,
            Dock = DockStyle.Fill,
            AutoSize = true,
            TextAlign = ContentAlignment.MiddleRight,
            AutoEllipsis = true
        };

        titleTable.Controls.Add(lblManifestTitle, 0, 0);
        titleTable.Controls.Add(lblStatusBadge, 1, 0);
        topPanel.Controls.Add(titleTable);

        // Radio toggle between Version Manifest and latest.json
        var radioFlow = new FlowLayoutPanel
        {
            Dock = DockStyle.Top,
            AutoSize = true,
            FlowDirection = FlowDirection.LeftToRight,
            WrapContents = true,
            Padding = new Padding(0, 6, 0, 6)
        };

        rbVersionManifest = new RadioButton
        {
            Text = "Version Manifest (<version>.json)",
            Font = UITheme.FontBodyBold,
            ForeColor = UITheme.TextMain,
            AutoSize = true,
            Margin = new Padding(0, 0, 16, 0),
            Checked = true
        };
        rbVersionManifest.CheckedChanged += (s, e) => { if (rbVersionManifest.Checked) RefreshViewer(); };

        rbLatestJson = new RadioButton
        {
            Text = "Channel Index (latest.json)",
            Font = UITheme.FontBodyBold,
            ForeColor = UITheme.TextMain,
            AutoSize = true,
            Margin = new Padding(0, 0, 0, 0)
        };
        rbLatestJson.CheckedChanged += (s, e) => { if (rbLatestJson.Checked) RefreshViewer(); };

        radioFlow.Controls.Add(rbVersionManifest);
        radioFlow.Controls.Add(rbLatestJson);
        topPanel.Controls.Add(radioFlow);
        radioFlow.BringToFront();

        lblFilePath = new Label
        {
            Text = "File: (none)",
            Font = UITheme.FontSmall,
            ForeColor = UITheme.TextSecondary,
            Dock = DockStyle.Top,
            AutoSize = true,
            Padding = new Padding(0, 2, 0, 4),
            TextAlign = ContentAlignment.MiddleLeft,
            AutoEllipsis = true
        };
        topPanel.Controls.Add(lblFilePath);
        lblFilePath.BringToFront();

        Controls.Add(topPanel);

        // Action Toolbar (Bottom FlowPanel)
        var bottomPanel = new FlowLayoutPanel
        {
            Dock = DockStyle.Bottom,
            AutoSize = true,
            FlowDirection = FlowDirection.LeftToRight,
            WrapContents = true,
            Padding = new Padding(0, 10, 0, 0)
        };

        btnValidate = UITheme.CreatePrimaryButton("Validate Schema", 140, 36);
        btnValidate.Margin = new Padding(0, 0, 8, 8);
        btnValidate.Click += (s, e) => RunValidation();

        btnCopyJson = UITheme.CreateSecondaryButton("Copy JSON", 110, 36);
        btnCopyJson.Margin = new Padding(0, 0, 8, 8);
        btnCopyJson.Click += (s, e) => CopyJsonToClipboard();

        btnOpenFile = UITheme.CreateSecondaryButton("Open File", 110, 36);
        btnOpenFile.Margin = new Padding(0, 0, 8, 8);
        btnOpenFile.Click += (s, e) => OpenActiveFile();

        btnOpenFolder = UITheme.CreateSecondaryButton("Open Release Folder", 170, 36);
        btnOpenFolder.Margin = new Padding(0, 0, 8, 8);
        btnOpenFolder.Click += (s, e) => OpenReleaseFolder();

        bottomPanel.Controls.Add(btnValidate);
        bottomPanel.Controls.Add(btnCopyJson);
        bottomPanel.Controls.Add(btnOpenFile);
        bottomPanel.Controls.Add(btnOpenFolder);
        Controls.Add(bottomPanel);

        // Center JSON Viewer
        var cardViewer = UITheme.CreateCard(8);
        cardViewer.Dock = DockStyle.Fill;

        rtbJsonViewer = new RichTextBox
        {
            Dock = DockStyle.Fill,
            BackColor = UITheme.BgDark,
            ForeColor = Color.FromArgb(241, 245, 249),
            Font = UITheme.FontCode,
            ReadOnly = true,
            BorderStyle = BorderStyle.None
        };
        cardViewer.Controls.Add(rtbJsonViewer);
        Controls.Add(cardViewer);

        // Bring center to front so dock layout renders properly
        topPanel.BringToFront();
        bottomPanel.BringToFront();
        cardViewer.BringToFront();
    }

    public void DisplayManifests(
        ReleaseManifest manifest,
        ChannelIndexManifest channelIndex,
        string manifestPath,
        string latestJsonPath,
        string releaseFolder)
    {
        currentManifest = manifest;
        currentChannelIndex = channelIndex;
        currentManifestPath = manifestPath;
        currentLatestJsonPath = latestJsonPath;
        currentReleaseFolder = releaseFolder;

        lblManifestTitle.Text = $"Manifests: v{manifest.Version} ({manifest.Channel})";
        RunValidation();
        RefreshViewer();
    }

    public void LoadFromDirectory(string directoryPath)
    {
        if (!Directory.Exists(directoryPath)) return;

        currentReleaseFolder = directoryPath;
        string[] jsonFiles = Directory.GetFiles(directoryPath, "*.json");

        string? manifestFile = jsonFiles.FirstOrDefault(f => !Path.GetFileName(f).Equals("latest.json", StringComparison.OrdinalIgnoreCase));
        string? latestFile = jsonFiles.FirstOrDefault(f => Path.GetFileName(f).Equals("latest.json", StringComparison.OrdinalIgnoreCase));

        if (manifestFile != null)
        {
            try
            {
                string json = File.ReadAllText(manifestFile);
                currentManifest = JsonSerializer.Deserialize<ReleaseManifest>(json);
                currentManifestPath = manifestFile;
            }
            catch
            {
                currentManifest = null;
            }
        }

        if (latestFile != null)
        {
            try
            {
                string json = File.ReadAllText(latestFile);
                currentChannelIndex = JsonSerializer.Deserialize<ChannelIndexManifest>(json);
                currentLatestJsonPath = latestFile;
            }
            catch
            {
                currentChannelIndex = null;
            }
        }

        if (currentManifest != null)
        {
            lblManifestTitle.Text = $"Manifests: v{currentManifest.Version} ({currentManifest.Channel})";
            RunValidation();
        }
        RefreshViewer();
    }

    private void RefreshViewer()
    {
        if (rbVersionManifest.Checked)
        {
            lblFilePath.Text = $"File: {(string.IsNullOrEmpty(currentManifestPath) ? "(not generated)" : currentManifestPath)}";
            if (currentManifest != null)
            {
                rtbJsonViewer.Text = ManifestGenerator.SerializeManifest(currentManifest);
            }
            else if (!string.IsNullOrEmpty(currentManifestPath) && File.Exists(currentManifestPath))
            {
                rtbJsonViewer.Text = File.ReadAllText(currentManifestPath);
            }
            else
            {
                rtbJsonViewer.Text = "// No version manifest loaded.\n// Build a release or load an existing directory.";
            }
        }
        else
        {
            lblFilePath.Text = $"File: {(string.IsNullOrEmpty(currentLatestJsonPath) ? "(not generated)" : currentLatestJsonPath)}";
            if (currentChannelIndex != null)
            {
                rtbJsonViewer.Text = ManifestGenerator.SerializeChannelIndex(currentChannelIndex);
            }
            else if (!string.IsNullOrEmpty(currentLatestJsonPath) && File.Exists(currentLatestJsonPath))
            {
                rtbJsonViewer.Text = File.ReadAllText(currentLatestJsonPath);
            }
            else
            {
                rtbJsonViewer.Text = "// No latest.json loaded.\n// Build a release or load an existing directory.";
            }
        }
    }

    private void RunValidation()
    {
        if (currentManifest == null)
        {
            lblStatusBadge.Text = "[INFO] No manifest loaded";
            lblStatusBadge.ForeColor = UITheme.TextSecondary;
            return;
        }

        var res = ManifestGenerator.ValidateManifest(currentManifest);
        if (res.IsValid)
        {
            lblStatusBadge.Text = "[PASS] Schema & Security Invariants Valid";
            lblStatusBadge.ForeColor = UITheme.Success;
        }
        else
        {
            lblStatusBadge.Text = $"[FAIL] {res.Errors.Count} Schema Errors";
            lblStatusBadge.ForeColor = UITheme.Danger;
            MessageBox.Show(
                string.Join(Environment.NewLine, res.Errors),
                "Manifest Validation Failed",
                MessageBoxButtons.OK,
                MessageBoxIcon.Warning);
        }
    }

    private void CopyJsonToClipboard()
    {
        if (!string.IsNullOrWhiteSpace(rtbJsonViewer.Text))
        {
            Clipboard.SetText(rtbJsonViewer.Text);
            MessageBox.Show("JSON content copied to clipboard.", "Clipboard", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
    }

    private void OpenActiveFile()
    {
        string path = rbVersionManifest.Checked ? currentManifestPath : currentLatestJsonPath;
        if (File.Exists(path))
        {
            Process.Start(new ProcessStartInfo(path) { UseShellExecute = true });
        }
        else
        {
            MessageBox.Show("File does not exist on disk yet.", "File Not Found", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
    }

    private void OpenReleaseFolder()
    {
        if (Directory.Exists(currentReleaseFolder))
        {
            Process.Start(new ProcessStartInfo(currentReleaseFolder) { UseShellExecute = true });
        }
        else
        {
            MessageBox.Show("Release folder does not exist.", "Folder Not Found", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
    }
}

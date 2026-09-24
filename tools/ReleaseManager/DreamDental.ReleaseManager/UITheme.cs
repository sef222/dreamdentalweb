using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

namespace DreamDental.ReleaseManager;

public static class UITheme
{
    // Color Palette
    public static readonly Color BgDark = Color.FromArgb(15, 23, 42);          // Slate-900
    public static readonly Color BgDarkSidebar = Color.FromArgb(24, 37, 54);   // Slate-800
    public static readonly Color BgSidebarHover = Color.FromArgb(30, 41, 59);  // Slate-800 hover
    public static readonly Color BgActiveNav = Color.FromArgb(13, 148, 136);    // Teal-600

    public static readonly Color BgSurface = Color.FromArgb(248, 250, 252);     // Slate-50
    public static readonly Color BgCard = Color.White;
    public static readonly Color BorderColor = Color.FromArgb(226, 232, 240);    // Slate-200
    public static readonly Color BorderColorDark = Color.FromArgb(51, 65, 85); // Slate-700

    public static readonly Color Primary = Color.FromArgb(13, 148, 136);       // Teal-600
    public static readonly Color PrimaryHover = Color.FromArgb(15, 118, 110);   // Teal-700
    public static readonly Color PrimaryText = Color.White;

    public static readonly Color TextMain = Color.FromArgb(15, 23, 42);        // Slate-900
    public static readonly Color TextSecondary = Color.FromArgb(100, 116, 139); // Slate-500
    public static readonly Color TextMuted = Color.FromArgb(148, 163, 184);     // Slate-400

    public static readonly Color Success = Color.FromArgb(5, 150, 105);        // Emerald-600
    public static readonly Color SuccessBg = Color.FromArgb(236, 253, 245);    // Emerald-50
    public static readonly Color Warning = Color.FromArgb(217, 119, 6);         // Amber-600
    public static readonly Color WarningBg = Color.FromArgb(254, 243, 199);    // Amber-50
    public static readonly Color Danger = Color.FromArgb(220, 38, 38);          // Red-600
    public static readonly Color DangerBg = Color.FromArgb(254, 242, 242);     // Red-50

    // Fonts
    public static readonly Font FontHeading = new("Segoe UI", 14f, FontStyle.Bold);
    public static readonly Font FontSubheading = new("Segoe UI", 11f, FontStyle.Bold);
    public static readonly Font FontBody = new("Segoe UI", 9.5f, FontStyle.Regular);
    public static readonly Font FontBodyBold = new("Segoe UI", 9.5f, FontStyle.Bold);
    public static readonly Font FontSmall = new("Segoe UI", 8.5f, FontStyle.Regular);
    public static readonly Font FontCode = new("Consolas", 9f, FontStyle.Regular);

    public static int Scale(int value, int dpi = 96)
    {
        if (dpi <= 0) dpi = 96;
        return (int)Math.Round(value * (dpi / 96.0));
    }

    public static Size ScaleSize(int width, int height, int dpi = 96)
    {
        return new Size(Scale(width, dpi), Scale(height, dpi));
    }

    public static Padding ScalePadding(int all, int dpi = 96)
    {
        int s = Scale(all, dpi);
        return new Padding(s);
    }

    public static Button CreatePrimaryButton(string text, int width = 140, int height = 36)
    {
        var btn = new Button
        {
            Text = text,
            Width = width,
            Height = height,
            MinimumSize = new Size(width, height),
            AutoSize = true,
            AutoSizeMode = AutoSizeMode.GrowAndShrink,
            Padding = new Padding(10, 4, 10, 4),
            BackColor = Primary,
            ForeColor = PrimaryText,
            FlatStyle = FlatStyle.Flat,
            Font = FontBodyBold,
            Cursor = Cursors.Hand
        };
        btn.FlatAppearance.BorderSize = 0;
        btn.MouseEnter += (s, e) => btn.BackColor = PrimaryHover;
        btn.MouseLeave += (s, e) => btn.BackColor = Primary;
        void ApplyDpiScale()
        {
            int dpi = btn.DeviceDpi > 0 ? btn.DeviceDpi : 96;
            btn.MinimumSize = ScaleSize(width, height, dpi);
            btn.Padding = new Padding(Scale(10, dpi), Scale(4, dpi), Scale(10, dpi), Scale(4, dpi));
        }
        btn.HandleCreated += (s, e) => ApplyDpiScale();
        btn.DpiChangedAfterParent += (s, e) => ApplyDpiScale();
        return btn;
    }

    public static Button CreateSecondaryButton(string text, int width = 140, int height = 36)
    {
        var btn = new Button
        {
            Text = text,
            Width = width,
            Height = height,
            MinimumSize = new Size(width, height),
            AutoSize = true,
            AutoSizeMode = AutoSizeMode.GrowAndShrink,
            Padding = new Padding(10, 4, 10, 4),
            BackColor = Color.White,
            ForeColor = TextMain,
            FlatStyle = FlatStyle.Flat,
            Font = FontBodyBold,
            Cursor = Cursors.Hand
        };
        btn.FlatAppearance.BorderColor = BorderColor;
        btn.FlatAppearance.BorderSize = 1;
        btn.MouseEnter += (s, e) => btn.BackColor = Color.FromArgb(241, 245, 249);
        btn.MouseLeave += (s, e) => btn.BackColor = Color.White;
        void ApplyDpiScale()
        {
            int dpi = btn.DeviceDpi > 0 ? btn.DeviceDpi : 96;
            btn.MinimumSize = ScaleSize(width, height, dpi);
            btn.Padding = new Padding(Scale(10, dpi), Scale(4, dpi), Scale(10, dpi), Scale(4, dpi));
        }
        btn.HandleCreated += (s, e) => ApplyDpiScale();
        btn.DpiChangedAfterParent += (s, e) => ApplyDpiScale();
        return btn;
    }

    public static Panel CreateCard(int padding = 16)
    {
        var panel = new Panel
        {
            BackColor = BgCard,
            Padding = new Padding(padding)
        };
        void ApplyDpiScale()
        {
            int dpi = panel.DeviceDpi > 0 ? panel.DeviceDpi : 96;
            panel.Padding = ScalePadding(padding, dpi);
        }
        panel.HandleCreated += (s, e) => ApplyDpiScale();
        panel.DpiChangedAfterParent += (s, e) => ApplyDpiScale();
        panel.Paint += (s, e) =>
        {
            using var pen = new Pen(BorderColor, 1);
            e.Graphics.DrawRectangle(pen, 0, 0, panel.Width - 1, panel.Height - 1);
        };
        return panel;
    }
}

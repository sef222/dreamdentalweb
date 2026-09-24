using System.Text;

namespace DreamDental.ReleaseCore.Models;

public class ReleaseSummary
{
    public string Version { get; set; } = string.Empty;
    public string Channel { get; set; } = "stable";
    public string PackageFileName { get; set; } = string.Empty;
    public string PackageFilePath { get; set; } = string.Empty;
    public long PackageSizeBytes { get; set; }
    public int FileCount { get; set; }
    public string Sha256 { get; set; } = string.Empty;
    public string ManifestFilePath { get; set; } = string.Empty;
    public string LatestJsonFilePath { get; set; } = string.Empty;
    public string DownloadUrl { get; set; } = string.Empty;
    public bool TestsPassed { get; set; }
    public bool TypecheckPassed { get; set; }
    public bool WebBuildPassed { get; set; }
    public bool LauncherBuildPassed { get; set; }
    public bool PackageValidationPassed { get; set; }
    public DateTime PreparedAt { get; set; } = DateTime.UtcNow;

    public string FormatSize()
    {
        double mb = PackageSizeBytes / (1024.0 * 1024.0);
        return $"{mb:F1} MB ({PackageSizeBytes:N0} bytes)";
    }

    public string GenerateText()
    {
        var sb = new StringBuilder();
        sb.AppendLine("================================================================================");
        sb.AppendLine($"DREAMDENTAL RELEASE SUMMARY - v{Version}");
        sb.AppendLine("================================================================================");
        sb.AppendLine($"Prepared At:        {PreparedAt:yyyy-MM-dd HH:mm:ss} UTC");
        sb.AppendLine($"Channel:            {Channel}");
        sb.AppendLine($"Target Version:     {Version}");
        sb.AppendLine($"Package File:       {PackageFileName}");
        sb.AppendLine($"Package Size:       {FormatSize()}");
        sb.AppendLine($"File Count:         {FileCount:N0} files");
        sb.AppendLine($"SHA-256 Digest:     {Sha256}");
        sb.AppendLine($"Download Asset URL: {DownloadUrl}");
        sb.AppendLine();
        sb.AppendLine("--------------------------------------------------------------------------------");
        sb.AppendLine("AUTOMATED QUALITY GATES");
        sb.AppendLine("--------------------------------------------------------------------------------");
        sb.AppendLine($"Automated Tests:    {(TestsPassed ? "PASS" : "FAIL")}");
        sb.AppendLine($"Typecheck & Lints:  {(TypecheckPassed ? "PASS" : "FAIL")}");
        sb.AppendLine($"Web Compilation:    {(WebBuildPassed ? "PASS" : "FAIL")}");
        sb.AppendLine($"Native Compilation: {(LauncherBuildPassed ? "PASS" : "FAIL")}");
        sb.AppendLine($"Security Audit:     {(PackageValidationPassed ? "PASS (0 protected files)" : "FAIL")}");
        sb.AppendLine();
        sb.AppendLine("--------------------------------------------------------------------------------");
        sb.AppendLine("OUTPUT FILES FOR GITHUB PUBLICATION");
        sb.AppendLine("--------------------------------------------------------------------------------");
        sb.AppendLine($"1. Release ZIP:     {PackageFilePath}");
        sb.AppendLine($"2. Manifest:        {ManifestFilePath}");
        sb.AppendLine($"3. Channel Index:   {LatestJsonFilePath}");
        sb.AppendLine();
        sb.AppendLine("--------------------------------------------------------------------------------");
        sb.AppendLine("MANUAL GITHUB PUBLISHING STEPS");
        sb.AppendLine("--------------------------------------------------------------------------------");
        sb.AppendLine("1. Open public repository: https://github.com/sef222/dreamdental-releases-ota");
        sb.AppendLine($"2. Create a new release with tag: v{Version}");
        sb.AppendLine($"3. Attach asset: {PackageFileName}");
        sb.AppendLine("4. Publish the GitHub release.");
        sb.AppendLine($"5. Commit generated '{Version}.json' to '{Channel}/{Version}.json' in the repo.");
        sb.AppendLine($"6. Commit generated 'latest.json' to '{Channel}/latest.json' in the repo.");
        sb.AppendLine("7. Push the commit to 'main' branch.");
        sb.AppendLine("================================================================================");
        return sb.ToString();
    }
}

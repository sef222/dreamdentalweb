using DreamDental.ReleaseCore.Models;
using DreamDental.ReleaseCore.Services;

namespace DreamDental.ReleaseCore.Tests;

public class WorkspaceManagerTests
{
    [Fact]
    public void PreparesWorkspaceAndSummaryCorrectly()
    {
        string tempBase = Path.Combine(Path.GetTempPath(), "ReleaseWorkspace_" + Guid.NewGuid().ToString("N"));

        try
        {
            string dir = WorkspaceManager.PrepareWorkspace(tempBase, "stable", "1.4.0", cleanExisting: true);

            Assert.True(Directory.Exists(dir));
            Assert.Contains(Path.Combine("stable", "1.4.0"), dir);

            var summary = new ReleaseSummary
            {
                Version = "1.4.0",
                Channel = "stable",
                PackageFileName = "DreamDental-v1.4.0.zip",
                PackageFilePath = Path.Combine(dir, "DreamDental-v1.4.0.zip"),
                PackageSizeBytes = 50000000,
                FileCount = 1200,
                Sha256 = "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
                DownloadUrl = "https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.4.0/DreamDental-v1.4.0.zip",
                TestsPassed = true,
                TypecheckPassed = true,
                WebBuildPassed = true,
                LauncherBuildPassed = true,
                PackageValidationPassed = true
            };

            WorkspaceManager.WriteReleaseSummary(dir, summary);

            string summaryPath = WorkspaceManager.GetSummaryFilePath(dir);
            Assert.True(File.Exists(summaryPath));

            string text = File.ReadAllText(summaryPath);
            Assert.Contains("DREAMDENTAL RELEASE SUMMARY - v1.4.0", text);
            Assert.Contains("DreamDental-v1.4.0.zip", text);
            Assert.Contains("PASS", text);
        }
        finally
        {
            if (Directory.Exists(tempBase)) Directory.Delete(tempBase, true);
        }
    }

    [Fact]
    public void DiscoversPreparedReleasesInBaseDir()
    {
        string tempBase = Path.Combine(Path.GetTempPath(), "ReleaseDiscovery_" + Guid.NewGuid().ToString("N"));

        try
        {
            string ver1Dir = WorkspaceManager.PrepareWorkspace(tempBase, "stable", "1.3.0");
            string ver2Dir = WorkspaceManager.PrepareWorkspace(tempBase, "stable", "1.4.0");

            File.WriteAllText(Path.Combine(ver1Dir, "DreamDental-v1.3.0.zip"), "zip content 1");
            File.WriteAllText(Path.Combine(ver2Dir, "DreamDental-v1.4.0.zip"), "zip content 2");

            var discovered = WorkspaceManager.DiscoverPreparedReleases(tempBase);

            Assert.Equal(2, discovered.Count);
            // Ordered descending by SemVer
            Assert.Equal("1.4.0", discovered[0].Version);
            Assert.Equal("1.3.0", discovered[1].Version);
        }
        finally
        {
            if (Directory.Exists(tempBase)) Directory.Delete(tempBase, true);
        }
    }
}

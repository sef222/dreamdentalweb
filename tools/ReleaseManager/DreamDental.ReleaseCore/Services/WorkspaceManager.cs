using DreamDental.ReleaseCore.Models;

namespace DreamDental.ReleaseCore.Services;

public class PreparedReleaseInfo
{
    public string Version { get; set; } = string.Empty;
    public string Channel { get; set; } = string.Empty;
    public string DirectoryPath { get; set; } = string.Empty;
    public string ZipFilePath { get; set; } = string.Empty;
    public long ZipSizeBytes { get; set; }
    public DateTime CreatedAt { get; set; }
    public bool HasManifest { get; set; }
    public bool HasLatestJson { get; set; }
}

public class WorkspaceManager
{
    public static string GetReleaseDirectory(string baseOutputDir, string channel, string version)
    {
        return Path.Combine(baseOutputDir, channel.ToLowerInvariant(), version);
    }

    public static string GetZipFilePath(string releaseDir, string version)
    {
        return Path.Combine(releaseDir, $"DreamDental-v{version}.zip");
    }

    public static string GetManifestFilePath(string releaseDir, string version)
    {
        return Path.Combine(releaseDir, $"{version}.json");
    }

    public static string GetLatestJsonFilePath(string releaseDir)
    {
        return Path.Combine(releaseDir, "latest.json");
    }

    public static string GetSummaryFilePath(string releaseDir)
    {
        return Path.Combine(releaseDir, "release-summary.txt");
    }

    public static string PrepareWorkspace(string baseOutputDir, string channel, string version, bool cleanExisting = false)
    {
        string dir = GetReleaseDirectory(baseOutputDir, channel, version);

        if (cleanExisting && Directory.Exists(dir))
        {
            Directory.Delete(dir, true);
        }

        if (!Directory.Exists(dir))
        {
            Directory.CreateDirectory(dir);
        }

        return dir;
    }

    public static string GenerateSummaryText(ReleaseSummary summary)
    {
        return summary.GenerateText();
    }

    public static void WriteReleaseSummary(string releaseDir, ReleaseSummary summary)
    {
        string summaryPath = GetSummaryFilePath(releaseDir);
        File.WriteAllText(summaryPath, summary.GenerateText());
    }

    public static List<PreparedReleaseInfo> DiscoverPreparedReleases(string baseOutputDir)
    {
        var list = new List<PreparedReleaseInfo>();

        if (!Directory.Exists(baseOutputDir)) return list;

        string[] channels = new[] { "stable", "beta" };

        foreach (var ch in channels)
        {
            string channelDir = Path.Combine(baseOutputDir, ch);
            if (!Directory.Exists(channelDir)) continue;

            foreach (var verDir in Directory.GetDirectories(channelDir))
            {
                string verName = Path.GetFileName(verDir);
                if (SemVersion.IsValid(verName))
                {
                    string zipFile = Path.Combine(verDir, $"DreamDental-v{verName}.zip");
                    bool hasZip = File.Exists(zipFile);
                    long size = hasZip ? new FileInfo(zipFile).Length : 0;
                    DateTime created = Directory.GetCreationTime(verDir);

                    string manifestFile = Path.Combine(verDir, $"{verName}.json");
                    string latestFile = Path.Combine(verDir, "latest.json");

                    list.Add(new PreparedReleaseInfo
                    {
                        Version = verName,
                        Channel = ch,
                        DirectoryPath = verDir,
                        ZipFilePath = zipFile,
                        ZipSizeBytes = size,
                        CreatedAt = created,
                        HasManifest = File.Exists(manifestFile),
                        HasLatestJson = File.Exists(latestFile)
                    });
                }
            }
        }

        return list.OrderByDescending(r => SemVersion.TryParse(r.Version, out var v) ? v : new SemVersion(0, 0, 0)).ToList();
    }
}

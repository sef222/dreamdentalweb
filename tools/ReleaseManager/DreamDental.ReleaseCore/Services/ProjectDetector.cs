using System.Text.RegularExpressions;

namespace DreamDental.ReleaseCore.Services;

public class ProjectInfo
{
    public string RootDir { get; set; } = string.Empty;
    public string WebDir { get; set; } = string.Empty;
    public string LauncherDir { get; set; } = string.Empty;
    public string CurrentVersion { get; set; } = string.Empty;
    public string OtaRepoOwner { get; set; } = "sef222";
    public string OtaRepoName { get; set; } = "dreamdental-releases-ota";
    public string GitBranch { get; set; } = "unknown";
    public string GitCommit { get; set; } = "unknown";
    public bool GitIsClean { get; set; }
    public string GitStatusSummary { get; set; } = "unknown";
    public bool IsValidDreamDentalProject { get; set; }
}

public class ProjectDetector
{
    public static bool IsValidProjectDirectory(string path)
    {
        if (string.IsNullOrWhiteSpace(path) || !Directory.Exists(path)) return false;

        string webPackageJson = Path.Combine(path, "apps", "web", "package.json");
        string launcherCsproj = Path.Combine(path, "apps", "launcher", "DreamDental.csproj");
        string versionTs = Path.Combine(path, "apps", "web", "src", "config", "version.ts");

        return File.Exists(webPackageJson) && File.Exists(launcherCsproj) && File.Exists(versionTs);
    }

    public static async Task<ProjectInfo> DetectAsync(string? startingPath = null)
    {
        string root = FindProjectRoot(startingPath ?? Directory.GetCurrentDirectory());

        var info = new ProjectInfo
        {
            RootDir = root,
            WebDir = Path.Combine(root, "apps", "web"),
            LauncherDir = Path.Combine(root, "apps", "launcher"),
            IsValidDreamDentalProject = IsValidProjectDirectory(root)
        };

        if (info.IsValidDreamDentalProject)
        {
            ReadVersionConfig(info);
            await DetectGitStatusAsync(info);
        }

        return info;
    }

    public static string FindProjectRoot(string startDir)
    {
        string? current = Path.GetFullPath(startDir);

        while (!string.IsNullOrEmpty(current))
        {
            if (IsValidProjectDirectory(current))
            {
                return current;
            }

            var parent = Directory.GetParent(current);
            if (parent == null) break;
            current = parent.FullName;
        }

        return Path.GetFullPath(startDir);
    }

    private static void ReadVersionConfig(ProjectInfo info)
    {
        try
        {
            string versionFile = Path.Combine(info.WebDir, "src", "config", "version.ts");
            if (File.Exists(versionFile))
            {
                string content = File.ReadAllText(versionFile);

                var verMatch = Regex.Match(content, @"CURRENT_VERSION\s*=\s*['""]([^'""]+)['""]");
                if (verMatch.Success)
                {
                    info.CurrentVersion = verMatch.Groups[1].Value.Trim();
                }

                var ownerMatch = Regex.Match(content, @"OTA_REPO_OWNER\s*=\s*['""]([^'""]+)['""]");
                if (ownerMatch.Success)
                {
                    info.OtaRepoOwner = ownerMatch.Groups[1].Value.Trim();
                }

                var repoMatch = Regex.Match(content, @"OTA_REPO_NAME\s*=\s*['""]([^'""]+)['""]");
                if (repoMatch.Success)
                {
                    info.OtaRepoName = repoMatch.Groups[1].Value.Trim();
                }
            }
        }
        catch { }
    }

    private static async Task DetectGitStatusAsync(ProjectInfo info)
    {
        try
        {
            // Branch
            var branchRes = await ProcessRunner.RunAsync("git", "rev-parse --abbrev-ref HEAD", info.RootDir);
            if (branchRes.Success)
            {
                info.GitBranch = branchRes.Output.Trim();
            }

            // Commit
            var commitRes = await ProcessRunner.RunAsync("git", "rev-parse --short HEAD", info.RootDir);
            if (commitRes.Success)
            {
                info.GitCommit = commitRes.Output.Trim();
            }

            // Status
            var statusRes = await ProcessRunner.RunAsync("git", "status --porcelain", info.RootDir);
            if (statusRes.Success)
            {
                string statusText = statusRes.Output.Trim();
                info.GitIsClean = string.IsNullOrWhiteSpace(statusText);
                info.GitStatusSummary = info.GitIsClean ? "Clean" : "Uncommitted Changes Detected";
            }
        }
        catch
        {
            info.GitStatusSummary = "Git not detected or error";
        }
    }
}

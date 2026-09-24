using DreamDental.ReleaseCore.Models;

namespace DreamDental.ReleaseCore.Services;

public class PreflightChecker
{
    public static async Task<PreflightReport> RunChecksAsync(ReleaseConfig config)
    {
        var report = new PreflightReport();

        // 1. Repository Validation
        bool isRepoValid = ProjectDetector.IsValidProjectDirectory(config.ProjectDir);
        report.Items.Add(new PreflightCheckItem(
            "Project Repository",
            isRepoValid,
            isRepoValid ? $"Valid DreamDental repository detected at: {config.ProjectDir}" : $"Invalid DreamDental directory. Missing web or launcher projects in {config.ProjectDir}"));

        if (!isRepoValid)
        {
            return report;
        }

        // 2. Bun Runtime
        try
        {
            var bunRes = await ProcessRunner.RunAsync("bun", "--version", config.ProjectDir);
            bool bunOk = bunRes.Success && !string.IsNullOrWhiteSpace(bunRes.Output);
            report.Items.Add(new PreflightCheckItem(
                "Bun Runtime",
                bunOk,
                bunOk ? $"Bun {bunRes.Output.Trim()} detected" : "Bun is not installed or not in PATH"));
        }
        catch
        {
            report.Items.Add(new PreflightCheckItem("Bun Runtime", false, "Bun is not installed or not in PATH"));
        }

        // 3. Node.js Runtime
        try
        {
            var nodeRes = await ProcessRunner.RunAsync("node", "--version", config.ProjectDir);
            bool nodeOk = nodeRes.Success && !string.IsNullOrWhiteSpace(nodeRes.Output);
            report.Items.Add(new PreflightCheckItem(
                "Node.js Runtime",
                nodeOk,
                nodeOk ? $"Node.js {nodeRes.Output.Trim()} detected" : "Node.js is not installed or not in PATH"));
        }
        catch
        {
            report.Items.Add(new PreflightCheckItem("Node.js Runtime", false, "Node.js is not installed or not in PATH"));
        }

        // 4. .NET SDK
        try
        {
            var dotnetRes = await ProcessRunner.RunAsync("dotnet", "--version", config.ProjectDir);
            bool dotnetOk = dotnetRes.Success && !string.IsNullOrWhiteSpace(dotnetRes.Output);
            report.Items.Add(new PreflightCheckItem(
                ".NET SDK",
                dotnetOk,
                dotnetOk ? $".NET SDK {dotnetRes.Output.Trim()} detected" : ".NET SDK is not installed or not in PATH"));
        }
        catch
        {
            report.Items.Add(new PreflightCheckItem(".NET SDK", false, ".NET SDK is not installed or not in PATH"));
        }

        // 5. Git CLI & Working Tree State
        try
        {
            var gitRes = await ProcessRunner.RunAsync("git", "--version", config.ProjectDir);
            bool gitOk = gitRes.Success && !string.IsNullOrWhiteSpace(gitRes.Output);
            report.Items.Add(new PreflightCheckItem(
                "Git CLI",
                gitOk,
                gitOk ? gitRes.Output.Trim() : "Git is not installed or not in PATH"));

            if (gitOk)
            {
                var statusRes = await ProcessRunner.RunAsync("git", "status --porcelain", config.ProjectDir);
                bool isClean = string.IsNullOrWhiteSpace(statusRes.Output);
                report.Items.Add(new PreflightCheckItem(
                    "Git Working Tree",
                    true,
                    isClean ? "Working tree is clean" : "Uncommitted local changes detected in working tree",
                    isWarning: !isClean));
            }
        }
        catch
        {
            report.Items.Add(new PreflightCheckItem("Git CLI", false, "Git CLI is not installed"));
        }

        // 6. Dependencies (node_modules in apps/web)
        string nodeModulesDir = Path.Combine(config.ProjectDir, "apps", "web", "node_modules");
        bool nodeModulesExist = Directory.Exists(nodeModulesDir);
        report.Items.Add(new PreflightCheckItem(
            "Web Dependencies",
            nodeModulesExist,
            nodeModulesExist ? "apps/web/node_modules exists" : "apps/web/node_modules missing. Run 'bun install' first."));

        // 7. Version SemVer Validation
        bool isSemVer = SemVersion.TryParse(config.Version, out var targetSemVer);
        report.Items.Add(new PreflightCheckItem(
            "Version Format",
            isSemVer,
            isSemVer ? $"Valid SemVer: {targetSemVer}" : $"Invalid SemVer format: '{config.Version}'"));

        // 8. Version Progression check against current version
        var projInfo = await ProjectDetector.DetectAsync(config.ProjectDir);
        if (isSemVer && SemVersion.TryParse(projInfo.CurrentVersion, out var currentSemVer))
        {
            bool isNewer = targetSemVer > currentSemVer;
            report.Items.Add(new PreflightCheckItem(
                "Version Progression",
                true,
                isNewer
                    ? $"Target version {targetSemVer} > current version {currentSemVer}"
                    : $"Target version {targetSemVer} is not newer than current version {currentSemVer}",
                isWarning: !isNewer));
        }

        // 9. Channel Validation
        if (isSemVer)
        {
            bool channelMatches = true;
            string channelDetail = $"Channel: {config.ChannelString}";

            if (config.Channel == ReleaseChannel.Beta && !targetSemVer.IsBeta)
            {
                channelMatches = false;
                channelDetail = $"Beta channel selected, but version '{targetSemVer}' does not contain '-beta' prerelease tag.";
            }
            else if (config.Channel == ReleaseChannel.Stable && targetSemVer.IsPrerelease)
            {
                channelMatches = false;
                channelDetail = $"Stable channel selected, but version '{targetSemVer}' is a prerelease version.";
            }

            report.Items.Add(new PreflightCheckItem(
                "Channel Match",
                true,
                channelDetail,
                isWarning: !channelMatches));
        }

        // 10. Disk Space (at least 2 GB free)
        try
        {
            string rootPath = Path.GetPathRoot(Path.GetFullPath(config.ProjectDir)) ?? "C:\\";
            var driveInfo = new DriveInfo(rootPath);
            long freeBytes = driveInfo.AvailableFreeSpace;
            long requiredBytes = 2L * 1024 * 1024 * 1024; // 2 GB
            bool hasSpace = freeBytes >= requiredBytes;
            double freeGb = freeBytes / (1024.0 * 1024 * 1024);

            report.Items.Add(new PreflightCheckItem(
                "Disk Space",
                hasSpace,
                $"{freeGb:F1} GB available on drive {driveInfo.Name} (minimum 2.0 GB recommended)",
                isWarning: !hasSpace));
        }
        catch (Exception ex)
        {
            report.Items.Add(new PreflightCheckItem("Disk Space", true, "Could not determine free disk space: " + ex.Message, isWarning: true));
        }

        // 11. Output Directory Writable
        try
        {
            string outDir = string.IsNullOrWhiteSpace(config.OutputBaseDir)
                ? Path.Combine(config.ProjectDir, "dist", "releases")
                : config.OutputBaseDir;

            if (!Directory.Exists(outDir))
            {
                Directory.CreateDirectory(outDir);
            }

            string testFile = Path.Combine(outDir, ".write_test_" + Guid.NewGuid().ToString("N"));
            File.WriteAllText(testFile, "test");
            File.Delete(testFile);

            report.Items.Add(new PreflightCheckItem("Output Directory", true, $"Output directory writable: {outDir}"));
        }
        catch (Exception ex)
        {
            report.Items.Add(new PreflightCheckItem("Output Directory", false, "Output directory is not writable: " + ex.Message));
        }

        return report;
    }
}

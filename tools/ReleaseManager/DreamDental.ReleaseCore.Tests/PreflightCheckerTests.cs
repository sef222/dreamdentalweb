using DreamDental.ReleaseCore.Models;
using DreamDental.ReleaseCore.Services;

namespace DreamDental.ReleaseCore.Tests;

public class PreflightCheckerTests
{
    [Fact]
    public async Task ReportsValidProjectEnvironment()
    {
        string root = ProjectDetector.FindProjectRoot(Directory.GetCurrentDirectory());
        var config = new ReleaseConfig
        {
            ProjectDir = root,
            Version = "1.4.0",
            Channel = ReleaseChannel.Stable,
            OutputBaseDir = Path.Combine(root, "dist", "releases")
        };

        var report = await PreflightChecker.RunChecksAsync(config);

        Assert.NotEmpty(report.Items);
        // Repository and tooling checks must pass in this developer environment
        var repoItem = report.Items.FirstOrDefault(i => i.Name == "Project Repository");
        Assert.NotNull(repoItem);
        Assert.True(repoItem.Passed);

        var bunItem = report.Items.FirstOrDefault(i => i.Name == "Bun Runtime");
        Assert.NotNull(bunItem);
        Assert.True(bunItem.Passed);

        var dotnetItem = report.Items.FirstOrDefault(i => i.Name == ".NET SDK");
        Assert.NotNull(dotnetItem);
        Assert.True(dotnetItem.Passed);
    }

    [Fact]
    public async Task FlagsInvalidSemVerFormat()
    {
        string root = ProjectDetector.FindProjectRoot(Directory.GetCurrentDirectory());
        var config = new ReleaseConfig
        {
            ProjectDir = root,
            Version = "invalid-version-string",
            Channel = ReleaseChannel.Stable
        };

        var report = await PreflightChecker.RunChecksAsync(config);

        var verItem = report.Items.FirstOrDefault(i => i.Name == "Version Format");
        Assert.NotNull(verItem);
        Assert.False(verItem.Passed);
        Assert.False(report.IsReady);
    }

    [Fact]
    public async Task WarnsOnBetaMismatch()
    {
        string root = ProjectDetector.FindProjectRoot(Directory.GetCurrentDirectory());
        var config = new ReleaseConfig
        {
            ProjectDir = root,
            Version = "1.4.0", // Stable version on Beta channel
            Channel = ReleaseChannel.Beta
        };

        var report = await PreflightChecker.RunChecksAsync(config);

        var channelItem = report.Items.FirstOrDefault(i => i.Name == "Channel Match");
        Assert.NotNull(channelItem);
        Assert.True(channelItem.IsWarning);
    }
}

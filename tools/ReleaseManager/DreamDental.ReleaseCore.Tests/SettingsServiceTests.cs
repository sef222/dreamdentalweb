using DreamDental.ReleaseCore.Models;
using DreamDental.ReleaseCore.Services;

namespace DreamDental.ReleaseCore.Tests;

public class SettingsServiceTests
{
    [Fact]
    public void GetDefaultsReturnsSensibleValues()
    {
        string projectDir = @"C:\Fake\DreamDental";
        var defaults = AppSettings.GetDefaults(projectDir);

        Assert.Equal(projectDir, defaults.ProjectDir);
        Assert.Equal(Path.Combine(projectDir, "dist", "releases"), defaults.OutputBaseDir);
        Assert.Equal("https://github.com/sef222/dreamdental-releases-ota", defaults.OtaRepositoryUrl);
        Assert.Equal("stable", defaults.DefaultChannel);
        Assert.True(defaults.CleanStagingBeforeBuild);
        Assert.True(defaults.RequireCleanWorkingTree);
    }

    [Fact]
    public void SavesAndLoadsSettingsCorrectly()
    {
        string defaultDir = @"C:\Test\Project";
        var original = new AppSettings
        {
            ProjectDir = @"C:\Custom\Project",
            OutputBaseDir = @"C:\Custom\Releases",
            OtaRepositoryUrl = "https://github.com/sef222/dreamdental-releases-ota",
            DefaultChannel = "beta",
            CleanStagingBeforeBuild = false,
            RequireCleanWorkingTree = true
        };

        SettingsService.SaveSettings(original);
        var loaded = SettingsService.LoadSettings(defaultDir);

        Assert.Equal(original.ProjectDir, loaded.ProjectDir);
        Assert.Equal(original.OutputBaseDir, loaded.OutputBaseDir);
        Assert.Equal("beta", loaded.DefaultChannel);
        Assert.False(loaded.CleanStagingBeforeBuild);
        Assert.True(loaded.RequireCleanWorkingTree);
    }
}

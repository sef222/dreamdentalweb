using DreamDental.ReleaseCore.Services;

namespace DreamDental.ReleaseCore.Tests;

public class ProjectDetectorTests
{
    [Fact]
    public async Task DetectsLegitimateDreamDentalRepository()
    {
        // Path to the actual repository
        string currentDir = Directory.GetCurrentDirectory();
        var info = await ProjectDetector.DetectAsync(currentDir);

        Assert.True(info.IsValidDreamDentalProject);
        Assert.False(string.IsNullOrWhiteSpace(info.RootDir));
        Assert.Equal("1.1.6", info.CurrentVersion);
        Assert.Equal("sef222", info.OtaRepoOwner);
        Assert.Equal("dreamdental-releases-ota", info.OtaRepoName);
        Assert.True(Directory.Exists(info.WebDir));
        Assert.True(Directory.Exists(info.LauncherDir));
    }

    [Fact]
    public void RejectsNonProjectDirectory()
    {
        string tempDir = Path.Combine(Path.GetTempPath(), "Invalid_Project_" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(tempDir);
        try
        {
            bool isValid = ProjectDetector.IsValidProjectDirectory(tempDir);
            Assert.False(isValid);
        }
        finally
        {
            Directory.Delete(tempDir, true);
        }
    }
}

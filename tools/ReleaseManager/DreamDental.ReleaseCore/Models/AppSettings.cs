namespace DreamDental.ReleaseCore.Models;

public class AppSettings
{
    public string ProjectDir { get; set; } = string.Empty;
    public string OutputBaseDir { get; set; } = string.Empty;
    public string OtaRepositoryUrl { get; set; } = "https://github.com/sef222/dreamdental-releases-ota";
    public string DefaultChannel { get; set; } = "stable";
    public bool CleanStagingBeforeBuild { get; set; } = true;
    public bool RequireCleanWorkingTree { get; set; } = true;

    public static AppSettings GetDefaults(string projectDir)
    {
        return new AppSettings
        {
            ProjectDir = projectDir,
            OutputBaseDir = System.IO.Path.Combine(projectDir, "dist", "releases"),
            OtaRepositoryUrl = "https://github.com/sef222/dreamdental-releases-ota",
            DefaultChannel = "stable",
            CleanStagingBeforeBuild = true,
            RequireCleanWorkingTree = true
        };
    }
}

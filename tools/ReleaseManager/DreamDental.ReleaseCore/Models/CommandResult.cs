namespace DreamDental.ReleaseCore.Models;

public class CommandResult
{
    public string Command { get; set; } = string.Empty;
    public int ExitCode { get; set; }
    public string Output { get; set; } = string.Empty;
    public string Error { get; set; } = string.Empty;
    public long DurationMs { get; set; }
    public bool Success => ExitCode == 0;
}

public class ReleaseConfig
{
    public string Version { get; set; } = string.Empty;
    public ReleaseChannel Channel { get; set; } = ReleaseChannel.Stable;
    public ReleaseType Type { get; set; } = ReleaseType.Optional;
    public string? MinimumVersion { get; set; }
    public string ReleaseDate { get; set; } = DateTime.UtcNow.ToString("yyyy-MM-dd");
    public string DownloadUrl { get; set; } = string.Empty;
    public ReleaseNotes ReleaseNotes { get; set; } = new();
    public string ProjectDir { get; set; } = string.Empty;
    public string OutputBaseDir { get; set; } = string.Empty;

    public bool IsMandatory => Type == ReleaseType.Mandatory;
    public string ChannelString => Channel.ToChannelString();
}

namespace DreamDental.ReleaseCore.Models;

public enum ReleaseChannel
{
    Stable,
    Beta
}

public static class ReleaseChannelExtensions
{
    public static string ToChannelString(this ReleaseChannel channel) =>
        channel switch
        {
            ReleaseChannel.Beta => "beta",
            _ => "stable"
        };

    public static ReleaseChannel FromChannelString(string value) =>
        value?.Trim().ToLowerInvariant() switch
        {
            "beta" => ReleaseChannel.Beta,
            _ => ReleaseChannel.Stable
        };
}

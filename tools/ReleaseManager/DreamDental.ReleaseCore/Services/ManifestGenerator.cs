using System.Text.Json;
using System.Text.RegularExpressions;
using DreamDental.ReleaseCore.Models;

namespace DreamDental.ReleaseCore.Services;

public class ManifestValidationResult
{
    public bool IsValid { get; set; }
    public List<string> Errors { get; set; } = new();
}

public class ManifestGenerator
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true
    };

    public static string ConstructDownloadUrl(string owner, string repo, string version, string zipFileName)
    {
        return $"https://github.com/{owner}/{repo}/releases/download/v{version}/{zipFileName}";
    }

    public static string ConstructManifestUrl(string owner, string repo, string channel, string version)
    {
        return $"https://raw.githubusercontent.com/{owner}/{repo}/main/{channel}/{version}.json";
    }

    public static ReleaseManifest CreateManifest(
        string version,
        ReleaseChannel channel,
        bool isMandatory,
        string? minimumVersion,
        string sha256,
        long sizeBytes,
        string downloadUrl,
        ReleaseNotes releaseNotes,
        string? releaseDate = null)
    {
        return new ReleaseManifest
        {
            Version = version,
            Channel = channel.ToChannelString(),
            Mandatory = isMandatory,
            MinimumVersion = string.IsNullOrWhiteSpace(minimumVersion) ? null : minimumVersion.Trim(),
            ReleaseDate = releaseDate ?? DateTime.UtcNow.ToString("yyyy-MM-dd"),
            DownloadUrl = downloadUrl,
            Sha256 = sha256.Trim().ToLowerInvariant(),
            Size = sizeBytes,
            ReleaseNotes = releaseNotes
        };
    }

    public static ChannelIndexManifest CreateChannelIndex(
        string version,
        string manifestUrl)
    {
        return new ChannelIndexManifest
        {
            Version = version,
            ManifestUrl = manifestUrl
        };
    }

    public static string SerializeManifest(ReleaseManifest manifest)
    {
        return JsonSerializer.Serialize(manifest, JsonOptions);
    }

    public static string SerializeChannelIndex(ChannelIndexManifest channelIndex)
    {
        return JsonSerializer.Serialize(channelIndex, JsonOptions);
    }

    public static void SaveManifest(ReleaseManifest manifest, string destinationPath)
    {
        string? dir = Path.GetDirectoryName(destinationPath);
        if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir))
        {
            Directory.CreateDirectory(dir);
        }

        string json = SerializeManifest(manifest);
        File.WriteAllText(destinationPath, json);
    }

    public static void SaveChannelIndex(ChannelIndexManifest channelIndex, string destinationPath)
    {
        string? dir = Path.GetDirectoryName(destinationPath);
        if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir))
        {
            Directory.CreateDirectory(dir);
        }

        string json = SerializeChannelIndex(channelIndex);
        File.WriteAllText(destinationPath, json);
    }

    public static ManifestValidationResult ValidateManifest(ReleaseManifest manifest)
    {
        var result = new ManifestValidationResult();

        if (string.IsNullOrWhiteSpace(manifest.Version) || !SemVersion.IsValid(manifest.Version))
        {
            result.Errors.Add($"Invalid version format: '{manifest.Version}'. Must be valid SemVer.");
        }

        if (manifest.Channel != "stable" && manifest.Channel != "beta")
        {
            result.Errors.Add($"Invalid channel: '{manifest.Channel}'. Must be 'stable' or 'beta'.");
        }

        if (!string.IsNullOrEmpty(manifest.MinimumVersion) && !SemVersion.IsValid(manifest.MinimumVersion))
        {
            result.Errors.Add($"Invalid minimumVersion format: '{manifest.MinimumVersion}'.");
        }

        if (string.IsNullOrWhiteSpace(manifest.DownloadUrl) || !Uri.TryCreate(manifest.DownloadUrl, UriKind.Absolute, out var uri))
        {
            result.Errors.Add("Download URL must be a valid absolute URL.");
        }
        else
        {
            if (uri.Scheme != Uri.UriSchemeHttps)
            {
                result.Errors.Add("Download URL must use HTTPS.");
            }
            if (!uri.Host.Equals("github.com", StringComparison.OrdinalIgnoreCase) &&
                !uri.Host.EndsWith(".github.com", StringComparison.OrdinalIgnoreCase))
            {
                result.Errors.Add($"Download URL domain '{uri.Host}' is not authorized. Must be GitHub.");
            }
        }

        if (string.IsNullOrWhiteSpace(manifest.Sha256) || !Regex.IsMatch(manifest.Sha256, @"^[a-fA-F0-9]{64}$"))
        {
            result.Errors.Add("SHA-256 must be a 64-character hexadecimal string.");
        }

        if (manifest.Size <= 0)
        {
            result.Errors.Add("Package size must be greater than 0 bytes.");
        }

        if (manifest.ReleaseNotes == null || manifest.ReleaseNotes.IsEmpty)
        {
            result.Errors.Add("Release notes must contain at least one release note item.");
        }

        result.IsValid = result.Errors.Count == 0;
        return result;
    }
}

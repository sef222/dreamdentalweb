using DreamDental.ReleaseCore.Models;
using DreamDental.ReleaseCore.Services;

namespace DreamDental.ReleaseCore.Tests;

public class ManifestGeneratorTests
{
    [Fact]
    public void CreatesAndValidatesCompliantReleaseManifest()
    {
        var notes = ReleaseNotes.CreateDefault("1.4.0");
        var manifest = ManifestGenerator.CreateManifest(
            version: "1.4.0",
            channel: ReleaseChannel.Stable,
            isMandatory: false,
            minimumVersion: "1.1.0",
            sha256: "a1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef",
            sizeBytes: 52428800,
            downloadUrl: "https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.4.0/DreamDental-v1.4.0.zip",
            releaseNotes: notes,
            releaseDate: "2026-09-24");

        var val = ManifestGenerator.ValidateManifest(manifest);

        Assert.True(val.IsValid);
        Assert.Empty(val.Errors);

        string json = ManifestGenerator.SerializeManifest(manifest);
        Assert.Contains("\"version\": \"1.4.0\"", json);
        Assert.Contains("\"channel\": \"stable\"", json);
        Assert.Contains("\"downloadUrl\": \"https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.4.0/DreamDental-v1.4.0.zip\"", json);
    }

    [Fact]
    public void RejectsManifestWithNonHttpsOrUnauthorizedDomain()
    {
        var manifest = ManifestGenerator.CreateManifest(
            version: "1.4.0",
            channel: ReleaseChannel.Stable,
            isMandatory: false,
            minimumVersion: null,
            sha256: "a1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef",
            sizeBytes: 1000,
            downloadUrl: "http://malicious-site.com/DreamDental.zip", // HTTP and untrusted
            releaseNotes: ReleaseNotes.CreateDefault("1.4.0"));

        var val = ManifestGenerator.ValidateManifest(manifest);

        Assert.False(val.IsValid);
        Assert.Contains(val.Errors, e => e.Contains("HTTPS"));
        Assert.Contains(val.Errors, e => e.Contains("domain"));
    }

    [Fact]
    public void CreatesValidChannelIndexManifest()
    {
        var channelIndex = ManifestGenerator.CreateChannelIndex(
            "1.4.0",
            "https://raw.githubusercontent.com/sef222/dreamdental-releases-ota/main/stable/1.4.0.json");

        string json = ManifestGenerator.SerializeChannelIndex(channelIndex);
        Assert.Contains("\"version\": \"1.4.0\"", json);
        Assert.Contains("\"manifestUrl\": \"https://raw.githubusercontent.com/sef222/dreamdental-releases-ota/main/stable/1.4.0.json\"", json);
    }
}

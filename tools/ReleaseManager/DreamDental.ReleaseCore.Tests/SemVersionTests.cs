using DreamDental.ReleaseCore.Services;

namespace DreamDental.ReleaseCore.Tests;

public class SemVersionTests
{
    [Theory]
    [InlineData("1.0.0", 1, 0, 0, null)]
    [InlineData("1.4.0", 1, 4, 0, null)]
    [InlineData("2.11.3", 2, 11, 3, null)]
    [InlineData("1.4.0-beta.1", 1, 4, 0, "beta.1")]
    [InlineData("v1.2.3", 1, 2, 3, null)]
    [InlineData("0.0.1-alpha.0", 0, 0, 1, "alpha.0")]
    public void ParsesValidSemVerCorrectly(string input, int major, int minor, int patch, string? prerelease)
    {
        bool success = SemVersion.TryParse(input, out var version);

        Assert.True(success);
        Assert.NotNull(version);
        Assert.Equal(major, version.Major);
        Assert.Equal(minor, version.Minor);
        Assert.Equal(patch, version.Patch);
        Assert.Equal(prerelease, version.Prerelease);
    }

    [Theory]
    [InlineData("invalid")]
    [InlineData("1")]
    [InlineData("1.2")]
    [InlineData("1.2.3.4")]
    [InlineData("1.02.3")]
    [InlineData("")]
    [InlineData(null)]
    public void RejectsInvalidSemVer(string? input)
    {
        bool success = SemVersion.TryParse(input, out var version);

        Assert.False(success);
        Assert.Null(version);
        Assert.Throws<FormatException>(() => SemVersion.Parse(input!));
    }

    [Fact]
    public void ComparesVersionsNumericallyAvoidingStringSortBugs()
    {
        var v1_2_0 = SemVersion.Parse("1.2.0");
        var v1_10_0 = SemVersion.Parse("1.10.0");

        Assert.True(v1_10_0 > v1_2_0);
        Assert.True(v1_2_0 < v1_10_0);
    }

    [Fact]
    public void HandlesPrereleasePrecedenceProperly()
    {
        var stable = SemVersion.Parse("1.4.0");
        var beta1 = SemVersion.Parse("1.4.0-beta.1");
        var beta2 = SemVersion.Parse("1.4.0-beta.2");

        Assert.True(stable > beta1);
        Assert.True(beta2 > beta1);
        Assert.True(beta1 < beta2);
    }

    [Fact]
    public void GeneratesCorrectNextIncrements()
    {
        var ver = SemVersion.Parse("1.4.0");

        Assert.Equal("1.4.1", ver.NextPatch().ToString());
        Assert.Equal("1.5.0", ver.NextMinor().ToString());
        Assert.Equal("2.0.0", ver.NextMajor().ToString());
        Assert.Equal("1.5.0-beta.1", ver.NextBeta().ToString());

        var beta = SemVersion.Parse("1.5.0-beta.1");
        Assert.Equal("1.5.0-beta.2", beta.NextBeta().ToString());
    }
}

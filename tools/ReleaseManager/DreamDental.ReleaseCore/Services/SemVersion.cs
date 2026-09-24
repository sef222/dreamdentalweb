using System.Text.RegularExpressions;

namespace DreamDental.ReleaseCore.Services;

public partial class SemVersion : IComparable<SemVersion>, IEquatable<SemVersion>
{
    private static readonly Regex SemVerRegex = new(
        @"^v?(?<major>0|[1-9]\d*)\.(?<minor>0|[1-9]\d*)\.(?<patch>0|[1-9]\d*)(?:-(?<prerelease>(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+(?<buildmetadata>[0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$",
        RegexOptions.Compiled);

    public int Major { get; }
    public int Minor { get; }
    public int Patch { get; }
    public string? Prerelease { get; }
    public string? BuildMetadata { get; }

    public bool IsPrerelease => !string.IsNullOrEmpty(Prerelease);
    public bool IsBeta => IsPrerelease && Prerelease!.Contains("beta", StringComparison.OrdinalIgnoreCase);

    public SemVersion(int major, int minor, int patch, string? prerelease = null, string? buildMetadata = null)
    {
        if (major < 0) throw new ArgumentOutOfRangeException(nameof(major), "Major version must be >= 0.");
        if (minor < 0) throw new ArgumentOutOfRangeException(nameof(minor), "Minor version must be >= 0.");
        if (patch < 0) throw new ArgumentOutOfRangeException(nameof(patch), "Patch version must be >= 0.");

        Major = major;
        Minor = minor;
        Patch = patch;
        Prerelease = string.IsNullOrWhiteSpace(prerelease) ? null : prerelease.Trim();
        BuildMetadata = string.IsNullOrWhiteSpace(buildMetadata) ? null : buildMetadata.Trim();
    }

    public static bool TryParse(string? input, out SemVersion result)
    {
        result = null!;
        if (string.IsNullOrWhiteSpace(input)) return false;

        var match = SemVerRegex.Match(input.Trim());
        if (!match.Success) return false;

        int major = int.Parse(match.Groups["major"].Value);
        int minor = int.Parse(match.Groups["minor"].Value);
        int patch = int.Parse(match.Groups["patch"].Value);

        string? prerelease = match.Groups["prerelease"].Success ? match.Groups["prerelease"].Value : null;
        string? buildMetadata = match.Groups["buildmetadata"].Success ? match.Groups["buildmetadata"].Value : null;

        result = new SemVersion(major, minor, patch, prerelease, buildMetadata);
        return true;
    }

    public static SemVersion Parse(string input)
    {
        if (TryParse(input, out var version))
        {
            return version;
        }
        throw new FormatException($"Invalid SemVer 2.0 format: '{input}'. Expected format: X.Y.Z or X.Y.Z-beta.N");
    }

    public static bool IsValid(string? input) => TryParse(input, out _);

    public SemVersion NextPatch() => new(Major, Minor, Patch + 1);

    public SemVersion NextMinor() => new(Major, Minor + 1, 0);

    public SemVersion NextMajor() => new(Major + 1, 0, 0);

    public SemVersion NextBeta()
    {
        if (IsBeta && Prerelease != null)
        {
            var match = Regex.Match(Prerelease, @"beta\.?(\d+)?", RegexOptions.IgnoreCase);
            if (match.Success && match.Groups[1].Success && int.TryParse(match.Groups[1].Value, out int currentBeta))
            {
                return new SemVersion(Major, Minor, Patch, $"beta.{currentBeta + 1}");
            }
            return new SemVersion(Major, Minor, Patch, "beta.2");
        }

        return new SemVersion(Major, Minor + 1, 0, "beta.1");
    }

    public int CompareTo(SemVersion? other)
    {
        if (ReferenceEquals(this, other)) return 0;
        if (other is null) return 1;

        if (Major != other.Major) return Major.CompareTo(other.Major);
        if (Minor != other.Minor) return Minor.CompareTo(other.Minor);
        if (Patch != other.Patch) return Patch.CompareTo(other.Patch);

        // Precedence: 1.0.0 > 1.0.0-beta
        if (Prerelease == null && other.Prerelease != null) return 1;
        if (Prerelease != null && other.Prerelease == null) return -1;
        if (Prerelease == null && other.Prerelease == null) return 0;

        return ComparePrereleaseIdentifiers(Prerelease!, other.Prerelease!);
    }

    private static int ComparePrereleaseIdentifiers(string preA, string preB)
    {
        var partsA = preA.Split('.');
        var partsB = preB.Split('.');
        int length = Math.Min(partsA.Length, partsB.Length);

        for (int i = 0; i < length; i++)
        {
            string a = partsA[i];
            string b = partsB[i];

            bool aIsNum = int.TryParse(a, out int aNum);
            bool bIsNum = int.TryParse(b, out int bNum);

            if (aIsNum && bIsNum)
            {
                int cmp = aNum.CompareTo(bNum);
                if (cmp != 0) return cmp;
            }
            else if (aIsNum)
            {
                return -1; // numeric identifiers have lower precedence than alphanumeric
            }
            else if (bIsNum)
            {
                return 1;
            }
            else
            {
                int cmp = string.Compare(a, b, StringComparison.Ordinal);
                if (cmp != 0) return cmp;
            }
        }

        return partsA.Length.CompareTo(partsB.Length);
    }

    public bool Equals(SemVersion? other)
    {
        if (other is null) return false;
        if (ReferenceEquals(this, other)) return true;
        return Major == other.Major && Minor == other.Minor && Patch == other.Patch && Prerelease == other.Prerelease;
    }

    public override bool Equals(object? obj) => obj is SemVersion other && Equals(other);

    public override int GetHashCode() => HashCode.Combine(Major, Minor, Patch, Prerelease);

    public override string ToString()
    {
        string ver = $"{Major}.{Minor}.{Patch}";
        if (!string.IsNullOrEmpty(Prerelease)) ver += $"-{Prerelease}";
        if (!string.IsNullOrEmpty(BuildMetadata)) ver += $"+{BuildMetadata}";
        return ver;
    }

    public static bool operator ==(SemVersion? left, SemVersion? right) => left?.Equals(right) ?? right is null;
    public static bool operator !=(SemVersion? left, SemVersion? right) => !(left == right);
    public static bool operator <(SemVersion? left, SemVersion? right) => left is null ? right is not null : left.CompareTo(right) < 0;
    public static bool operator <=(SemVersion? left, SemVersion? right) => left is null || left.CompareTo(right) <= 0;
    public static bool operator >(SemVersion? left, SemVersion? right) => left is not null && left.CompareTo(right) > 0;
    public static bool operator >=(SemVersion? left, SemVersion? right) => left is null ? right is null : left.CompareTo(right) >= 0;
}

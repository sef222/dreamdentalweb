using System.Text.Json.Serialization;

namespace DreamDental.ReleaseCore.Models;

public class ReleaseNotes
{
    [JsonPropertyName("new")]
    public List<string> New { get; set; } = new();

    [JsonPropertyName("improved")]
    public List<string> Improved { get; set; } = new();

    [JsonPropertyName("fixed")]
    public List<string> Fixed { get; set; } = new();

    [JsonPropertyName("security")]
    public List<string> Security { get; set; } = new();

    public bool IsEmpty =>
        New.Count == 0 && Improved.Count == 0 && Fixed.Count == 0 && Security.Count == 0;

    public static ReleaseNotes CreateDefault(string version)
    {
        return new ReleaseNotes
        {
            New = new List<string> { $"DreamDental version {version} release." },
            Improved = new List<string> { "Application performance and responsiveness improvements." },
            Fixed = new List<string> { "General bug fixes and stability enhancements." },
            Security = new List<string> { "Enforced data protection invariants and secure update boundaries." }
        };
    }
}

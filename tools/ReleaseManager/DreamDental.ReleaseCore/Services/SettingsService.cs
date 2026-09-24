using System.Text.Json;
using DreamDental.ReleaseCore.Models;

namespace DreamDental.ReleaseCore.Services;

public static class SettingsService
{
    private static readonly JsonSerializerOptions JsonOptions = new() { WriteIndented = true };

    public static string GetSettingsFilePath()
    {
        string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        string folder = Path.Combine(appData, "DreamDentalReleaseManager");
        return Path.Combine(folder, "settings.json");
    }

    public static AppSettings LoadSettings(string defaultProjectDir)
    {
        string path = GetSettingsFilePath();
        if (File.Exists(path))
        {
            try
            {
                string json = File.ReadAllText(path);
                var settings = JsonSerializer.Deserialize<AppSettings>(json);
                if (settings != null)
                {
                    if (string.IsNullOrEmpty(settings.ProjectDir))
                    {
                        settings.ProjectDir = defaultProjectDir;
                    }
                    if (string.IsNullOrEmpty(settings.OutputBaseDir))
                    {
                        settings.OutputBaseDir = Path.Combine(settings.ProjectDir, "dist", "releases");
                    }
                    return settings;
                }
            }
            catch
            {
                // Fallback to defaults
            }
        }

        return AppSettings.GetDefaults(defaultProjectDir);
    }

    public static void SaveSettings(AppSettings settings)
    {
        string path = GetSettingsFilePath();
        string? dir = Path.GetDirectoryName(path);
        if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir))
        {
            Directory.CreateDirectory(dir);
        }

        string json = JsonSerializer.Serialize(settings, JsonOptions);
        File.WriteAllText(path, json);
    }
}

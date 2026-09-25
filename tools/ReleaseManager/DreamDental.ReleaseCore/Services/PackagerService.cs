using System.IO.Compression;

namespace DreamDental.ReleaseCore.Services;

public class PackageResult
{
    public string ZipFilePath { get; set; } = string.Empty;
    public string ZipFileName { get; set; } = string.Empty;
    public long SizeBytes { get; set; }
    public int FileCount { get; set; }
    public List<string> IncludedFiles { get; set; } = new();
    public bool SecurityPassed { get; set; }
}

public class SecurityViolationException : Exception
{
    public string OffendingPath { get; }

    public SecurityViolationException(string message, string offendingPath)
        : base(message)
    {
        OffendingPath = offendingPath;
    }
}

public class PackagerService
{
    private static readonly string[] ProtectedPatterns = new[]
    {
        "dreamdentaldata",
        "database.json",
        ".env",
        "license.txt",
        "license_cache.json",
        "patients",
        "xrays",
        ".git",
        "node_modules",
        ".pdb",
        ".bak",
        ".log",
        ".tmp",
        "updater.log",
        "thumbs.db",
        ".ds_store",
        ".vitest"
    };

    public static PackageResult PackageRelease(
        string projectDir,
        string targetVersion,
        string destinationZipPath,
        Action<string>? onProgress = null)
    {
        onProgress?.Invoke($"[Packager] Initializing packaging for DreamDental v{targetVersion}...");

        string stagingDir = Path.Combine(Path.GetTempPath(), "DreamDental_Staging_" + Guid.NewGuid().ToString("N"));
        if (Directory.Exists(stagingDir))
        {
            Directory.Delete(stagingDir, true);
        }
        Directory.CreateDirectory(stagingDir);

        try
        {
            // 1. Whitelist copy native executables from apps/
            string appsDir = Path.Combine(projectDir, "apps");
            string[] executables = new[]
            {
                "DreamDental.exe",
                "DreamDentalSetup.exe",
                "StopDreamDental.exe",
                "KillPort4000.exe",
                "DreamDentalUpdater.exe",
                "icon.ico"
            };

            foreach (var exe in executables)
            {
                string src = Path.Combine(appsDir, exe);
                if (File.Exists(src))
                {
                    string dest = Path.Combine(stagingDir, exe);
                    File.Copy(src, dest, overwrite: true);
                    onProgress?.Invoke($"[Packager] Included executable: {exe}");
                }
                else
                {
                    onProgress?.Invoke($"[Packager] Warning: Executable not found in apps/: {exe}");
                }
            }

            // 2. Whitelist copy web application payload
            string webStaging = Path.Combine(stagingDir, "web");
            Directory.CreateDirectory(webStaging);

            string webDir = Path.Combine(projectDir, "apps", "web");

            CopyFileIfExists(Path.Combine(webDir, "package.json"), Path.Combine(webStaging, "package.json"), onProgress);
            CopyFileIfExists(Path.Combine(webDir, "bun.lock"), Path.Combine(webStaging, "bun.lock"), onProgress);
            CopyFileIfExists(Path.Combine(webDir, "db", "schema.sql"), Path.Combine(webStaging, "db", "schema.sql"), onProgress);
            CopyFileIfExists(Path.Combine(webDir, "scripts", "init-db.mjs"), Path.Combine(webStaging, "scripts", "init-db.mjs"), onProgress);
            CopyFileIfExists(Path.Combine(webDir, "src", "config", "version.ts"), Path.Combine(webStaging, "src", "config", "version.ts"), onProgress);

            CopyDirectoryIfExists(Path.Combine(webDir, "build"), Path.Combine(webStaging, "build"), onProgress);
            CopyDirectoryIfExists(Path.Combine(webDir, "public"), Path.Combine(webStaging, "public"), onProgress);

            // 2b. Stamp targetVersion across all version metadata files in stagingDir (and source version.ts)
            StampPackageVersionMetadata(webDir, stagingDir, webStaging, targetVersion, onProgress);

            // 3. Security Audit: Check every single staged file against protected patterns
            onProgress?.Invoke("[Packager] Running security audit against staged payload...");
            var allStagedFiles = Directory.GetFiles(stagingDir, "*", SearchOption.AllDirectories);

            foreach (var file in allStagedFiles)
            {
                string rel = Path.GetRelativePath(stagingDir, file).Replace('\\', '/').ToLowerInvariant();

                foreach (var pattern in ProtectedPatterns)
                {
                    if (rel.Contains(pattern))
                    {
                        throw new SecurityViolationException(
                            $"[SECURITY VIOLATION] Protected or unneeded file matched blacklist: '{rel}'. Packaging aborted immediately to protect clinic data.",
                            rel);
                    }
                }
            }

            onProgress?.Invoke($"[Packager] PASS: Verified {allStagedFiles.Length} staged files with 0 security violations.");

            // 4. Create ZIP Archive
            string zipDir = Path.GetDirectoryName(destinationZipPath)!;
            if (!Directory.Exists(zipDir))
            {
                Directory.CreateDirectory(zipDir);
            }

            if (File.Exists(destinationZipPath))
            {
                File.Delete(destinationZipPath);
            }

            onProgress?.Invoke($"[Packager] Compressing staging payload into: {Path.GetFileName(destinationZipPath)}...");
            ZipFile.CreateFromDirectory(stagingDir, destinationZipPath, CompressionLevel.Optimal, includeBaseDirectory: false);

            var zipInfo = new FileInfo(destinationZipPath);
            onProgress?.Invoke($"[Packager] ZIP created successfully: {zipInfo.Length:N0} bytes ({zipInfo.Length / (1024.0 * 1024.0):F1} MB).");

            var included = allStagedFiles.Select(f => Path.GetRelativePath(stagingDir, f)).ToList();

            return new PackageResult
            {
                ZipFilePath = destinationZipPath,
                ZipFileName = Path.GetFileName(destinationZipPath),
                SizeBytes = zipInfo.Length,
                FileCount = allStagedFiles.Length,
                IncludedFiles = included,
                SecurityPassed = true
            };
        }
        finally
        {
            // Clean up staging directory
            try
            {
                if (Directory.Exists(stagingDir))
                {
                    Directory.Delete(stagingDir, true);
                }
            }
            catch { }
        }
    }

    private static void CopyFileIfExists(string src, string dest, Action<string>? onProgress)
    {
        if (File.Exists(src))
        {
            string? dir = Path.GetDirectoryName(dest);
            if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir))
            {
                Directory.CreateDirectory(dir);
            }

            File.Copy(src, dest, overwrite: true);
            onProgress?.Invoke($"[Packager] Included file: {Path.GetFileName(dest)}");
        }
    }

    private static void CopyDirectoryIfExists(string srcDir, string destDir, Action<string>? onProgress)
    {
        if (!Directory.Exists(srcDir)) return;

        Directory.CreateDirectory(destDir);

        foreach (var dirPath in Directory.GetDirectories(srcDir, "*", SearchOption.AllDirectories))
        {
            Directory.CreateDirectory(dirPath.Replace(srcDir, destDir));
        }

        foreach (var newPath in Directory.GetFiles(srcDir, "*.*", SearchOption.AllDirectories))
        {
            File.Copy(newPath, newPath.Replace(srcDir, destDir), true);
        }

        onProgress?.Invoke($"[Packager] Included directory: {Path.GetFileName(srcDir)}");
    }

    private static void StampPackageVersionMetadata(
        string webDir,
        string stagingDir,
        string webStaging,
        string targetVersion,
        Action<string>? onProgress)
    {
        try
        {
            // 1. Write root version.txt inside staging package
            File.WriteAllText(Path.Combine(stagingDir, "version.txt"), targetVersion);

            // 2. Stamp staged web/src/config/version.ts
            string stagedVersionTsPath = Path.Combine(webStaging, "src", "config", "version.ts");
            string? stagedVersionDir = Path.GetDirectoryName(stagedVersionTsPath);
            if (!string.IsNullOrEmpty(stagedVersionDir) && !Directory.Exists(stagedVersionDir))
            {
                Directory.CreateDirectory(stagedVersionDir);
            }

            if (File.Exists(stagedVersionTsPath))
            {
                string content = File.ReadAllText(stagedVersionTsPath);
                string updated = System.Text.RegularExpressions.Regex.Replace(
                    content,
                    @"CURRENT_VERSION\s*=\s*['""][^'""]+['""]",
                    $"CURRENT_VERSION = '{targetVersion}'");
                File.WriteAllText(stagedVersionTsPath, updated);
            }

            // 3. Stamp staged web/package.json
            string stagedPkgJsonPath = Path.Combine(webStaging, "package.json");
            if (File.Exists(stagedPkgJsonPath))
            {
                string content = File.ReadAllText(stagedPkgJsonPath);
                string updated = System.Text.RegularExpressions.Regex.Replace(
                    content,
                    @"(\""version\""\s*:\s*)\""[^\""]+\""",
                    $"$1\"{targetVersion}\"");
                File.WriteAllText(stagedPkgJsonPath, updated);
            }

            // 4. Stamp staged web/build/server/assets/version*.js and web/build/server/index.js bundles
            string serverAssetsDir = Path.Combine(webStaging, "build", "server", "assets");
            if (Directory.Exists(serverAssetsDir))
            {
                foreach (var assetFile in Directory.GetFiles(serverAssetsDir, "version*.js"))
                {
                    string assetContent = File.ReadAllText(assetFile);
                    string updatedAsset = System.Text.RegularExpressions.Regex.Replace(
                        assetContent,
                        @"CURRENT_VERSION\s*=\s*['""][^'""]+['""]",
                        $"CURRENT_VERSION = \"{targetVersion}\"");
                    File.WriteAllText(assetFile, updatedAsset);
                }
            }
            string serverIndexJs = Path.Combine(webStaging, "build", "server", "index.js");
            if (File.Exists(serverIndexJs))
            {
                string indexContent = File.ReadAllText(serverIndexJs);
                string updatedIndex = System.Text.RegularExpressions.Regex.Replace(
                    indexContent,
                    @"CURRENT_VERSION\s*=\s*['""][^'""]+['""]",
                    $"CURRENT_VERSION = \"{targetVersion}\"");
                File.WriteAllText(serverIndexJs, updatedIndex);
            }

            // 5. Write web/data/installed-version.json inside staged package
            string stagedDataDir = Path.Combine(webStaging, "data");
            Directory.CreateDirectory(stagedDataDir);
            string installedVersionJson = $"{{\n  \"version\": \"{targetVersion}\",\n  \"installedAt\": \"{DateTime.UtcNow:O}\"\n}}";
            File.WriteAllText(Path.Combine(stagedDataDir, "installed-version.json"), installedVersionJson);

            onProgress?.Invoke($"[Packager] Stamped version '{targetVersion}' into version.ts, package.json, build/server/assets, and installed-version.json.");
        }
        catch (Exception ex)
        {
            onProgress?.Invoke($"[Packager] Warning while stamping version metadata: {ex.Message}");
        }
    }
}

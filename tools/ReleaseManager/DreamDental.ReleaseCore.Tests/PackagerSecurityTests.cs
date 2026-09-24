using System.IO.Compression;
using DreamDental.ReleaseCore.Services;

namespace DreamDental.ReleaseCore.Tests;

public class PackagerSecurityTests
{
    [Fact]
    public void AbortsAndThrowsWhenDatabaseJsonIsDetectedInStaging()
    {
        string mockProject = Path.Combine(Path.GetTempPath(), "MockProject_Sec_" + Guid.NewGuid().ToString("N"));
        string mockOutputZip = Path.Combine(Path.GetTempPath(), "TestPackage_" + Guid.NewGuid().ToString("N") + ".zip");

        try
        {
            // Setup mock project structure
            Directory.CreateDirectory(Path.Combine(mockProject, "apps", "web", "build"));
            Directory.CreateDirectory(Path.Combine(mockProject, "apps", "web", "public"));
            Directory.CreateDirectory(Path.Combine(mockProject, "apps", "web", "db"));
            Directory.CreateDirectory(Path.Combine(mockProject, "apps", "web", "scripts"));

            File.WriteAllText(Path.Combine(mockProject, "apps", "DreamDental.exe"), "binary");
            File.WriteAllText(Path.Combine(mockProject, "apps", "web", "package.json"), "{}");

            // Intentionally place a forbidden database.json file in public directory
            File.WriteAllText(Path.Combine(mockProject, "apps", "web", "public", "database.json"), "secret_database_content");

            var ex = Assert.Throws<SecurityViolationException>(() =>
            {
                PackagerService.PackageRelease(mockProject, "1.4.0", mockOutputZip);
            });

            Assert.Contains("database.json", ex.Message);
            Assert.False(File.Exists(mockOutputZip), "ZIP file must not be created when security audit fails.");
        }
        finally
        {
            if (Directory.Exists(mockProject)) Directory.Delete(mockProject, true);
            if (File.Exists(mockOutputZip)) File.Delete(mockOutputZip);
        }
    }

    [Fact]
    public void AbortsAndThrowsWhenEnvSecretsAreDetectedInStaging()
    {
        string mockProject = Path.Combine(Path.GetTempPath(), "MockProject_SecEnv_" + Guid.NewGuid().ToString("N"));
        string mockOutputZip = Path.Combine(Path.GetTempPath(), "TestPackageEnv_" + Guid.NewGuid().ToString("N") + ".zip");

        try
        {
            Directory.CreateDirectory(Path.Combine(mockProject, "apps", "web", "build"));
            Directory.CreateDirectory(Path.Combine(mockProject, "apps", "web", "public"));
            Directory.CreateDirectory(Path.Combine(mockProject, "apps", "web", "db"));
            Directory.CreateDirectory(Path.Combine(mockProject, "apps", "web", "scripts"));

            File.WriteAllText(Path.Combine(mockProject, "apps", "DreamDental.exe"), "binary");
            File.WriteAllText(Path.Combine(mockProject, "apps", "web", "package.json"), "{}");

            // Place forbidden .env file
            File.WriteAllText(Path.Combine(mockProject, "apps", "web", "public", ".env"), "DATABASE_URL=secret");

            var ex = Assert.Throws<SecurityViolationException>(() =>
            {
                PackagerService.PackageRelease(mockProject, "1.4.0", mockOutputZip);
            });

            Assert.Contains(".env", ex.Message);
            Assert.False(File.Exists(mockOutputZip));
        }
        finally
        {
            if (Directory.Exists(mockProject)) Directory.Delete(mockProject, true);
            if (File.Exists(mockOutputZip)) File.Delete(mockOutputZip);
        }
    }

    [Fact]
    public void SuccessfullyPackagesCleanProductionPayloadWithoutProtectedFiles()
    {
        string mockProject = Path.Combine(Path.GetTempPath(), "MockProject_Clean_" + Guid.NewGuid().ToString("N"));
        string mockOutputZip = Path.Combine(Path.GetTempPath(), "TestPackageClean_" + Guid.NewGuid().ToString("N") + ".zip");

        try
        {
            Directory.CreateDirectory(Path.Combine(mockProject, "apps", "web", "build"));
            Directory.CreateDirectory(Path.Combine(mockProject, "apps", "web", "public"));
            Directory.CreateDirectory(Path.Combine(mockProject, "apps", "web", "db"));
            Directory.CreateDirectory(Path.Combine(mockProject, "apps", "web", "scripts"));

            File.WriteAllText(Path.Combine(mockProject, "apps", "DreamDental.exe"), "launcher binary");
            File.WriteAllText(Path.Combine(mockProject, "apps", "DreamDentalUpdater.exe"), "updater binary");
            File.WriteAllText(Path.Combine(mockProject, "apps", "icon.ico"), "icon data");
            File.WriteAllText(Path.Combine(mockProject, "apps", "web", "package.json"), "{\"name\":\"web\"}");
            File.WriteAllText(Path.Combine(mockProject, "apps", "web", "bun.lock"), "lock data");
            File.WriteAllText(Path.Combine(mockProject, "apps", "web", "build", "index.js"), "console.log('server');");
            File.WriteAllText(Path.Combine(mockProject, "apps", "web", "public", "favicon.ico"), "favicon data");
            File.WriteAllText(Path.Combine(mockProject, "apps", "web", "db", "schema.sql"), "CREATE TABLE patients;");
            File.WriteAllText(Path.Combine(mockProject, "apps", "web", "scripts", "init-db.mjs"), "// init");

            var result = PackagerService.PackageRelease(mockProject, "1.4.0", mockOutputZip);

            Assert.True(result.SecurityPassed);
            Assert.True(File.Exists(mockOutputZip));
            Assert.True(result.SizeBytes > 0);
            Assert.True(result.FileCount >= 8);

            // Open ZIP and inspect contents
            using var archive = ZipFile.OpenRead(mockOutputZip);
            var entryNames = archive.Entries.Select(e => e.FullName.Replace('\\', '/')).ToList();

            Assert.Contains("DreamDental.exe", entryNames);
            Assert.Contains("DreamDentalUpdater.exe", entryNames);
            Assert.Contains("web/package.json", entryNames);
            Assert.Contains("web/build/index.js", entryNames);
            Assert.Contains("web/db/schema.sql", entryNames);

            // Verify no forbidden files exist in archive
            Assert.DoesNotContain(entryNames, e => e.Contains("database.json"));
            Assert.DoesNotContain(entryNames, e => e.Contains(".env"));
        }
        finally
        {
            if (Directory.Exists(mockProject)) Directory.Delete(mockProject, true);
            if (File.Exists(mockOutputZip)) File.Delete(mockOutputZip);
        }
    }
}

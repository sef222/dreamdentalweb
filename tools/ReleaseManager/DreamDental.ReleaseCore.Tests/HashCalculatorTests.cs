using System.Text;
using DreamDental.ReleaseCore.Services;

namespace DreamDental.ReleaseCore.Tests;

public class HashCalculatorTests
{
    [Fact]
    public async Task ComputesAccurateSha256InLowercaseHex()
    {
        string tempFile = Path.Combine(Path.GetTempPath(), "HashTest_" + Guid.NewGuid().ToString("N") + ".txt");
        try
        {
            File.WriteAllText(tempFile, "DreamDental OTA Update System Payload", Encoding.UTF8);

            string hash = await HashCalculator.ComputeFileSha256Async(tempFile);

            Assert.NotNull(hash);
            Assert.Equal(64, hash.Length);
            Assert.Matches("^[a-f0-9]{64}$", hash);

            // Synchronous call must return identical hash
            string syncHash = HashCalculator.ComputeFileSha256(tempFile);
            Assert.Equal(hash, syncHash);
        }
        finally
        {
            if (File.Exists(tempFile)) File.Delete(tempFile);
        }
    }

    [Fact]
    public void ThrowsOnMissingFile()
    {
        Assert.Throws<FileNotFoundException>(() => HashCalculator.ComputeFileSha256("non_existent_file_path_12345.zip"));
    }
}

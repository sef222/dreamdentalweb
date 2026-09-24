using System.Diagnostics;
using System.Text;
using DreamDental.ReleaseCore.Models;

namespace DreamDental.ReleaseCore.Services;

public class ProcessRunner
{
    public static async Task<CommandResult> RunAsync(
        string fileName,
        string arguments,
        string workingDirectory,
        Action<string>? onOutputLine = null,
        CancellationToken cancellationToken = default)
    {
        var outputBuilder = new StringBuilder();
        var errorBuilder = new StringBuilder();
        var stopwatch = Stopwatch.StartNew();

        var psi = new ProcessStartInfo
        {
            FileName = fileName,
            Arguments = arguments,
            WorkingDirectory = workingDirectory,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            CreateNoWindow = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8
        };

        using var process = new Process { StartInfo = psi };

        process.OutputDataReceived += (sender, args) =>
        {
            if (args.Data != null)
            {
                lock (outputBuilder)
                {
                    outputBuilder.AppendLine(args.Data);
                }
                onOutputLine?.Invoke(args.Data);
            }
        };

        process.ErrorDataReceived += (sender, args) =>
        {
            if (args.Data != null)
            {
                lock (errorBuilder)
                {
                    errorBuilder.AppendLine(args.Data);
                }
                onOutputLine?.Invoke("[STDERR] " + args.Data);
            }
        };

        try
        {
            process.Start();
            process.BeginOutputReadLine();
            process.BeginErrorReadLine();

            await process.WaitForExitAsync(cancellationToken);
            stopwatch.Stop();

            return new CommandResult
            {
                Command = $"{fileName} {arguments}".Trim(),
                ExitCode = process.ExitCode,
                Output = outputBuilder.ToString(),
                Error = errorBuilder.ToString(),
                DurationMs = stopwatch.ElapsedMilliseconds
            };
        }
        catch (OperationCanceledException)
        {
            try
            {
                if (!process.HasExited)
                {
                    process.Kill(true);
                }
            }
            catch { }

            throw;
        }
    }

    public static async Task<CommandResult> RunPowerShellCommandAsync(
        string script,
        string workingDirectory,
        Action<string>? onOutputLine = null,
        CancellationToken cancellationToken = default)
    {
        return await RunAsync(
            "powershell.exe",
            $"-NoProfile -ExecutionPolicy Bypass -Command \"{script}\"",
            workingDirectory,
            onOutputLine,
            cancellationToken);
    }
}

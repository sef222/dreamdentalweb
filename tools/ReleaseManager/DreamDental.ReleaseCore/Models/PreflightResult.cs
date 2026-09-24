namespace DreamDental.ReleaseCore.Models;

public class PreflightCheckItem
{
    public string Name { get; set; } = string.Empty;
    public bool Passed { get; set; }
    public string Detail { get; set; } = string.Empty;
    public bool IsWarning { get; set; }

    public PreflightCheckItem() { }

    public PreflightCheckItem(string name, bool passed, string detail, bool isWarning = false)
    {
        Name = name;
        Passed = passed;
        Detail = detail;
        IsWarning = isWarning;
    }
}

public class PreflightReport
{
    public List<PreflightCheckItem> Items { get; set; } = new();

    public bool IsReady => Items.All(item => item.Passed || item.IsWarning);

    public string Summary
    {
        get
        {
            int passedCount = Items.Count(i => i.Passed && !i.IsWarning);
            int warningCount = Items.Count(i => i.IsWarning);
            int failedCount = Items.Count(i => !i.Passed && !i.IsWarning);

            if (failedCount > 0)
            {
                return $"Preflight failed: {failedCount} check(s) failed, {warningCount} warning(s), {passedCount} passed.";
            }

            if (warningCount > 0)
            {
                return $"Preflight passed with {warningCount} warning(s). Ready to build.";
            }

            return $"All {passedCount} preflight checks passed. Ready to build.";
        }
    }
}

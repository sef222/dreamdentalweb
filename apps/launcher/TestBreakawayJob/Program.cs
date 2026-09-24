using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace TestBreakawayJob
{
    internal class Program
    {
        private const int JobObjectExtendedLimitInformation = 9;
        private const uint JobObjectLimitKillOnJobClose = 0x00002000;
        private const uint JobObjectLimitBreakawayOk = 0x00000800;
        private const uint JobObjectLimitSilentBreakawayOk = 0x00001000;

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr CreateJobObject(IntPtr lpJobAttributes, string lpName);

        [DllImport("kernel32.dll")]
        private static extern bool SetInformationJobObject(
            IntPtr hJob,
            int jobObjectInfoClass,
            IntPtr lpJobObjectInfo,
            uint cbJobObjectInfoLength);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool AssignProcessToJobObject(IntPtr hJob, IntPtr hProcess);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool CloseHandle(IntPtr hObject);

        [StructLayout(LayoutKind.Sequential)]
        private struct IO_COUNTERS
        {
            public ulong ReadOperationCount;
            public ulong WriteOperationCount;
            public ulong OtherOperationCount;
            public ulong ReadTransferCount;
            public ulong WriteTransferCount;
            public ulong OtherTransferCount;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_BASIC_LIMIT_INFORMATION
        {
            public long PerProcessUserTimeLimit;
            public long PerJobUserTimeLimit;
            public uint LimitFlags;
            public UIntPtr MinimumWorkingSetSize;
            public UIntPtr MaximumWorkingSetSize;
            public uint ActiveProcessLimit;
            public UIntPtr Affinity;
            public uint PriorityClass;
            public uint SchedulingClass;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION
        {
            public JOBOBJECT_BASIC_LIMIT_INFORMATION BasicLimitInformation;
            public IO_COUNTERS IoInfo;
            public UIntPtr ProcessMemoryLimit;
            public UIntPtr JobMemoryLimit;
            public UIntPtr PeakProcessMemoryUsed;
            public UIntPtr PeakJobMemoryUsed;
        }

        private static int Main()
        {
            Console.WriteLine("[BreakawayTest] Starting C# Native Win32 Job Object Breakaway test...");

            string currentDir = AppDomain.CurrentDomain.BaseDirectory;
            string appsDir = Path.GetFullPath(Path.Combine(currentDir, "..", "..", "..", "..", ".."));
            string updaterExe = Path.Combine(appsDir, "DreamDentalUpdater.exe");

            if (!File.Exists(updaterExe))
            {
                updaterExe = Path.GetFullPath(Path.Combine(currentDir, "..", "..", "..", "..", "DreamDentalUpdater.exe"));
            }

            if (!File.Exists(updaterExe))
            {
                Console.WriteLine("[BreakawayTest] ERROR: Could not find DreamDentalUpdater.exe at: " + updaterExe);
                return 1;
            }

            string tokenFile = Path.Combine(Path.GetTempPath(), "test_breakaway_token_" + Guid.NewGuid().ToString("N") + ".txt");
            if (File.Exists(tokenFile)) File.Delete(tokenFile);

            IntPtr jobHandle = CreateJobObject(IntPtr.Zero, null);
            if (jobHandle == IntPtr.Zero)
            {
                Console.WriteLine("[BreakawayTest] ERROR: Failed to create job object.");
                return 1;
            }

            var info = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
            info.BasicLimitInformation.LimitFlags = JobObjectLimitKillOnJobClose | JobObjectLimitBreakawayOk | JobObjectLimitSilentBreakawayOk;

            int length = Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION));
            IntPtr infoPtr = Marshal.AllocHGlobal(length);
            try
            {
                Marshal.StructureToPtr(info, infoPtr, false);
                SetInformationJobObject(jobHandle, JobObjectExtendedLimitInformation, infoPtr, (uint)length);
            }
            finally
            {
                Marshal.FreeHGlobal(infoPtr);
            }

            // 1. Spawn Child A (Simulating the Web Server assigned to the Job)
            var startInfoA = new ProcessStartInfo
            {
                FileName = "cmd.exe",
                Arguments = "/c ping 127.0.0.1 -n 30 > nul",
                CreateNoWindow = true,
                UseShellExecute = false
            };
            var procA = Process.Start(startInfoA);
            bool assigned = AssignProcessToJobObject(jobHandle, procA.Handle);
            Console.WriteLine($"[BreakawayTest] Spawned Child A (PID {procA.Id}), assigned to Job: {assigned}");

            // 2. Spawn Child B (DreamDentalUpdater in breakaway mode)
            var startInfoB = new ProcessStartInfo
            {
                FileName = updaterExe,
                Arguments = $"--test-breakaway --token-file \"{tokenFile}\"",
                CreateNoWindow = true,
                UseShellExecute = false
            };
            var procB = Process.Start(startInfoB);
            Console.WriteLine($"[BreakawayTest] Spawned Child B (DreamDentalUpdater PID {procB.Id})");

            // 3. Close the Job Handle (Simulating launcher crash or shutdown)
            Console.WriteLine("[BreakawayTest] Closing Job Handle (triggering JobObjectLimitKillOnJobClose)...");
            CloseHandle(jobHandle);

            // 4. Verify Child A is killed by Windows Kernel
            bool procAExited = procA.WaitForExit(4000);
            if (!procAExited)
            {
                Console.WriteLine($"[BreakawayTest] FAIL: Child A (PID {procA.Id}) did NOT exit when Job Object closed!");
                try { procA.Kill(); } catch { }
                return 1;
            }
            Console.WriteLine($"[BreakawayTest] PASS: Child A (PID {procA.Id}) was terminated by Job Object on close.");

            // 5. Verify Child B (DreamDentalUpdater) survived and created token file
            Console.WriteLine("[BreakawayTest] Waiting for Child B to finish writing verification token...");
            bool tokenFound = false;
            for (int i = 0; i < 25; i++)
            {
                if (File.Exists(tokenFile))
                {
                    tokenFound = true;
                    break;
                }
                Thread.Sleep(200);
            }

            if (!tokenFound)
            {
                Console.WriteLine("[BreakawayTest] FAIL: Child B (DreamDentalUpdater.exe) did NOT write token file!");
                return 1;
            }

            string tokenContent = File.ReadAllText(tokenFile);
            Console.WriteLine($"[BreakawayTest] Token read successfully: {tokenContent}");
            File.Delete(tokenFile);

            if (tokenContent.Contains("BREAKAWAY_SUCCESS"))
            {
                Console.WriteLine("[BreakawayTest] PASS: DreamDentalUpdater successfully broke away, survived launcher termination, and finished!");
                return 0;
            }

            Console.WriteLine("[BreakawayTest] FAIL: Token did not contain expected verification string.");
            return 1;
        }
    }
}

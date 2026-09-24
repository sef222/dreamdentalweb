import { execFileSync } from 'node:child_process';
import path from 'node:path';

console.log('[Test Breakaway] Running Win32 Job Object Breakaway verification via .NET...');

const projectPath = path.resolve('..', 'launcher', 'TestBreakawayJob', 'TestBreakawayJob.csproj');

try {
  const output = execFileSync('dotnet', ['run', '--project', projectPath], {
    encoding: 'utf8',
  });
  console.log(output);

  if (output.includes('PASS: DreamDentalUpdater successfully broke away')) {
    console.log('[Test Breakaway] Breakaway verification test PASSED.');
    process.exit(0);
  } else {
    console.error('[Test Breakaway] Unexpected test output.');
    process.exit(1);
  }
} catch (err) {
  console.error('[Test Breakaway] Test failed with error:', err);
  process.exit(1);
}

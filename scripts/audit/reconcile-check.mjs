import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');

const gitStatus = execSync('git status --porcelain -- apps/web', { cwd: projectRoot, encoding: 'utf8' });
const lines = gitStatus.split('\n').filter(Boolean);

console.log(`Total uncommitted files in apps/web: ${lines.length}`);
for (const line of lines) {
  const status = line.slice(0, 2).trim();
  const file = line.slice(3).trim();
  console.log(`${status} ${file}`);
}

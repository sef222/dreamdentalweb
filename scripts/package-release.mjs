import { execSync, execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  cpSync,
  rmSync,
} from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

console.log('[DreamDental Release Packager] Starting local release package build...');

// Parse CLI arguments: node scripts/package-release.mjs <version> [--channel stable|beta] [--mandatory] [--min <minVersion>]
const args = process.argv.slice(2);
if (args.length === 0 || args[0].startsWith('-')) {
  console.error('Usage: node scripts/package-release.mjs <version> [--channel stable|beta] [--mandatory] [--min <minimumVersion>]');
  console.error('Example: node scripts/package-release.mjs 1.4.0 --channel stable');
  process.exit(1);
}

const targetVersion = args[0].replace(/^v/, '');
let channel = 'stable';
let isMandatory = false;
let minimumVersion = undefined;

for (let i = 1; i < args.length; i++) {
  if (args[i] === '--channel' && i + 1 < args.length) {
    channel = args[++i];
  } else if (args[i] === '--mandatory') {
    isMandatory = true;
  } else if (args[i] === '--min' && i + 1 < args.length) {
    minimumVersion = args[++i];
  }
}

if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(targetVersion)) {
  console.error(`[Error] Invalid SemVer version: "${targetVersion}". Expected format: X.Y.Z or X.Y.Z-beta.N`);
  process.exit(1);
}

if (channel !== 'stable' && channel !== 'beta') {
  console.error(`[Error] Invalid channel: "${channel}". Must be "stable" or "beta".`);
  process.exit(1);
}

const rootDir = path.resolve('.');
const webDir = path.resolve('apps', 'web');
const appsDir = path.resolve('apps');
const outputDir = path.resolve('dist', 'releases', channel, targetVersion);

if (!existsSync(outputDir)) {
  mkdirSync(outputDir, { recursive: true });
}

// 1. Run Tests locally
console.log('\n--- Step 1: Running Automated Tests ---');
try {
  execSync('bun run test', { cwd: webDir, stdio: 'inherit' });
  console.log('[Step 1] Automated tests passed successfully.');
} catch (err) {
  console.error('[Error] Tests failed. Cannot package release with failing tests.');
  process.exit(1);
}

// 2. Stamp targetVersion & Compile Web Application locally
console.log('\n--- Step 2: Stamping Version & Compiling Web Application (Production Build) ---');
const srcVersionTs = path.join(webDir, 'src', 'config', 'version.ts');
const srcPkgJson = path.join(webDir, 'package.json');
const originalVersionTsContent = existsSync(srcVersionTs) ? readFileSync(srcVersionTs, 'utf8') : null;
const originalPkgJsonContent = existsSync(srcPkgJson) ? readFileSync(srcPkgJson, 'utf8') : null;
const originalVersionMatch = originalVersionTsContent?.match(/CURRENT_VERSION\s*=\s*['"]([^'"]+)['"]/);
const originalVersion = originalVersionMatch ? originalVersionMatch[1] : null;

try {
  if (originalVersionTsContent !== null) {
    writeFileSync(
      srcVersionTs,
      originalVersionTsContent.replace(/CURRENT_VERSION\s*=\s*['"][^'"]+['"]/, `CURRENT_VERSION = '${targetVersion}'`),
      'utf8'
    );
  }
  if (originalPkgJsonContent !== null) {
    writeFileSync(
      srcPkgJson,
      originalPkgJsonContent.replace(/("version"\s*:\s*)"[^"]+"/, `$1"${targetVersion}"`),
      'utf8'
    );
  }
  execSync('bun run build', { cwd: webDir, stdio: 'inherit' });
  console.log('[Step 2] Production build succeeded.');
} catch (err) {
  if (originalVersionTsContent !== null) writeFileSync(srcVersionTs, originalVersionTsContent, 'utf8');
  if (originalPkgJsonContent !== null) writeFileSync(srcPkgJson, originalPkgJsonContent, 'utf8');
  console.error('[Error] Web production build failed.');
  process.exit(1);
}

// 3. Compile Windows Desktop Launchers & Updater
console.log('\n--- Step 3: Compiling C# Native Launchers and Updater ---');
try {
  const csprojs = [
    'apps/launcher/DreamDental.csproj',
    'apps/launcher/DreamDentalUpdater.csproj',
    'apps/launcher/StopDreamDental.csproj',
    'apps/launcher/KillPort4000.csproj',
    'apps/launcher/DreamDentalSetup.csproj',
  ];
  for (const csproj of csprojs) {
    if (existsSync(path.join(rootDir, csproj))) {
      execSync(`dotnet publish ${csproj} -c Release -r win-x64 --self-contained true -o apps`, {
        cwd: rootDir,
        stdio: 'inherit',
      });
    }
  }
  console.log('[Step 3] C# executables compiled and published to apps/.');
} catch (err) {
  console.error('[Error] Dotnet compilation failed.');
  process.exit(1);
}

// 4. Create Clean Application Package (DreamDental-vX.Y.Z.zip)
console.log('\n--- Step 4: Packaging Clean Application Payload ---');
const zipFileName = `DreamDental-v${targetVersion}.zip`;
const zipFilePath = path.join(outputDir, zipFileName);

if (existsSync(zipFilePath)) {
  rmSync(zipFilePath, { force: true });
}

// Staging directory for payload packaging
const stagingDir = path.join(outputDir, 'staging');
if (existsSync(stagingDir)) {
  rmSync(stagingDir, { recursive: true, force: true });
}
mkdirSync(stagingDir, { recursive: true });

// Copy executables
const executables = [
  'DreamDental.exe',
  'DreamDentalSetup.exe',
  'StopDreamDental.exe',
  'KillPort4000.exe',
  'DreamDentalUpdater.exe',
  'icon.ico',
];

for (const exe of executables) {
  const src = path.join(appsDir, exe);
  if (existsSync(src)) {
    cpSync(src, path.join(stagingDir, exe), { force: true });
  } else {
    console.warn(`[Warning] Executable not found: ${src}`);
  }
}

// Copy web assets
const webStagingDir = path.join(stagingDir, 'web');
mkdirSync(webStagingDir, { recursive: true });

const webFiles = [
  { src: path.join(webDir, 'package.json'), dest: path.join(webStagingDir, 'package.json') },
  { src: path.join(webDir, 'bun.lock'), dest: path.join(webStagingDir, 'bun.lock') },
  { src: path.join(webDir, 'build'), dest: path.join(webStagingDir, 'build') },
  { src: path.join(webDir, 'public'), dest: path.join(webStagingDir, 'public') },
  { src: path.join(webDir, 'db', 'schema.sql'), dest: path.join(webStagingDir, 'db', 'schema.sql') },
  { src: path.join(webDir, 'scripts', 'init-db.mjs'), dest: path.join(webStagingDir, 'scripts', 'init-db.mjs') },
  { src: path.join(webDir, 'src', 'config', 'version.ts'), dest: path.join(webStagingDir, 'src', 'config', 'version.ts') },
];

for (const item of webFiles) {
  if (existsSync(item.src)) {
    const parent = path.dirname(item.dest);
    if (!existsSync(parent)) mkdirSync(parent, { recursive: true });
    cpSync(item.src, item.dest, { recursive: true, force: true });
  }
}

// Stamp targetVersion across staged version metadata files
writeFileSync(path.join(stagingDir, 'version.txt'), targetVersion, 'utf8');
const stagedVersionTs = path.join(webStagingDir, 'src', 'config', 'version.ts');
if (existsSync(stagedVersionTs)) {
  const vContent = readFileSync(stagedVersionTs, 'utf8');
  writeFileSync(
    stagedVersionTs,
    vContent.replace(/CURRENT_VERSION\s*=\s*['"][^'"]+['"]/, `CURRENT_VERSION = '${targetVersion}'`),
    'utf8'
  );
}
const stagedPkgJson = path.join(webStagingDir, 'package.json');
if (existsSync(stagedPkgJson)) {
  const pContent = readFileSync(stagedPkgJson, 'utf8');
  writeFileSync(
    stagedPkgJson,
    pContent.replace(/("version"\s*:\s*)"[^"]+"/, `$1"${targetVersion}"`),
    'utf8'
  );
}
const serverAssetsDir = path.join(webStagingDir, 'build', 'server', 'assets');
if (existsSync(serverAssetsDir)) {
  for (const file of readdirSync(serverAssetsDir)) {
    if (file.startsWith('version') && file.endsWith('.js')) {
      const assetPath = path.join(serverAssetsDir, file);
      const assetContent = readFileSync(assetPath, 'utf8');
      writeFileSync(
        assetPath,
        assetContent.replace(/CURRENT_VERSION\s*=\s*['"][^'"]+['"]/, `CURRENT_VERSION = "${targetVersion}"`),
        'utf8'
      );
    }
  }
}
const stagedDataDir = path.join(webStagingDir, 'data');
mkdirSync(stagedDataDir, { recursive: true });
writeFileSync(
  path.join(stagedDataDir, 'installed-version.json'),
  JSON.stringify({ version: targetVersion, installedAt: new Date().toISOString() }, null, 2),
  'utf8'
);

// 5. CRITICAL AUDIT: Enforce zero protected clinic data inside staging payload
console.log('\n--- Step 5: Enforcing Zero Protected Data in Package ---');
const protectedPatterns = [
  'DreamDentalData',
  'database.json',
  '.env',
  'license.txt',
  'license_cache.json',
  'Patients',
  'xrays',
  'dreamdental-i18n',
  'service-account',
  'credentials',
  'private_key',
  'gcp-key',
];

function auditDir(dir) {
  const entries = execFileSync('powershell.exe', ['-Command', `Get-ChildItem -Recurse -Path "${dir}" | Select-Object -ExpandProperty FullName`], {
    encoding: 'utf8',
  }).split(/\r?\n/).filter(Boolean);

  for (const entry of entries) {
    const norm = entry.replace(/\\/g, '/').toLowerCase();
    for (const pat of protectedPatterns) {
      if (norm.includes(pat.toLowerCase())) {
        console.error(`[CRITICAL SECURITY ERROR] Protected data found in release package: ${entry}`);
        console.error('Packaging aborted immediately to protect clinic data.');
        rmSync(stagingDir, { recursive: true, force: true });
        process.exit(1);
      }
    }
  }
}

auditDir(stagingDir);
console.log('[Step 5] PASS: Verified 0 protected data paths exist in staging payload.');

// 6. Compress staging folder into release ZIP using PowerShell Compress-Archive
console.log('\n--- Step 6: Creating ZIP Archive ---');
const psCompress = `Compress-Archive -Path "${stagingDir}\\*" -DestinationPath "${zipFilePath}" -CompressionLevel Optimal -Force`;
execFileSync('powershell.exe', ['-Command', psCompress]);
rmSync(stagingDir, { recursive: true, force: true });

// 7. Calculate SHA-256 Hash
console.log('\n--- Step 7: Calculating SHA-256 Hash ---');
const fileBuffer = readFileSync(zipFilePath);
const sha256Hash = createHash('sha256').update(fileBuffer).digest('hex').toLowerCase();
const packageSize = fileBuffer.length;
console.log(`[Package] File: ${zipFileName}`);
console.log(`[Package] Size: ${packageSize} bytes (${(packageSize / (1024 * 1024)).toFixed(2)} MB)`);
console.log(`[Package] SHA-256: ${sha256Hash}`);

// 8. Generate Immutable Version Manifest (X.Y.Z.json)
console.log('\n--- Step 8: Generating Manifests ---');
const releaseDate = new Date().toISOString().slice(0, 10);
const downloadUrl = `https://github.com/sef222/dreamdental-releases-ota/releases/download/v${targetVersion}/${zipFileName}`;

const manifest = {
  version: targetVersion,
  channel,
  mandatory: isMandatory,
  minimumVersion: minimumVersion || undefined,
  releaseDate,
  downloadUrl,
  sha256: sha256Hash,
  size: packageSize,
  releaseNotes: {
    new: [`DreamDental version ${targetVersion} release.`],
    improved: ['Application performance and stability enhancements.'],
    fixed: ['Bug fixes and UI refinements.'],
    security: ['Enforced data protection and secure update boundaries.'],
  },
};

const manifestPath = path.join(outputDir, `${targetVersion}.json`);
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
console.log(`[Manifest] Created: ${manifestPath}`);

// 9. Generate Updated latest.json for Channel
const channelLatest = {
  version: targetVersion,
  manifestUrl: `https://raw.githubusercontent.com/sef222/dreamdental-releases-ota/main/${channel}/${targetVersion}.json`,
};

const latestPath = path.join(outputDir, 'latest.json');
writeFileSync(latestPath, JSON.stringify(channelLatest, null, 2), 'utf8');
console.log(`[Channel Index] Created: ${latestPath}`);

// Restore local workspace version files so local installation can still test OTA upgrading to targetVersion
if (originalVersionTsContent !== null) {
  writeFileSync(srcVersionTs, originalVersionTsContent, 'utf8');
}
if (originalPkgJsonContent !== null) {
  writeFileSync(srcPkgJson, originalPkgJsonContent, 'utf8');
}
if (originalVersion) {
  const localServerAssetsDir = path.join(webDir, 'build', 'server', 'assets');
  if (existsSync(localServerAssetsDir)) {
    for (const file of readdirSync(localServerAssetsDir)) {
      if (file.startsWith('version') && file.endsWith('.js')) {
        const assetPath = path.join(localServerAssetsDir, file);
        const assetContent = readFileSync(assetPath, 'utf8');
        writeFileSync(
          assetPath,
          assetContent.replace(/CURRENT_VERSION\s*=\s*['"][^'"]+['"]/, `CURRENT_VERSION = "${originalVersion}"`),
          'utf8'
        );
      }
    }
  }
}

console.log('\n================================================================');
console.log('RELEASE PACKAGE READY FOR MANUAL UPLOAD');
console.log('================================================================');
console.log(`Version:     ${targetVersion}`);
console.log(`Channel:     ${channel}`);
console.log(`ZIP Asset:   ${zipFilePath}`);
console.log(`SHA-256:     ${sha256Hash}`);
console.log('\nNext Manual Steps:');
console.log(`1. In the public repository "sef222/dreamdental-releases-ota":`);
console.log(`   Create a new GitHub Release with tag "v${targetVersion}".`);
console.log(`2. Upload the file "${zipFileName}" as the Release Asset.`);
console.log(`3. Commit the generated files to "sef222/dreamdental-releases-ota":`);
console.log(`   - Copy "${targetVersion}.json" into "${channel}/${targetVersion}.json"`);
console.log(`   - Copy "latest.json" into "${channel}/latest.json"`);
console.log(`4. Push the metadata commit to GitHub.`);
console.log('================================================================\n');

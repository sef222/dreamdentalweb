import fs from "node:fs";
import path from "node:path";

const deadFiles = [
  "src/auth.js",
  "src/utils/create.js",
  "src/utils/useAuth.js",
  "src/utils/useHandleStreamResponse.js",
  "src/utils/useUpload.js",
  "src/utils/useUser.js",
];

console.log("=== Cleaning up dead & orphaned prototype files ===");

for (const rel of deadFiles) {
  const fullPath = path.resolve(process.cwd(), rel);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
    console.log(`✔ Removed dead file: ${rel}`);
  } else {
    console.log(`- File not found (already removed): ${rel}`);
  }
}

console.log("Dead code cleanup complete!");

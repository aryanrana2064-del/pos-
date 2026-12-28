// Copies static assets + native deps into the standalone output, then runs electron-builder.
import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const standalone = path.join(root, ".next", "standalone");

if (!fs.existsSync(path.join(standalone, "server.js"))) {
  console.error("Standalone build not found. Run `npm run build` first.");
  process.exit(1);
}

// Next standalone does not include .next/static or public/
fs.cpSync(path.join(root, ".next", "static"), path.join(standalone, ".next", "static"), { recursive: true });
if (fs.existsSync(path.join(root, "public"))) {
  fs.cpSync(path.join(root, "public"), path.join(standalone, "public"), { recursive: true });
}

// Ensure better-sqlite3 native module is present (traced deps sometimes miss the .node binary)
const srcSqlite = path.join(root, "node_modules", "better-sqlite3");
const dstSqlite = path.join(standalone, "node_modules", "better-sqlite3");
if (fs.existsSync(srcSqlite)) {
  fs.cpSync(srcSqlite, dstSqlite, { recursive: true });
}

// Replace symlinks with real file copies — Next standalone emits absolute-path
// symlinks that break when packaged, and electron-builder can't create symlinks
// on Windows without Developer Mode (EPERM).
function fixSymlinks(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) {
      const real = fs.realpathSync(p);
      fs.rmSync(p);
      fs.cpSync(real, p, { recursive: true });
      console.log("dereferenced symlink:", path.relative(root, p));
    } else if (e.isDirectory()) {
      fixSymlinks(p);
    }
  }
}
fixSymlinks(standalone);

console.log("Standalone output ready at", standalone);
execSync("npx electron-builder", { stdio: "inherit", cwd: root, shell: true });

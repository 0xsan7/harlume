import { spawnSync } from "node:child_process";
import { cp, mkdir } from "node:fs/promises";
import { resolve, join, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [output, source] = process.argv.slice(2);
if (!output) throw new Error("Usage: node scripts/stage-pages.mjs <new output directory> [source checkout]");
const root = source ? pathToFileURL(resolve(source) + sep) : new URL("../", import.meta.url);
const staged = resolve(output);
const verify = spawnSync(process.execPath, [fileURLToPath(new URL("test/verify-build.mjs", root))], { stdio: "inherit" });
if (verify.error) throw verify.error;
if (verify.status !== 0) process.exit(1);
await mkdir(staged);
for (const file of ["Harlume.html", "Harlume.html.sha256", "LICENSE"]) {
  await cp(new URL(file, root), join(staged, file));
}
await cp(join(staged, "Harlume.html"), join(staged, "index.html"));
console.log("Staged identical HTML entry and offline download with checksum and license");

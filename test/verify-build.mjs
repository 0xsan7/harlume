import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("../", import.meta.url);
const hash = (bytes, encoding) => createHash("sha256").update(bytes).digest(encoding);
const expected = await readFile(new URL("Harlume.html", root));
const checksum = await readFile(new URL("Harlume.html.sha256", root), "utf8");
assert.equal(checksum, hash(expected, "hex") + "  Harlume.html\n");

const html = expected.toString("utf8");
for (const tag of ["script", "style"]) {
  const inline = html.match(new RegExp("<" + tag + ">([\\s\\S]*?)</" + tag + ">"))?.[1];
  assert.ok(inline, "Missing inline " + tag);
  assert.ok(html.includes(tag + "-src 'sha256-" + hash(inline, "base64") + "'"), "Mismatched " + tag + " policy hash");
}

const temp = await mkdtemp(join(tmpdir(), "harlume-build-"));
try {
  for (const name of ["src", "fixtures", "build.mjs"]) {
    await cp(new URL(name, root), join(temp, name), { recursive: true });
  }
  const build = spawnSync(process.execPath, [join(temp, "build.mjs")], { stdio: "inherit" });
  if (build.error) throw build.error;
  assert.equal(build.status, 0);
  const actual = await readFile(join(temp, "Harlume.html"));
  assert.ok(actual.equals(expected), "Fresh HTML differs from the release asset");
  console.log("HTML bytes, SHA-256, script CSP hash and style CSP hash verified");
} finally {
  await rm(temp, { recursive: true, force: true });
}

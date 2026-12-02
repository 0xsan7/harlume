// Node 24+ supplies the TypeScript eraser. The delivered HTML needs only a browser.
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { stripTypeScriptTypes } from "node:module";
import { Script } from "node:vm";
const path = name => new URL(name, import.meta.url);
// HTML parsers normalize CRLF, so hash and write the same LF text on every platform.
const read = async name => (await readFile(path(name), "utf8")).replace(/\r\n/g, "\n");
const hash = s => createHash("sha256").update(s).digest("base64");
const engine = (await read("src/redirects.ts")).replace(/^export /gm, "");
const appImport = 'import { analyze, formatReport, maxBytes } from "./redirects.ts";\n';
const silkImport = 'import { setupSilk } from "./silk.ts";';
const silk = (await read("src/silk.ts")).replace(/^export /gm, "");
const app = await read("src/app.ts");
if (!app.startsWith(appImport) || !app.includes(silkImport)) throw new Error("Unexpected browser entry import");
const script = '(() => {\n"use strict";\n' + stripTypeScriptTypes(engine + "\n" + silk + "\n" + app.slice(appImport.length).replace(silkImport, "")) + '\n})();';
if (/<\/script/i.test(script)) throw new Error("Inline script delimiter in bundle");
new Script(script, { filename: "Harlume inline script" });
const page = await read("src/page.html");
const style = page.match(/<style>([\s\S]*?)<\/style>/)[1];
const examples = Object.fromEntries(await Promise.all(["loop", "success", "truncated"].map(async name => {
  const capture = JSON.parse(await read(`fixtures/${name}.har`));
  return [name, JSON.stringify(capture)];
})));
// The inert template stores JSON text. Escape markup and character-reference delimiters.
const exampleText = JSON.stringify(examples).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const replacements = {
  __SILK_POSTER__: (await readFile(path("src/silk-poster.webp"))).toString("base64"),
  __SCRIPT_HASH__: hash(script), __STYLE_HASH__: hash(style), __DEMO_CAPTURES__: exampleText, __SCRIPT__: script,
};
await writeFile(path("Harlume.html"), page.replace(/__(?:SILK_POSTER|SCRIPT_HASH|STYLE_HASH|DEMO_CAPTURES|SCRIPT)__/g,
  placeholder => replacements[placeholder]));

// Exercise Chrome's bundled DevTools importer and sanitized HAR writer, using synthetic data only.
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { analyze, formatReport } from "../src/redirects.ts";
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const input = await readFile(new URL("../fixtures/canaries.har",import.meta.url),"utf8");
const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || undefined,headless:true});
try {
  const page = await browser.newPage({offline:true});
  await page.goto("devtools://devtools/bundled/inspector.html",{waitUntil:"domcontentloaded"});
  const output = await page.evaluate(async input => {
    const {i18n} = await import("./core/i18n/i18n.js");
    await i18n.fetchAndRegisterLocaleData("en-US");
    const {HARFormat,Importer,Writer} = await import("./models/har/har.js");
    const requests = Importer.Importer.requestsFromHARLog(new HARFormat.HARLog(JSON.parse(input).log));
    return Writer.Writer.harStringForRequests(requests,{sanitize:true},{createSubProgress:()=>({})});
  },input);
  const report = formatReport(analyze(input));
  for (const [name,s] of [["Chrome sanitized HAR",output],["Harlume ticket text",report]]) {
    const seeds = [...new Set(s.match(/CANARY_[A-Z]+/g) || [])];
    console.log(name, Buffer.byteLength(s), "bytes; retained synthetic markers:", seeds.join(", ") || "none");
  }
} finally { await browser.close(); }

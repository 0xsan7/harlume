import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import { analyze, formatReport, maxBytes } from "../src/redirects.ts";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const built = await readFile(new URL("../Harlume.html", import.meta.url));
const listen = createServer((request, response) => {
  if (!["/", "/Harlume.html"].includes(request.url)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(built);
});
let app = process.env.HARLUME_TEST_URL;
if (!app) {
  listen.listen(0, "127.0.0.1");
  await once(listen, "listening");
  app = "http://127.0.0.1:" + listen.address().port + "/";
}

let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined, headless: true,
    args: ["--disable-background-networking", "--disable-extensions"],
  });
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  const requests = [], errors = [];
  context.on("request", request => requests.push(request.url()));
  page.on("pageerror", error => errors.push(error.message));
  const res = await page.goto(app);
  assert.ok(res?.ok());
  assert.match(res.headers()["content-type"], /^text\/html\b/);
  assert.deepEqual(await res.body(), built);
  assert.equal(await page.locator("#offline-download").isVisible(), true);
  assert.deepEqual(requests, [app]);

  const fixture = JSON.parse(await readFile(new URL("../fixtures/canaries.har", import.meta.url), "utf8"));
  const seed = fixture.log.entries;
  fixture.log.entries = Array.from({ length: 2500 }, (_, i) => seed[i < 100 ? 0 : 1]);
  const compact = JSON.stringify(fixture);
  const large = compact + " ".repeat(maxBytes - Buffer.byteLength(compact));
  const expected = formatReport(analyze(large));
  const outcome = await page.evaluate(input => new Promise(resolve => {
    const picker = document.querySelector("#capture");
    const observer = new MutationObserver(() => {
      if (document.querySelector("#copy").disabled) return;
      observer.disconnect();
      resolve({ elapsed: performance.now() - start, text: document.querySelector("#preview").textContent });
    });
    observer.observe(document.querySelector("#copy"), { attributes: true, attributeFilter: ["disabled"] });
    const transfer = new DataTransfer();
    transfer.items.add(new File([input], "CANARY_FILENAME.har"));
    picker.files = transfer.files;
    const start = performance.now();
    picker.dispatchEvent(new Event("change"));
  }), large);
  assert.equal(outcome.text, expected);
  assert.doesNotMatch(await page.locator("body").innerText(), /CANARY_|example\.test/);
  assert.equal(await page.locator("#observations li").count(), 100);
  assert.deepEqual(requests, [app]);

  const download = page.waitForEvent("download");
  await page.locator("#offline-download").click();
  const file = await download;
  assert.equal(file.suggestedFilename(), "Harlume.html");
  assert.deepEqual(await readFile(await file.path()), built);
  assert.ok(requests.every(url => url === app || url === new URL("Harlume.html", app).href));
  assert.deepEqual(errors, []);
  console.log("Hosted " + (process.env.HARLUME_TEST_URL ? "URL" : "loopback") +
    ": identical offline download, no analysis requests, and 8 MiB / 2,500 entries / 100 redirects loaded in " +
    Math.round(outcome.elapsed) + " ms (single browser run).");
} finally {
  await browser?.close();
  if (listen.listening) listen.close();
}

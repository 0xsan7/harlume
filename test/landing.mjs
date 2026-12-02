import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { analyze, formatReport } from "../src/redirects.ts";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const app = new URL("../Harlume.html", import.meta.url).href;
const expected = formatReport(analyze(await readFile(new URL("../fixtures/success.har", import.meta.url), "utf8")));
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ["--disable-webgl"],
});
try {
  const context = await browser.newContext({ offline: true, reducedMotion: "no-preference" });
  const requests = [];
  context.on("request", request => requests.push(request.url()));
  const page = await context.newPage();
  await page.goto(app);
  await page.waitForFunction(() => document.querySelector("#silk-poster").getContext("2d").getImageData(600, 200, 1, 1).data[3] === 255);
  assert.equal(await page.locator(".hero canvas").count(), 1);
  assert.equal(await page.getByRole("button", { name: /motion/i }).count(), 0);
  const heroPixels = () => page.locator("#silk-poster").evaluate(canvas => canvas.toDataURL());
  const initial = await heroPixels();
  await page.mouse.move(300, 200, { steps: 8 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await heroPixels(), initial);
  await page.getByRole("link", { name: "Open workspace" }).click();
  assert.equal(await page.evaluate(() => document.activeElement.id), "workspace");
  await page.getByRole("button", { name: "Try the example" }).press("Enter");
  assert.equal(await page.locator("#preview").textContent(), expected);
  assert.equal(await page.evaluate(() => document.activeElement.id), "report-label");
  assert.deepEqual(requests, [app]);
  console.log("Landing: static Silk artwork, keyboard entry, matching example and offline operation passed with WebGL disabled.");
} finally {
  await browser.close();
}

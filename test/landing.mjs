import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { analyze, formatReport } from "../src/redirects.ts";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const app = new URL("../Harlume.html", import.meta.url).href;
const expected = formatReport(analyze(await readFile(new URL("../fixtures/success.har", import.meta.url), "utf8")));
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const context = await browser.newContext({ offline: true, reducedMotion: "reduce" });
  const requests = [];
  context.on("request", request => requests.push(request.url()));
  const page = await context.newPage();
  await page.goto(app);
  await page.waitForFunction(() => document.querySelector("#silk-poster").getContext("2d").getImageData(600, 200, 1, 1).data[3] === 255);
  assert.equal(await page.locator("#silk").isHidden(), true);
  await page.getByRole("link", { name: "Open workspace" }).click();
  assert.equal(await page.evaluate(() => document.activeElement.id), "workspace");
  await page.getByRole("button", { name: "Try the example" }).press("Enter");
  assert.equal(await page.locator("#preview").textContent(), expected);
  assert.equal(await page.evaluate(() => document.activeElement.id), "report-label");
  const motion = page.locator("#motion");
  await page.evaluate(() => {
    window.draws = 0;
    const draw = WebGLRenderingContext.prototype.drawArrays;
    WebGLRenderingContext.prototype.drawArrays = function (...args) {
      window.draws++;
      return draw.apply(this, args);
    };
  });
  await motion.click();
  await page.waitForFunction(() => window.draws > 2);
  await motion.click();
  assert.equal(await motion.getAttribute("aria-pressed"), "false");
  const paused = await page.evaluate(() => window.draws);
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => window.draws), paused);
  await motion.click();
  await page.locator("#silk").evaluate(canvas => canvas.getContext("webgl").getExtension("WEBGL_lose_context").loseContext());
  await page.waitForFunction(() => document.querySelector("#motion").disabled);
  assert.equal(await page.locator("#silk").isHidden(), true);
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl" ? null : get.call(this, type, ...args);
    };
  });
  await page.reload();
  await motion.click();
  assert.equal(await motion.isDisabled(), true);
  await page.locator("#hero-demo").click();
  assert.equal(await page.locator("#preview").textContent(), expected);
  assert.deepEqual(requests, [app, app]);
  console.log("Landing: static reduced-motion entry, keyboard CTAs, matching synthetic report, WebGL draw/pause, context loss, GPU fallback and offline requests passed.");
} finally {
  await browser.close();
}

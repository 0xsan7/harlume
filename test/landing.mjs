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
  const context = await browser.newContext({ offline: true, hasTouch: true, reducedMotion: "no-preference" });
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

  for (const [width, height, stacked] of [[320, 568, true], [390, 844, true], [740, 360, true], [768, 1024, true], [1024, 768, false]]) {
    await page.setViewportSize({ width, height });
    const how = page.getByRole("region", { name: "How it works" });
    const privacy = page.getByRole("region", { name: "Privacy" });
    const first = await how.boundingBox();
    const second = await privacy.boundingBox();
    if (stacked) {
      assert.equal(first.x, second.x);
      assert.equal(first.width, second.width);
      assert.ok(second.y >= first.y + first.height + 16, `Guidance should stack at ${width}px`);
    } else {
      assert.equal(first.y, second.y);
      assert.ok(second.x >= first.x + first.width, "Guidance columns should not overlap");
    }
    for (const [target, id, title] of [[how, "how-it-works", "How it works"], [privacy, "privacy", "Privacy"]]) {
      assert.ok(await target.locator("p").evaluate(p => parseFloat(getComputedStyle(p).fontSize) >= 16));
      const link = page.getByRole("link", { name: title, exact: true });
      if (stacked) await link.tap();
      else await link.press("Enter");
      assert.deepEqual(await page.evaluate(() => [location.hash, document.activeElement.id]), ["#" + id, id]);
      const heading = await target.getByRole("heading").boundingBox();
      assert.ok(heading.y >= 0 && heading.y + heading.height <= height, `${title} should be visible at ${width}px`);
    }
  }
  assert.deepEqual(requests, [app]);
  console.log("Landing: static Silk artwork, matching example, responsive guidance and touch/keyboard navigation passed offline with WebGL disabled.");
} finally {
  await browser.close();
}

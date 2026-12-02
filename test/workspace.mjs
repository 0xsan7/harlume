import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  headless: true,
  args: ["--disable-background-networking", "--disable-extensions"],
});
const app = new URL("../Harlume.html", import.meta.url).href;
try {
  const context = await browser.newContext({ offline: true, acceptDownloads: true, colorScheme: "light" });
  const page = await context.newPage();
  const requests = [];
  const downloads = [];
  const problems = [];
  context.on("request", request => requests.push(request.url()));
  page.on("download", download => downloads.push(download.suggestedFilename()));
  page.on("pageerror", error => problems.push(error.message));
  page.on("console", message => { if (message.type() === "error") problems.push(message.text()); });

  await page.goto(app);
  assert.equal(await page.locator("#offline-download").isHidden(), true);
  assert.equal(await page.locator("#save-text").isDisabled(), true);
  assert.equal(await page.locator("html").getAttribute("data-theme"), "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");

  await page.locator("#demo").click();
  await page.waitForFunction(() => !document.querySelector("#save-text").disabled);
  assert.deepEqual(downloads, []);
  assert.equal(await page.getByText("Recorded redirect instruction", { exact: true }).isVisible(), true);
  const candidate = page.getByRole("link", { name: "Candidate follow-up #2" });
  await candidate.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.id), "redirect-2");
  assert.equal(page.url(), app);
  const preview = await page.locator("#preview").textContent();

  function contrastPairs() {
    return page.evaluate(() => {
      const luminance = color => {
        const channels = color.match(/[\d.]+/g).slice(0, 3).map(channel => Number(channel) / 255);
        return channels.map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
          .reduce((sum, channel, index) => sum + channel * [.2126, .7152, .0722][index], 0);
      };
      const pairs = [[".lede span","body"], [".outcome:not([data-uncertain])",".outcome:not([data-uncertain])"],
        [".outcome[data-uncertain]",".outcome[data-uncertain]"], ["#copy","#copy"], [".site-nav a","header"]];
      return pairs.map(([selector,background]) => {
        const foreground = luminance(getComputedStyle(document.querySelector(selector)).color);
        const surface = luminance(getComputedStyle(document.querySelector(background)).backgroundColor);
        return [selector, (Math.max(foreground, surface) + .05) / (Math.min(foreground, surface) + .05)];
      });
    });
  }

  for (const [viewport, theme] of [
    [{ width: 1280, height: 900 }, "dark"],
    [{ width: 820, height: 1000 }, "dark"],
    [{ width: 375, height: 1300 }, "light"],
  ]) {
    await page.setViewportSize(viewport);
    if (theme === "light") await page.locator("#theme").press("Enter");
    assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    // Let the button color finish its short transition before measuring and capturing.
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const [selector, ratio] of await contrastPairs()) assert.ok(ratio >= 4.5, theme + ": " + selector + " contrast " + ratio);
    if (process.env.HARLUME_WORKSPACE_SCREENS) {
      const sample = await browser.newPage({ offline: true, colorScheme: theme, reducedMotion: "reduce",
        viewport: { width: viewport.width, height: viewport.width > 820 ? 1100 : viewport.width > 375 ? 1450 : 1650 } });
      await sample.goto(app);
      await sample.locator("#example").selectOption(theme === "light" ? "truncated" : "loop");
      await sample.locator("#demo").click();
      await sample.mouse.move(1, 1);
      await sample.screenshot({ path: process.env.HARLUME_WORKSPACE_SCREENS + "/" + viewport.width + "-" + theme + ".png" });
      await sample.close();
    }
  }

  const save = page.waitForEvent("download");
  await page.locator("#save-text").press("Enter");
  const artifact = await save;
  assert.equal(artifact.suggestedFilename(), "harlume-report.txt");
  assert.equal(await readFile(await artifact.path(), "utf8"), preview);
  assert.doesNotMatch(preview, /CANARY_|example\.test|https?:\/\//);

  await page.locator("#reset").click();
  assert.equal(await page.locator("#save-text").isDisabled(), true);
  assert.equal(await page.locator("#export-status").textContent(), "");
  const storage = await context.storageState();
  assert.deepEqual(storage, { cookies: [], origins: [] });
  assert.deepEqual(downloads, ["harlume-report.txt"]);
  assert.deepEqual(requests.filter(url => !url.startsWith("blob:")), [app]);
  assert.deepEqual(problems, []);
  const remoteImage = "https://asset.example.test/favicon.svg";
  let reachedNetwork = false;
  await context.route(remoteImage, route => {
    reachedNetwork = true;
    return route.abort();
  });
  const blockedImage = await page.evaluate(src => new Promise(resolve => {
    document.addEventListener("securitypolicyviolation", event => resolve(event.effectiveDirective), { once: true });
    const image = new Image();
    image.src = src;
    document.body.append(image);
  }), remoteImage);
  assert.equal(blockedImage, "img-src");
  // Chromium can report an attempted request even when CSP prevents dispatch.
  assert.equal(reachedNetwork, false);
  console.log("Workspace: system/manual themes, three viewports, measured text contrast, keyboard timeline, exact explicit text download and offline isolation passed.");
} finally {
  await browser.close();
}

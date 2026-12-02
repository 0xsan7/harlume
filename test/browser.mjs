// Optional test tools only. Set PLAYWRIGHT_MODULE and CHROME_PATH for an existing installation.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { analyze, formatReport } from "../src/redirects.ts";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const app = new URL("../Harlume.html", import.meta.url).href;
const fixture = n => fileURLToPath(new URL("../fixtures/"+n+".har",import.meta.url));
const browser = await chromium.launch({executablePath: process.env.CHROME_PATH || undefined,
  headless:true, args:["--disable-background-networking","--disable-extensions"]});
try {
  const context = await browser.newContext({offline:true, acceptDownloads:false});
  const page = await context.newPage();
  const requests = [], faults = [], messages = [];
  context.on("request",r=>requests.push(r.url()));
  page.on("pageerror",()=>faults.push("page error"));
  page.on("console",msg=>messages.push(msg.text()));
  page.on("dialog",async d=>{faults.push("dialog");await d.dismiss()});
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  const transports = [];
  cdp.on("Network.requestWillBeSent",e=>transports.push(e.request.url));
  cdp.on("Network.webSocketCreated",()=>faults.push("websocket"));
  await page.goto(app);
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  assert.equal(await page.locator("#copy").isDisabled(),true);
  assert.equal(await page.locator("#reset").isDisabled(),true);
  assert.equal(await page.getByText("No capture loaded").isVisible(),true);
  if (process.env.HARLUME_SCREEN_DIR) {
    await page.setViewportSize({width:1200,height:850});
    await page.screenshot({path:process.env.HARLUME_SCREEN_DIR+"/empty.png"});
  }
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(".skip").evaluate(link=>link===document.activeElement),true);
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(()=>document.activeElement.id),"workspace");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(()=>document.activeElement.id),"choose");
  const picked = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  await (await picked).setFiles(fixture("loop"));
  await page.waitForFunction(()=>!document.querySelector("#copy").disabled);
  await page.locator("#share summary").focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#preview").isVisible(),true);
  await page.locator("#reset").focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(()=>document.activeElement.id),"choose");
  assert.equal(await page.locator("#preview").textContent(),"");
  assert.equal(await page.locator("#observations li").count(),0);
  assert.equal(await page.locator("#copy").isDisabled(),true);

  async function dropFiles(files) {
    await page.evaluate(files=>{
      const target = document.querySelector("#drop");
      const transfer = new DataTransfer();
      for (const {text,name} of files) transfer.items.add(new File([text],name));
      target.dispatchEvent(new DragEvent("dragover",{bubbles:true,cancelable:true,dataTransfer:transfer}));
      if (!target.hasAttribute("data-dragging")) throw new Error("No visual drop target");
      target.dispatchEvent(new DragEvent("drop",{bubbles:true,cancelable:true,dataTransfer:transfer}));
    },files);
    assert.equal(await page.locator("#drop").getAttribute("data-dragging"),null);
  }
  const rawCanaries = await readFile(fixture("canaries"),"utf8");
  const canaryFile = {text:rawCanaries, name:"CANARY_DROP_FILENAME.har"};
  await dropFiles([canaryFile,canaryFile]);
  assert.match(await page.locator("#status").textContent(),/one HAR file/);
  await dropFiles([canaryFile]);
  await page.waitForFunction(()=>!document.querySelector("#copy").disabled);
  assert.equal(await page.locator("#preview").textContent(),formatReport(analyze(rawCanaries)));
  assert.doesNotMatch(await page.locator("body").innerText(),/CANARY_|example\.test/);

  await page.evaluate(()=>{
    const original = File.prototype.text;
    File.prototype.text = async function() {
      if (this.name === "stale.har") await new Promise(resolve=>window.finishReadForTest=resolve);
      return original.call(this);
    };
  });
  await dropFiles([{...canaryFile,name:"stale.har"}]);
  assert.equal(await page.locator("#report").getAttribute("aria-busy"),"true");
  assert.equal(await page.locator("#status").textContent(),"Reading locally…");
  await page.locator("#reset").click();
  await page.evaluate(()=>window.finishReadForTest());
  await page.waitForTimeout(50);
  assert.equal(await page.locator("#report").getAttribute("aria-busy"),"false");
  assert.equal(await page.locator("#preview").textContent(),"");
  assert.equal(await page.locator("#copy").isDisabled(),true);

  for (const n of ["loop","success","truncated","relative","concurrent","bad-targets","canaries","markup"]) {
    await page.locator("#capture").setInputFiles(fixture(n));
    const expected = formatReport(analyze(await readFile(fixture(n),"utf8")));
    await page.waitForFunction(s=>document.querySelector("#preview").textContent===s,expected);
    assert.doesNotMatch(await page.locator("body").innerText(),/CANARY_|example\.test/);
    assert.equal(await page.locator("#preview *").count(),0);
  }
  for (let i=0; i<2; i++) {
    await page.locator("#capture").setInputFiles(fixture("canaries"));
    await page.waitForFunction(()=>!document.querySelector("#copy").disabled);
    assert.equal(await page.locator("#preview").textContent(),formatReport(analyze(rawCanaries)));
    assert.equal(await page.locator("#capture").evaluate(input=>input.files.length),0);
  }
  // Exercise the clipboard boundary without changing the user's system clipboard.
  await page.evaluate(()=>Object.defineProperty(navigator,"clipboard",{configurable:true,
    value:{writeText:async v=>{window.copiedForTest=v}}}));
  await page.locator("#copy").click();
  assert.equal(await page.evaluate(()=>window.copiedForTest),await page.locator("#preview").textContent());
  await page.evaluate(()=>Object.defineProperty(navigator,"clipboard",{value:undefined}));
  await page.locator("#copy").click();
  assert.equal(await page.evaluate(()=>getSelection().toString()),await page.locator("#preview").textContent());
  assert.equal(await page.locator("#preview").isVisible(),true);
  assert.equal(await page.evaluate(()=>document.activeElement.id),"preview");
  for (const [data,message] of [[Buffer.from("{CANARY_ERROR"),"Cannot analyze"],[Buffer.alloc(8388609),"exceeds"],[Buffer.alloc(0),"empty"]]) {
    await page.locator("#capture").setInputFiles({name:"CANARY_FILENAME.har",mimeType:"application/json",buffer:data});
    await page.waitForFunction(s=>document.querySelector("#status").textContent.includes(s),message);
    assert.equal(await page.locator("#preview").textContent(),"");
    assert.equal(await page.locator("#copy").isDisabled(),true);
  }
  await dropFiles([{name:"no-redirects.har",text:'{"log":{"version":"1.2","entries":[]}}'}]);
  await page.waitForFunction(()=>!document.querySelector("#copy").disabled);
  assert.equal(await page.locator("#no-observations").isVisible(),true);
  assert.equal(await page.locator("#observations li").count(),0);
  for (const [name, count, outcome] of [
    ["loop",3,"Candidate follow-up #2"], ["success",2,"Candidate follow-up HTTP 200"], ["truncated",2,"ambiguous"]
  ]) {
    await page.locator("#example").selectOption(name);
    await page.locator("#demo").focus();
    await page.keyboard.press("Enter");
    const expected = formatReport(analyze(await readFile(fixture(name),"utf8")));
    assert.equal(await page.locator("#preview").textContent(),expected);
    assert.equal(await page.locator("#observations li").count(),count);
    assert.equal(await page.getByText(outcome,{exact:true}).isVisible(),true);
    assert.equal(await page.locator("#example-source").isVisible(),true);
    assert.equal(await page.locator("#evidence").isVisible(),name!=="success");
    assert.match(await page.locator("#result").innerText(),/Browser navigation causality .* unverified/);
    assert.doesNotMatch(await page.locator("body").innerText(),/CANARY_|example\.test/);
  }
  for (const width of [320,375,820,1200]) {
    await page.setViewportSize({width,height:850});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.HARLUME_SCREEN_DIR && [375,1200].includes(width)) {
      await page.screenshot({path:process.env.HARLUME_SCREEN_DIR+"/"+width+".png",fullPage:true});
    }
  }
  assert.deepEqual(requests,[app]); assert.deepEqual(transports,[app]);
  assert.deepEqual(faults,[]); assert.deepEqual(messages,[]);
  console.log("Chrome "+browser.version()+" • 8 offline fixtures and 3 built-in examples • file chooser, drops, repeat import, reset and stale read • keyboard and clipboard • 320/375/820/1200px layouts • only the local document requested");
} finally { await browser.close(); }

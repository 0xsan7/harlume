import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { analyze, formatReport } from '../src/redirects.ts';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const temp = await mkdtemp(join(tmpdir(), 'harlume-browser-audit-'));
const app = new URL('../Harlume.html', import.meta.url);
const html = await readFile(app, 'utf8');
const fixtures = new URL('../fixtures/', import.meta.url);
for (const tag of ['script','style']) {
  const inline = html.match(new RegExp('<'+tag+'>([\\s\\S]*?)</'+tag+'>'))[1];
  const hash = createHash('sha256').update(inline).digest('base64');
  assert.ok(html.includes(tag+"-src 'sha256-"+hash+"'"));
}

const browser = await chromium.launch({executablePath: process.env.CHROME_PATH, headless:true});
try {
  // Playwright fulfills every request. The three manual requests have known independent causes.
  const harPath = join(temp, 'manual.har');
  const ctx = await browser.newContext({serviceWorkers:'block'});
  const served = [];
  await ctx.route('**/*', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({contentType:'text/html',body:'<title>Audit</title>'});
    const location = path === '/a' ? '/b' : '/a';
    served.push({url:route.request().url(), method:route.request().method(), status:302, location});
    return route.fulfill({status:302,headers:{location},body:''});
  });
  const p = await ctx.newPage();
  const grounded = [];
  p.on('request', req => { if (new URL(req.url()).pathname !== '/') grounded.push(req.redirectedFrom() !== null); });
  await p.goto('https://capture.example.test/');
  const types = await p.evaluate(async () => {
    const result = [];
    for (const path of ['/a','/b','/a']) {
      const response = await fetch(path, {redirect:'manual', cache:'no-store'});
      result.push(response.type);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    return result;
  });
  const timing = await p.evaluate(() => performance.getEntriesByType('resource')
    .filter(e => e.initiatorType === 'fetch')
    .map(e => ({url:e.name, iso:new Date(performance.timeOrigin + e.startTime).toISOString(), duration:e.duration})));
  await ctx.close();
  assert.deepEqual(types, Array(3).fill('opaqueredirect'));
  assert.deepEqual(grounded, [false,false,false]);
  // Construct a HAR from observed resource timings and responses served by the mock.
  // Opaque redirect responses hide HTTP status and Location from page JavaScript.
  assert.equal(timing.length,3);
  assert.equal(served.length,3);
  const fixture = JSON.parse(await readFile(new URL('loop.har',fixtures),'utf8'));
  for (const [i,e] of fixture.log.entries.entries()) {
    const item = served[i];
    assert.equal(timing[i].url,item.url);
    e.request.url = item.url;
    e.request.method = item.method;
    e.response.status = item.status;
    e.response.redirectURL = e.response.headers[0].value = item.location;
    e.startedDateTime = timing[i].iso;
    e.time = e.timings.wait = timing[i].duration;
  }
  await writeFile(harPath,JSON.stringify(fixture));
  const manual = analyze(await readFile(harPath,'utf8'));
  assert.equal(manual.steps.length, 3);
  console.log('Independent browser requests:', types, 'redirectedFrom links:', grounded);
  console.log('Report headline:', formatReport(manual).split('\n')[1]);

  const context = await browser.newContext({serviceWorkers:'block'});
  const page = await context.newPage();
  const urls = [], attempts = [], errors = [], logs = [], sockets = [], downloads = [], popups = [];
  context.on('request', r => urls.push(r.url()));
  await context.route(/^https?:/, route => { attempts.push(route.request().url()); return route.abort(); });
  page.on('console', m => logs.push(m.text()));
  page.on('pageerror', e => errors.push(e.message));
  page.on('websocket', ws => sockets.push(ws.url()));
  page.on('download', d => downloads.push(d.suggestedFilename()));
  page.on('popup', target => popups.push(target.url()));
  await page.addInitScript(() => {
    window.auditClipboard = [];
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async s => {
      window.auditClipboard.push(s);
      throw new DOMException('Simulated denial', 'NotAllowedError');
    }}});
  });
  await page.goto(app.href);
  assert.equal(await page.evaluate(()=>navigator.onLine), true);
  const raw = await readFile(new URL('canaries.har',fixtures),'utf8');
  async function drop(text, name) {
    await page.evaluate(({text,name}) => {
      const dt = new DataTransfer();
      dt.items.add(new File([text],name,{type:'application/json'}));
      document.querySelector('#drop').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));
    },{text,name});
  }
  await drop(JSON.stringify(fixture),'manual.har');
  await page.waitForFunction(()=>!document.querySelector('#copy').disabled);
  const manualPreview = await page.locator('#preview').textContent();
  assert.equal(manualPreview,formatReport(manual));
  console.log('Shipped HTML rendered the same manual-request headline.');
  // Hold the old read; select a malformed file, then release the old read.
  await page.evaluate(() => {
    const original = File.prototype.text;
    File.prototype.text = async function() {
      if (this.name === 'AUDIT_OLD.har') await new Promise(resolve => window.releaseOld = resolve);
      return original.call(this);
    };
  });
  await drop(raw,'AUDIT_OLD.har');
  await drop('{AUDIT_BAD','AUDIT_PRIVATE.har');
  await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Cannot analyze'));
  await page.evaluate(()=>window.releaseOld());
  await page.waitForTimeout(50);
  assert.equal(await page.locator('#copy').isDisabled(), true);
  assert.equal(await page.locator('#preview').textContent(), '');
  assert.doesNotMatch(await page.locator('body').innerText(),/AUDIT_|CANARY_/);
  await drop(raw,'AUDIT_PRIVATE.har');
  await page.waitForFunction(()=>!document.querySelector('#copy').disabled);
  assert.deepEqual(await page.evaluate(()=>window.auditClipboard),[]);
  await page.locator('#copy').click();
  const report = await page.locator('#preview').textContent();
  assert.deepEqual(await page.evaluate(()=>window.auditClipboard),[report]);
  assert.equal(await page.evaluate(()=>getSelection().toString()),report);
  assert.equal(await page.locator('#preview *').count(),0);
  assert.doesNotMatch(await page.locator('body').innerText(),/AUDIT_|CANARY_|example\.test/);
  assert.deepEqual(await context.storageState(),{cookies:[],origins:[]});
  assert.deepEqual(urls,[app.href]);
  for (const channel of [attempts, errors, logs, sockets, downloads, popups]) assert.deepEqual(channel,[]);
  console.log('Online-mode local import: local document only; clean DOM, console, storage snapshot and clipboard fallback; older read discarded.');

  // Independent defensive control: a harmless local data: fetch must be refused by connect-src.
  const directive = await page.evaluate(async () => {
    const violation = new Promise(resolve=>document.addEventListener('securitypolicyviolation',e=>resolve(e.effectiveDirective),{once:true}));
    try { await fetch('data:text/plain,control'); return 'unexpected success'; } catch { return violation; }
  });
  assert.equal(directive,'connect-src');
  const changed = join(temp,'whitespace.html');
  await writeFile(changed,html.replace('<script>','<script> '));
  await page.goto(pathToFileURL(changed).href);
  await page.locator('#capture').setInputFiles({name:'control.har',mimeType:'application/json',buffer:Buffer.from(raw)});
  assert.equal(await page.locator('#status').textContent(),'Choose a capture to begin.');
  assert.ok(logs.some(s=>/inline script/i.test(s)));
  console.log('CSP hashes match; connect-src blocked local data: probe; browser refused whitespace-modified inline script.');
  await context.close();
  // Three independent requests can create this pattern without any actual redirect follow-up.
  // Assert against the distributed HTML itself as well as the engine report shape.
  assert.equal(Object.hasOwn(manual,'loop'),false);
  assert.equal(manual.repeatedInstructionSequence,true);
  assert.equal(manualPreview.split('\n')[1],
    'Repeated redirect instructions along inferred follow-ups. Browser navigation causality is unverified.');
  assert.match(manualPreview,/^Recorded redirect responses: 3\. Some follow-up evidence is incomplete\.$/m);
  assert.deepEqual(manualPreview.split('\n').filter(line => line.startsWith('#')), [
    '#1  O1/R1  302 → O1/R2  ·  candidate follow-up #2',
    '#2  O1/R2  302 → O1/R1  ·  candidate follow-up #3',
    '#3  O1/R1  302 → O1/R2  ·  no candidate follow-up',
  ]);
  assert.doesNotMatch(manualPreview,/\b(?:cycle|loop)\b/i);
} finally { await browser.close(); }

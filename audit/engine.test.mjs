import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { analyze, formatReport, maxBytes } from '../src/redirects.ts';

const fixtures = new URL('../fixtures/', import.meta.url);
const load = name => JSON.parse(readFileSync(new URL(name + '.har', fixtures), 'utf8'));
const run = capture => analyze(JSON.stringify(capture));
const error = { message: 'Unsupported or invalid capture.' };
function pair(status = 307, source = 'GET', next = 'GET') {
  const h = load('relative');
  const [a, b] = h.log.entries;
  a.response.status = status;
  a.request.method = source;
  b.request.method = next;
  return h;
}

test('a chain cannot silently bridge two known page references', () => {
  const h = load('loop');
  const [a, , c] = h.log.entries;
  h.log.pages = ['tab1', 'tab2'].map(id => ({
    id, startedDateTime: a.startedDateTime, title: id, pageTimings: {}
  }));
  a.pageref = 'tab1';
  c.pageref = 'tab2';
  const r = run(h);
  assert.equal(r.repeatedInstructionSequence, false);
  assert.deepEqual(r.steps.map(s => s.evidence), ['page context conflict','page context conflict','missing']);
  assert.ok(r.steps.every(s => s.nextStep === undefined && s.nextStatus === undefined));
  assert.match(formatReport(r), /page context conflict/);
});
test('a terminal response also constrains the page context across unknown references', () => {
  const h = load('success');
  const [a,,c] = h.log.entries;
  a.pageref = 'first';
  c.pageref = 'second';
  let r = run(h);
  assert.deepEqual(r.steps.map(s => s.evidence), ['page context conflict','page context conflict']);
  assert.ok(r.steps.every(s => s.nextStep === undefined && s.nextStatus === undefined));
  c.pageref = 'first';
  r = run(h);
  assert.deepEqual(r.steps.map(s => s.evidence), ['matched','matched']);
  assert.equal(r.steps[1].nextStatus, 200);
});

for (const status of [301, 302, 303, 307, 308]) {
  for (const [source, next] of [
    ['POST','GET'], ['POST','POST'], ['HEAD','HEAD'], ['HEAD','GET'],
    ['PATCH','GET'], ['PATCH','PATCH'], ['GET','GET']
  ]) test('browser follow-up ' + [status, source, next].join(' '), () => {
    const expected = status === 303 && source !== 'HEAD' ||
      [301, 302].includes(status) && source === 'POST' ? 'GET' : source;
    assert.equal(run(pair(status, source, next)).steps[0].evidence,
      next === expected ? 'matched' : 'missing');
  });
}
test('unrelated valid HTTP extension method preserves the usable capture', () => {
  const h = pair();
  const unrelated = structuredClone(h.log.entries[1]);
  unrelated.request.method = 'M-SEARCH';
  unrelated.request.url = 'https://other.example.test/device';
  h.log.entries.push(unrelated);
  assert.equal(run(h).steps[0].nextStatus, 200);
});
test('case-sensitive extension methods accept bounded HTTP token characters', () => {
  const extension = "aZ09!#$%&'*+-.^_\u0060|~12345";
  assert.equal(extension.length, 24);
  assert.equal(run(pair(307, extension, extension)).steps[0].nextStatus, 200);
  assert.equal(run(pair(308, 'M-Search', 'M-SEARCH')).steps[0].evidence, 'missing');
  assert.equal(run(pair(303, 'M-Search', 'GET')).steps[0].nextStatus, 200);
  for (const method of [extension+'A','GET ','G/ET','G\u00c9T','GET\n','']) {
    assert.throws(() => run(pair(307, method, 'GET')), error);
  }
});
test('a real 301 or 302 POST-to-GET rewrite is unaffected by a nearby POST', () => {
  for (const status of [301, 302]) {
    const h = pair(status, 'POST', 'GET');
    const retry = structuredClone(h.log.entries[1]);
    retry.request.method = 'POST';
    retry.startedDateTime = '2026-01-01T00:00:00.200Z';
    retry.response.status = 204;
    h.log.entries.push(retry);
    assert.equal(run(h).steps[0].nextStatus, 200);
  }
});
test('each Fetch status has exactly one eligible method across the method classes', () => {
  const methods = ['GET', 'HEAD', 'POST', 'PATCH', 'M-Search'];
  const expected = {
    301: ['GET', 'HEAD', 'GET', 'PATCH', 'M-Search'],
    302: ['GET', 'HEAD', 'GET', 'PATCH', 'M-Search'],
    303: ['GET', 'HEAD', 'GET', 'GET', 'GET'],
    307: methods,
    308: methods,
  };
  for (const [status, eligible] of Object.entries(expected)) {
    for (const [i, source] of methods.entries()) {
      for (const next of methods) {
        assert.equal(run(pair(Number(status), source, next)).steps[0].evidence,
          next === eligible[i] ? 'matched' : 'missing', [status, source, next].join(' '));
      }
    }
  }
});
test('a visit five minutes later does not compete with an immediate follow-up', () => {
  const h = pair();
  const revisit = structuredClone(h.log.entries[1]);
  revisit.startedDateTime = '2026-01-01T00:05:00Z';
  h.log.entries.push(revisit);
  assert.equal(run(h).steps[0].evidence, 'matched');
});
test('a five-minute-old instruction does not compete with a recent predecessor', () => {
  const h = pair();
  const stale = structuredClone(h.log.entries[0]);
  stale.request.url += '?old';
  stale.startedDateTime = '2025-12-31T23:55:00Z';
  h.log.entries.unshift(stale);
  assert.equal(run(h).steps[1].evidence, 'matched');
});
test('fractional timestamps that overlap cannot establish an edge', () => {
  const h = pair();
  const [a,b] = h.log.entries;
  a.startedDateTime = '2026-01-01T00:00:00.000900Z';
  a.timings.wait = a.time = 0.8;
  b.startedDateTime = '2026-01-01T00:00:00.001100Z';
  assert.equal(run(h).steps[0].evidence, 'timing uncertain');
});
test('fractional timing across a second and a UTC offset preserves overlap and the window boundary', () => {
  const h = pair();
  const [a,b] = h.log.entries;
  a.startedDateTime = '2026-01-01T05:30:00.999900000+05:30';
  a.timings.wait = a.time = 0.2;
  for (const [time, expected] of [
    ['01.000099999','timing uncertain'], ['01.000100000','matched'],
    ['11.000100000','matched'], ['11.000100001','timing uncertain'],
    ['01.00010000001','timing uncertain']
  ]) {
    b.startedDateTime = '2026-01-01T00:00:' + time + 'Z';
    assert.equal(run(h).steps[0].evidence, expected, time);
  }
});
test('an impossible calendar date cannot create a March follow-up', () => {
  const h = pair();
  h.log.entries[0].startedDateTime = '2026-02-30T00:00:00Z';
  h.log.entries[1].startedDateTime = '2026-03-02T00:00:00.100Z';
  assert.throws(() => run(h), error);
});
test('calendar validation checks the local date before applying the UTC offset', () => {
  const h = pair();
  const [a,b] = h.log.entries;
  b.startedDateTime = '2024-03-01T00:30:00.100Z';
  a.startedDateTime = '2024-02-29T23:30:00-01:00';
  assert.equal(run(h).steps[0].nextStatus, 200);
  for (const date of ['2023-02-29T23:30:00-01:00','2024-04-31T00:00:00+05:30','2024-02-29T24:00:00.0001Z']) {
    a.startedDateTime = date;
    assert.throws(() => run(h), error);
  }
});

test('URL identity, relative references and contradictory targets', () => {
  for (const [target, next, expected] of [
    ['../done?q=1#frag','https://app.example.test/done?q=1','matched'],
    ['//APP.example.test:443/x','https://app.example.test/x','matched'],
    ['?q=1','https://app.example.test/dir/start?q=1','matched'],
    ['/a%2Fb','https://app.example.test/a/b','missing'],
    ['/x?a=1&b=2','https://app.example.test/x?b=2&a=1','missing'],
    ['file:///x','https://app.example.test/x','invalid target'],
    ['https://name@app.example.test/x','https://app.example.test/x','invalid target']
  ]) {
    const h = pair();
    const [a,b] = h.log.entries;
    a.response.redirectURL = a.response.headers[0].value = target;
    b.request.url = next;
    assert.equal(run(h).steps[0].evidence, expected);
  }
  const h = pair();
  h.log.entries[0].response.headers.push({name:'LOCATION',value:'/other'});
  assert.equal(run(h).steps[0].evidence, 'conflicting targets');
});

test('serialized report keys, value domains and explicit plain-text row grammar', () => {
  const captures = readdirSync(fixtures).map(file => load(file.slice(0,-4)));
  const h = load('canaries');
  const marker = 'AUDIT_PRIVATE';
  const [a] = h.log.entries;
  h.log.comment = a.pageref = a.serverIPAddress = a.connection = marker;
  h.log.pages = [{id:marker, title:marker, startedDateTime:a.startedDateTime, pageTimings:{}}];
  a.request.cookies = a.response.cookies = a.request.queryString = [{name:marker,value:marker}];
  a.request.postData.params = [{name:marker,value:marker}];
  a.response.statusText = a.response.content.mimeType = marker;
  a._initiator = {type:'script', stack:{description:marker}};
  captures.push(h);
  const bridge = load('loop');
  bridge.log.entries[0].pageref = marker;
  bridge.log.entries[2].pageref = 'other-' + marker;
  captures.push(bridge);
  for (const capture of captures) {
    const r = run(capture);
    assert.deepEqual(Object.keys(r).sort(), ['incomplete','repeatedInstructionSequence','repeatedPair','steps']);
    for (const name of ['repeatedInstructionSequence','incomplete','repeatedPair']) assert.equal(typeof r[name], 'boolean');
    for (const s of r.steps) {
      assert.ok(Object.keys(s).every(k =>
        ['from','to','evidence','status','nextStep','nextStatus'].includes(k)));
      for (const endpoint of [s.from,s.to].filter(Boolean)) {
        assert.deepEqual(Object.keys(endpoint).sort(), ['origin','route']);
        assert.ok(Object.values(endpoint).every(n => Number.isInteger(n) && n > 0));
      }
      assert.ok([301,302,303,307,308].includes(s.status));
      assert.ok(['matched','missing','ambiguous','invalid target','conflicting targets','timing uncertain','page context conflict'].includes(s.evidence));
      if (s.nextStep !== undefined) assert.ok(Number.isInteger(s.nextStep) && s.nextStep >= 1 && s.nextStep <= r.steps.length);
      if (s.nextStatus !== undefined) assert.ok(Number.isInteger(s.nextStatus) && (s.nextStatus === 0 || s.nextStatus >= 100 && s.nextStatus <= 599));
    }
    const rendered = formatReport(r);
    assert.doesNotMatch(JSON.stringify(r) + rendered, /AUDIT_PRIVATE|CANARY_|example\.test|Bearer/);
    const rows = rendered.split('\n').filter(line => line.startsWith('#'));
    assert.equal(rows.length, r.steps.length);
    for (const line of rows) assert.match(line, /^#\d+  O\d+\/R\d+  (301|302|303|307|308) → (\?|O\d+\/R\d+)  ·  (candidate follow-up #\d+|candidate follow-up HTTP \d{3}|candidate status unavailable|no candidate follow-up|ambiguous|invalid target|conflicting targets|timing uncertain|page context conflict)$/);
  }
});

test('documented entry, redirect, header, URL and UTF-8 limits', () => {
  const h = pair();
  const [a,b] = h.log.entries;
  h.log.entries = [...Array(100).fill(a), ...Array(2400).fill(b)];
  const input = JSON.stringify(h);
  const start = performance.now();
  assert.equal(analyze(input).steps.length, 100);
  console.log('At 2,500 entries / 100 redirects:', Buffer.byteLength(input), 'bytes,', Math.round(performance.now()-start), 'ms in Node');
  h.log.entries.push(b);
  assert.throws(() => run(h), error);
  h.log.entries = Array(101).fill(a);
  assert.throws(() => run(h), error);
  h.log.entries = [a,b];
  a.response.headers = Array(512).fill(a.response.headers[0]);
  assert.equal(run(h).steps[0].evidence, 'matched');
  a.response.headers.push(a.response.headers[0]);
  assert.throws(() => run(h), error);
  h.log.entries = [b];
  b.request.url += 'a'.repeat(16384 - b.request.url.length);
  assert.equal(run(h).steps.length, 0);
  b.request.url += 'a';
  assert.throws(() => run(h), error);
  const base = JSON.stringify({log:{version:'1.2',entries:[],comment:'é'}});
  const exact = base.padEnd(base.length + maxBytes - Buffer.byteLength(base));
  assert.equal(analyze(exact).steps.length,0);
  assert.throws(() => analyze(exact+' '), error);
});

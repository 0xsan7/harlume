import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyze, formatReport, maxBytes } from "../src/redirects.ts";
const raw = n => readFileSync(new URL("../fixtures/"+n+".har", import.meta.url), "utf8");
const run = n => analyze(raw(n));
const mutate = (n, fn) => {
  const h = JSON.parse(raw(n)); fn(h.log.entries,h.log); return analyze(JSON.stringify(h));
};
test("repeated instructions are visible along inferred follow-ups", () => {
  const r = run("loop"); assert.equal(r.repeatedInstructionSequence,true);
  assert.deepEqual(r.steps.map(s=>s.nextStep),[2,3,undefined]);
  assert.equal(r.steps[2].evidence,"missing");
  const report = formatReport(r);
  assert.match(report, /^Repeated redirect instructions along inferred follow-ups\. Browser navigation causality is unverified\.$/m);
  assert.match(report, /candidate follow-up #2/);
  assert.match(report, /no candidate follow-up/);
});
test("normal return through the same origins", () => {
  const r = run("success"); assert.equal(r.repeatedInstructionSequence,false); assert.equal(r.incomplete,false);
  assert.equal(r.steps[1].nextStatus,200); assert.equal(r.steps[0].from.origin,r.steps[1].to.origin);
  assert.notEqual(r.steps[0].from.route,r.steps[1].to.route);
});
test("truncated and ambiguous requests remain separate", () => {
  assert.deepEqual(run("truncated").steps.map(s=>s.evidence),["ambiguous","missing"]);
});
test("relative URL, query and fragment identity",()=>{
  assert.equal(run("relative").steps[0].nextStatus,200);
  assert.equal(mutate("relative", es=>es[1].request.url += "0").steps[0].evidence,"missing");
});
test("ignore unrelated concurrent requests and file order",()=>{
  assert.deepEqual(run("concurrent"),mutate("concurrent", es=>es.reverse()));
  assert.equal(run("concurrent").steps[0].nextStatus,200);
});
test("conflicting and malformed target evidence",()=>{
  assert.deepEqual(run("bad-targets").steps.map(s=>s.evidence),["conflicting targets","invalid target"]);
});
for (const name of ["canaries","markup"]) test(name+" never reaches the report or schema",()=>{
  const r=run(name);
  assert.doesNotMatch(JSON.stringify(r)+formatReport(r),/CANARY_|https?:|example\.test|<img|<script|Bearer/);
  assert.equal(r.steps[0].nextStatus,200);
});
test("competing predecessors, timestamp ties and overlapping requests",()=>{
  assert.equal(mutate("concurrent",es=>es.push(structuredClone(es[0]))).steps[0].evidence,"ambiguous");
  for (const time of [1000,-1]) assert.equal(mutate("concurrent",es=>es[0].time=time).steps[0].evidence,"timing uncertain");
  assert.equal(mutate("concurrent",es=>es[2].startedDateTime=es[0].startedDateTime).steps[0].evidence,"timing uncertain");
});
test("a terminal return to the same URL does not repeat a redirect instruction",()=>{
  assert.equal(mutate("loop",es=>es[2].response.status=200).repeatedInstructionSequence,false);
});
test("a much later visit to the target remains timing-uncertain",()=>{
  const r = mutate("relative", es => { es[1].startedDateTime = "2026-01-01T00:05:00Z"; });
  assert.equal(r.steps[0].evidence, "timing uncertain");
  assert.equal(r.steps[0].nextStatus, undefined);
});
test("repeated reciprocal instructions remain visible when individual matches are ambiguous",()=>{
  const r=mutate("loop", es=>{
    const b=structuredClone(es[1]); b.startedDateTime="2026-01-01T00:00:00.300Z"; es.push(b);
  });
  assert.equal(r.repeatedInstructionSequence,false); assert.equal(r.repeatedPair,true);
  assert.match(formatReport(r),/^Repeated circular redirect instructions\. Browser navigation causality is unverified\.$/m);
});
test("method, page and full query constrain candidates",()=>{
  assert.equal(mutate("relative",es=>es[0].request.method="POST").steps[0].evidence,"missing");
  assert.equal(mutate("relative",es=>{es[0].request.method="POST";es[0].response.status=303}).steps[0].nextStatus,200);
  assert.equal(mutate("relative",es=>{es[0].pageref="one";es[1].pageref="two"}).steps[0].evidence,"missing");
});
test("status zero represents unavailable evidence",()=>{
  const r=mutate("relative",es=>es[1].response.status=0);
  assert.equal(r.incomplete,true); assert.match(formatReport(r),/status unavailable/);
});
test("aliases reset per export and reports are reproducible",()=>{
  const a=formatReport(run("loop")); run("canaries"); assert.equal(a,formatReport(run("loop")));
  assert.equal(run("success").steps[0].from.route,1);
});
test("reject oversized, malformed and unsupported inputs with a constant error",()=>{
  for (const s of ["{CANARY_ERROR","null",'{"log":{"entries":[]}}',"x".repeat(maxBytes+1),
    JSON.stringify({log:{version:"1.2",entries:Array(2501).fill(null)}})])
    assert.throws(()=>analyze(s),{message:"Unsupported or invalid capture."});
  assert.throws(()=>mutate("loop",es=>{while(es.length<101) es.push(es[0])}));
  assert.throws(()=>mutate("loop",es=>es[0].response.headers=Array(513).fill({})));
  assert.throws(()=>mutate("loop",es=>es[0].request.url="about:blank"));
});

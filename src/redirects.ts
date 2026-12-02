// Raw input and URL identities live only within an analysis call.
export const maxBytes = 8 * 1024 * 1024;
const maxEntries = 2500;
const maxRedirects = 100;
// A later visit to the same URL is weak evidence after a long idle interval.
const maxFollowupGapMs = 10_000;
const redirects = new Set([301, 302, 303, 307, 308]);
const methodToken = /^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,24}$/;

function invalid(): never { throw new Error("Unsupported or invalid capture."); }
function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}

function httpURL(value: unknown, base?: string): string | undefined {
  if (typeof value !== "string" || !value.trim() || value.length > 16384 ||
      /[\u0000-\u001f\u007f\\]/.test(value)) return;
  try {
    const url = new URL(value, base);
    if (url.protocol !== "https:" && url.protocol !== "http:") return;
    if (url.username || url.password) return;
    url.hash = ""; // Fragments are never sent in HTTP requests.
    return url.href;
  } catch { return; }
}

type State = "matched" | "missing" | "ambiguous" | "invalid target" | "conflicting targets" |
  "timing uncertain" | "page context conflict";
type Endpoint = { origin: number; route: number };
type Step = { from: Endpoint; status: number; to?: Endpoint; evidence: State;
  nextStep?: number; nextStatus?: number };
type Report = { steps: Step[]; repeatedInstructionSequence: boolean; repeatedPair: boolean; incomplete: boolean };

function readStart(value: unknown) {
  if (typeof value !== "string") invalid();
  const parts = /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d:\d\d)(?:\.(\d+))?(Z|[+-]\d\d:\d\d)$/.exec(value);
  if (!parts) invalid();
  const [, date, clock, fraction, zone] = parts;
  const day = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== date) invalid();
  const second = Date.parse(`${date}T${clock}${zone}`);
  if (!Number.isFinite(second) || (clock.startsWith("24:") && /[1-9]/.test(fraction ?? ""))) invalid();
  // Keep integer nanoseconds separate from the large epoch value.
  const digits = fraction ?? "";
  const nanos = Number(digits.slice(0, 9).padEnd(9, "0"));
  return { second, nanos, finerThanNanoseconds: /[1-9]/.test(digits.slice(9)) };
}

function readEntry(value: unknown) {
  const e = record(value), req = record(e.request), res = record(e.response);
  const url = httpURL(req.url);
  if (!url || typeof req.method !== "string" || !methodToken.test(req.method)) invalid();
  const start = readStart(e.startedDateTime);
  if (typeof res.status !== "number" ||
      !Number.isInteger(res.status) || !(res.status === 0 || (res.status >= 100 && res.status <= 599))) invalid();
  if (e.pageref !== undefined && typeof e.pageref !== "string") invalid();
  const time = e.time;
  const duration = typeof time === "number" && Number.isFinite(time) && time >= 0 ? time : undefined;
  let target: string | undefined;
  let issue: State | undefined;
  if (redirects.has(res.status)) {
    if (!Array.isArray(res.headers) || res.headers.length > 512) invalid();
    const locations: unknown[] = [];
    if (res.redirectURL !== "" && res.redirectURL !== undefined) locations.push(res.redirectURL);
    for (const item of res.headers) {
      const h = record(item);
      if (typeof h.name !== "string" || typeof h.value !== "string") invalid();
      if (h.name.toLowerCase() === "location") locations.push(h.value);
    }
    const candidates = locations.map(v => httpURL(v, url));
    if (!candidates.length || candidates.includes(undefined)) issue = "invalid target";
    else if (new Set(candidates).size !== 1) issue = "conflicting targets";
    else target = candidates[0];
  }
  return { url, method: req.method, status: res.status, page: e.pageref || undefined, start, duration, target, issue };
}
type Entry = ReturnType<typeof readEntry>;

function elapsed(from: Entry, to: Entry) {
  const nanos = (to.start.second - from.start.second) * 1_000_000 + to.start.nanos - from.start.nanos;
  return nanos / 1_000_000;
}

function compatibleMethod(source: Entry, method: string) {
  if (source.status === 303) return method === (source.method === "HEAD" ? "HEAD" : "GET");
  if ((source.status === 301 || source.status === 302) && source.method === "POST")
    return method === "GET";
  return source.method === method;
}

export function analyze(input: string): Report {
  if (input.length > maxBytes || new TextEncoder().encode(input).length > maxBytes) invalid();
  let parsed: unknown;
  try { parsed = JSON.parse(input); } catch { invalid(); }
  const log = record(record(parsed).log);
  if (log.version !== "1.2" || !Array.isArray(log.entries) || log.entries.length > maxEntries) invalid();
  const entries = log.entries.map(readEntry).sort((a, b) => elapsed(b, a));
  const sources = entries.filter(e => redirects.has(e.status));
  if (sources.length > maxRedirects) invalid();

  // Exclude known late requests on both sides of the inference; preserve weak timing evidence.
  const incoming = new Map<Entry, number>();
  const candidates = sources.map(source => {
    let late = false;
    let count = 0;
    let candidate: { entry: Entry; delay: number; finerTiming: boolean } | undefined;
    for (const entry of entries) {
      if (source === entry || source.target !== entry.url ||
          (source.page && entry.page && source.page !== entry.page) || !compatibleMethod(source, entry.method)) continue;
      const delay = elapsed(source, entry);
      if (delay < 0) continue;
      const finerTiming = source.start.finerThanNanoseconds || entry.start.finerThanNanoseconds;
      if (source.duration !== undefined && delay - source.duration > maxFollowupGapMs + (finerTiming ? 0.000001 : 0)) {
        late = true;
        continue;
      }
      candidate ??= { entry, delay, finerTiming };
      count++;
      incoming.set(entry, (incoming.get(entry) ?? 0) + 1);
    }
    return { candidate, count, late };
  });

  const origins = new Map<string, number>(), routes = new Map<string, number>();
  function id(map: Map<string, number>, key: string) {
    if (!map.has(key)) map.set(key, map.size + 1);
    return map.get(key)!;
  }
  function alias(url: string): Endpoint {
    return { origin: id(origins, new URL(url).origin), route: id(routes, url) };
  }
  const stepNumber = new Map(sources.map((s, i) => [s, i + 1]));
  const followups: (Entry | undefined)[] = [];
  const steps = sources.map((source, i): Step => {
    const step: Step = { from: alias(source.url), status: source.status, evidence: source.issue ?? "missing" };
    if (!source.target) return step;
    step.to = alias(source.target);
    const { candidate, count, late } = candidates[i];
    if (!candidate) {
      if (late) step.evidence = "timing uncertain";
      return step;
    }
    const { entry: next, delay, finerTiming } = candidate;
    if (count > 1 || incoming.get(next) !== 1) step.evidence = "ambiguous";
    else if (source.duration === undefined || finerTiming || delay < source.duration || delay === 0)
      step.evidence = "timing uncertain";
    else {
      followups[i] = next;
      step.evidence = "matched";
      const number = stepNumber.get(next);
      if (number !== undefined) step.nextStep = number;
      else step.nextStatus = next.status;
    }
    return step;
  });

  // Missing page references can carry a known context, but cannot bridge different contexts.
  // Clear every inferred edge between conflicting known contexts, including a terminal response.
  const inherited = new Map<Entry, { page: string; pending: Step[] }>();
  for (const [i, source] of sources.entries()) {
    const next = followups[i];
    if (!next) continue;
    const context = source.page ? { page: source.page, pending: [] } : inherited.get(source);
    if (!context) continue;
    context.pending.push(steps[i]);
    if (!next.page) inherited.set(next, context);
    else if (next.page !== context.page) {
      for (const step of context.pending) {
        step.evidence = "page context conflict";
        delete step.nextStep;
        delete step.nextStatus;
      }
    }
  }

  // Detect repeated instructions along inferred edges; HAR fields cannot establish causality.
  const repeatedInstructionSequence = sources.some((start, i) => {
    let next = steps[i].nextStep;
    while (next !== undefined) {
      const e = sources[next - 1];
      if (e.url === start.url && e.method === start.method && e.status === start.status &&
          e.target && e.target === start.target) return true;
      next = steps[next - 1].nextStep;
    }
    return false;
  });
  // Long captures often have multiple possible matches. Reciprocal responses can
  // still be counted as instructions without claiming they formed one navigation.
  const repetitions = new Map<string, number>();
  const key = (source: Entry) => JSON.stringify([source.page, source.method, source.url, source.status, source.target]);
  for (const s of sources) if (s.target) repetitions.set(key(s), (repetitions.get(key(s)) ?? 0) + 1);
  const repeatedPair = sources.some(a => a.target && repetitions.get(key(a))! >= 2 &&
    sources.some(b => b.target === a.url && b.url === a.target && a.page === b.page &&
      compatibleMethod(a, b.method) && compatibleMethod(b, a.method) && repetitions.get(key(b))! >= 2));
  return { steps, repeatedInstructionSequence, repeatedPair,
    incomplete: steps.some(s => s.evidence !== "matched" || s.nextStatus === 0) };
}

export function formatReport(r: Report): string {
  const endpoint = (e: Endpoint) => `O${e.origin}/R${e.route}`;
  const lines = ["Harlume / HTTP redirects",
    r.repeatedInstructionSequence
      ? "Repeated redirect instructions along inferred follow-ups. Browser navigation causality is unverified."
      : r.repeatedPair
        ? "Repeated circular redirect instructions. Browser navigation causality is unverified."
        : "No repeated redirect instruction pattern identified.",
    `Recorded redirect responses: ${r.steps.length}.${r.incomplete ? " Some follow-up evidence is incomplete." : ""}`, ""];
  for (const [i, s] of r.steps.entries()) {
    let result: string = s.evidence === "missing" ? "no candidate follow-up" : s.evidence;
    if (s.nextStep !== undefined) result = `candidate follow-up #${s.nextStep}`;
    if (s.nextStatus !== undefined) result = s.nextStatus === 0 ? "candidate status unavailable" : `candidate follow-up HTTP ${s.nextStatus}`;
    lines.push(`#${i + 1}  ${endpoint(s.from)}  ${s.status} → ${s.to ? endpoint(s.to) : "?"}  ·  ${result}`);
  }
  lines.push("", "O = origin, R = exact endpoint within this report.",
    "Rows show recorded responses and targets. Follow-ups are inferred. Browser navigation causality and root cause are unverified.");
  return lines.join("\n");
}

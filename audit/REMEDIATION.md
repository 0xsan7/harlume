# TraceBrief audit remediation

TraceBrief was the former name of Harlume. This record retains the original name, findings, measurements, and checksums.

2 December 2026

**Ready for controlled external demonstrations with synthetic captures.** No unresolved blocker for that scope. The report distinguishes recorded redirect responses and targets, inferred follow-ups, and repeated instruction patterns. Ordinary HAR data cannot independently establish which requests the browser followed or whether a navigation loop occurred.

## Findings and fixes

Before editing, the original and independent engine suites reproduced eight failures across six findings. The separate Chrome experiment reproduced the High finding in the original distributed HTML.

| Severity | Reproduced finding | Resolution |
|---|---|---|
| High | Three separate manual Fetch requests with zero redirect-parent links yielded “Repeated redirect cycle observed.” | Removed the causal loop verdict from the engine's report. The headline identifies repeated instructions and explicitly leaves causality unverified. Rows label inferred links as candidates and preserve recorded responses and targets. |
| Medium | Two distinct known page references were joined through an entry with no reference. | Withhold the inferred edges between conflicting known contexts, including edges to terminal responses. Show 'page context conflict'. |
| Medium | HTTP 301 and 302 both accepted POST → POST as a browser follow-up. | Apply Fetch's POST → GET rewrite for 301 and 302. Retain the existing 303, 307 and 308 behavior. |
| Medium | A five-minute-old redirect or five-minute-late request made a recent candidate ambiguous. | Exclude requests known to be outside the ten-second window from both competition counts. When only late evidence exists, show 'timing uncertain'. |
| Medium | Truncated fractional seconds hid a sub-millisecond overlap. | Keep timestamp fractions separate from the epoch at nanosecond precision. Treat finer precision conservatively. |
| Low | One unrelated `M-SEARCH` request rejected the capture. | Accept case-sensitive HTTP token characters within the existing 24-character cap. |
| Low | 30 February normalized to a March date and participated in matching. | Validate the capture's local calendar date before applying the timezone offset. |

## Regression coverage and results

- **Engine.** 16 original cases and 50 independent cases passed on both Node 24.21.0 and 24.14.0. Added six independent tests covering terminal page conflicts, HTTP token boundaries and case, a competing POST beside a valid rewritten GET, a full cross-product of five redirect statuses and five representative source and successor method classes, fractional timing and window boundaries, and leap dates with offsets.
- **Changed expectations.** The original positive pattern checks now assert the inferred sequence, its candidates and its qualified headline. The independent page test now asserts actual edge removal and a visible conflict as well as absence of an inferred sequence. The independent Chrome assertion previously expected `loop: false`. Its replacement asserts that the engine has no causal loop field and that the distributed preview retains all three recorded 302s, labels the candidate edges, explicitly qualifies causality, and contains no cycle or loop claim. The output allowlist checks retain exact schema and row grammar validation with the corrected fields and labels.
- **Chrome 158.0.8127.91.** Both browser suites passed. The original suite loaded eight fixtures offline and monitored only the local document. The independent suite again observed three opaque redirects and zero redirect-parent links. The distributed preview said “Repeated redirect instructions along inferred follow-ups. Browser navigation causality is unverified.” Both simulated clipboard paths, stale-read handling, no raw markers, the online-mode network check, and CSP enforcement passed.
- **WebKit.** A nonpersistent macOS WebKit view imported the canary fixture from the rebuilt local HTML and rendered the 351-byte report. Full Safari and Firefox behavior, mobile browsers, OS clipboard integration, and peak memory or main-thread responsiveness on low-memory devices remain unverified.
- **Build and comparison.** Strict TypeScript 7.0.2 checking passed. Both tested Node versions and a CRLF source copy rebuilt identical HTML. All eight regenerated project fixtures matched. Both CSP hashes were independently recalculated. The Chrome comparison reproduced 3,574 bytes versus TraceBrief's 351 bytes on the same synthetic capture. TraceBrief omitted all seeded markers. The README scopes that comparison to the fixture and export modes and removes unsupported reader-utility claims.

## Distributed HTML checksums

```
HTML SHA-256  34c13b862d581c1dc4f89ad122a422dab19f32b9168d5da8dd23e8e63749e48c
CSP script   sha256-kxdmXrMbDuzUJvhrhbXlPFU+A+8u9/k5Ue/ftjpTM0U=
CSP style    sha256-hkUlFwzMlehxAlifeh2+2vodPbUhohz72obsed2A11A=
```

Files modified include the [engine](../src/redirects.ts), [HTML template](../src/page.html), [build script](../build.mjs), the distributed `TraceBrief.html`, [README](../README.md), [original engine tests](../test/engine.test.mjs), [independent engine tests](engine.test.mjs), and [independent browser test](browser.mjs). The [current Harlume distribution](../Harlume.html) is verified separately in the [release record](../RELEASE.md). The original audit, application event handlers and fixtures were preserved.

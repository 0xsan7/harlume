# Harlume

**Share the signal. Leave the secrets.**

Harlume is an early preview of a privacy-first browser network diagnostics tool. It turns a HAR recording into a small redirect report you can share with support. It runs as one offline HTML file.

[Open the Harlume workspace](https://0xsan7.github.io/harlume/#workspace) or select **Try the example** on the landing page to inspect the synthetic report shown in the hero.

## Install and use

Download `Harlume.html` and `Harlume.html.sha256` from the [GitHub Releases page](https://github.com/0xsan7/harlume/releases) and place them together. Verify the file with `shasum -a 256 -c Harlume.html.sha256` on macOS or `sha256sum -c Harlume.html.sha256` on Linux. No installation, server or build step is required. The screenshots and workspace controls below describe the checked-in build. The [v0.1.0-alpha pre-release](https://github.com/0xsan7/harlume/releases/tag/v0.1.0-alpha) is the original preview.

1. Open [Harlume.html](Harlume.html) directly in a browser. Choose a HAR 1.2 file or drop it onto the import area.
2. Read the diagnostic summary and recorded responses. The report identifies inferred follow-ups and flags ambiguous or incomplete evidence.
3. Use the numbered candidate links to focus a possible follow-up in the timeline. Open **Shareable text preview** to inspect the exact output. **Copy report** copies it, and **Save text** downloads the same text. If the browser denies clipboard access, Harlume opens the preview and selects the text for manual copying.
4. Choose **Clear** to remove the report from the page. Any previously copied text remains on your clipboard.

To try it without a recording, choose a built-in synthetic capture and select **Load**. **Repeated instructions** shows a recurring redirect instruction, **HTTP 200 return** shows a candidate return to the original origin, and **Ambiguous follow-up** shows competing candidates and a missing candidate. All three examples work offline. The [reviewer exercise](evaluation/README.md) includes the exported texts, handwritten comparisons, a scoring key, and a blank results table.

The workspace follows the system color scheme until you switch the theme. The choice lasts for the current page session. On an HTTP(S) host, **Download offline app** downloads the same self-contained HTML served at the site root.

## Screenshots

![Harlume landing page with a synthetic redirect excerpt over the Silk shader](docs/screenshots/landing.png)

![Dark-mode desktop Harlume report showing repeated synthetic redirect instructions](docs/screenshots/desktop.png)

[Mobile screenshot with ambiguous synthetic evidence](docs/screenshots/mobile.png)

## Read the evidence

- **Recorded response and target.** Each row shows the recorded status, an aliased source, and the resolved target when available. O1/R1 represents an origin and endpoint within this report. Endpoint identity includes the query and excludes the fragment. Aliases restart for each report.
- **Candidate follow-up.** Matching uses the resolved target URL, browser Fetch method rules, page references, and timing. A unique candidate must start at or after the recorded response finishes, within ten seconds, with a distinct start time. Known late requests are excluded from competition. Timing may remain uncertain when details are missing, overlaps are recorded, or precision is insufficient.
- **Ambiguous or incomplete.** Competing requests or redirect responses can make a row ambiguous. The app withholds inferred links that would bridge conflicting known page contexts. A row without a candidate says so explicitly.
- **Repeated instructions.** The report can describe a repetition along inferred links or repeated circular instructions without unique links. Ordinary HAR evidence cannot establish browser navigation causality. An HTTP 200 describes a recorded response. Authentication and root cause remain unverified.

The engine accepts bounded HTTP(S) HAR 1.2 input. Limits are 8 MiB, 2,500 entries, 100 redirect responses, 512 headers per redirect response, 16,384 characters per URL, and 24 ASCII characters per case-sensitive method token. It handles statuses 301, 302, 303, 307 and 308 using browser Fetch method semantics. Some mixed-scheme or unsupported captures are rejected. Client-side redirects and cross-capture identity are outside this release.

## Architecture

- `src/redirects.ts` parses bounded HAR input, correlates observations and formats allowlisted output.
- `src/app.ts` handles local imports, evidence rendering and explicit clipboard interaction.
- `src/silk.ts` draws the supplied 21st.dev Silk preset when you select **Play motion**. The initial frame is bundled in the HTML. The animation pauses rendering offscreen and in background tabs. The capture analyzer operates independently of WebGL.
- `src/page.html` defines the interface and CSP template. `build.mjs` embeds the inline program, styles and synthetic examples in the release file.
- `fixtures/`, `test/` and `audit/` contain synthetic inputs, tests and independent audit evidence.

## Privacy

The app reads the capture on your device and uses no uploads, capture persistence, telemetry, raw-data logging or external runtime assets. The single-file Content Security Policy pins the bundled script and style and blocks connections. The report uses a fixed output schema. Filenames, raw URLs, metadata, headers, cookies, query values and bodies are excluded.

The output intentionally reveals topology, including endpoint equality and relationships, and HTTP status codes. Review the report before sharing. Browser extensions, clipboard managers and device security are outside Harlume's control.

## Rebuild and test

Use Node **24.21.0** to reproduce the release HTML. Node **24.14.0** was also verified to produce identical bytes. The build requires no package install. It uses Node's experimental TypeScript eraser to assemble one classic script and packages the three synthetic inputs as inert text. Future eraser versions can change generated bytes.

From the repository root. The type-check command downloads the pinned compiler if it is missing from your npm cache.

```sh
node build.mjs
npm exec --yes --package=typescript@7.0.2 -- tsc --strict --noEmit --target ES2022 --module ESNext --moduleResolution bundler --allowImportingTsExtensions src/app.ts src/redirects.ts
node --test test/engine.test.mjs audit/engine.test.mjs
node test/verify-build.mjs
```

Regenerate synthetic fixtures with `node test/make-fixtures.mjs` before rebuilding. For Chrome checks, set `PLAYWRIGHT_MODULE` to a local Playwright Core module directory and `CHROME_PATH` to a Chrome executable. Run:

```sh
node test/browser.mjs
node audit/browser.mjs
node test/workspace.mjs
node test/landing.mjs
node test/hosted.mjs
node test/chrome-comparison.mjs
```

The Chrome tests cover offline import and copy, simulated clipboard denial, evidence semantics, sensitive-data canaries, keyboard navigation and theme contrast, explicit text download, and network/CSP checks. The hosted test uses a local HTTP server unless `HARLUME_TEST_URL` points at the matching deployed build. The comparison uses the installed DevTools importer and sanitized writer on a synthetic fixture. See [Pages setup and rollback](docs/publishing.md#static-deployment-and-rollback).

On macOS with Command Line Tools, the optional system WebKit smoke test installs no browser package:

```sh
harlume_smoke_dir=$(mktemp -d)
xcrun clang -fobjc-arc -framework Cocoa -framework WebKit test/webkit-smoke.m -o "$harlume_smoke_dir/webkit-smoke"
"$harlume_smoke_dir/webkit-smoke" "$PWD"
```

Verification covers macOS Chrome 158 and a nonpersistent macOS WebKit view. Responsive checks in Chrome use simulated viewport widths. Full Safari, Firefox, Windows and Linux browser behavior, real mobile devices, assistive technology, and OS clipboard integration remain unverified. Parsing still runs on the main thread, and peak browser memory and low-memory-device responsiveness were unmeasured. See [verification and release status](RELEASE.md).

## Limitations

The alpha covers recorded HTTP redirects. Ordinary HAR evidence cannot establish browser navigation causality, successful authentication or underlying root cause. The reports intentionally disclose relationship patterns and HTTP status codes. No user adoption or validation results are available. Fixture-specific comparisons are documented in the [independent audit](audit/AUDIT.md) and [release verification](RELEASE.md).

## Contribute

See [contributing](CONTRIBUTING.md) and [private security reporting](SECURITY.md). Harlume is licensed under the [Apache License 2.0](LICENSE). See [v0.1.0-alpha release notes](RELEASE-NOTES.md).

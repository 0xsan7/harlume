# Harlume v0.1.0-alpha

First public preview of Harlume, a privacy-first browser network diagnostics tool. **Share the signal. Leave the secrets.** Open the downloadable `Harlume.html` in a browser and import a HAR 1.2 capture or try one of the three built-in synthetic examples. The file works offline without installation.

- Inspect recorded HTTP redirect responses and targets, inferred follow-ups, repeated instruction patterns, and ambiguous or missing evidence.
- Review the shareable text before copying. Reports expose endpoint aliases, relationships and status codes. Raw URLs, filenames, headers, cookies, query values and bodies are excluded from the report.
- Verify the download against the accompanying `Harlume.html.sha256` file. The release also includes the Apache-2.0 license text.

Ordinary HAR evidence cannot establish browser navigation causality, successful authentication or root cause. The alpha handles selected HTTP redirect statuses and bounded captures. It was verified with macOS Chrome and a macOS system WebKit smoke test. Full Safari and Firefox behavior, real mobile devices, native clipboard integration, and low-memory-device performance remain unverified. User evaluation materials are available and reviewer results have yet to be collected.

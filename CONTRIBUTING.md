# Contributing to Harlume

For ordinary bugs, describe your browser and OS, the expected observation, and the actual output. Attach a minimal synthetic fixture when useful. Keep customer captures, raw URLs, credentials and production tickets out of issues, patches, screenshots and logs. Report potential security or privacy vulnerabilities through [GitHub Private Vulnerability Reporting](SECURITY.md).

For changes, add a regression case when diagnostic behavior changes. Keep observed evidence distinct from inferred relationships. Use the [build and test commands](README.md#rebuild-and-test), regenerate `Harlume.html` and its `Harlume.html.sha256` sidecar, and run `node test/verify-build.mjs`. Include relevant browser results for UI changes. Discuss changes to disclosure or runtime dependencies before proposing them.

For the checksum sidecar, run `shasum -a 256 Harlume.html > Harlume.html.sha256` on macOS or the equivalent `sha256sum Harlume.html > Harlume.html.sha256` on Linux.

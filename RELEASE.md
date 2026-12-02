# Harlume v0.1.0-alpha verification

## 2 December 2026

**The original [v0.1.0-alpha pre-release](https://github.com/0xsan7/harlume/releases/tag/v0.1.0-alpha) is public.** All 20 commits were pushed individually. [CI](https://github.com/0xsan7/harlume/actions/runs/46884856935) passed on the tagged commit, and all three release assets were downloaded and compared before publication. GitHub Private Vulnerability Reporting was verified. No reviewer sessions have been conducted.

- **Rebrand.** Renamed the staged repository to `harlume`, rebuilt `Harlume.html`, and refreshed both screenshots and all three example exports. The engine changed only the export heading. The controller, fixtures, and engine test expectations were preserved. The audit documents retain the original project name and historical checksums.
- **MVP.** Added the responsive import and report workspace, clear/reset, keyboard controls, an exact shareable text preview, and three embedded synthetic captures. Added the reviewer packet, contribution and security guidance, extended Chrome coverage, and a repeatable system WebKit smoke test.
- **Engine and build.** All 16 original and 50 independent engine tests passed on Node 24.21.0 and 24.14.0. Strict TypeScript 7.0.2 passed using the CI compiler version and flags. GitHub-hosted CI passed for the alpha. Pages has not been deployed. Both Node builds and a CRLF source/fixture copy generated identical HTML. The fixture generator reproduced all eight project fixtures, and the three reviewer texts matched the engine output.
- **Chrome 158.0.8127.91 on macOS 15.7.4.** The expanded suite passed file chooser, one-file and multiple-file drop handling, repeat import, empty/malformed/oversized inputs, clear during a pending read, keyboard file chooser and manual preview, three demos, simulated clipboard and fallback, canaries, and 320/375/820/1,200-pixel layouts. The offline app requested only its local HTML. The independent suite passed online-mode monitoring, rejected clipboard writes, stale read handling, and CSP controls. Its three manual Fetch requests yielded zero redirect-parent links. The shipped report still described the repetition as an instruction pattern along inferred candidates.
- **System WebKit on macOS 15.7.4.** The nonpersistent local-file smoke test passed import, allowlist, all three demos, manual copy fallback, and reset.
- **Sanitized-export sanity check.** Chrome's importer/writer emitted 3,574 bytes. Harlume emitted 348 bytes with none of the seeded marker values. These figures describe one synthetic fixture and the selected export modes.

The staged tree passed a Gitleaks directory scan and local-path checks. All nine HAR files identify synthetic sources and use reserved test domains. The distributed HTML embeds only the three reviewed demos, and the README screenshots show synthetic examples without text or EXIF metadata.

Full Safari UI, Firefox, Windows, Linux, real mobile devices, assistive technology, and native clipboard integration were unverified. No local Firefox installation was available. The browser parses captures on the main thread. Near-limit memory use and low-end device responsiveness were unmeasured. A HAR leaves navigation causality, authentication and root cause unverified.

```
Harlume.html SHA-256  fc4ac7c9a22a0cd2d64abb1da4ababcdb2c115fde821aa460d664bd3b1b8aec4
Inline CSP script       sha256-NGT3w3fryee8kuyn24o9ODunSChoIb7yClX6REA8Hqs=
Inline CSP style        sha256-HMxsxPcvpQ8Vtl6YNmvPoby2tOm+H4I15Q4Y2UrreeA=
```

[Release notes](RELEASE-NOTES.md) · [Publishing commands](docs/publishing.md) · [Usage and rebuild](README.md) · [Reviewer packet](evaluation/README.md) · [Independent audit remediation](audit/REMEDIATION.md)


## Workspace enhancement checkpoint

**Current phase.** Local verification and deployment preparation are complete. The enhanced workspace is on `codex/harlume-workspace`. GitHub `main` and `v0.1.0-alpha` still point to the original preview.

- **Implemented.** `src/page.html` and `src/app.ts` add light and dark themes, navigation, icons, keyboard jumps between candidate rows, and an explicit text download. The analysis engine, capture limits and exported report format are unchanged. The favicon CSP permits bundled data images only.
- **Verified.** All 66 original and independent engine tests, strict TypeScript, both Node rebuild checks, the Chrome browser and independent suites, workspace and loopback tests, and the macOS system WebKit smoke passed. Reviewed desktop, tablet and mobile screenshots. The workspace test checked text contrast and confirmed that a remote image attempt was blocked before network dispatch. Gitleaks and link checks cover the staged release files.
- **Measured.** A synthetic loopback Chrome run processed 8 MiB, 2,500 entries and 100 redirect responses in 26 ms from dispatch to report readiness. The downloaded artifact matched the hosted HTML. This was one machine and one run. Peak memory, lower-end devices and Firefox remain unverified.
- **Deployment.** The staging command generated byte-identical hosted and offline files. It also staged the original alpha from an archived checkout as a rollback check. The custom subdomain returned NXDOMAIN. No hosting or DNS settings were changed.
- **Next action.** With owner approval, push the workspace commits individually, wait for CI and deploy to Pages. Configure only the documented subdomain record after separate DNS approval, then run the hosted check against the live URL. [Deployment and rollback](docs/publishing.md#static-deployment-and-rollback)

```
Harlume.html SHA-256    d0f6fde8016caab7ef7fdab17719bfa5108c49ad4859f05e47d5efbe343ecbbd
Inline CSP script       sha256-rVfuc6uWbUiyyGDLkW8O/ve9PP+dYE6sNuoPn+cdShE=
Inline CSP style        sha256-P3/kWUfgQdfVOsojQXCEnTIANBuryUK3axCRg0BC2g4=
```

## Initial landing page and report workspace

The initial landing page paired an excerpt from the HTTP 200 return fixture with a shortcut to its full report. That version offered optional pointer-responsive WebGL motion. The generated HTML and downloadable app remain identical.

That build passed all 66 engine tests, strict type checking, deterministic rebuild and CSP verification. Chrome passed the offline, independent, workspace, landing and loopback hosted suites. The landing suite covers keyboard entry, example fidelity, shader playback and pause, context loss, and unavailable WebGL. The system WebKit smoke passed. GPU playback was exercised with Chrome's software WebGL implementation.

HTML SHA-256 `f28512c257215c8a15f6a94f1f0e294b9aba2408b4c765550e28888d05926487`.

## Violet theme and static Silk artwork

Both color schemes now use the Silk artwork’s violet palette across navigation, controls, reports, and endpoint diagrams. The landing page draws the embedded poster once. The WebGL renderer, animation loop, pointer tracking and playback control have been removed. Amber marks uncertainty, and rose marks import errors.

The landing test now checks that the artwork stays still after pointer movement and a motion-preference change with WebGL disabled. Keyboard entry, the synthetic example and offline request assertions remain covered.

HTML SHA-256 `7923d4b1fd712d8913b301ff471750c3886f6f69c7fa52f2362aacb7dcaf9ec7`.

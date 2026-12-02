# Harlume v0.1.0-alpha verification

## 2 December 2026

**Staged for a first public preview.** The public [0xsan7/harlume repository](https://github.com/0xsan7/harlume) was created and GitHub Private Vulnerability Reporting was verified. The owner approved Apache-2.0 and authorized publication after CI passes. No reviewer sessions have been conducted.

- **Rebrand.** Renamed the staged repository to `harlume`, rebuilt `Harlume.html`, and refreshed both screenshots and all three example exports. The engine changed only the export heading. The controller, fixtures, and engine test expectations were preserved. The audit documents retain the original project name and historical checksums.
- **MVP.** Added the responsive import and report workspace, clear/reset, keyboard controls, an exact shareable text preview, and three embedded synthetic captures. Added the reviewer packet, contribution and security guidance, extended Chrome coverage, and a repeatable system WebKit smoke test.
- **Engine and build.** All 16 original and 50 independent engine tests passed on Node 24.21.0 and 24.14.0. Strict TypeScript 7.0.2 passed using the CI compiler version and flags. GitHub-hosted CI and Pages have not run. Both Node builds and a CRLF source/fixture copy generated identical HTML. The fixture generator reproduced all eight project fixtures, and the three reviewer texts matched the engine output.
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

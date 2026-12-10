# Technical evidence

What the project can show today. Each item links to something reproducible.

| Area | Evidence | Where |
|---|---|---|
| Continuous integration | Every push to `main` runs three jobs. **Linux**: build, Unix IPC, native scanner, packaging contracts and the full desktop suite. **Edition split**: checks that the community build keeps the optional public reputation adapter and that the professional build excludes it. **Windows verify**: builds, licences, staging, release-signing tests and NSIS contracts. | [.github/workflows/ci.yml](../.github/workflows/ci.yml), [Actions](https://github.com/MatrixChill/cybersafe-assistant/actions/workflows/ci.yml) |
| Engines | Corpus regression tests for YARA/ClamAV with benign and synthetic samples only | [security-and-testing.md](security-and-testing.md), [engines.md](engines.md) |
| IPC and privileges | Authenticated service IPC and tests of privileged-helper boundaries | [security-and-testing.md](security-and-testing.md) |
| API access control | Tests for authentication guards, JWT secrets and roles | `packages/api/test/auth-*.test.js` |
| Package integrity | SHA-256 sums on every release; Ed25519-signed Linux update manifests | [Releases](https://github.com/MatrixChill/cybersafe-assistant/releases) |
| Memory | Low-memory measurements are published with their inconclusive results | [project-status.md](project-status.md) |
| Release history | All pre-releases are kept for traceability | [CHANGELOG.md](../CHANGELOG.md) |

Limits: passing tests do not measure real-world detection, and CI does not replace validation on a real machine. See [project-status.md](project-status.md#not-claimed).

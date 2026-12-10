# How AI coding agents are used

CyberSafe Assistant has one maintainer. Most code, tests and documentation are written with AI coding agents (OpenAI Codex and Anthropic Claude Code), directed and checked by the maintainer.

## What the agents do
- Implement features and fix bugs on separate branches, one pull request per change
- Write and run automated tests; investigate regressions with failing tests first
- Run defensive audits (dependencies, IPC, privilege boundaries, privacy of committed files)
- Automate packaging and cross-platform checks (Windows, Arch, Nigor, Linux Lite)
- Write documentation in English and Portuguese

## Safeguards
- Every change goes through CI on Linux and Windows before merge.
- Agents use benign or synthetic samples only. Real malware is never used.
- Security verdicts come from the engines. The language model never changes a verdict.
- Agents do not disable Windows Defender, bypass UAC or install experimental drivers.

## Review: automated and human
Not every pull request receives independent human review. Most are reviewed by the maintainer, with automated review by agents and CI. Changes to privileged native monitoring (currently PR #34) require **independent human review** before merge. Automated review is not counted as independent review.

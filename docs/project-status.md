# Project status

[Português](project-status.pt-PT.md) · Checked on 2026-12-10 against release tags, `main` and open pull requests.

Each feature appears under the most conservative state that applies to it.

## Available in public releases
Windows v0.2.4 (stable, unsigned Setup), Windows 0.2.5-rc.4 (pre-release), Arch Preview 4, Nigor Preview 4 and Linux Lite Preview 1 (DEB/AppImage):
- File scanning (quick and custom), with cancellation, history and PDF reports
- Four engines: ClamAV, YARA rules, HashDB and the native C++ scanner. Health and inconclusive states are shown.
- File and process monitoring, quarantine with controlled restore
- MATRIX local diagnostics (online AI is optional and needs configuration and consent)
- PC Center, Task Manager (Windows), optimisation diagnostics, USB scanning
- Signed update manifests. Windows installs remain manual.

## Merged into `main`, not yet released
- Linux preventive-inspection hardening: the inspected copy's identity is revalidated before a verdict (PR #37)
- Community files: contributing guide, code of conduct, security policy (PR #35)

## In development in a pull request
- **Anti-Stealer** (ETW on Windows, fanotify on Linux), **Network Shield** and **Investigation Center**: PR #34. Requires independent human review before merge.
- MATRIX local incident explanations: PR #36, which depends on PR #34.

## Experimental in the lab
- Linux execution-time prevention: a lab demonstration allowed one benign ELF and refused another with `EPERM`. It is **not** part of any released package.
- Wine path and real-hardware ETW capture: validation plan only.
- 1–1.5 GiB "Ultra Lite" profile. In the latest runs, 88 of 216 results were inconclusive and ClamAV could not run at 1 GiB. Full coverage is not claimed at these memory sizes.

## Planned
- Authenticode signing (SignPath Foundation enquiry pending), WinGet/AUR distribution, MATRIX in Developer Shield, Script Analyzer and Archive Inspector, independent security audit.

## Not claimed
- Windows Stable with a signed installer is **NO-GO** until signing and real-machine validation are complete.
- Test counts are not an antivirus detection rate. Release download counts include the maintainer's own tests and are not unique users.

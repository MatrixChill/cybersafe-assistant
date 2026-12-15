import type { MatrixIntent } from "./matrixKnowledge";

export const englishMatrixReplies = {
  "clamav-memoria": "ClamAV needs memory to load and reload its signatures. When the daemon is available, it can reuse the loaded database. If memory is insufficient or reloading prevents a check, that scan may be **inconclusive**. Once the engine is active again, its status confirms current availability. Open **View engine status** on the Dashboard and check the individual scan in History.",
  "clamav-degradado": "ClamAV is shown as active after it loads its signatures and passes a scan of a benign file. A degraded state means that check was not confirmed. Open **View engine status** on the Dashboard to see whether signatures are missing, the check timed out or the engine is still starting.",
  "prova-carga": "The ClamAV health check loads the signature database and scans a benign file. If the check times out and the child process has not exited, CyberSafe waits for a confirmed exit before reusing that slot.",
  "cobertura-recuperacao": "Coverage recovery means the scan queue rejected some attempts and CyberSafe is trying those paths again. Coverage returns to confirmed only after the current file versions have been analysed. Unavailable or deleted files are accounted for separately.",
  usb: "USB protection can see removable media on supported systems. On-demand or authorised automatic inspection reads files without executing them. Disconnecting a device can interrupt a scan. Check the USB panel for its last scan and any limitations.",
  arranque: "On startup, CyberSafe connects to its service and reads protection and hardware status. Engines can still be checking their signatures after the dashboard opens. A delayed or incomplete reading is shown as such.",
  saudacao: "Hello! I can help explain a process, a security alert or the state of protection.",
  identidade: "I am **MATRIX**, CyberSafe’s assistant. I can explain local scan, process and protection information. Online AI is optional. Sharing process measurements with a provider requires your permission.",
  capacidades: "Ask about scan results, inconclusive checks, quarantine, processes, protection or computer performance. I can explain security concepts offline. If a reading is unavailable, I cannot confirm the current state from it.",
  motores: "CyberSafe uses four engines: **HashDB** compares whole-file SHA-256 hashes, **ClamAV** checks known signatures, **YARA** looks for rule patterns and the **native C++ engine** inspects files locally. The interface reports failures and incomplete coverage separately.",
  clamav: "**ClamAV** is an open-source antivirus engine that checks files against a signature database. Loading or refreshing the database can take time. **Checking** means a health check is still running.",
  yara: "**YARA** matches rules against file content. Rules differ in the strength of the evidence they provide. An incomplete YARA check is a coverage gap, and cannot establish that the file is safe.",
  hashdb: "**HashDB** compares the SHA-256 of the entire file against known signatures. An exact match applies to that file identity. Automatic quarantine has additional policy, confidence and identity requirements.",
  virustotal: "In editions that include this integration, open **External integrations** to configure your personal key and read the API terms. You can also request a lookup in **Threats** when a detection has a SHA-256 hash. The lookup you request shares only the SHA-256 hash. The external report does not change the local verdict, and a missing report does not establish that the file is safe. Keep the key out of chat.",
  nativo: "The **native engine** is a C++ component that inspects files on the computer. Its failure or absence leaves part of the scan unconfirmed.",
  eicar: "**EICAR** is an inert antivirus test file. Its detection can demonstrate that a specific test path worked. Windows Defender may intercept it first, which is an external detection rather than evidence of detection by CyberSafe.",
  "quarentena-motivo": "Quarantine records explain which engine supplied the evidence and whether isolation was confirmed. Open **Quarantine → Details** for the reason and SHA-256. Automatic isolation requires the configured policy and confirmed criteria.",
  "quarentena-restauro": "Restoring returns the file to its original location without changing its contents. A restored file can still be dangerous. Review the detection and restore only if you can establish its source and safety. CyberSafe requires a separate confirmation.",
  quarentena: "**Quarantine** stores isolated files separately. Restoring returns the original file and deleting it is permanent. The record keeps the reason, engine and SHA-256 where available.",
  inconclusivo: "**Inconclusive** means a check could not finish. An incomplete archive read, a file changing during inspection or an engine failure can leave a gap. Existing detections still count. Review the reason and rescan when appropriate.",
  degradado: "Degraded protection means that some coverage is limited. An engine may be unverified, the real-time queue may have a gap, or the optional WFP layer may be unavailable. Open **Protection details** for the confirmed cause. WFP is separate from Windows Firewall.",
  "tempo-real": "Real-time monitoring observes changes in supported locations and queues files for analysis. Observation alone is not a verdict. Queue overload or a coverage gap is reported until the affected paths are confirmed.",
  scanner: "**Security Scan** offers a quick scan of priority locations, a deeper scan and a custom file or folder scan. Check the counters for scanned, failed and inconclusive files before interpreting the result.",
  atualizacoes: "The update panel distinguishes discovery, verification, download and installation. The signed manifest and installer integrity must be verified, and installation requires confirmation. Availability and publisher trust depend on the installed build and channel.",
  otimizar: "**Optimise** shows measured issues and supported actions. Review the result before approving changes. A recommendation by itself is not evidence that the computer is faulty.",
  lento: "A slow computer can have high CPU or RAM use, a busy or nearly full drive, or too many startup applications. Check **Task Manager** and **PC Center** for measured values. High resource use on its own does not indicate malware.",
  phishing: "**Phishing** impersonates a trusted sender or service. Verify unexpected requests on a separate channel and open the service from its known address instead of following a link in the message.",
  "palavras-passe": "Use a long, unique password or passphrase for each account, save it in a password manager and enable multi-factor authentication. Keep passwords, tokens and API keys out of chat.",
  ransomware: "**Ransomware** can encrypt files or demand payment. Keep tested backups with a disconnected copy and take care with unexpected attachments. If you suspect a live incident, isolate the affected system and follow your recovery procedure.",
  "2fa": "**Multi-factor authentication** requires a second factor. A security key or authenticator app can provide extra protection if a password is compromised.",
  rede: "Use trusted networks and keep the system firewall enabled. The optional WFP layer in CyberSafe is separate from Windows Firewall.",
  backup: "Use the **3-2-1** rule: three copies, on two types of media, with one copy offsite. Test restoration and keep a copy offline.",
  "engenharia-social": "**Social engineering** uses persuasion, urgency or fear to obtain information or access. Verify unexpected requests through a separate trusted channel.",
  malware: "**Malware** is malicious software. Obtain apps from trusted sources, apply security updates and inspect unexpected files before using them.",
  "melhorar-seguranca": "Keep Windows and applications updated, keep real-time protection enabled, use unique passwords with MFA and maintain tested backups. Check the dashboard for the protection readings available on this computer.",
} satisfies Record<Exclude<MatrixIntent, "versao">, string>;

export const englishMatrixGreeting =
  "Hello! I’m **MATRIX**, CyberSafe’s security assistant.\n\n" +
  "I can explain local process activity, scan results, performance and protection using the readings available from your computer.\n\n" +
  "What would you like to do?";
